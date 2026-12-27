const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

/**
 * iPhone and Android use Expo's configuration as it is. The version for Windows is the same app as a web page inside
 * Electron, where the native modules do not exist: for `web`, and only there, desktop/bridge takes their place.
 */
const config = getDefaultConfig(__dirname);
const bridge = name => path.join(__dirname, 'desktop', 'bridge', name + '.js');

const packages = {
  '@react-native-async-storage/async-storage': bridge('storage'),
  'expo-audio': bridge('audio'),
  'expo-camera': bridge('camera'),
  'expo-document-picker': bridge('documentPicker'),
  'expo-file-system': bridge('fileSystem'),
  'expo-file-system/legacy': bridge('legacyFileSystem'),
  'expo-keep-awake': bridge('keepAwake'),
  'expo-network': bridge('network'),
  'expo-sharing': bridge('sharing'),
  'expo-sqlite': bridge('sqlite'),
  'react-native-view-shot': bridge('capture'),
  'react-native-webview': bridge('webview'),
};
// What react-native-web leaves without a body, by the file that is there in its place. Expo has an empty one of its own for some of
// them, which goes by the same path after a name ("\0shim:react-native-web/…").
const files = [
  [/[\\/:]react-native-web[\\/]dist[\\/]exports[\\/]BackHandler[\\/]index\.js$/, bridge('backHandler')],
  [/[\\/:]react-native-web[\\/]dist[\\/]exports[\\/]Share[\\/]index\.js$/, bridge('share')],
  [/[\\/:]react-native-web[\\/]dist[\\/]modules[\\/]createDOMProps[\\/]index\.js$/, bridge('domProps')],
  [/[\\/]react-native-safe-area-context[\\/].*[\\/]NativeSafeAreaProvider(?:\.web)?\.[jt]sx?$/, bridge('safeArea')],
];

// A file of the app that is another one here: x.web.js, beside x.js.
const app = path.join(__dirname, 'src') + path.sep;
const twinOf = file => (file.startsWith(app) ? file.replace(/(?<!\.web)\.js$/, '.web.js') : file);

// The reader of codes (src/desk/codes.js): only the page for Windows asks for it.
config.resolver.assetExts.push('wasm');

const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && packages[name]) return { type: 'sourceFile', filePath: packages[name] };
  const found = (resolve ?? context.resolveRequest)(context, name, platform);
  if (platform !== 'web' || found?.type !== 'sourceFile') return found;
  const twin = twinOf(found.filePath);
  if (twin !== found.filePath && fs.existsSync(twin)) return { type: 'sourceFile', filePath: twin };
  const own = files.find(([place]) => place.test(found.filePath));
  // The one in its place can still ask for it.
  return own && context.originModulePath !== own[1] ? { type: 'sourceFile', filePath: own[1] } : found;
};

// Electron, the app once built for it and its setup have nothing for Metro.
const apart = new RegExp('^' + path.join(__dirname, 'desktop').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') + '[\\\\/](?:node_modules|build|dist)[\\\\/].*');
config.resolver.blockList = [config.resolver.blockList ?? []].flat().concat(apart);

module.exports = config;
