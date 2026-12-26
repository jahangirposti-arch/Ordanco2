const { contextBridge, ipcRenderer } = require('electron');

/** What the page of the app can ask of Windows: this, by name, and nothing else. */
const calls = (name, methods) => Object.fromEntries(methods.map(method => [method, (...values) => ipcRenderer.invoke(name + ':' + method, ...values)]));
const listen = channel => listener => {
  const receive = (_, ...values) => listener(...values);
  ipcRenderer.on(channel, receive);
  return () => { ipcRenderer.removeListener(channel, receive); };
};

contextBridge.exposeInMainWorld('ondarco', {
  titleBar: Number(process.argv.find(value => value.startsWith('--title-bar='))?.slice(12)) || 0,
  files: calls('files', ['info', 'list', 'makeDirectory', 'read', 'write', 'readBytes', 'writeBytes', 'copy', 'remove']),
  database: calls('database', ['open', 'exec', 'run', 'all', 'close']),
  storage: calls('storage', ['keys', 'get', 'set', 'remove']),
  sync: { ...calls('sync', ['status', 'open', 'close', 'changed', 'answer', 'forget', 'startOver']), onAsk: listen('sync:ask'), onStatus: listen('sync:status') },
  ...Object.fromEntries(['address', 'embed', 'pick', 'saveAs', 'copyText', 'copyImage', 'nowPlaying', 'appearance', 'fullScreen', 'firstLink', 'options', 'setOption']
    .map(name => [name, (...values) => ipcRenderer.invoke(name, ...values)])),
  onCommand: listen('command'),
  onLink: listen('link'),
});
