// Window watcher (Windows only): where are the windows the cats can sit on?
// Uses koffi to call user32/dwmapi directly. Returns rectangles in screen DIPs.
let api = null;
try {
  if (process.platform === 'win32') {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const dwm = koffi.load('dwmapi.dll');
    const RECT = koffi.struct('PAW_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const HWND = koffi.pointer('PAW_HWND', koffi.opaque());
    api = {
      RECT,
      GetForegroundWindow: user32.func('PAW_HWND __stdcall GetForegroundWindow()'),
      IsWindow: user32.func('bool __stdcall IsWindow(PAW_HWND)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(PAW_HWND)'),
      IsIconic: user32.func('bool __stdcall IsIconic(PAW_HWND)'),
      IsZoomed: user32.func('bool __stdcall IsZoomed(PAW_HWND)'),
      GetClassNameW: user32.func('int __stdcall GetClassNameW(PAW_HWND, _Out_ uint16_t *buf, int max)'),
      GetWindowTextLengthW: user32.func('int __stdcall GetWindowTextLengthW(PAW_HWND)'),
      GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(PAW_HWND, _Out_ uint32 *pid)'),
      DwmGetWindowAttribute: dwm.func('long __stdcall DwmGetWindowAttribute(PAW_HWND, uint32 attr, _Out_ void *out, uint32 size)'),
      address: (h) => String(koffi.address(h))
    };
  }
} catch (e) {
  api = null;
}

// Desktop, taskbar, start menu and similar shell windows are not perches.
const SKIP_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Windows.UI.Core.CoreWindow',
  'NotifyIconOverflowWindow', 'TopLevelWindowForOverflowXamlIsland', 'XamlExplorerHostIslandWindow', 'ForegroundStaging', 'MultitaskingViewFrame']);
const BROWSER_CLASSES = ['Chrome_WidgetWin_1', 'MozillaWindowClass'];

function className(h) {
  const buf = new Uint16Array(256);
  const n = api.GetClassNameW(h, buf, 256);
  return String.fromCharCode(...buf.slice(0, n));
}

function rectOf(h) {
  const buf = Buffer.alloc(16);
  // DWMWA_EXTENDED_FRAME_BOUNDS = 9: the visible frame, without the invisible resize border
  if (api.DwmGetWindowAttribute(h, 9, buf, 16) === 0) {
    return { left: buf.readInt32LE(0), top: buf.readInt32LE(4), right: buf.readInt32LE(8), bottom: buf.readInt32LE(12) };
  }
  return null;
}

function cloaked(h) {
  const buf = Buffer.alloc(4);
  return api.DwmGetWindowAttribute(h, 14, buf, 4) === 0 && buf.readUInt32LE(0) !== 0;
}

const known = new Map(); // id -> { h, cls, seen }

/**
 * @param {number} ownPid our process id (our own windows are skipped)
 * @param {(r)=>object} toDip converts a physical-pixel rect to DIPs
 */
function poll(ownPid, toDip) {
  if (!api) return [];
  const fg = api.GetForegroundWindow();
  if (fg) {
    const id = api.address(fg);
    if (!known.has(id)) {
      const pid = [0];
      api.GetWindowThreadProcessId(fg, pid);
      const cls = className(fg);
      if (pid[0] !== ownPid && !SKIP_CLASSES.has(cls) && api.GetWindowTextLengthW(fg) > 0) {
        known.set(id, { h: fg, cls, seen: Date.now() });
      }
    } else known.get(id).seen = Date.now();
  }
  const fgId = fg ? api.address(fg) : null;
  const out = [];
  for (const [id, k] of known) {
    if (!api.IsWindow(k.h) || Date.now() - k.seen > 10 * 60 * 1000) { known.delete(id); continue; }
    if (!api.IsWindowVisible(k.h) || api.IsIconic(k.h) || cloaked(k.h)) { out.push({ id, gone: true }); continue; }
    const r = rectOf(k.h);
    if (!r) continue;
    const d = toDip({ x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
    out.push({
      id, x: d.x, y: d.y, w: d.width, h: d.height,
      maximized: api.IsZoomed(k.h), browser: BROWSER_CLASSES.includes(k.cls), foreground: id === fgId
    });
  }
  // keep at most 8 windows, most recently used first
  if (known.size > 8) {
    const old = [...known.entries()].sort((a, b) => a[1].seen - b[1].seen).slice(0, known.size - 8);
    for (const [id] of old) known.delete(id);
  }
  return out;
}

module.exports = { available: () => !!api, poll };
