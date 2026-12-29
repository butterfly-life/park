import { windGustAt } from './wind.js';

// Ambient sound, all made on the spot with the Web Audio API (no sound files, so nothing to license):
//   wind     brown noise through a band-pass; louder and brighter when a gust passes the character
//   sea      low rumble that swells every few seconds; how loud depends on how much sea is near
//            (walk map cells off the island), panned toward it
//   stream   bright rushing noise near flowing water (creeks, the Liwu River, 龍吟瀑布), from the flow
//            speeds in water.bin, panned toward it
//   birds    short synthesised chirps now and then, fewer by the sea, none up in the air
//   steps    a soft swish on the ground, a hollow knock on bridges and boardwalks
//   night    crickets instead of birds, and frogs near water (this.night, src/daynight.js)
//   chimes   two bell notes when a story card opens, a rising arpeggio for the ending
// Browsers only start sound after a click or key press, so it starts on the first one (the opening's
// button counts). N or the 聲音 button in the corner turns it off and on; the choice is remembered.

const SCAN_EVERY = 0.4; // s between looks at the map round the character
const SEA_R = 16; // units: how far the sea is heard
const STREAM_R = 12; // units: how far running water is heard
const VOLUME = 0.9;
const LEVEL = { wind: 0.05, gust: 0.09, sea: 0.3, stream: 0.22, bird: 0.05, step: 0.06, chime: 0.12 };

export class Sound {
  /** walk: the WalkMap; water: water.bin (ArrayBuffer, on the walk map's grid) */
  constructor(walk, water) {
    this.walk = walk;
    this.water = new Uint8Array(water);
    this.seaCells = seaMask(walk, this.water);
    const url = new URLSearchParams(location.search).get('sound');
    this.muted = url === '0' || (url !== '1' && localStorage.getItem('park-sound') === 'off');
    this.ctx = null;
    this.t = 0;
    this.scanT = 0;
    this.birdT = 2;
    this.night = 0;
    this.cricketT = 1;
    this.frogT = 3;
    this.stride = 0;
    this.mix = { sea: 0, seaPan: 0, stream: 0, streamPan: 0 };

    this.button = document.getElementById('sound');
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyN') this.toggle();
    });
    const first = () => this.unlock();
    window.addEventListener('pointerdown', first, { capture: true });
    window.addEventListener('keydown', first, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume();
    });
    this.label();
  }

  label() {
    this.button.textContent = this.muted ? '聲音：關' : '聲音：開';
    this.button.classList.toggle('off', this.muted);
  }

  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('park-sound', this.muted ? 'off' : 'on');
    this.label();
    if (this.muted) {
      if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    } else {
      this.unlock();
      this.master.gain.setTargetAtTime(VOLUME, this.ctx.currentTime, 0.3);
    }
  }

  /** start (or wake) the audio after a user gesture */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  build() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 1.5); // fade in
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // 4 s of white noise, and brown noise (deeper: each sample leans on the last) for wind and sea
    const n = ctx.sampleRate * 4;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.5;
    }

    this.wind = this.layer(this.brown, 'bandpass', 500, 0.6);
    this.sea = this.layer(this.brown, 'lowpass', 600, 0.5);
    this.stream = this.layer(this.white, 'bandpass', 2200, 0.7);
    this.soft = ctx.createBiquadFilter(); // birds and chimes go through this, so nothing is shrill
    this.soft.type = 'lowpass';
    this.soft.frequency.value = 6500;
    this.soft.connect(this.master);
  }

  /** a looping noise bed: source -> filter -> gain -> pan -> master */
  layer(buffer, type, freq, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = Math.random() * 3; // the three beds must not start on the same noise
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    src.connect(filter).connect(gain).connect(pan).connect(this.master);
    src.start(0, src.loopStart);
    return { filter, gain, pan };
  }

  /** look round the character: how much sea and running water is near, and on which side */
  scan(pos) {
    const wm = this.walk;
    let sea = 0;
    let all = 0;
    let sx = 0;
    let sz = 0;
    let run = 0;
    let rx = 0;
    let rz = 0;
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
        } else if (f === 2 && d < STREAM_R) {
          const vx = this.water[c * 4 + 2] / 127.5 - 1;
          const vz = this.water[c * 4 + 3] / 127.5 - 1;
          const s = Math.min(1, Math.hypot(vx, vz)) * (1 - d / STREAM_R) ** 2;
          run += s;
          rx += dx * s;
          rz += dz * s;
        }
      }
    }
    this.mix.sea = Math.min(1, (sea / all) * 2.5);
    this.mix.seaDir = [sx, sz];
    this.mix.stream = Math.min(1, run / 4);
    this.mix.streamDir = [rx, rz];
  }

  /** pan (-1 left .. 1 right) for a direction (dx, dz) seen from a camera heading yaw */
  pan([dx, dz], yaw) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) return 0;
    return Math.max(-0.85, Math.min(0.85, (dx * -Math.cos(yaw) + dz * Math.sin(yaw)) / l)); // right = (-cos, sin)
  }

  /** pos: the character; speed: units/s it moves; yaw: camera heading; air: the opening / ending view */
  update(dt, pos, speed, yaw, air) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.t += dt;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = SCAN_EVERY;
      this.scan(pos);
    }
    const m = this.mix;
    const air_ = air ? 1 : 0;

    // wind: a breeze, and a gust when the gust field passes (stronger and airier up in the air)
    const gust = windGustAt(pos.x, pos.z);
    const wind = LEVEL.wind + LEVEL.gust * gust + air_ * 0.05;
    this.wind.gain.gain.setTargetAtTime(wind, now, 0.4);
    this.wind.filter.frequency.setTargetAtTime(380 + 520 * gust + air_ * 300, now, 0.5);

    // sea: swells every ~7 s
    const swell = 0.55 + 0.45 * Math.sin((this.t * Math.PI * 2) / 7) ** 2;
    const sea = air ? 0.12 : LEVEL.sea * m.sea * swell;
    this.sea.gain.gain.setTargetAtTime(sea, now, 0.3);
    this.sea.filter.frequency.setTargetAtTime(350 + 550 * swell, now, 0.3);
    this.sea.pan.pan.setTargetAtTime(air ? 0 : this.pan(m.seaDir || [0, 0], yaw), now, 0.3);

    // running water: a little flutter so it does not sound like a hiss
    const stream = air ? 0 : LEVEL.stream * m.stream * (0.85 + 0.15 * Math.sin(this.t * 9.3) * Math.sin(this.t * 3.1));
    this.stream.gain.gain.setTargetAtTime(stream, now, 0.15);
    this.stream.pan.pan.setTargetAtTime(this.pan(m.streamDir || [0, 0], yaw), now, 0.3);

    // birds: now and then, fewer by the sea and by loud water
    this.birdT -= dt;
    if (this.birdT <= 0) {
      const busy = Math.max(m.sea, m.stream * 0.7);
      this.birdT = 1.2 + Math.random() * 4 + busy * 6;
      if (!air && Math.random() > busy * 0.8 && Math.random() > this.night * 1.4) this.bird();
    }
    if (this.night > 0.5 && !air) {
      this.cricketT -= dt;
      if (this.cricketT <= 0) {
        this.cricketT = 0.7 + Math.random() * 1.9 + m.sea * 2.5;
        this.cricket();
      }
      this.frogT -= dt;
      if (this.frogT <= 0) {
        this.frogT = 1.6 + Math.random() * 5;
        if (Math.random() < m.stream * 1.6) this.frog();
      }
    }

    // footsteps
    if (!air && speed > 0.3) {
      this.stride += speed * dt;
      const run = speed > 4.5; // walking is 3.2 units/s, running 6.5
      const len = run ? 1.8 : 1.1; // about three steps a second walking
      if (this.stride > len) {
        this.stride = 0;
        const c = this.walk.cell(pos.x, pos.z);
        this.step(c >= 0 && this.walk.f[c] === 9, run);
      }
    } else this.stride = 0.8; // the first step comes soon after starting off
  }

  /** a bicycle at v units per second: the tyres on the ground, and the ticking of the freewheel when nobody pedals */
  bicycle(dt, v, coasting) {
    if (!this.ctx || (!v && !this.tyres)) return;
    const now = this.ctx.currentTime;
    if (!this.tyres) {
      const s = new AudioBufferSourceNode(this.ctx, { buffer: this.white, loop: true });
      const f = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 420, Q: 0.7 });
      const g = new GainNode(this.ctx, { gain: 0 });
      s.connect(f).connect(g).connect(this.master);
      s.start();
      this.tyres = { f, g };
      this.tick = 0;
    }
    this.tyres.g.gain.setTargetAtTime(v > 0.2 ? 0.006 + 0.0035 * v : 0, now, 0.12);
    this.tyres.f.frequency.setTargetAtTime(320 + 70 * v, now, 0.15);
    if (!coasting || v < 0.4) return;
    this.tick += dt * Math.min(26, v * 4.2);
    if (this.tick < 1) return;
    this.tick %= 1;
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.white });
    const f = new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 3800 });
    const g = new GainNode(this.ctx, { gain: 0 });
    this.env(g, now, 0.022, 0.002, 0.012);
    s.connect(f).connect(g).connect(this.master);
    s.start(now, Math.random() * 0.5, 0.04);
  }

  /** ring, ring */
  bell() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [at, k] of [[0, 1], [0.13, 0.8]]) {
      for (const [hz, v, len] of [[2093, 0.05, 0.6], [2794, 0.03, 0.45], [5260, 0.012, 0.2]]) {
        const o = new OscillatorNode(this.ctx, { frequency: hz });
        const g = new GainNode(this.ctx, { gain: 0 });
        this.env(g, now + at, v * k, 0.004, len);
        o.connect(g).connect(this.master);
        o.start(now + at);
        o.stop(now + at + len + 0.05);
      }
    }
  }

  /** an envelope on a gain node: quick rise, then fade to silence */
  env(g, t0, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  bird() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.soft);
    const peak = LEVEL.bird * (0.4 + Math.random() * 0.6); // near or far
    const kind = Math.floor(Math.random() * 3);
    const note = (t, f0, f1, len) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      this.env(g, t, peak, 0.015, len);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + len + 0.05);
      return o;
    };
    const base = 0.85 + Math.random() * 0.3; // each bird a little higher or lower
    if (kind === 0) {
      // falling whistle, two or three times
      const reps = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < reps; i++) note(t0 + i * 0.32, 3000 * base, 1900 * base, 0.22);
    } else if (kind === 1) {
      // trill: one note warbling fast
      const o = note(t0, 4200 * base, 3900 * base, 0.55);
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 22 + Math.random() * 8;
      depth.gain.value = 350;
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t0);
      lfo.stop(t0 + 0.6);
    } else {
      // "tee-too" call
      note(t0, 2700 * base, 2800 * base, 0.14);
      note(t0 + 0.2, 2200 * base, 2100 * base, 0.18);
    }
  }

  /** three or four short buzzes of one cricket in the grass */
  cricket() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const o = new OscillatorNode(ctx, { frequency: 3900 + Math.random() * 900 });
    const pulse = new OscillatorNode(ctx, { type: 'square', frequency: 38 + Math.random() * 10 });
    const am = new GainNode(ctx, { gain: 0.5 });
    const deep = new GainNode(ctx, { gain: 0.5 });
    const g = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx, { pan: Math.random() * 1.6 - 0.8 });
    pulse.connect(deep).connect(am.gain);
    o.connect(am).connect(g).connect(pan).connect(this.soft);
    const n = 2 + ((Math.random() * 3) | 0);
    const peak = 0.013 * (0.4 + Math.random() * 0.6);
    for (let i = 0; i < n; i++) this.env(g, t0 + i * 0.27, peak, 0.03, 0.15);
    for (const q of [o, pulse]) q.start(t0), q.stop(t0 + n * 0.27 + 0.1);
  }

  /** a frog by the water */
  frog() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.05;
    const base = 190 + Math.random() * 160;
    const pan = new StereoPannerNode(ctx, { pan: Math.random() * 1.4 - 0.7 });
    const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: base * 4, Q: 1.2 });
    f.connect(pan).connect(this.master);
    const n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: base });
      const g = new GainNode(ctx, { gain: 0 });
      const t = t0 + i * 0.24;
      o.frequency.setValueAtTime(base * 0.9, t);
      o.frequency.linearRampToValueAtTime(base * 1.25, t + 0.12);
      this.env(g, t, 0.028, 0.02, 0.13);
      o.connect(g).connect(f);
      o.start(t);
      o.stop(t + 0.2);
    }
  }

  /** kind: 'up' (a rocket's whistle), 'boom', 'crackle'; far: units away (the sound comes later and softer); big: 0.3..1.5 */
  firework(kind, far, big = 1) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + Math.min(0.5, far / 170);
    const k = Math.max(0, 1 - far / 130) ** 1.5 * big;
    if (k < 0.02) return;
    const noise = (buffer, type, hz, q, peak, attack, len, at = t0) => {
      const s = new AudioBufferSourceNode(ctx, { buffer });
      const f = new BiquadFilterNode(ctx, { type, frequency: hz, Q: q });
      const g = new GainNode(ctx, { gain: 0 });
      this.env(g, at, Math.max(0.0002, peak), attack, len);
      s.connect(f).connect(g).connect(this.master);
      s.start(at, Math.random() * 2);
      s.stop(at + attack + len + 0.05);
      return f;
    };
    if (kind === 'up') {
      const f = noise(this.white, 'bandpass', 900, 9, 0.1 * k, 0.15, 1.15);
      f.frequency.setValueAtTime(800, t0);
      f.frequency.exponentialRampToValueAtTime(2600, t0 + 1.2);
      return;
    }
    noise(this.brown, 'lowpass', 420, 0.4, 0.75 * k, 0.006, 0.9);
    const o = new OscillatorNode(ctx, { frequency: 95 });
    const g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(95, t0);
    o.frequency.exponentialRampToValueAtTime(38, t0 + 0.3);
    this.env(g, t0, Math.max(0.0002, 0.4 * k), 0.004, 0.4);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + 0.5);
    if (kind === 'crackle') for (let i = 0; i < 26; i++) noise(this.white, 'highpass', 3200, 0.5, 0.045 * k * (0.4 + Math.random()), 0.002, 0.03, t0 + 0.5 + Math.random() * 1.7);
  }

  step(deck, run) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const peak = LEVEL.step * (run ? 1.3 : 1) * (0.8 + Math.random() * 0.4);
    if (deck) {
      // hollow knock on planks
      f.type = 'lowpass';
      f.frequency.value = 700;
      this.env(g, t0, peak * 1.6, 0.004, 0.09);
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.setValueAtTime(170, t0);
      o.frequency.exponentialRampToValueAtTime(90, t0 + 0.08);
      this.env(og, t0, peak * 1.4, 0.003, 0.08);
      o.connect(og).connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.12);
    } else {
      // soft swish on earth and grass
      f.type = 'bandpass';
      f.frequency.value = 1100 + Math.random() * 500;
      f.Q.value = 0.8;
      this.env(g, t0, peak, 0.01, 0.08);
    }
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random() * 3);
    src.stop(t0 + 0.15);
  }

  /** 'card': a story card opened; 'ending': the ending */
  chime(kind) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const notes = kind === 'ending' ? [523.3, 659.3, 784, 1046.5] : [784, 987.8]; // C E G C' / G B
    const gap = kind === 'ending' ? 0.22 : 0.16;
    notes.forEach((f, i) => {
      const t = ctx.currentTime + 0.05 + i * gap;
      for (const [mult, amp] of [[1, 1], [2.01, 0.35], [3.98, 0.12]]) {
        // a soft bell: the note plus two quiet overtones, each fading away
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = f * mult;
        this.env(g, t, LEVEL.chime * amp, 0.01, 1.6 / mult);
        o.connect(g).connect(this.soft);
        o.start(t);
        o.stop(t + 1.7);
      }
    });
  }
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
