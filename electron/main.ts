import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { TikTokLiveBridge } from './tiktokBridge';
import { startOverlayServer, OverlayServerHandle } from '../server/overlayServer';

let panelWindow: BrowserWindow | null = null;
let gameWindow: BrowserWindow | null = null;
let overlayServer: OverlayServerHandle | null = null;
let bridge: TikTokLiveBridge | null = null;

const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const DIST_DIR = path.join(__dirname, '../dist');
const SERVER_PORT = 3939;

function createGameWindow(): void {
  if (gameWindow && !gameWindow.isDestroyed()) {
    gameWindow.focus();
    return;
  }

  gameWindow = new BrowserWindow({
    title: 'Zirvede Çay Var! — Oyun (9:16)',
    width: 486,
    height: 864,
    minWidth: 360,
    minHeight: 640,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void gameWindow.loadURL(`http://127.0.0.1:${SERVER_PORT}/?mode=game`);
  gameWindow.on('closed', () => {
    gameWindow = null;
  });
}

function createPanelWindow(): void {
  panelWindow = new BrowserWindow({
    title: 'Zirvede Çay Var! — Yayıncı Kontrol Paneli',
    width: 1120,
    height: 760,
    minWidth: 840,
    minHeight: 580,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void panelWindow.loadURL(`http://127.0.0.1:${SERVER_PORT}/?mode=panel`);
  panelWindow.on('closed', () => {
    panelWindow = null;
    if (gameWindow && !gameWindow.isDestroyed()) gameWindow.close();
  });
}

app.whenReady().then(() => {
  bridge = new TikTokLiveBridge(
    (ev) => {
      gameWindow?.webContents.send('tiktok:event', ev);
      panelWindow?.webContents.send('tiktok:event', ev);
      overlayServer?.broadcast({ kind: 'live_event', payload: ev });
    },
    (status, username) => {
      gameWindow?.webContents.send('tiktok:status', { status, username });
      panelWindow?.webContents.send('tiktok:status', { status, username });
      overlayServer?.broadcast({ kind: 'connection_status', payload: { status, username } });
    }
  );

  overlayServer = startOverlayServer(SERVER_PORT, DIST_DIR, {
    onConnect: (u) => void bridge?.connect(u),
    onDisconnect: () => void bridge?.disconnect(),
  });

  ipcMain.handle('tiktok:connect', async (_e, username: string) => {
    await bridge?.connect(username);
  });

  ipcMain.handle('tiktok:disconnect', async () => {
    await bridge?.disconnect();
  });

  ipcMain.on('window:open-game', () => {
    createGameWindow();
  });

  // Çift pencere: Hem 9:16 Oyun Penceresi hem Kontrol Paneli birlikte açılır
  createPanelWindow();
  createGameWindow();
});

app.on('window-all-closed', () => {
  overlayServer?.close();
  void bridge?.disconnect();
  if (process.platform !== 'darwin') app.quit();
});
