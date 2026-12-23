import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { TikTokLiveBridge } from '../electron/tiktokBridge';
import type { LiveEvent, WsEnvelope } from '../src/shared/types';

const PORT = Number(process.env.ZCV_PORT || 3939);
const DIST_DIR = path.resolve(__dirname, '../dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
};

export interface OverlayServerHandle {
  port: number;
  broadcast: (msg: WsEnvelope) => void;
  close: () => void;
}

export function startOverlayServer(
  port = PORT,
  distDir = DIST_DIR,
  onExternalBridge?: {
    onConnect?: (username: string) => void;
    onDisconnect?: () => void;
  }
): OverlayServerHandle {
  const clients = new Set<WebSocket>();

  const broadcast = (msg: WsEnvelope, exclude?: WebSocket) => {
    const raw = JSON.stringify(msg);
    for (const c of clients) {
      if (c !== exclude && c.readyState === WebSocket.OPEN) {
        c.send(raw);
      }
    }
  };

  // Standalone çalıştırıldığında kendi TikTok köprüsünü kullansın
  const bridge = !onExternalBridge
    ? new TikTokLiveBridge(
        (ev) => broadcast({ kind: 'live_event', payload: ev }),
        (status, username) => broadcast({ kind: 'connection_status', payload: { status, username } })
      )
    : null;

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    // TikFinity / Dış Webhook desteği: POST /webhook/tikfinity
    if (req.method === 'POST' && urlPath === '/webhook/tikfinity') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 100_000) req.destroy();
      });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}') as Record<string, unknown>;
          const ev: LiveEvent = {
            id: `tf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: (String(data.event ?? data.type ?? 'gift') as LiveEvent['type']),
            username: String(data.uniqueId ?? data.username ?? 'izleyici'),
            nickname: String(data.nickname ?? data.username ?? 'izleyici'),
            message: data.comment ? String(data.comment) : undefined,
            giftName: data.giftName ? String(data.giftName) : undefined,
            coinValue: Number(data.diamondCount ?? data.coins ?? 1),
            repeatCount: Number(data.repeatCount ?? 1),
            likeCount: Number(data.likeCount ?? 1),
            timestamp: Date.now(),
            source: 'tikfinity',
          };
          broadcast({ kind: 'live_event', payload: ev });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
        }
      });
      return;
    }

    if (urlPath === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (urlPath === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, clients: clients.size }));
      return;
    }

    // Statik build dosyalarını sun (Browser Source için)
    let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Build bulunamadı. Önce npm run build çalıştırın.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (socket) => {
    clients.add(socket);
    socket.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as WsEnvelope;
        if (msg.kind === 'request_connect') {
          const username = String((msg.payload as { username?: string })?.username ?? '');
          if (onExternalBridge?.onConnect) onExternalBridge.onConnect(username);
          else if (bridge) void bridge.connect(username);
          return;
        }
        if (msg.kind === 'request_disconnect') {
          if (onExternalBridge?.onDisconnect) onExternalBridge.onDisconnect();
          else if (bridge) void bridge.disconnect();
          return;
        }
        broadcast(msg, socket);
      } catch {
        // ignore
      }
    });
    socket.on('close', () => clients.delete(socket));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[Zirvede Çay Var!] Overlay & WS sunucusu hazır: http://localhost:${port}/?mode=game`);
    console.log(`[Zirvede Çay Var!] TikFinity Webhook: POST http://localhost:${port}/webhook/tikfinity`);
  });

  return {
    port,
    broadcast: (msg) => broadcast(msg),
    close: () => {
      wss.close();
      server.close();
      if (bridge) void bridge.disconnect();
    },
  };
}

// Doğrudan tsx/node ile çalıştırıldıysa başlat
const isMain = process.argv[1]?.includes('overlayServer');
if (isMain) {
  startOverlayServer(PORT, DIST_DIR);
}
