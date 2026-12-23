import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('zcvApi', {
  connectTikTok: (username: string) => ipcRenderer.invoke('tiktok:connect', username),
  disconnectTikTok: () => ipcRenderer.invoke('tiktok:disconnect'),
  openGameWindow: () => ipcRenderer.send('window:open-game'),
  onTikTokEvent: (cb: (ev: unknown) => void) => {
    ipcRenderer.on('tiktok:event', (_e, ev) => cb(ev));
  },
  onConnectionStatus: (cb: (status: unknown, username: string) => void) => {
    ipcRenderer.on('tiktok:status', (_e, payload) => cb(payload.status, payload.username));
  },
});
