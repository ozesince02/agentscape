// Windows app wrapper (Electron). Not installed by default; see README "Make a Windows app".
// It starts the same local server as `npm start` and shows the camp in its own window.
import { app, BrowserWindow, shell } from 'electron';
import { startServer, DEFAULT_PORT } from '../src/server.js';

let win = null;
let server = null;

async function getUrl() {
  try {
    server = await startServer({ port: DEFAULT_PORT, dataDir: app.getPath('userData') });
    return server.url;
  } catch (err) {
    // Already running (for example `npm start` in a terminal)? Reuse it.
    if (err.code === 'EADDRINUSE') {
      const url = `http://127.0.0.1:${DEFAULT_PORT}/`;
      const res = await fetch(url + 'api/state').then((r) => r.json()).catch(() => null);
      if (res?.app === 'himal-camp') return url;
    }
    throw err;
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });

  app.whenReady().then(async () => {
    const url = await getUrl();
    win = new BrowserWindow({
      width: 1400,
      height: 860,
      title: 'Himal Camp',
      backgroundColor: '#0b1020',
      autoHideMenuBar: true,
      webPreferences: { backgroundThrottling: false },
    });
    win.webContents.setWindowOpenHandler(({ url: target }) => {
      shell.openExternal(target);
      return { action: 'deny' };
    });
    win.loadURL(url);
  });

  app.on('window-all-closed', async () => {
    if (server) await server.close();
    app.quit();
  });
}
