import { useSyncExternalStore } from 'react';

/**
 * Where the music sounds, for its button to say it.
 *
 * @typedef {'phone' | 'airpods' | 'headphones' | 'car' | 'speaker' | 'tv'} RouteKind
 * @typedef {{ type: string, name: string }} Port the output as the system gives it: its kind of port and its own name
 * @typedef {{ kind: RouteKind, name: string }} AudioRoute
 * @typedef {{ getRoute?: () => Port | null, addListener?: (event: 'onRouteChange', listener: (port: Port | null) => void) => { remove: () => void } }} RouteModule
 */

const wireless = new Set(['BluetoothA2DPOutput', 'BluetoothLE', 'BluetoothHFP']);
/** @type {Record<string, RouteKind>} The ports of AVAudioSession that say by themselves what they are. */
const ports = { Speaker: 'phone', Receiver: 'phone', Headphones: 'headphones', CarAudio: 'car', HDMIOutput: 'tv', LineOut: 'speaker', USBAudio: 'headphones' };

const words = list => new RegExp(`(^|[^\\p{L}\\p{N}])(${list})(?![\\p{L}\\p{N}])`, 'iu');
// A car without CarPlay is one more Bluetooth output to the system: only its name tells it from some headphones.
const cars = words('car|coche|auto|autoradio|carplay|android auto|handsfreelink|uconnect|mbux|mb bluetooth|audi|bmw|mini cooper|mercedes|mercedes-benz|vw|volkswagen|seat|cupra|'
  + 'skoda|škoda|renault|dacia|peugeot|citro[eë]n|opel|ford|fiat|alfa romeo|jeep|toyota|lexus|honda|nissan|mazda|hyundai|kia|mitsubishi|subaru|suzuki|volvo|tesla|porsche|'
  + 'jaguar|land rover|range rover|byd|chevrolet');
const speakers = words('speaker|altavoz|parlante|soundbar|homepod|homepod mini|sonos|echo|echo dot|google home|nest audio|soundcore motion|boombox|megaboom|ue boom|partybox|'
  + 'jbl (?:flip|charge|xtreme|go|clip|pulse)|emberton|stanmore|acton|woburn|kilburn|middleton|willen');
const televisions = words('tv|apple tv|television|televisor|bravia|chromecast|roku');

/** What an output is, or null when the system says nothing of it. @param {Port | null | undefined} port @returns {AudioRoute | null} */
export function audioRoute(port) {
  if (!port?.type) return null;
  const name = port.name ?? '';
  const known = ports[port.type];
  if (known) return { kind: known, name };
  if (port.type === 'AirPlay') return { kind: televisions.test(name) ? 'tv' : 'speaker', name };
  if (!wireless.has(port.type)) return null;
  // The large ones are worn as any other headphones.
  if (/airpods/i.test(name)) return { kind: /airpods\s*max/i.test(name) ? 'headphones' : 'airpods', name };
  if (cars.test(name)) return { kind: 'car', name };
  if (speakers.test(name)) return { kind: 'speaker', name };
  return { kind: televisions.test(name) ? 'tv' : 'headphones', name };
}

/** What a screen reader says of the button. @param {AudioRoute | null} route */
export function routeLabel(route) {
  if (!route) return 'Salida de audio';
  const kind = { phone: 'este teléfono', airpods: 'AirPods', headphones: 'auriculares', car: 'coche', speaker: 'altavoz', tv: 'televisión' }[route.kind];
  return `Salida de audio: ${route.kind === 'phone' || !route.name ? kind : route.name}`;
}

/**
 * The output of the moment, kept while someone looks at it. Without the app's own native module (Expo Go), or with one
 * from before it could tell, it is always null.
 * @param {RouteModule | null | undefined} native
 */
export function createRouteStore(native) {
  /** @type {AudioRoute | null} */
  let route = null;
  /** @type {Set<() => void>} */
  const watching = new Set();
  /** @type {{ remove: () => void } | undefined} */
  let subscription;
  /** @param {Port | null} port */
  const take = port => {
    const next = audioRoute(port);
    if (next?.kind === route?.kind && next?.name === route?.name) return;
    route = next;
    for (const tell of watching) tell();
  };
  const read = () => {
    try { take(native?.getRoute?.() ?? null); } catch { /* The icon of the phone's own speaker is still right enough. */ }
  };
  const tells = typeof native?.getRoute === 'function';
  let asked = false;
  return {
    tells,
    /** The system is asked when someone first looks, and not as the app starts. */
    get() {
      if (tells && !asked) {
        asked = true;
        read();
      }
      return route;
    },
    /** @param {() => void} tell */
    subscribe(tell) {
      if (!tells) return () => {};
      watching.add(tell);
      if (watching.size === 1) {
        subscription = native?.addListener?.('onRouteChange', take);
        // It may have changed while nobody was looking.
        read();
      }
      return () => {
        watching.delete(tell);
        if (!watching.size) subscription?.remove();
      };
    },
  };
}

/** @param {ReturnType<typeof createRouteStore>} store */
export const useRoute = store => useSyncExternalStore(store.subscribe, store.get, store.get);
