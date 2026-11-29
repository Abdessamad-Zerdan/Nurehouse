const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('paw', {
  getData: () => ipcRenderer.invoke('store:get'),
  saveData: (d) => ipcRenderer.invoke('store:save', d),
  onData: (fn) => ipcRenderer.on('store:changed', (_e, d) => fn(d)),
  onSelect: (fn) => ipcRenderer.on('manager:select', (_e, id) => fn(id)),
  onCursor: (fn) => ipcRenderer.on('cursor', (_e, p) => fn(p)),
  onWindows: (fn) => ipcRenderer.on('windows', (_e, w) => fn(w)),
  onScreen: (fn) => ipcRenderer.on('screen', (_e, s) => fn(s)),
  onCommand: (fn) => ipcRenderer.on('overlay:command', (_e, cmd, arg) => fn(cmd, arg)),
  screenInfo: () => ipcRenderer.invoke('screen:info'),
  voices: () => ipcRenderer.invoke('voice:list'),
  say: (text, lang) => ipcRenderer.invoke('voice:say', text, lang),
  command: (cmd, arg) => ipcRenderer.send('overlay:command', cmd, arg),
  setIgnore: (v) => ipcRenderer.send('overlay:ignore', v),
  openCat: (id) => ipcRenderer.send('overlay:open-cat', id),
  moveCat: (id, x) => ipcRenderer.send('overlay:move-cat', id, x),
  updateCat: (id, patch) => ipcRenderer.send('overlay:update-cat', id, patch),
  log: (line) => ipcRenderer.send('overlay:log', String(line).slice(0, 300))
});
