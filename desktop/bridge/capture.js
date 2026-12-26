import { cacheDirectory } from './legacyFileSystem.js';
import { windows } from './windows.js';

/**
 * react-native-view-shot, on Windows: a view of the page as an image, at the size that is asked for and not at that of the
 * screen. The view is written down with its styles, its letters and its pictures inside a drawing (SVG), and this is painted.
 */
const xhtml = 'http://www.w3.org/1999/xhtml';
const links = /url\((['"]?)(.*?)\1\)/g;

async function asData(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(/** @type {string} */ (reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Every rule of the page, with the letters that the view uses inside it. */
async function stylesFor(element, data) {
  const used = new Set([element, ...element.querySelectorAll('*')].flatMap(node => getComputedStyle(node).fontFamily.split(',').map(name => name.trim().replace(/^["']|["']$/g, ''))));
  const rules = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule instanceof CSSFontFaceRule) {
        if (!used.has(rule.style.getPropertyValue('font-family').replace(/^["']|["']$/g, ''))) continue;
      }
      rules.push(await replaceLinks(rule.cssText, data));
    }
  }
  return rules.join('\n');
}

async function replaceLinks(text, data) {
  const found = [...text.matchAll(links)].map(([, , url]) => url).filter(url => !/^(?:data:|#)/.test(url));
  const replaced = new Map(await Promise.all([...new Set(found)].map(async url => /** @type {[string, string]} */ ([url, await data(url).catch(() => '')]))));
  return replaced.size ? text.replace(links, (whole, _, url) => (replaced.has(url) ? `url("${replaced.get(url)}")` : whole)) : text;
}

/** @param {{ current: HTMLElement } | HTMLElement} target @returns {Promise<string>} the address of the file, in the cache */
export async function captureRef(target, { format = 'png', quality = 1, width, height } = {}) {
  const element = /** @type {HTMLElement} */ ('current' in target ? target.current : target);
  const shown = element.getBoundingClientRect();
  const across = width ?? shown.width;
  const down = height ?? shown.height;
  const known = new Map();
  const data = url => {
    if (!known.has(url)) known.set(url, asData(url));
    return known.get(url);
  };
  const copy = /** @type {HTMLElement} */ (element.cloneNode(true));
  await Promise.all([copy, ...copy.querySelectorAll('*')].map(async node => {
    if (node instanceof HTMLImageElement && node.src) {
      node.src = await data(node.currentSrc || node.src).catch(() => '');
      node.removeAttribute('srcset');
      node.removeAttribute('loading');
    }
    const style = node.getAttribute('style');
    if (style?.includes('url(')) node.setAttribute('style', await replaceLinks(style, data));
  }));
  const body = document.createElementNS(xhtml, 'div');
  const styles = document.createElementNS(xhtml, 'style');
  styles.textContent = await stylesFor(element, data);
  body.setAttribute('style', `width:${shown.width}px;height:${shown.height}px;display:flex;flex-direction:column`);
  body.append(styles, copy);
  // The view fills the image even if its shape is not quite the one asked for: a fraction of a pixel left at the sides would be seen through.
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${across}" height="${down}" viewBox="0 0 ${shown.width} ${shown.height}" preserveAspectRatio="none">`
    + `<foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;

  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(drawing);
  await image.decode();
  // The pictures inside a drawing can arrive a moment after the drawing itself.
  await new Promise(resolve => setTimeout(resolve, 120));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(across);
  canvas.height = Math.round(down);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('No se pudo dibujar la imagen.');
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, format === 'jpg' ? 'image/jpeg' : 'image/png', quality));
  if (!blob) throw new Error('No se pudo guardar la imagen.');
  const uri = `${cacheDirectory}ReactNative-snapshot-image-${Date.now().toString(36)}.${format}`;
  await windows.files.writeBytes(uri, new Uint8Array(await blob.arrayBuffer()));
  return uri;
}
