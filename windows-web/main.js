const { app, BrowserWindow, Menu, net, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { autoUpdater } = require('electron-updater');
const { resolveFile } = require('./resolve');

const ORIGIN = 'app://volante';
const root = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'web', 'out');

// Mesma política do site (web/next.config.ts), que o export estático não envia.
const CSP =
  "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'";

// Origem própria e fixa: é nela que o IndexedDB guarda o histórico.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

async function serve(request) {
  const url = new URL(request.url);
  const file = url.host === 'volante' ? resolveFile(root, url.pathname) : null;
  const found = file !== null && fs.existsSync(file);
  const response = await net.fetch(pathToFileURL(found ? file : path.join(root, '404.html')).toString());
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CSP);
  return new Response(response.body, { status: found ? 200 : 404, headers });
}

function openExternal(url) {
  if (/^(https:|mailto:)/.test(url)) shell.openExternal(url);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 360,
    minHeight: 600,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return;
    event.preventDefault();
    openExternal(url);
  });
  window.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, allow) =>
      allow(permission === 'notifications'),
    );
    Menu.setApplicationMenu(null);
    createWindow();
    // Baixa a release mais nova publicada no GitHub e instala ao fechar. Sem
    // internet ou sem release, o programa segue na versão atual.
    if (app.isPackaged) autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  });
  app.on('window-all-closed', () => app.quit());
}
