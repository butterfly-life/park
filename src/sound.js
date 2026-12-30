import { windGustAt } from './wind.js';
import { SOUNDS, SR, bake } from './foley.js';
import { SOUND } from './settings.js';

// All the park's sounds. What they are made of is in foley.js (made on the spot, no sound files, so nothing to license);
// this file plays them: how loud, from which side, in which room. Made anew on the evening of 2026-12-30, the user's wish:
// buttons that are easy to hear, a sound of its own for every tool and every event, a richer island.
//
//   play(name, { at, loud, rate, pan, delay })   once
//   keep(name, { … })                            as long as it is called every frame (water that runs, wings that beat);
//                                                it fades by itself when nobody asks for it any more
// The island as heard from where the character stands: wind and leaves (gusts from wind.js), the sea (one wave after the
// other from the side where the sea is), streams and lakes (water.bin), birds by day, owls, geckos, frogs and crickets by
// night, the feet on earth, grass, sand and planks. The things that stand or drive about (fountain, waterfall, cars, train,
// ships, clock…) and what kind of place this is (wood, city, mountain…) come from soundscape.js.
// Every press of a button on the page is heard here too (see `pressed`), no other file needs to think of it.
// All stands in the same open air (this.room, a faint echo). While somebody talks, the island is a little quieter.
// Browsers only start sound after a click or key press, so it starts on the first one (the opening's
// button counts). The background music has its own switch, the big loudspeaker (music.js); ?sound=0 is silence.

const SCAN_EVERY = 0.4; // s between looks at the map round the character
const SEA_R = 16; // units: how far the sea is heard
const STREAM_R = 12; // units: how far running water is heard
const LAKE_R = 7;
const VOLUME = 0.9;
const DECK = 9; // walk map: planks (bridges, boardwalks)
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** what belongs to the page, not to the park */
const PAGE = new Set(['press', 'close', 'toggle', 'pick', 'card', 'page', 'map', 'zoom', 'tick', 'talk', 'letter', 'no', 'right', 'stamp', 'bell', 'whoosh', 'open', 'patter']);
const FIVE = [0, 2, 4, 7, 9]; // the steps of the five-note scale, in semitones
/** how much faster a sound must run to come n notes higher in the five-note scale */
export const higher = (n) => 2 ** ((FIVE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);

/** a voice for every kind of animal: the same cloth, higher or lower */
const VOICE = { bear: 0.76, deer: 1.04, macaque: 1.14, cat: 1.24, salmon: 1.34, magpie: 1.46 };
/** and how heavy it treads */
const TREAD = { bear: 0.84, deer: 1.05, macaque: 1, cat: 1.12, salmon: 1.1, magpie: 1.24 };
/** ready first: what is heard in the first seconds */
const FIRST = ['press', 'close', 'toggle', 'pick', 'card', 'tick', 'talk', 'letter', 'path', 'grass', 'sand', 'deck', 'wind', 'far', 'wave', 'rustle', 'whoosh', 'open', 'patter', 'bulbul', 'dove', 'gull'];

/** the sound of a button by what it is; null: it has one of its own */
function pressed(b) {
  if (b.closest('.hand') && b.classList.contains('big')) return null; // the shutter, the basket
  if (b.matches('.leave, .close, .shut')) return 'close';
  if (b.matches('#music-button, #sound-button, #time-button, .lang')) return 'toggle';
  if (b.matches('.faces button, .papers button')) return 'pick';
  if (b.matches('#minimap .in, #minimap .out, #minimap .all')) return 'zoom';
  if (b.matches('.bell')) return null;
  return 'press';
}

export class Sound {
  /** walk: the WalkMap; water: water.bin (ArrayBuffer, on the walk map's grid) */
  constructor(walk, water) {
    this.walk = walk;
    this.water = new Uint8Array(water);
    this.seaCells = seaMask(walk, this.water);
    const url = new URLSearchParams(location.search).get('sound');
    this.muted = url === '0' || (url === null && localStorage.getItem('park-sound') === 'off');
    this.ctx = null;
    this.tapes = {}; // name -> { takes: [AudioBuffer], asked, last }
    this.loops = new Map(); // what goes on: id -> { src, gain, pan, … }
    this.t = 0;
    this.frame = 0;
    this.scanT = 0;
    this.birdT = 1.5;
    this.waveT = 0.3;
    this.nightT = 2;
    this.flitT = 2;
    this.night = 0;
    this.dropT = 0;
    this.stride = 0;
    this.foot = 1;
    this.last = {};
    this.who = 'bear'; // which animal walks (main.js)
    this.hushed = false; // somebody is talking (guides.js): the island steps back
    this.mix = { sea: 0, stream: 0, lake: 0 };
    this.ear = { x: 0, y: 0, z: 0, yaw: 0 };
    /** what kind of place (x, z) is: soundscape.js */
    this.placeAt = null;
    this.place = { wood: 0.3, city: 0, high: 0, flowers: 0, wings: 0, life: 1 };

    const first = () => this.unlock();
    window.addEventListener('pointerdown', first, { capture: true });
    window.addEventListener('keydown', first, { capture: true });
    // every button of the page, also those that are made later
    window.addEventListener('click', (e) => {
      const b = e.target.closest?.('button, a[href]');
      const name = b && !b.disabled && pressed(b);
      if (name) this.play(name);
    }, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume();
    });
  }

  /** the switch of the top left card (hud.js) */
  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('park-sound', this.muted ? 'off' : 'on');
    if (this.muted) {
      if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    } else {
      this.unlock();
      this.master.gain.setTargetAtTime(VOLUME * SOUND.volume, this.ctx.currentTime, 0.1);
      this.play('toggle');
    }
  }

  /** start (or wake) the audio after a user gesture */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  /** is there anything to be heard just now? (what is played while it wakes up is heard a moment later) */
  get live() {
    return Boolean(this.ctx) && !this.muted && (this.offline || !document.hidden);
  }

  /** ctx: an OfflineAudioContext to measure the sounds without loudspeakers (tests) */
  build(ctx = new AudioContext()) {
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: this.offline ? VOLUME * SOUND.volume : 0 });
    if (!this.offline) this.master.gain.setTargetAtTime(VOLUME * SOUND.volume, ctx.currentTime, 0.004); // at once: the very first press is to be heard
    // it only catches the loudest moments, so that nothing ever rasps
    const comp = new DynamicsCompressorNode(ctx, { threshold: -11, knee: 10, ratio: 5, attack: 0.003, release: 0.2 });
    this.master.connect(comp).connect(ctx.destination);

    const n = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); // (music.js: the scratches of the old record)
    const w = this.white.getChannelData(0);
    for (let i = 0; i < n; i++) w[i] = Math.random() * 2 - 1;

    // the open air: a short soft echo, darker as it dies away
    const len = ctx.sampleRate * 1.9;
    const echo = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = echo.getChannelData(c);
      let q = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        q += (Math.random() * 2 - 1 - q) * (0.42 - 0.34 * t);
        d[i] = q * (1 - t) ** 3.2 * Math.min(1, i / 700);
      }
    }
    this.room = new ConvolverNode(ctx, { buffer: echo });
    this.room.connect(new GainNode(ctx, { gain: 0.6 })).connect(this.master);

    // three groups, each with its own loudness (settings.js), each with a dry and a wet way
    const group = (gain) => {
      const g = { gain, dry: new GainNode(ctx, { gain }), wet: new GainNode(ctx, { gain }) };
      g.dry.connect(this.master);
      g.wet.connect(this.room);
      return g;
    };
    this.groups = { touch: group(SOUND.buttons), tool: group(SOUND.missions), air: group(SOUND.island * 0.72) }; // the island never covers a button
    this.air = this.groups.air.dry;
    this.start();
  }

  // ---------------------------------------------------------------- the tapes
  /** a worker builds the sounds, one take of each; more takes of one follow when it is played */
  start() {
    if (this.offline) return;
    const names = [...FIRST, ...Object.keys(SOUNDS).filter((n) => !FIRST.includes(n))];
    for (const n of names) this.tape(n).asked = 1;
    try {
      this.worker = new Worker(new URL('./foley.worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data: { name, d } }) => this.tape(name).takes.push(this.buffer(d));
      this.worker.onerror = () => this.alone(names);
      this.worker.postMessage(names);
    } catch {
      this.alone(names);
    }
  }

  /** no worker to be had: one after the other, in the pauses of the page */
  alone(names) {
    this.worker = null;
    const next = () => {
      const n = names.find((q) => !this.tape(q).takes.length);
      if (!n) return;
      this.tape(n).takes.push(this.buffer(bake(n)));
      setTimeout(next, 80);
    };
    next();
  }

  tape(name) {
    return (this.tapes[name] ??= { takes: [], asked: 0, last: null });
  }

  buffer(d) {
    const b = this.ctx.createBuffer(1, d.length, SR);
    b.copyToChannel(d, 0);
    return b;
  }

  /** one of the takes, never the same twice in a row; null: it is still being made */
  take(name) {
    const s = SOUNDS[name];
    const t = this.tape(name);
    if (!t.takes.length) {
      if (s.secs > 2.5 && !this.offline) return null; // too long to wait for
      t.takes.push(this.buffer(bake(name)));
      t.asked = Math.max(1, t.asked);
    }
    if (t.asked < (s.n ?? 1)) {
      t.asked++;
      if (this.worker) this.worker.postMessage([name]);
      else if (this.offline) t.takes.push(this.buffer(bake(name)));
    }
    const free = t.takes.length > 1 ? t.takes.filter((b) => b !== t.last) : t.takes;
    return (t.last = free[(Math.random() * free.length) | 0]);
  }

  // ---------------------------------------------------------------- playing them
  /** how loud and from where something at p { x, y?, z } is heard, `reach` units away it is gone */
  hear(p, reach = 40) {
    const dx = p.x - this.ear.x;
    const dz = p.z - this.ear.z;
    const d = Math.hypot(dx, dz, p.y === undefined ? 0 : p.y - this.ear.y);
    const near = Math.max(0, 1 - d / reach) ** 2;
    return { k: near, pan: this.pan([dx, dz], this.ear.yaw) * 0.75 * Math.min(1, d / 2.5), d };
  }

  /** a sound of something that happens (foley.js: SOUNDS). at: where in the park, else right here; reach: how far it is
   *  heard; loud: times its own loudness; rate: faster and higher; dull: not above so many Hz (far away); group: 'touch'
   *  (the page), 'tool' (the missions), 'air' (the island) */
  play(name, { at = null, reach = 40, loud = 1, rate = 1, pan = 0, delay = 0, dull = 0, wet = 0, group = PAGE.has(name) ? 'touch' : 'tool' } = {}) {
    const s = SOUNDS[name];
    if (!s || !this.live) return;
    const now = this.ctx.currentTime;
    if (now + delay - (this.last[name] ?? -9) < (s.gap ?? 0.02)) return;
    let k = s.loud * loud * rand(0.92, 1.06);
    if (at) {
      const h = this.hear(at, reach);
      k *= h.k;
      pan = h.pan;
      if (h.d > reach * 0.4) dull = Math.min(dull || 1e5, 9000 - 6500 * (h.d / reach));
    }
    if (k < 0.004) return;
    const buffer = this.take(name);
    if (!buffer) return;
    this.last[name] = now + delay;
    const src = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate * rand(0.98, 1.02) });
    this.wire(src, s, k, pan, dull, wet, group);
    src.start(now + delay);
  }

  /** source -> loudness -> (dull) -> side -> its group, and some of it into the open air */
  wire(src, s, k, pan, dull, wet, group) {
    const { ctx } = this;
    const gain = new GainNode(ctx, { gain: k });
    const side = new StereoPannerNode(ctx, { pan: clamp(pan, -0.9, 0.9) });
    let out = src.connect(gain);
    const top = Math.min(dull || 1e5, s.soft ?? 1e5);
    let filter = null;
    if (top < 12000) out = out.connect((filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: top, Q: 0.3 })));
    out.connect(side);
    const g = this.groups[group];
    side.connect(g.dry);
    const w = (s.wet ?? 0.08) + wet;
    if (w > 0.01) side.connect(new GainNode(ctx, { gain: w })).connect(g.wet);
    return { gain, side };
  }

  /** a sound that goes on while this is called every frame. id: when there are several of one kind (cars) */
  keep(name, { id = name, at = null, reach = 24, loud = 1, rate = 1, pan = 0, group = 'tool' } = {}) {
    if (!this.live) return;
    const s = SOUNDS[name];
    let k = s.loud * loud;
    if (at) {
      const h = this.hear(at, reach);
      k *= h.k;
      pan = h.pan;
    }
    let v = this.loops.get(id);
    if (!v) {
      if (k < 0.003) return;
      const buffer = this.take(name);
      if (!buffer) return;
      const src = new AudioBufferSourceNode(this.ctx, { buffer, loop: true, playbackRate: rate });
      v = { src, ...this.wire(src, s, 0, pan, 0, 0, group), k: 0, rate, pan };
      src.start(0, Math.random() * buffer.duration);
      this.loops.set(id, v);
    }
    v.seen = this.frame;
    const now = this.ctx.currentTime;
    if (Math.abs(k - v.k) > 0.02 * v.k + 0.0005) v.gain.gain.setTargetAtTime((v.k = k), now, k > v.k ? 0.09 : 0.16);
    if (Math.abs(rate - v.rate) > 0.004) v.src.playbackRate.setTargetAtTime((v.rate = rate), now, 0.12);
    if (Math.abs(pan - v.pan) > 0.01) v.side.pan.setTargetAtTime((v.pan = clamp(pan, -0.9, 0.9)), now, 0.15);
  }

  /** loops nobody asked for in the last moments fade and end */
  sweep() {
    const now = this.ctx.currentTime;
    for (const [id, v] of this.loops) {
      if (this.frame - v.seen > 2 && v.k) v.gain.gain.setTargetAtTime((v.k = 0), now, 0.14);
      if (v.k > 0.002) v.still = this.t;
      else if (this.t - (v.still ?? this.t) > 1.6) v.src.stop(), this.loops.delete(id);
      else v.still ??= this.t;
    }
  }

  /** (the name the rest of the park knows it by) */
  chime(kind) {
    this.play(kind);
  }

  /** somebody's voice: 'talk' when they begin, 'letter' as they go on. kind: which animal */
  voice(name, kind) {
    this.play(name, { rate: (VOICE[kind] ?? 1) * rand(0.93, 1.08) });
  }

  /** look round the character: how much sea, running water and lake is near, and on which side */
  scan(pos) {
    const wm = this.walk;
    let sea = 0;
    let all = 0;
    let sx = 0;
    let sz = 0;
    let run = 0;
    let rx = 0;
    let rz = 0;
    let still = 0;
    let lx = 0;
    let lz = 0;
    let shore = false;
    for (let dz = -SEA_R; dz <= SEA_R; dz++) {
      for (let dx = -SEA_R; dx <= SEA_R; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > SEA_R) continue;
        const c = wm.cell(pos.x + dx, pos.z + dz);
        const f = c < 0 ? 0 : wm.f[c];
        const k = 1 - d / SEA_R;
        all += k;
        if (c < 0 || this.seaCells[c]) {
          sea += k;
          sx += dx * k;
          sz += dz * k;
          if (d < 5) shore = true;
        } else if (f === 2 && d < STREAM_R) {
          const vx = this.water[c * 4 + 2] / 127.5 - 1;
          const vz = this.water[c * 4 + 3] / 127.5 - 1;
          const s = Math.min(1, Math.hypot(vx, vz)) * (1 - d / STREAM_R) ** 2;
          run += s;
          rx += dx * s;
          rz += dz * s;
          if (d < LAKE_R && Math.hypot(vx, vz) < 0.15) {
            const l = 1 - d / LAKE_R;
            still += l;
            lx += dx * l;
            lz += dz * l;
          }
        }
      }
    }
    this.mix.sea = Math.min(1, (sea / all) * 2.5);
    this.mix.seaDir = [sx, sz];
    this.mix.stream = Math.min(1, run / 4);
    this.mix.streamDir = [rx, rz];
    this.mix.lake = Math.min(1, still / 14);
    this.mix.lakeDir = [lx, lz];
    this.mix.shore = shore; // bare ground this near to the sea is sand
  }

  /** pan (-1 left .. 1 right) for a direction (dx, dz) seen from a camera heading yaw */
  pan([dx, dz], yaw) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) return 0;
    return Math.max(-0.85, Math.min(0.85, (dx * -Math.cos(yaw) + dz * Math.sin(yaw)) / l)); // right = (-cos, sin)
  }

  /** pos: the character; speed: units/s it moves; yaw: camera heading; air: the opening / ending view */
  update(dt, pos, speed, yaw, air) {
    if (!this.live) return;
    this.t += dt;
    this.frame++;
    Object.assign(this.ear, { x: pos.x, y: pos.y, z: pos.z, yaw });
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = SCAN_EVERY;
      this.scan(pos);
      if (this.placeAt) this.place = this.placeAt(pos.x, pos.z);
      const g = this.groups.air;
      for (const n of [g.dry, g.wet]) n.gain.setTargetAtTime(g.gain * (this.hushed ? 0.5 : 1), this.ctx.currentTime, 0.4);
    }
    const m = this.mix;
    const w = this.place;
    const day = 1 - clamp(this.night * 1.4);
    const bed = (name, loud, o = {}) => this.keep(name, { loud, group: 'air', ...o });

    // up in the air: the opening, the balloon, the top of the Ferris wheel
    const floor = this.walk.height(pos.x, pos.z);
    const up = air ? 1 : clamp((pos.y - (floor > -50 ? floor : 0) - 2) / 12);
    const down = 1 - 0.85 * up; // what comes from the ground

    // wind: a breeze, and a gust when the gust field passes; the leaves follow it, and the mountains have a voice of their own
    const gust = windGustAt(pos.x, pos.z);
    bed('wind', 0.34 + 0.5 * gust + 0.55 * up + 0.15 * w.high, { rate: 0.9 + 0.22 * gust + 0.12 * up, pan: 0.35 * Math.sin(this.t * 0.19) });
    bed('rustle', (0.12 + 0.95 * gust ** 1.3) * (0.18 + 0.9 * w.wood) * down, { rate: 0.92 + 0.16 * gust, pan: 0.4 * Math.sin(this.t * 0.31 + 2) });
    bed('hollow', w.high * (0.35 + 0.65 * gust) + 0.3 * up, { pan: -0.3 * Math.sin(this.t * 0.13) });

    // the sea: the open water far out, and one wave after the other on the beach
    const side = this.pan(m.seaDir || [0, 0], yaw);
    bed('far', Math.max(air ? 0.5 : 0, m.sea) * (1 - 0.6 * up), { pan: side * 0.6 });
    this.waveT -= dt;
    if (this.waveT <= 0) {
      this.waveT = rand(3.4, 5.6);
      if (m.sea > 0.03 && down > 0.4) this.play('wave', { loud: m.sea ** 0.9 * rand(0.65, 1) * down, rate: rand(0.9, 1.1), pan: clamp(side + rand(-0.3, 0.3), -0.85, 0.85), dull: 2200 + 9000 * m.sea, group: 'air' });
    }

    // running water, a lake, and single drops
    const run = this.pan(m.streamDir || [0, 0], yaw);
    bed('brook', m.stream * down, { pan: run * 0.8 });
    bed('lap', m.lake * down, { pan: this.pan(m.lakeDir || [0, 0], yaw) * 0.7 });
    this.dropT -= dt * Math.max(m.stream, m.lake * 0.5) * 6;
    if (this.dropT <= 0) {
      this.dropT = rand(0.5, 2);
      if (m.stream + m.lake > 0.06) this.play('plop', { loud: Math.max(m.stream, m.lake * 0.6) * rand(0.3, 1) * down, rate: rand(0.8, 1.3), pan: clamp(run + rand(-0.4, 0.4), -0.85, 0.85), group: 'air' });
    }

    // what lives here. A place that is still waiting for its mission is quiet; afterwards it is full of voices
    bed('cicadas', day * w.wood ** 1.5 * w.life * (0.5 + 0.5 * Math.sin(this.t * 0.17) ** 2) * down * (1 - 0.6 * m.sea));
    bed('crickets', clamp((this.night - 0.3) / 0.4) * (1 - 0.6 * w.city) * (1 - 0.6 * m.sea) * down * (0.55 + 0.45 * w.life));
    bed('bees', day * w.flowers * w.life * down, { pan: 0.5 * Math.sin(this.t * 0.4) });
    bed('city', w.city * (1 - 0.55 * this.night) * (1 - 0.5 * up));
    if (!air) this.voices(dt, w, m, day, down);

    // footsteps
    if (!air && speed > 0.3) {
      this.stride += speed * dt;
      const fast = speed > 4.5; // walking is 3.2 units/s, running 6.5
      if (this.stride > (fast ? 1.8 : 1.1)) {
        this.stride = 0;
        const c = this.walk.cell(pos.x, pos.z);
        const deck = c >= 0 && this.walk.f[c] === DECK;
        const green = c >= 0 && this.lawn?.[c * 4 + 3] > 127;
        this.step(deck ? 'deck' : green ? 'grass' : m.shore ? 'sand' : 'path', fast);
      }
    } else this.stride = 0.8; // the first step comes soon after starting off
    this.sweep();
  }

  /** birds by day, others by night, and butterflies that fly past */
  voices(dt, w, m, day, down) {
    this.birdT -= dt;
    if (this.birdT <= 0) {
      const busy = Math.max(m.sea * 0.6, m.stream * 0.4, w.city * 0.4);
      this.birdT = (rand(1.1, 3.6) + busy * 3) / (0.35 + 0.75 * w.life);
      if (day > 0.35 && down > 0.3) this.bird(w, m);
    }
    this.nightT -= dt;
    if (this.nightT <= 0) {
      this.nightT = rand(1.8, 5.5);
      if (this.night > 0.5 && down > 0.3) {
        const wet = Math.max(m.stream, m.lake);
        const name = weigh([['owl', 0.25 + w.wood], ['frogs', wet * 2.2], ['treefrog', wet * 1.3 + w.wood * 0.4], ['gecko', 0.25 + w.city * 1.4]]);
        const far = rand(0.15, 1);
        this.play(name, { loud: 1 - 0.65 * far, rate: rand(0.93, 1.07), pan: rand(-0.8, 0.8), dull: 7000 - 4200 * far, wet: 0.5 * far, group: 'air' });
      }
    }
    this.flitT -= dt;
    if (this.flitT <= 0) {
      this.flitT = rand(0.9, 3.4);
      if (Math.random() < w.wings * w.life * day) this.play('flit', { loud: rand(0.4, 1), rate: rand(0.85, 1.2), pan: rand(-0.85, 0.85), group: 'air' });
    }
  }

  /** a bird somewhere round about: its phrase once or twice, and now and then another answers */
  bird(w, m) {
    const name = weigh([
      ['bulbul', 1], ['whiteeye', 0.4 + w.wood], ['dove', 0.5], ['sparrow', 0.2 + 2 * w.city],
      ['barbet', 1.5 * w.wood], ['partridge', 0.8 * w.wood + 0.4 * w.high], ['eagle', 0.8 * w.high], ['gull', 2.6 * m.sea],
    ]);
    const far = Math.random(); // 0: in the next tree, 1: over the hill
    const side = rand(-0.85, 0.85);
    const call = (far, side, delay) => this.play(name, { loud: 1 - 0.75 * far, rate: rand(0.94, 1.07), pan: side, delay, dull: 7500 - 4700 * far, wet: 0.7 * far, group: 'air' });
    call(far, side, 0);
    const { secs } = SOUNDS[name];
    if (Math.random() < 0.4) call(far, side, secs + rand(0.2, 0.9));
    else if (Math.random() < 0.4) call(rand(0.5, 1), -side, secs * 0.8 + rand(0.2, 0.9)); // another answers
  }

  /** one foot after the other: the two never sound quite alike */
  step(ground, run) {
    this.foot *= -1;
    this.play(ground, { loud: (run ? 1.3 : 1) * rand(0.75, 1.05), rate: (TREAD[this.who] ?? 1) * (1 + 0.05 * this.foot) * (run ? 1.06 : 1), pan: 0.14 * this.foot });
  }

  /** a bicycle at v units per second: the tyres on the ground, and the ticking of the freewheel when nobody pedals */
  bicycle(dt, v, coasting) {
    if (v < 0.2) return;
    this.keep('tyres', { loud: 0.25 + 0.13 * v, rate: 0.75 + 0.07 * v });
    if (!coasting || v < 0.4) return;
    this.tick = (this.tick ?? 0) + dt * Math.min(22, v * 3.8);
    if (this.tick < 1) return;
    this.tick %= 1;
    this.play('spokes');
  }

  /** ring, ring: a small brass bell, not a shrill one */
  bell() {
    this.play('bell');
  }

  /** kind: 'up' (a rocket), 'boom', 'crackle'; far: units away (the sound comes later and softer); big: 0.3..1.5 */
  firework(kind, far, big = 1) {
    const loud = Math.max(0, 1 - far / 130) ** 1.5 * big;
    const o = { loud, delay: Math.min(0.5, far / 170), group: 'tool' };
    if (kind === 'up') return this.play('rocket', { ...o, rate: rand(0.85, 1.2) });
    this.play('boom', { ...o, rate: rand(0.9, 1.1) / big ** 0.35 });
    if (kind === 'crackle') this.play('crackle', { ...o, delay: o.delay + 0.4 });
  }
}

/** one of [[name, weight], …] by chance */
function weigh(list) {
  let r = Math.random() * list.reduce((s, q) => s + q[1], 0);
  for (const [name, k] of list) if ((r -= k) <= 0) return name;
  return list[0][0];
}

/** 1 where a walk map cell is open sea: off the island, or water joined to the map's edge (since layout v5
 * the sea is a water surface too). Running water stops the fill, so rivers keep their own sound */
function seaMask(wm, water) {
  const { nx, ny } = wm;
  const sea = new Uint8Array(nx * ny);
  const still = (c) => {
    const f = wm.f[c];
    if (f === 0) return true;
    if (f !== 2) return false;
    return Math.hypot(water[c * 4 + 2] / 127.5 - 1, water[c * 4 + 3] / 127.5 - 1) < 0.2;
  };
  const queue = new Int32Array(nx * ny);
  let head = 0;
  let tail = 0;
  const push = (c) => {
    if (!sea[c] && still(c)) {
      sea[c] = 1;
      queue[tail++] = c;
    }
  };
  for (let i = 0; i < nx; i++) push(i), push((ny - 1) * nx + i);
  for (let j = 0; j < ny; j++) push(j * nx), push(j * nx + nx - 1);
  while (head < tail) {
    const c = queue[head++];
    const i = c % nx;
    if (i > 0) push(c - 1);
    if (i < nx - 1) push(c + 1);
    if (c >= nx) push(c - nx);
    if (c < (ny - 1) * nx) push(c + nx);
  }
  return sea;
}
