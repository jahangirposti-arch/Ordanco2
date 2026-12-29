import { pulse, watchPulse } from './pulse.js';

/**
 * A cover that lives: the graphics card draws it with depth, as if one could look round what is in front, with a slow
 * current behind, light of its own colours and dust in it, and it beats with the bass of what sounds. With no life left it is
 * the picture, exactly as it is. It is drawn over the cover it belongs to, which is there before and if this cannot be.
 */
const vertex = `#version 300 es
in vec2 corner;
out vec2 at;
void main() {
  at = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D cover;
uniform sampler2D soft;
uniform float time;
uniform float life;
uniform float bass;
uniform float level;
uniform float seed;
uniform float glint;
uniform vec2 pointer;
uniform vec3 shape;
in vec2 at;
out vec4 ink;

float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + seed * 17.) * 43758.5453); }
float drift(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + vec2(1., 1.)), f.x), f.y);
}
float dust(vec2 p, float cells, float pace) {
  p.y += time * pace;
  vec2 cell = floor(p * cells);
  vec2 inside = fract(p * cells) - .5;
  float own = chance(cell);
  vec2 place = vec2(sin(time * .5 + own * 6.3), cos(time * .37 + own * 9.)) * .26;
  float size = mix(.035, .12, fract(own * 7.7));
  return smoothstep(size, 0., length(inside - place)) * step(.6, own) * (.45 + .55 * sin(time * 1.1 + own * 40.));
}

void main() {
  vec2 p = at - .5;
  vec3 haze = texture(soft, at).rgb;
  float light = dot(haze, vec3(.3, .59, .11));
  // What is near: the middle of the picture, and what is lit in it.
  float near = smoothstep(.78, .05, length(p * vec2(1., .88))) * .7 + light * .3;
  float side = seed * 6.283;
  vec2 camera = vec2(sin(time * .43 + side), cos(time * .33 + side * 1.7)) * .017 + pointer * .026;
  float zoom = 1. - life * (.085 + .018 * sin(time * .27 + side) + bass * .035 * (.4 + near));
  vec2 current = vec2(drift(at * 2.4 + vec2(time * .13, 3.1)), drift(at * 2.4 + vec2(7.3, time * .15))) - .5;
  vec2 place = .5 + p * zoom + life * (camera * (near - .4) * 1.5 + current * .022 * (1.1 - near));
  vec3 colour = texture(cover, place).rgb;

  // Light of its own colours, which wanders over it and grows with the music.
  float glow = smoothstep(.35, .95, drift(at * 1.6 + vec2(time * .19, -time * .14)));
  vec3 own = texture(soft, .5 + p * .5 + .2 * vec2(sin(time * .21 + side), cos(time * .18))).rgb;
  own = mix(vec3(dot(own, vec3(.33))), own, 1.6);
  colour = 1. - (1. - colour) * (1. - clamp(own, 0., 1.) * glow * life * (.12 + .2 * level + .22 * bass));

  // A band of light that crosses it now and then, as over the sleeve of a record turned in the hand.
  float turn = fract(time * .055 + seed);
  float band = (at.x + at.y * .34) - mix(-.5, 1.9, turn / .3);
  colour += life * step(turn, .3) * .13 * exp(-band * band * 34.) * (1. - colour);

  float specks = (dust(at * shape.xy, 5., .018) * .8 + dust(at * shape.xy + 3.7, 9., .031) * .55) * shape.z;
  colour += life * specks * (.1 + .4 * level + .3 * bass) * mix(vec3(1.), clamp(own * 1.8, 0., 1.), .45);

  // Under the pointer it shines.
  vec2 off = at - (pointer * .5 + .5);
  colour += glint * .13 * exp(-dot(off, off) * 7.) * (1. - colour * .5);
  ink = vec4(colour, 1.);
}`;

const names = ['cover', 'soft', 'time', 'life', 'bass', 'level', 'seed', 'glint', 'pointer', 'shape'];
// Something may be over it, or it may be out of the page: it looks again every so often, and rests meanwhile.
const looking = 1000;
// It is drawn at most `rate` times a second, as it moves slowly and there are more things to draw, and its picture is at most `sharp` pixels wide.
// `dust` is how fine the specks in it are, and `shine` how much they show.
const usual = { sharp: 1200, rate: 48, dust: 1, shine: 1 };
// A window that is being resized gets the picture in its new shape when it has been this long.
const settling = 300;
const softness = 40;

/** Something always the same for a picture, from 0 to 1, so that each one goes its own way. */
function seedOf(text) {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

async function pictureOf(address, signal) {
  const response = await fetch(address, { signal });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return createImageBitmap(await response.blob());
}

/** One picture out of those a cover is made of, each in its place, in the shape of `room` and at most `sharp` pixels wide. @param {{ address: string | string[], x?: number, y?: number, width?: number, height?: number, zoom?: number, aim?: number }[]} parts from 0 to 1 */
async function compose(parts, room, sharp, signal) {
  const bitmaps = await Promise.all(parts.map(async ({ address }) => {
    const choices = [address].flat();
    for (const [at, choice] of choices.entries()) {
      try { return await pictureOf(choice, signal); } catch (error) { if (signal.aborted || at === choices.length - 1) throw error; }
    }
    throw new Error('Sin imagen');
  }));
  // As large as it is seen, or more where the picture has more to give.
  const detail = parts.length === 1 ? Math.max(1, Math.min(bitmaps[0].width / room.wide, bitmaps[0].height / room.tall)) : 1;
  const scaled = Math.min(detail, sharp / Math.max(room.wide, room.tall));
  const across = Math.max(1, Math.round(room.wide * scaled));
  const down = Math.max(1, Math.round(room.tall * scaled));
  const sheet = new OffscreenCanvas(across, down);
  const pen = sheet.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  parts.forEach(({ x = 0, y = 0, width = 1, height = 1, zoom = 1, aim = .5 }, at) => {
    const bitmap = bitmaps[at];
    const wide = width * across;
    const tall = height * down;
    // It covers its place, as the picture under it does.
    const scale = Math.max(wide / bitmap.width, tall / bitmap.height) * zoom;
    pen.drawImage(bitmap, (bitmap.width - wide / scale) / 2, (bitmap.height - tall / scale) * aim, wide / scale, tall / scale, x * across, y * down, wide, tall);
    bitmap.close();
  });
  const haze = new OffscreenCanvas(softness, softness);
  const brush = haze.getContext('2d');
  brush.filter = 'blur(3px)';
  brush.drawImage(sheet, -2, -2, softness + 4, softness + 4);
  return { sheet, haze };
}

export class LivingCover {
  /** @param {{ sharp: number, rate: number, dust: number, shine: number }} [quality] */
  constructor(quality = usual) {
    this.quality = quality;
    const canvas = document.createElement('canvas');
    canvas.className = 'ondarco-living';
    canvas.setAttribute('aria-hidden', 'true');
    this.canvas = canvas;
    this.life = 0;
    this.time = 0;
    this.glint = 0;
    this.pointer = { x: 0, y: 0, toX: 0, toY: 0, over: false };
    this.alive = false;
    this.withMusic = false;
    this.seed = 0;
    this.last = 0;
    this.drawn = false;
    this.release = null;
    this.loading = null;
    this.asked = '';
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      this.gl = null;
      delete canvas.dataset.shown;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      const { parts, asked } = this;
      this.prepare();
      this.asked = '';
      if (parts) this.show(parts, asked);
    });
    this.prepare();
    this.frame = now => this.draw(now);
  }

  prepare() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', premultipliedAlpha: true });
    this.gl = null;
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn('Portada animada:', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    this.places = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
    gl.uniform1i(this.places.cover, 0);
    gl.uniform1i(this.places.soft, 1);
    this.textures = [gl.createTexture(), gl.createTexture()];
    this.gl = gl;
  }

  /** The picture, or the pictures it is made of; `name` is what makes it another one. */
  show(parts, name) {
    if (!this.gl || name === this.asked) return;
    this.asked = name;
    this.parts = parts;
    this.loading?.abort();
    const { signal } = this.loading = new AbortController();
    const { clientWidth, clientHeight } = this.canvas;
    const wide = Math.round(clientWidth * devicePixelRatio) || 480;
    const room = { wide, tall: Math.round(clientHeight * devicePixelRatio) || wide };
    compose(parts, room, this.quality.sharp, signal).then(({ sheet, haze }) => {
      const { gl } = this;
      if (signal.aborted || !gl) return;
      [sheet, haze].forEach((picture, at) => {
        gl.activeTexture(gl.TEXTURE0 + at);
        gl.bindTexture(gl.TEXTURE_2D, this.textures[at]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, at ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
        if (!at) gl.generateMipmap(gl.TEXTURE_2D);
      });
      this.aspect = room.wide / room.tall;
      if (this.name !== name) {
        this.name = name;
        this.seed = seedOf(name);
        this.time = this.seed * 40;
      }
      this.drawn = true;
      this.wake();
    }).catch(() => {
      // The picture that is under it is enough.
      if (!signal.aborted) this.asked = '';
    });
  }

  /** @param {boolean} alive @param {boolean} [withMusic] whether it beats with what sounds */
  live(alive, withMusic = false) {
    this.alive = alive;
    if (alive && withMusic) this.release ??= watchPulse();
    else {
      this.release?.();
      this.release = null;
    }
    this.withMusic = alive && withMusic;
    this.wake();
  }

  /** Where the pointer is over it, from -1 to 1, or nothing when it has gone. */
  point(x, y) {
    const over = x !== undefined;
    Object.assign(this.pointer, { over, toX: over ? x : 0, toY: over ? y : 0 });
    this.wake();
  }

  /** Whether it is on the screen, with nothing over it. The one at the head of a page has the page over it, until its veil closes. */
  seen() {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    // The picture is beside the canvas, in the same box or in the one around it.
    const host = this.canvas.parentElement?.parentElement;
    if (!width || !host) return false;
    const page = this.canvas.closest('[data-picture-page]');
    const veil = page?.querySelector('[data-veil]');
    if (veil && Number(getComputedStyle(veil).opacity) > .97) return false;
    return [[.5, .5], [.12, .12], [.88, .88]].some(([x, y]) => {
      const over = document.elementFromPoint(left + width * x, top + height * y);
      return Boolean(over) && (host.contains(over) || over.contains(host) || Boolean(page?.contains(over)));
    });
  }

  wake() {
    if (this.request || !this.gl || !this.drawn) return;
    clearTimeout(this.rest);
    this.last = 0;
    this.request = requestAnimationFrame(this.frame);
  }

  draw(now) {
    this.request = 0;
    const { gl, canvas, pointer } = this;
    if (!gl || !canvas.isConnected) return;
    if (this.last && now - this.last < 1000 / this.quality.rate) {
      this.request = requestAnimationFrame(this.frame);
      return;
    }
    if (now - (this.looked ?? 0) > looking) {
      this.looked = now;
      if (!this.seen()) {
        this.looked = 0;
        clearTimeout(this.rest);
        this.rest = setTimeout(() => this.wake(), looking);
        return;
      }
    }
    const seconds = this.last ? Math.min(.1, (now - this.last) / 1000) : .016;
    this.last = now;
    const ease = 1 - Math.exp(-seconds / .7);
    const quick = 1 - Math.exp(-seconds / .16);
    const wanted = this.alive || pointer.over ? 1 : 0;
    this.life += (wanted - this.life) * ease;
    this.glint += ((pointer.over ? 1 : 0) - this.glint) * quick;
    pointer.x += (pointer.toX - pointer.x) * quick;
    pointer.y += (pointer.toY - pointer.y) * quick;
    this.time += seconds * (.35 + .65 * this.life);
    const resting = !wanted && this.life < .004 && this.glint < .004;
    if (resting) { this.life = 0; this.glint = 0; }
    const { clientWidth, clientHeight } = canvas;
    // No more points than its picture has.
    const points = Math.min(devicePixelRatio, this.quality.sharp / Math.max(clientWidth, clientHeight, 1));
    const wide = Math.round(clientWidth * points);
    const tall = Math.round(clientHeight * points);
    if (!wide || !tall) return;
    if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
    if (Math.abs(wide / tall / this.aspect - 1) > .01) this.refit ||= setTimeout(() => this.reshape(), settling);
    gl.viewport(0, 0, wide, tall);
    const { bass, level } = this.withMusic ? pulse(now) : { bass: 0, level: 0 };
    const { places } = this;
    gl.uniform1f(places.time, this.time);
    gl.uniform1f(places.life, this.life);
    gl.uniform1f(places.bass, bass);
    gl.uniform1f(places.level, level);
    gl.uniform1f(places.seed, this.seed);
    gl.uniform1f(places.glint, this.glint);
    gl.uniform2f(places.pointer, pointer.x, pointer.y);
    const { dust, shine } = this.quality;
    gl.uniform3f(places.shape, dust * Math.max(1, wide / tall), dust * Math.max(1, tall / wide), shine);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    canvas.dataset.shown = '';
    if (!resting) this.request = requestAnimationFrame(this.frame);
  }

  /** The same picture again, in the shape its place has now. */
  reshape() {
    this.refit = 0;
    const { parts, asked } = this;
    if (!asked) return;
    this.asked = '';
    this.show(parts, asked);
  }

  /** Nothing is left of it: the picture under it is seen again. */
  hide() {
    this.loading?.abort();
    this.asked = '';
    this.drawn = false;
    this.life = 0;
    this.glint = 0;
    delete this.canvas.dataset.shown;
  }

  destroy() {
    this.live(false);
    this.loading?.abort();
    clearTimeout(this.rest);
    clearTimeout(this.refit);
    cancelAnimationFrame(this.request);
    this.request = 0;
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
    this.canvas.remove();
  }
}

/** Follows the pointer over `element` until what it returns is called: `within` is what gets it, when `element` is under something. @param {HTMLElement} element @param {LivingCover} living @param {Element} [within] */
export function followPointer(element, living, within = element) {
  const leave = () => { if (living.pointer.over) living.point(); };
  const move = event => {
    if (event.pointerType !== 'mouse') return;
    const { left, top, width, height } = element.getBoundingClientRect();
    const x = (event.clientX - left) / width * 2 - 1;
    const y = (event.clientY - top) / height * 2 - 1;
    if (within !== element && Math.max(Math.abs(x), Math.abs(y)) > 1) leave();
    else living.point(x, y);
  };
  within.addEventListener('pointermove', move, { passive: true });
  within.addEventListener('pointerleave', leave);
  return () => {
    within.removeEventListener('pointermove', move);
    within.removeEventListener('pointerleave', leave);
  };
}
