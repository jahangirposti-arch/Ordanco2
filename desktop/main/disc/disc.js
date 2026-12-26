import { arcPath, box, level, momentAt, partAt, song } from './shape.js';

/** The page of the record that floats: what sounds, as the app tells it, and what is asked of it with the mouse and the keys. */
const { ask, now, onState, onTime } = /** @type {any} */ (globalThis).ondarco;
const find = id => /** @type {any} */ (document.getElementById(id));
const [disc, arcs, played, volume, art, title, artist, toggle, sign, skip, previous, favorite, told, bubble, position] =
  ['disc', 'arcs', 'played', 'volume', 'art', 'title', 'artist', 'toggle', 'sign', 'next', 'previous', 'favorite', 'told', 'bubble', 'position'].map(find);
const signs = { play: 'M7 4.2v15.6L20 12z', pause: 'M6 4.5h4.4v15H6zM13.6 4.5H18v15h-4.4z' };
const wheelStep = .05;
// How far the pointer goes with the button down before the record goes with it.
const slack = 4;
const saysFor = 3600;

let state = /** @type {any} */ ({ title: '', playing: false, duration: 0, volume: 1 });
let time = /** @type {{ seconds: number, at: number, flows: boolean, rate: number } | null} */ (null);
let held = /** @type {{ part: string | null, share: number, x: number, y: number, moving: boolean } | null} */ (null);
let telling = 0;
let turned = 0;

for (const path of arcs.querySelectorAll('.song')) path.setAttribute('d', arcPath(song));
for (const path of arcs.querySelectorAll('.level')) path.setAttribute('d', arcPath(level));
const within = value => Math.min(1, Math.max(0, value));
const draw = (line, share) => {
  line.style.strokeDasharray = `${within(share)} 2`;
  line.style.opacity = share > .002 ? '1' : '0';
};
const mark = (name, on) => { disc.toggleAttribute('data-' + name, Boolean(on)); };
const clock = seconds => {
  const whole = Math.max(0, Math.floor(seconds));
  const rest = String(whole % 60).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  return hours ? `${hours}:${String(Math.floor(whole / 60) % 60).padStart(2, '0')}:${rest}` : `${Math.floor(whole / 60)}:${rest}`;
};
const secondsNow = () => (!time ? 0 : time.seconds + (time.flows ? (Date.now() - time.at) / 1000 * (time.rate || 1) : 0));

function showTime() {
  const { duration, live } = state;
  if (held?.part === 'song') return;
  const seconds = Math.min(secondsNow(), duration || Infinity);
  draw(played, live ? 1 : duration > 0 ? seconds / duration : 0);
  position.setAttribute('aria-valuemax', String(Math.round(duration || 0)));
  position.setAttribute('aria-valuenow', String(Math.round(seconds)));
  position.setAttribute('aria-valuetext', live ? 'En directo' : `${clock(seconds)} de ${clock(duration || 0)}`);
}

/** The name of the song in the middle of the record, for a moment. */
function say() {
  clearTimeout(telling);
  mark('telling', true);
  telling = setTimeout(() => mark('telling', false), saysFor);
}

function take(next) {
  const changed = next.id !== state.id;
  if (next.art !== state.art) {
    art.removeAttribute('data-ready');
    if (next.art) art.src = next.art;
    else art.removeAttribute('src');
  }
  const before = state;
  state = next;
  title.textContent = next.title || 'No suena nada';
  artist.textContent = next.artist || '';
  document.title = [next.title, next.artist].filter(Boolean).join(' — ') || 'Ondarco';
  mark('playing', next.playing || next.waiting);
  mark('waiting', next.waiting);
  mark('live', next.live);
  mark('still', next.still);
  sign.setAttribute('d', signs[next.playing || next.waiting ? 'pause' : 'play']);
  toggle.setAttribute('aria-label', next.playing || next.waiting ? 'Pausar' : 'Reproducir');
  toggle.disabled = !next.title;
  previous.disabled = !next.title;
  skip.disabled = !next.canSkip;
  favorite.disabled = !next.canSave;
  favorite.setAttribute('aria-pressed', String(Boolean(next.saved)));
  favorite.setAttribute('aria-label', next.saved ? 'Quitar de favoritos' : 'Añadir a favoritos');
  for (const name of ['ink', 'paper', 'accent']) if (next[name]) document.documentElement.style.setProperty('--' + name, next[name]);
  if (held?.part !== 'level') draw(volume, next.volume);
  if (changed && next.title && before.id) say();
  showTime();
}

art.addEventListener('load', () => art.setAttribute('data-ready', ''));
// One that cannot be had: the drawn cover of the song takes its place.
art.addEventListener('error', () => { if (state.spare && art.src !== state.spare) art.src = state.spare; });

const placeOf = event => {
  const { left, top, width, height } = arcs.getBoundingClientRect();
  return [(event.clientX - left) / width * box, (event.clientY - top) / height * box];
};
/** The arc under the pointer, if it can be moved, and how far along it. */
function reach(event) {
  const [x, y] = placeOf(event);
  const part = held?.part ?? partAt(x, y);
  if (part === 'song' && state.canSeek && state.duration > 0) return { part, share: momentAt(song, x, y), x, y };
  if (part === 'level') return { part, share: momentAt(level, x, y), x, y };
  return null;
}
function setVolume(value) {
  const kept = Math.round(within(value) * 100) / 100;
  state = { ...state, volume: kept };
  draw(volume, kept);
  ask('volume', kept);
  told.textContent = String(Math.round(kept * 100));
  told.setAttribute('data-shown', '');
  clearTimeout(turned);
  turned = setTimeout(() => told.removeAttribute('data-shown'), 900);
}
function point(found) {
  if (found) disc.dataset.near = found.part;
  else delete disc.dataset.near;
  if (found?.part === 'song') {
    bubble.textContent = clock(found.share * state.duration);
    // Towards the middle, where the window does not cut it.
    bubble.style.left = (50 + (found.x / box * 100 - 50) * .74) + '%';
    bubble.style.top = (50 + (found.y / box * 100 - 50) * .74) + '%';
    bubble.setAttribute('data-shown', '');
  } else bubble.removeAttribute('data-shown');
}

disc.addEventListener('pointerenter', () => mark('over', true));
disc.addEventListener('pointerleave', () => { if (!held) { mark('over', false); point(null); } });
disc.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('button')) return;
  const found = reach(event);
  held = { part: found?.part ?? null, share: found?.share ?? 0, x: event.screenX, y: event.screenY, moving: false };
  disc.setPointerCapture(event.pointerId);
  if (found?.part === 'level') setVolume(found.share);
  if (found?.part === 'song') draw(played, found.share);
});
disc.addEventListener('pointermove', event => {
  if (!held) { point(event.target.closest('button') ? null : reach(event)); return; }
  if (held.part) {
    const found = reach(event);
    if (!found) return;
    held.share = found.share;
    if (held.part === 'level') setVolume(found.share);
    else draw(played, found.share);
    point(found);
    return;
  }
  if (!held.moving && Math.hypot(event.screenX - held.x, event.screenY - held.y) > slack) {
    held.moving = true;
    ask('grab');
  }
  if (held.moving) ask('move');
});
const letGo = event => {
  if (!held) return;
  const { part, share, moving } = held;
  held = null;
  if (part === 'song' && event.type === 'pointerup') {
    // It is there already for who looks, and the app says so in a moment.
    time = { seconds: share * state.duration, at: Date.now(), flows: false, rate: 1 };
    ask('seek', share);
  }
  if (moving) ask('drop');
  if (!disc.matches(':hover')) mark('over', false);
  point(null);
  showTime();
};
disc.addEventListener('pointerup', letGo);
disc.addEventListener('pointercancel', letGo);
disc.addEventListener('dblclick', event => { if (!event.target.closest('button') && !reach(event)) ask('window'); });
disc.addEventListener('wheel', event => setVolume(state.volume + (event.deltaY < 0 ? wheelStep : -wheelStep)), { passive: true });
window.addEventListener('contextmenu', event => { event.preventDefault(); ask('options'); });
for (const name of ['toggle', 'next', 'previous', 'favorite', 'window']) find(name).addEventListener('click', () => ask(name));

window.addEventListener('keydown', event => {
  const { key, ctrlKey } = event;
  const pressing = document.activeElement?.tagName === 'BUTTON' && document.activeElement.matches(':focus-visible');
  const does = key === ' ' && !pressing ? () => ask('toggle') : key === 'Escape' ? () => ask('window') : key === 'ArrowUp' ? () => setVolume(state.volume + wheelStep) : key === 'ArrowDown' ? () => setVolume(state.volume - wheelStep)
    : key === 'ArrowRight' ? () => ask(ctrlKey ? 'next' : 'jump', 5) : key === 'ArrowLeft' ? () => ask(ctrlKey ? 'previous' : 'jump', -5) : key === 'm' ? () => ask('mute') : key === 'f' ? () => ask('favorite') : null;
  if (!does) return;
  event.preventDefault();
  does();
});
// Who goes with the keyboard sees what there is.
document.addEventListener('focusin', event => { if (/** @type {Element} */ (event.target).matches(':focus-visible')) mark('over', true); });
document.addEventListener('focusout', () => { if (!disc.matches(':hover')) mark('over', false); });

onState(take);
onTime(next => { time = next; showTime(); });
setInterval(showTime, 250);
now().then(first => {
  if (!first) return;
  time = first.time;
  take(first.state);
});
