import { Image as NativeImage, Linking } from 'react-native';
import { Image } from 'expo-image';
import { rgbaToThumbHash } from '../../node_modules/expo-image/build/utils/thumbhash/thumbhash.js';
import PressResponder from 'react-native-web/dist/modules/usePressEvents/PressResponder';
import { notePress } from '../../src/components/menuPlace.js';
import { goBack } from './backHandler.js';
import { keepFocusPlace } from './focusPlace.js';
import { startHints } from './hints.js';
import { startHoverCovers } from './hoverCovers.js';
import { startShelves } from './shelves.js';
import { startSurface } from './surface.js';
import { windows } from './windows.js';

/**
 * What a phone has and a page does not, put in its place before the app starts. It is the first thing the app loads on Windows
 * (src/app/device.web.js); on a phone there is nothing here.
 */

// Requests to the catalogues go out by the other process, which can say who asks and read what comes (desktop/main/requests.js).
const pageFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, init = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null;
  if (!url || !/^https:\/\//.test(url)) return pageFetch(input, init);
  const { headers, credentials, mode, ...rest } = init;
  const asked = Object.fromEntries(new Headers(headers));
  return pageFetch('/net?u=' + encodeURIComponent(url), { ...rest, headers: { 'X-Ondarco-Headers': encodeURIComponent(JSON.stringify(asked)) } });
};

// A picture that comes with the app is already an address here.
NativeImage.resolveAssetSource ??= source => (typeof source === 'string' ? { uri: source } : source?.uri ? source : null);

const hashSize = 32;
/** The colours of a picture in a few bytes, as the phones give them: the pages take theirs from it (src/theme/coverTone.js). */
Image.generateThumbhashAsync = async source => {
  const response = await fetch(typeof source === 'string' ? source : source.uri);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const picture = await createImageBitmap(await response.blob());
  const scale = hashSize / Math.max(picture.width, picture.height);
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));
  const pen = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true }));
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(picture, 0, 0, width, height);
  picture.close();
  const hash = rgbaToThumbHash(width, height, /** @type {any} */ (pen.getImageData(0, 0, width, height).data));
  return btoa(Array.from(hash, byte => String.fromCharCode(byte)).join(''));
};

// The links of the playlists of Ondarco, which Windows brings to the app; the address of the page is not one of them.
Linking.getInitialURL = () => windows.firstLink();
Linking.addEventListener = (_event, listener) => {
  const stop = windows.onLink(url => { windows.firstLink(); listener({ url }); });
  return /** @type {any} */ ({ remove: stop });
};

/** With a mouse, the menu that a long press opens on a phone is a matter of the other button. */
const createHandlers = PressResponder.prototype._createEventHandlers;
PressResponder.prototype._createEventHandlers = function withOtherButton() {
  const handlers = createHandlers.call(this);
  const { onContextMenu } = handlers;
  return { ...handlers, onContextMenu: event => {
    const { disabled, onLongPress } = this._config;
    if (disabled || !onLongPress || this._isPointerTouch) { onContextMenu(event); return; }
    event.preventDefault();
    event.stopPropagation();
    notePress(event.nativeEvent);
    onLongPress(event);
  } };
};

// Held on a song, the mouse carries it (src/desk/songDrag.js): its options are a matter of the other button, there too.
const handleLongPress = PressResponder.prototype._handleLongPress;
PressResponder.prototype._handleLongPress = function onlyFinger(event) {
  if (!this._isPointerTouch && event.target instanceof Element && event.target.closest('[data-song]')) return;
  handleLongPress.call(this, event);
};

const modalOpen = () => document.querySelector('[aria-modal="true"]') !== null;
/**
 * A step back or forth among the pages, which the app keeps in order (src/desk/useTrail.js). With something open over the page, a
 * step back closes it.
 */
function step(delta) {
  if (modalOpen()) {
    // A window of the app over the page closes with Escape by itself.
    if (delta < 0) document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
    return;
  }
  const taken = !window.dispatchEvent(new CustomEvent('ondarco-step', { detail: delta, cancelable: true }));
  if (!taken && delta < 0) goBack();
}
window.addEventListener('keydown', event => {
  if (event.key === 'F11') {
    event.preventDefault();
    windows.fullScreen();
  } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && event.altKey) {
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  } else if (event.key === 'Escape' && !modalOpen() && !event.defaultPrevented) {
    const { activeElement } = document;
    if (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement) activeElement.blur();
    else goBack();
  }
});
window.addEventListener('mouseup', event => {
  if (event.button !== 3 && event.button !== 4) return;
  event.preventDefault();
  step(event.button === 3 ? -1 : 1);
});
windows.onCommand(command => { if (command === 'back' || command === 'onward') step(command === 'back' ? -1 : 1); });
// What is dropped on the window is not opened in it.
for (const name of ['dragover', 'drop']) window.addEventListener(name, event => event.preventDefault());

startSurface(windows.titleBar);
startShelves();
startHints();
startHoverCovers();
keepFocusPlace();
