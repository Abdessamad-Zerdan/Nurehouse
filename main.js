// Nurehouse — main process.
// Two windows: the manager (normal window) and the overlay (a clear, click-through window over
// the whole screen, where the cats live). Data is one JSON file in userData.

const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, globalShortcut, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const winwatch = require('./winwatch');
require('./src/i18n.js');
const I18N = globalThis.I18N;
const Model = require('./src/model.js');
const t = (k, v) => I18N.t(k, v);

app.setName('Nurehouse');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Test mode (NH_TEST=1): nothing appears on screen and nothing makes a sound. Windows render
// offscreen, there is no tray icon, no global shortcuts, no real mouse or window tracking, no
// voice, and data lives in NH_TEST_DATA. tests/harness.js drives the app in this mode.
const TEST = process.env.NH_TEST === '1';
if (TEST) {
  app.setPath('userData', process.env.NH_TEST_DATA || path.join(app.getPath('temp'), 'nurehouse-test'));
  app.commandLine.appendSwitch('mute-audio');
  app.on('web-contents-created', (_e, wc) => wc.on('console-message', (_ev, level, msg, line, src) => {
    if (level >= 2) console.log(`[console ${level}] ${msg} (${path.basename(src || '')}:${line})`);
  }));
}
const gotLock = TEST || app.requestSingleInstanceLock();
if (!gotLock) app.exit(0);

let managerWin = null;
let overlayWin = null;
let tray = null;
let cursorTimer = null;
let windowTimer = null;
let quitting = false;

// ---------- storage ----------
const DATA_FILE = () => path.join(app.getPath('userData'), 'nurehouse.json');
const OLD_DATA_FILE = () => path.join(app.getPath('appData'), 'Paw Shelf', 'paw-shelf.json');

const defaultData = () => ({ version: Model.VERSION, settings: Model.defaultSettings(), cats: [] });

let data = null;

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE()) && !TEST && fs.existsSync(OLD_DATA_FILE())) {
      // carry the cats over from the app's earlier name (Paw Shelf)
      fs.mkdirSync(path.dirname(DATA_FILE()), { recursive: true });
      fs.copyFileSync(OLD_DATA_FILE(), DATA_FILE());
    }
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE(), 'utf8'));
    if (parsed.version !== Model.VERSION) {
      // keep a copy of the file as it was before this version repairs or upgrades it
      try { fs.copyFileSync(DATA_FILE(), DATA_FILE() + '.v' + (parsed.version || 1) + '-backup'); } catch (_) {}
    }
    data = Model.normalizeData(parsed);
    if (!parsed.version || parsed.version < 2) data.settings.showCats = true;
    if (parsed.version !== Model.VERSION) saveData();
  } catch (e) {
    if (e.code !== 'ENOENT') {
      try { fs.copyFileSync(DATA_FILE(), DATA_FILE() + '.broken-' + Date.now()); } catch (_) {}
    }
    data = Model.normalizeData(defaultData());
  }
  I18N.setLang(data.settings.lang);
}

function saveData() {
  const file = DATA_FILE();
  const tmp = file + '.tmp';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function broadcast(exceptWebContents) {
  for (const w of [managerWin, overlayWin]) {
    if (w && !w.isDestroyed() && w.webContents !== exceptWebContents) w.webContents.send('store:changed', data);
  }
  refreshTray();
}

function overlayCommand(cmd, arg) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:command', cmd, arg);
}

// ---------- voice (Windows text-to-speech through a small PowerShell helper) ----------
const voice = { proc: null, queue: [], buf: '', voices: [], ready: null };
function startVoice() {
  if (process.platform !== 'win32' || TEST) { voice.ready = Promise.resolve([]); return; }
  try {
    const ps = path.join(app.getAppPath(), 'tools', 'voice.ps1').replace('app.asar', 'app.asar.unpacked');
    voice.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps], { windowsHide: true });
    voice.proc.stdout.setEncoding('utf8');
    voice.proc.stdout.on('data', (d) => {
      voice.buf += d;
      let i;
      while ((i = voice.buf.indexOf('\n')) >= 0) {
        const line = voice.buf.slice(0, i).trim(); voice.buf = voice.buf.slice(i + 1);
        if (!line) continue;
        const cb = voice.queue.shift();
        let msg = null; try { msg = JSON.parse(line); } catch (_) {}
        if (cb) cb(msg);
      }
    });
    voice.proc.on('exit', () => { voice.proc = null; for (const cb of voice.queue.splice(0)) cb(null); });
    voice.proc.on('error', () => { voice.proc = null; for (const cb of voice.queue.splice(0)) cb(null); });
    voice.proc.stdin.on('error', () => {});
    voice.proc.stdin.setDefaultEncoding('utf8');
    voice.ready = voiceCmd({ cmd: 'list' }).then(r => { voice.voices = (r && r.voices) || []; return voice.voices; });
  } catch (_) { voice.proc = null; }
}
function voiceCmd(obj) {
  return new Promise((resolve) => {
    if (!voice.proc) return resolve(null);
    voice.queue.push(resolve);
    try { voice.proc.stdin.write(JSON.stringify(obj) + '\n'); } catch (_) { voice.queue.pop(); return resolve(null); }
    setTimeout(() => { const i = voice.queue.indexOf(resolve); if (i >= 0) { voice.queue.splice(i, 1); resolve(null); } }, 15000);
  });
}
let sayCounter = 0;
async function say(text, lang) {
  if (!voice.proc) return null;
  await voice.ready;
  if (!voice.voices.some(v => String(v.lang).toLowerCase().startsWith(lang))) return null;
  const out = path.join(app.getPath('temp'), `nurehouse-say-${process.pid}-${sayCounter++ % 4}.wav`);
  const r = await voiceCmd({ cmd: 'say', text: String(text).slice(0, 300), lang, out, pitch: '+35%', rate: '+5%' });
  if (!r || !r.ok) return null;
  try { return new Uint8Array(fs.readFileSync(out)); } catch (_) { return null; }
}

// ---------- windows ----------
function createManager() {
  managerWin = new BrowserWindow({
    width: 1180, height: 820, minWidth: 900, minHeight: 600,
    title: 'Nurehouse',
    icon: makeIcon(64),
    backgroundColor: '#17130F',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: TEST }
  });
  managerWin.loadFile(path.join(__dirname, 'src', 'manager.html'));
  managerWin.once('ready-to-show', () => { if (!TEST) managerWin.show(); });
  managerWin.on('close', (e) => { if (!quitting) { e.preventDefault(); managerWin.hide(); } });
  managerWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

function overlayBounds() { return screen.getPrimaryDisplay().bounds; }

function screenInfo() {
  // Measured against the overlay's real bounds: Windows may shrink or move it (e.g. a taskbar at the top).
  const d = screen.getPrimaryDisplay();
  const b = overlayWin && !overlayWin.isDestroyed() ? overlayWin.getBounds() : d.bounds;
  const w = d.workArea;
  const x0 = Math.max(w.x, b.x), y0 = Math.max(w.y, b.y);
  const x1 = Math.min(w.x + w.width, b.x + b.width), y1 = Math.min(w.y + w.height, b.y + b.height);
  return { width: b.width, height: b.height, work: { x: x0 - b.x, y: y0 - b.y, w: x1 - x0, h: y1 - y0 } };
}

function createOverlay() {
  const b = overlayBounds();
  overlayWin = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    transparent: true, frame: false, resizable: false, movable: false,
    skipTaskbar: true, focusable: false, hasShadow: false,
    alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, offscreen: TEST }
  });
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true);
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  overlayWin.loadFile(path.join(__dirname, 'src', 'overlay.html'), TEST ? { hash: 'debug' } : undefined);
  overlayWin.once('ready-to-show', () => { if (data.settings.showCats && !TEST) overlayWin.showInactive(); });
  if (!TEST) startFeeds();
}

function applyOverlayVisibility() {
  if (!overlayWin || overlayWin.isDestroyed() || TEST) return;
  if (data.settings.showCats) overlayWin.showInactive(); else overlayWin.hide();
}

function startFeeds() {
  clearInterval(cursorTimer); clearInterval(windowTimer);
  cursorTimer = setInterval(() => {
    if (!overlayWin || overlayWin.isDestroyed() || !overlayWin.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = overlayWin.getBounds();
    overlayWin.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 40);
  windowTimer = setInterval(() => {
    if (!overlayWin || overlayWin.isDestroyed() || !overlayWin.isVisible()) return;
    const b = overlayWin.getBounds();
    let wins = [];
    try {
      wins = winwatch.poll(process.pid, (r) => (process.platform === 'win32' ? screen.screenToDipRect(null, r) : r));
    } catch (_) { wins = []; }
    for (const w of wins) if (!w.gone) { w.x -= b.x; w.y -= b.y; }
    overlayWin.webContents.send('windows', wins);
  }, 250);
}

function showManager(selectCatId) {
  if (!managerWin || managerWin.isDestroyed()) createManager();
  if (!TEST) {
    if (managerWin.isMinimized()) managerWin.restore();
    managerWin.show();
    managerWin.focus();
  }
  if (selectCatId) managerWin.webContents.send('manager:select', selectCatId);
}

// ---------- tray icon (drawn in code, no image files) ----------
function makeIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 32;
  const inHead = (x, y) => ((x - 16) ** 2) / (11 ** 2) + ((y - 19) ** 2) / (10 ** 2) <= 1;
  const inTri = (x, y, ax, ay, bx, by, cx, cy) => {
    const d = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
    const d1 = d(x, y, ax, ay, bx, by), d2 = d(x, y, bx, by, cx, cy), d3 = d(x, y, cx, cy, ax, ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / s, y = (py + 0.5) / s;
      const i = (py * size + px) * 4;
      const headPx = inHead(x, y) || inTri(x, y, 6, 14, 8, 2, 15, 10) || inTri(x, y, 26, 14, 24, 2, 17, 10);
      const eye = ((x - 12) ** 2 + (y - 18) ** 2 <= 2.6) || ((x - 20) ** 2 + (y - 18) ** 2 <= 2.6);
      if (headPx) {
        const c = eye ? [40, 30, 30] : [235, 150, 80];
        buf[i] = c[2]; buf[i + 1] = c[1]; buf[i + 2] = c[0]; buf[i + 3] = 255;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function setSetting(k, v) { data.settings[k] = v; saveData(); broadcast(); }

function refreshTray() {
  if (!tray) return;
  I18N.setLang(data.settings.lang);
  const st = data.settings;
  const living = data.cats.filter(c => !(c.memorial && c.memorial.on));
  const breakItem = (m) => ({ label: m ? t('tray.every', { n: m }) : t('tray.off'), type: 'radio', checked: st.breakMinutes === m, click: () => setSetting('breakMinutes', m) });
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t('tray.open'), click: () => showManager() },
    { type: 'separator' },
    { label: t('tray.dance'), accelerator: 'Ctrl+Alt+D', click: () => overlayCommand('dance') },
    { label: t('tray.joke'), click: () => overlayCommand('joke') },
    { label: t('tray.feedAll'), click: () => overlayCommand('feed') },
    { label: t('tray.ball'), click: () => overlayCommand('ball') },
    { label: t('tray.laser'), click: () => overlayCommand('laser') },
    { type: 'separator' },
    { label: t('tray.show'), type: 'checkbox', checked: st.showCats, accelerator: 'Ctrl+Alt+P',
      click: () => { st.showCats = !st.showCats; saveData(); applyOverlayVisibility(); broadcast(); } },
    { label: t('tray.sound'), type: 'checkbox', checked: st.sound, click: () => setSetting('sound', !st.sound) },
    { label: t('tray.focus'), type: 'checkbox', checked: st.focusMode, click: () => setSetting('focusMode', !st.focusMode) },
    { label: t('tray.focusCat'), enabled: living.length > 0, submenu: living.length ? living.map(c => ({
        label: c.name || t('unnamed'), type: 'radio', checked: st.focusCatId === c.id,
        click: () => { st.focusCatId = c.id; st.focusMode = true; saveData(); broadcast(); }
      })) : [{ label: t('tray.noCats'), enabled: false }] },
    { label: t('tray.break'), submenu: [0, 25, 50, 90].map(breakItem) },
    { type: 'separator' },
    { label: t('tray.quit'), click: () => { quitting = true; app.quit(); } }
  ]));
}

function createTray() {
  tray = new Tray(makeIcon(32));
  tray.setToolTip('Nurehouse');
  tray.on('click', () => showManager());
  refreshTray();
}

function applyLoginItem() {
  if (TEST) return;
  try {
    const args = app.isPackaged ? [] : [path.resolve(__dirname)];
    app.setLoginItemSettings({ openAtLogin: !!data.settings.startWithWindows, path: process.execPath, args });
  } catch (_) {}
}

// ---------- IPC ----------
ipcMain.handle('store:get', () => data);

ipcMain.handle('store:save', (e, next) => {
  if (!next || !Array.isArray(next.cats) || typeof next.settings !== 'object') return false;
  next = Model.normalizeData(next);
  const loginChanged = next.settings.startWithWindows !== data.settings.startWithWindows;
  const showChanged = next.settings.showCats !== data.settings.showCats;
  data = next;
  saveData();
  if (loginChanged) applyLoginItem();
  if (showChanged) applyOverlayVisibility();
  broadcast(e.sender);
  return true;
});

ipcMain.handle('screen:info', () => screenInfo());
ipcMain.handle('voice:list', async () => { if (voice.ready) await voice.ready; return voice.voices; });
ipcMain.handle('voice:say', (_e, text, lang) => say(text, lang === 'en' ? 'en' : 'tr'));

ipcMain.on('overlay:ignore', (_e, ignore) => {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.setIgnoreMouseEvents(!!ignore, { forward: true });
});
ipcMain.on('overlay:open-cat', (_e, id) => showManager(id));
// a small rolling debug log: %APPDATA%\Nurehouse\nurehouse-debug.log
ipcMain.on('overlay:log', (_e, line) => {
  try {
    const f = path.join(app.getPath('userData'), 'nurehouse-debug.log');
    if (fs.existsSync(f) && fs.statSync(f).size > 200000) fs.renameSync(f, f + '.old');
    fs.appendFileSync(f, new Date().toISOString() + ' ' + String(line) + '\n');
    if (TEST) console.log('[log]', line);
  } catch (_) {}
});
ipcMain.on('overlay:command', (_e, cmd, arg) => overlayCommand(cmd, arg));
// small updates from the overlay (e.g. the time of the last meal); only known fields
ipcMain.on('overlay:update-cat', (e, id, patch) => {
  const cat = data.cats.find(c => c.id === id);
  if (!cat || !patch || typeof patch !== 'object') return;
  if (Number.isFinite(patch.lastFed) && patch.lastFed > 0) cat.lastFed = Math.min(patch.lastFed, Date.now());
  saveData();
  broadcast(e.sender);
});
ipcMain.on('overlay:move-cat', (e, id, x) => {
  const cat = data.cats.find(c => c.id === id);
  if (!cat) return;
  cat.x = Math.max(0.02, Math.min(0.98, Number(x) || 0.5));
  saveData();
  broadcast(e.sender);
});

// ---------- app lifecycle ----------
app.on('second-instance', () => showManager());

app.whenReady().then(() => {
  if (!gotLock) return;
  if (process.platform === 'win32') app.setAppUserModelId('Nurehouse');
  loadData();
  startVoice();
  if (!TEST) createTray();
  createManager();
  createOverlay();
  if (TEST) { require('./tests/harness.js')(app, { manager: () => managerWin, overlay: () => overlayWin, data: () => data }); return; }
  // keep the "start with Windows" entry pointing at this copy of the app (it may have moved)
  if (data.settings.startWithWindows) applyLoginItem();
  globalShortcut.register('Ctrl+Alt+P', () => {
    data.settings.showCats = !data.settings.showCats;
    saveData(); applyOverlayVisibility(); broadcast();
  });
  globalShortcut.register('Ctrl+Alt+D', () => overlayCommand('dance'));
  const resize = () => {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    overlayWin.setBounds(overlayBounds());
    setTimeout(() => overlayWin && !overlayWin.isDestroyed() && overlayWin.webContents.send('screen', screenInfo()), 300);
  };
  screen.on('display-metrics-changed', resize);
  screen.on('display-added', resize);
  screen.on('display-removed', resize);
});

app.on('before-quit', () => { quitting = true; if (voice.proc) try { voice.proc.kill(); } catch (_) {} });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { /* stay alive in the tray */ });
