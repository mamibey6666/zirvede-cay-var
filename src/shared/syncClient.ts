import { WsEnvelope } from './types';

type Listener = (msg: WsEnvelope) => void;

/**
 * İki pencere (Oyun + Yayıncı Paneli) ve TikTok LIVE Studio Browser Source arasında
 * kesintisiz iletişim sağlayan hibrit köprü:
 *  - BroadcastChannel (aynı Electron/tarayıcı içinde sıfır gecikmeli)
 *  - Yerel WebSocket (:3939/ws — ayrı süreç / LIVE Studio Browser Source desteği)
 */
class SyncClient {
  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private reconnectTimer: number | null = null;
  private wsEnabled = true;

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.bc = new BroadcastChannel('zirvede_cay_var_bus_v1');
      this.bc.onmessage = (ev) => {
        if (ev.data && typeof ev.data === 'object' && 'kind' in ev.data) {
          this.emitLocal(ev.data as WsEnvelope);
        }
      };
    }
    this.connectWs();
  }

  private getWsUrl(): string {
    if (typeof window === 'undefined') return 'ws://127.0.0.1:3939/ws';
    // Eğer doğrudan overlay server üzerinden açıldıysa aynı host/port kullan
    if (window.location.port === '3939') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws`;
    }
    return 'ws://127.0.0.1:3939/ws';
  }

  private connectWs(): void {
    if (!this.wsEnabled || typeof window === 'undefined') return;
    // Dosya veya HTTPS sandbox içinde gereksiz hata spamı yapma
    if (window.location.protocol === 'https:' && window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') {
      return;
    }
    try {
      const socket = new WebSocket(this.getWsUrl());
      socket.onopen = () => {
        this.ws = socket;
      };
      socket.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as WsEnvelope;
          if (parsed && parsed.kind) {
            this.emitLocal(parsed);
          }
        } catch {
          // ignore
        }
      };
      socket.onclose = () => {
        if (this.ws === socket) this.ws = null;
        this.scheduleReconnect();
      };
      socket.onerror = () => {
        socket.close();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectWs();
    }, 3500);
  }

  private emitLocal(msg: WsEnvelope): void {
    for (const fn of this.listeners) fn(msg);
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  public send(msg: WsEnvelope, alsoLocal = true): void {
    if (alsoLocal) this.emitLocal(msg);
    try {
      this.bc?.postMessage(msg);
    } catch {
      // ignore
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore
      }
    }
  }
}

export const syncClient = new SyncClient();
