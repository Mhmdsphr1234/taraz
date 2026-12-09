// Taraz desktop shell (Windows): loads the bundled web app from local files via the app:// scheme.
// Data (IndexedDB) lives in %APPDATA%\Taraz and persists between launches; the installer and the
// portable exe share it.
const { app, BrowserWindow, Menu, protocol, shell, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const WEB_ROOT = path.join(__dirname, 'web');
const BG = '#0a1020';
const DEV = !app.isPackaged;

// Stable data folder regardless of the (Persian) product name.
app.setPath('userData', path.join(app.getPath('appData'), 'Taraz'));
app.setAppUserModelId('ir.taraz.app');

// app:// behaves like a normal secure origin (IndexedDB, persistent storage, fetch, modules).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;

  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
  function loadState() {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
      if (s && s.width >= 380 && s.height >= 600) return s;
    } catch { /* first run */ }
    return { width: 1200, height: 800 };
  }
  function saveState() {
    if (!win || win.isDestroyed()) return;
    try {
      const b = win.getNormalBounds();
      fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() }));
    } catch { /* ignore */ }
  }

  function serveLocal(request) {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(WEB_ROOT, rel));
    if (!file.startsWith(WEB_ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
    const target = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(WEB_ROOT, 'index.html');
    return net.fetch(pathToFileURL(target).toString());
  }

  function createWindow() {
    const st = loadState();
    win = new BrowserWindow({
      x: st.x,
      y: st.y,
      width: st.width,
      height: st.height,
      minWidth: 380,
      minHeight: 600,
      title: 'تراز',
      backgroundColor: BG,
      show: false,
      autoHideMenuBar: true,
      icon: path.join(__dirname, 'build', 'icon.png'),
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        devTools: DEV
      }
    });
    if (st.maximized) win.maximize();
    win.once('ready-to-show', () => win.show());

    // Keep the app inside the window; open real web links in the default browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith('app://')) {
        e.preventDefault();
        if (/^https?:/i.test(url)) shell.openExternal(url);
      }
    });
    if (!DEV) {
      // no reload / devtools shortcuts in production
      win.webContents.on('before-input-event', (e, input) => {
        const k = (input.key || '').toLowerCase();
        if (k === 'f12' || ((input.control || input.meta) && input.shift && (k === 'i' || k === 'j' || k === 'c'))) e.preventDefault();
      });
    }

    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(saveState, 400); };
    win.on('resize', later);
    win.on('move', later);
    win.on('close', saveState);
    win.on('closed', () => { win = null; });

    win.loadURL('app://taraz/index.html');
  }

  app.whenReady().then(() => {
    protocol.handle('app', serveLocal);
    Menu.setApplicationMenu(DEV ? Menu.getApplicationMenu() : null);
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
