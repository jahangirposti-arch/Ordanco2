const { contextBridge, ipcRenderer } = require('electron');

/** What the record that floats can ask for, and what it is told. */
contextBridge.exposeInMainWorld('ondarco', {
  now: () => ipcRenderer.invoke('disc:now'),
  ask: (what, value) => ipcRenderer.send('disc', String(what), value),
  onState: listener => { ipcRenderer.on('state', (_, value) => listener(value)); },
  onTime: listener => { ipcRenderer.on('time', (_, value) => listener(value)); },
});
