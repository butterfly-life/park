// The workshop of the park's sounds (2026-12-30): every sound is built here from what it is made of, as a Foley artist does
// it: metal, wood, glass, water drops, earth, leaves, cloth, wings, voices of birds. Nothing is recorded and nothing comes
// from elsewhere, so there is nothing to license. This file only does arithmetic (no Web Audio), so it runs beside the page
// in a worker (foley.worker.js); sound.js plays the results.
//
//   SOUNDS[name] = { secs, loud, make(t) }    t is an empty tape, make() writes on it
//     n     how many different takes there are (a sound that comes often must not sound like a machine)
//     loop  it goes on for ever (its end runs into its beginning)
//     wet   how much of the open air's echo it gets; soft: not above so many Hz
//     gap   the least time between two of them, s
//   Every finished tape is brought to the same loudness, so `loud` alone says how loud a sound is in the park.
//
// To hear them one by one: npm run dev, then http://127.0.0.1:5173/sounds.html

export const SR = 32000;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => k * k * (3 - 2 * k);
/** a value that wanders between 0 and 1, about `rate` turns a second */
function wander(rate) {
  const v = Array.from({ length: 64 }, Math.random);
  const at = Math.random() * 64;
  return (t) => {
    const x = at + t * rate;
    const i = Math.floor(x);
    return mix(v[i & 63], v[(i + 1) & 63], smooth(x - i));
  };
}

// how loud, over the time t of `long` seconds
const hit = (attack = 0.002, fall = 5) => (t, long) => (t < attack ? t / attack : Math.exp((-fall * (t - attack)) / (long - attack)) * Math.min(1, (long - t) / (long * 0.1)));
const hill = (top = 0.3) => (t, long) => {
  const k = t / long;
  return k < top ? Math.sin(((k / top) * Math.PI) / 2) ** 2 : Math.cos((((k - top) / (1 - top)) * Math.PI) / 2) ** 2;
};
const flat = (edge = 0.01) => (t, long) => Math.min(1, t / edge, (long - t) / edge);

class Tape {
  constructor(secs, loop) {
    this.secs = secs;
    this.n = Math.round(secs * SR);
    this.loop = loop;
    this.d = new Float32Array(this.n);
  }

  /** fn(t, i) for `long` seconds from `at` on; on a loop what runs over the end goes on at the beginning */
  run(at, long, fn) {
    const { d, n, loop } = this;
    const from = Math.round(at * SR);
    const m = Math.round(long * SR);
    for (let i = 0; i < m; i++) {
      let j = from + i;
      if (loop) j = ((j % n) + n) % n;
      else if (j < 0) continue;
      else if (j >= n) break;
      d[j] += fn(i / SR, i);
    }
  }

  /** filtered noise. f: Hz, [from, to] or (share of the time) => Hz; amp: its loudness (the same for every filter);
   *  type: 'band', 'low', 'high'; am(t): a loudness of its own */
  noise(at, long, amp, f, { q = 0.7, type = 'band', env = hill(), am = null } = {}) {
    const hz = typeof f === 'function' ? f : Array.isArray(f) ? (k) => f[0] * (f[1] / f[0]) ** k : () => f;
    let a = 0;
    let b = 0;
    let g;
    let c1;
    let c2;
    let c3;
    let level;
    const k = 1 / q;
    this.run(at, long, (t, i) => {
      if (i % 32 === 0) {
        const h = Math.min(SR * 0.46, hz(t / long));
        g = Math.tan((Math.PI * h) / SR);
        c1 = 1 / (1 + g * (g + k));
        c2 = g * c1;
        c3 = g * c2;
        const wide = type === 'high' ? 1 - h / (SR / 2) : (1.57 * h) / (type === 'low' ? 1 : q) / (SR / 2);
        level = (amp * env(t, long) * (am ? am(t) : 1)) / Math.sqrt(Math.min(1, wide) / 3);
      }
      const x = Math.random() * 2 - 1;
      const v3 = x - b;
      const v1 = c1 * a + c2 * v3;
      const v2 = b + c2 * a + c3 * v3;
      a = 2 * v1 - a;
      b = 2 * v2 - b;
      return level * (type === 'band' ? k * v1 : type === 'low' ? v2 : x - k * v1 - v2);
    });
  }

  /** a tone. hz: as in noise; parts: [[times the pitch, how much], …]; vib: [turns a second, share of the pitch] */
  tone(at, long, amp, f, { parts = [[1, 1]], env = hit(), vib = null, am = null } = {}) {
    const hz = typeof f === 'function' ? f : Array.isArray(f) ? (k) => f[0] * (f[1] / f[0]) ** k : () => f;
    let p = 0;
    const go = parts.filter(([x]) => x * hz(0) < SR * 0.45);
    this.run(at, long, (t) => {
      p += (TAU * hz(t / long) * (vib ? 1 + vib[1] * Math.sin(TAU * vib[0] * t) : 1)) / SR;
      let v = 0;
      for (const [x, y] of go) v += y * Math.sin(p * x);
      return v * amp * env(t, long) * (am ? am(t) : 1);
    });
  }

  /** something struck: it rings in its own tones [[Hz, how much, seconds until it is gone], …] */
  ring(at, tones, amp = 1, { attack = 0.0006, stray = 0.02 } = {}) {
    const off = 1 + rand(-stray, stray);
    for (const [hz, a, gone] of tones) {
      const w = (TAU * hz * off * (1 + rand(-stray, stray) * 0.3)) / SR;
      if (hz > SR * 0.45) continue;
      const fall = Math.exp(-6.9 / (gone * SR));
      let e = 1;
      this.run(at, gone, (t, i) => ((e *= fall), amp * a * e * Math.min(1, t / attack) * Math.sin(w * i)));
    }
  }

  /** an air bubble in water: a small tone that rises as it comes up */
  bubble(at, hz, amp, long = 0.05, rise = 0.5) {
    let p = 0;
    this.run(at, long, (t) => {
      const k = t / long;
      p += (TAU * hz * (1 + rise * k * k)) / SR;
      return amp * Math.sin(p) * Math.min(1, t / 0.0015) * Math.exp(-4.6 * k) * (1 - k);
    });
  }

  /** many small things at uneven times: about `rate` a second (rate may be a function of the share of the time) */
  many(at, long, rate, fn) {
    const top = typeof rate === 'function' ? 0 : rate;
    let t = 0;
    for (;;) {
      const r = top || Math.max(0.5, rate(t / long));
      t += -Math.log(1 - Math.random()) / r;
      if (t >= long) return;
      fn(at + t, t / long);
    }
  }

  /** a tiny tick of noise */
  grain(at, amp, hz, long = 0.006, q = 1.2) {
    this.noise(at, long, amp, hz, { q, env: hit(0.0006, 4) });
  }

  // ---------------------------------------------------------------- materials
  /** cloth that is stroked or shaken: noise with the grain of the weave, and folds that beat `folds` times a second */
  cloth(at, long, amp, f, { folds = 0, top = 0.28 } = {}) {
    const slow = wander(folds || 1);
    const weave = wander(95);
    this.noise(at, long, amp, f, { q: 0.75, env: hill(top), am: (t) => (0.72 + 0.56 * weave(t)) * (folds ? 0.12 + 1.5 * slow(t) ** 1.6 : 1) });
  }

  /** a low soft knock. The higher parts are what one hears of it on the small loudspeakers of a laptop or a phone */
  thud(at, hz, amp, long = 0.12) {
    this.tone(at, long, amp * 0.72, [hz * 1.35, hz * 0.75], { env: hit(0.004, 4.5), parts: [[1, 1], [2, 0.55], [3, 0.36], [4.3, 0.2], [6.1, 0.08]] });
  }

  /** a wooden knock; size 1: a box, 0.4: a small stick */
  wood(at, amp, size = 1) {
    this.ring(at, [[310 / size, 0.8, 0.07], [640 / size, 0.5, 0.05], [1130 / size, 0.35, 0.035], [1890 / size, 0.18, 0.02]], amp, { stray: 0.05 });
    this.grain(at, amp * 0.3, 1800 / size, 0.005);
  }

  metal(at, amp, size = 1, long = 1) {
    this.ring(at, [[523 / size, 0.45, 0.3 * long], [1180 / size, 0.4, 0.22 * long], [1975 / size, 0.35, 0.16 * long], [2960 / size, 0.25, 0.1 * long], [4310 / size, 0.12, 0.06 * long]], amp, { stray: 0.03 });
    this.grain(at, amp * 0.35, 3600, 0.004);
  }

  glass(at, amp, hz = 2300, long = 0.4) {
    this.ring(at, [[hz, 0.6, long], [hz * 1.52, 0.3, long * 0.7], [hz * 2.41, 0.16, long * 0.4]], amp, { attack: 0.0012 });
  }

  /** a soft mallet on a wooden bar: the park's only "music" in the sounds, felt and wood instead of bells */
  mallet(at, hz, amp, long = 0.9) {
    this.ring(at, [[hz, 1, long], [hz * 2, 0.12, long * 0.6], [hz * 3.93, 0.2, long * 0.22], [hz * 9.1, 0.04, long * 0.06]], amp, { attack: 0.004, stray: 0.002 });
    this.noise(at, 0.03, amp * 0.16, 900, { env: hit(0.003, 4) });
  }

  /** leaves: thousands of tiny touches */
  leaves(at, long, amp, { rate = 260, env = hill(0.35), hz = [1900, 6200], breath = 0.3 } = {}) {
    this.many(at, long, rate, (t) => this.grain(t, amp * env(t - at, long) * rand(0.15, 1) ** 2 * 1.5, rand(...hz), rand(0.003, 0.012), 1.4));
    if (breath) this.noise(at, long, amp * breath, [hz[0] * 1.2, hz[0] * 1.7], { q: 0.6, env });
  }

  /** earth and gravel */
  earth(at, long, amp, rate = 160) {
    this.many(at, long, rate, (t, k) => this.grain(t, amp * rand(0.2, 1) ** 2 * (1 - k * 0.7), rand(350, 1900), rand(0.006, 0.02), 1));
    this.noise(at, long, amp * 0.5, [700, 380], { env: hit(0.01, 3) });
  }

  /** one beat of a butterfly's wings; size 1: as wide as a hand, 2: a giant */
  flap(at, amp, size = 1) {
    this.noise(at, 0.05 * size, amp, [980 / size, 520 / size], { q: 0.8, env: hill(0.3) });
    this.noise(at + 0.004, 0.02 * size, amp * 0.42, 3100 / Math.sqrt(size), { q: 1, env: hill(0.25) });
  }

  /** beats of wings: rate a second, growing fainter towards the end */
  wings(at, long, amp, rate = 13, size = 1, env = hill(0.15)) {
    let t = 0;
    while (t < long) {
      this.flap(at + t, amp * env(t, long) * rand(0.7, 1.1), size);
      t += rand(0.8, 1.2) / rate;
    }
  }

  /** wood, rope or a hinge under strain: it slips many times a second in small jerks; rate(share of the time) */
  creak(at, long, amp, rate, size = 1, env = hill(0.4)) {
    let t = 0;
    const tones = [[390 / size, 0.6, 0.03], [870 / size, 0.6, 0.022], [1540 / size, 0.35, 0.016], [2380 / size, 0.2, 0.01]];
    while (t < long) {
      this.ring(at + t, tones, amp * env(t, long) * rand(0.5, 1), { stray: 0.01 });
      t += rand(0.85, 1.15) / rate(t / long);
    }
  }

  /** water in a pipe, a can, a throat */
  gurgle(at, n, amp, hz = [220, 480]) {
    let t = at;
    for (let i = 0; i < n; i++) {
      this.bubble(t, rand(...hz), amp * rand(0.5, 1), rand(0.05, 0.11), rand(0.3, 0.9));
      t += rand(0.045, 0.12);
    }
  }

  /** the notes of a bird. f: [Hz, Hz, …] the tune of one note */
  note(at, f, long, amp, { breath = 0.05, over = 0.1, vib = null } = {}) {
    const tune = (k) => {
      const x = Math.min(0.9999, k) * (f.length - 1);
      const i = Math.floor(x);
      return f.length > 1 ? mix(f[i], f[i + 1], smooth(x - i)) : f[0];
    };
    this.tone(at, long, amp, tune, { parts: [[1, 1], [2, over], [3, over * 0.3]], env: hill(0.3), vib });
    if (breath) this.noise(at, long, amp * breath, tune, { q: 9, env: hill(0.3) });
  }

  // ---------------------------------------------------------------- at the end
  /** the same loudness for every tape: what is loudest in 50 ms is brought to one level, without clipping. Heard as a small
   *  loudspeaker gives it: what lies below some 250 Hz hardly counts */
  even() {
    const { d, n } = this;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += d[i];
    mean /= n;
    let peak = 1e-6;
    let most = 1e-9;
    const w = Math.round(SR * 0.05);
    let sum = 0;
    let low = 0;
    const heard = new Float32Array(n);
    const c = 1 - Math.exp((-TAU * 250) / SR);
    for (let i = 0; i < n; i++) {
      d[i] -= mean;
      low += c * (d[i] - low);
      heard[i] = d[i] - low;
      sum += heard[i] * heard[i];
      if (i >= w) sum -= heard[i - w] * heard[i - w];
      most = Math.max(most, sum);
    }
    let k = 0.2 / Math.sqrt(most / w);
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    // a short click may be louder at its peak than its body: its top is rounded off, not cut
    k = Math.min(k, 1.7 / peak);
    for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * k);
    if (!this.loop) {
      const e = Math.min(n, 400);
      for (let i = 0; i < e; i++) d[n - 1 - i] *= i / e;
    }
    return d;
  }
}

/** loops: noise that joins its own beginning without a seam: two runs that take turns */
function bed(t, amp, f, o = {}) {
  const S = t.secs;
  const half = (x, long) => Math.sqrt(Math.sin((Math.PI * x) / long) ** 2);
  t.noise(0, S, amp, f, { ...o, env: half });
  t.noise(S / 2, S, amp, f, { ...o, env: half });
}
/** a loudness for loops that comes back to where it began: a few slow waves */
function swell(secs, low = 0.4, waves = 3) {
  const w = Array.from({ length: waves }, (_, i) => [i + 1, Math.random() * TAU, 1 / (i + 1)]);
  const all = w.reduce((s, q) => s + q[2], 0);
  return (t) => low + (1 - low) * (0.5 + 0.5 * (w.reduce((s, [n, p, a]) => s + a * Math.sin((TAU * n * t) / secs + p), 0) / all));
}

const C = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5]; // the five notes the mallets play

export const SOUNDS = {
  // ================================================================ buttons and cards: cloth with a firm snap
  press: {
    secs: 0.3, n: 4, loud: 1.1,
    make(t) {
      t.noise(0, 0.02, 0.6, 2500, { env: hit(0.0008, 4) });
      t.tone(0.001, 0.09, 0.85, [590, 440], { parts: [[1, 1], [2, 0.3], [3.1, 0.12]], env: hit(0.0015, 5) });
      t.thud(0, 170, 0.5, 0.1);
      t.cloth(0.012, 0.19, 0.2, [2100, 900]);
    },
  },
  close: {
    secs: 0.32, n: 3, loud: 0.9,
    make(t) {
      t.noise(0, 0.018, 0.45, 1700, { env: hit(0.001, 4) });
      t.tone(0.001, 0.11, 0.8, [450, 270], { parts: [[1, 1], [2, 0.25]], env: hit(0.002, 5) });
      t.cloth(0.01, 0.24, 0.24, [1500, 560]);
    },
  },
  toggle: {
    secs: 0.3, n: 2, loud: 1,
    make(t) {
      for (const [at, hz, a] of [[0, 470, 0.8], [0.085, 700, 1]]) {
        t.noise(at, 0.014, 0.5 * a, 2700, { env: hit(0.0008, 4) });
        t.tone(at, 0.09, 0.8 * a, [hz, hz * 0.86], { parts: [[1, 1], [2, 0.25]], env: hit(0.0015, 5) });
      }
      t.cloth(0.09, 0.17, 0.12, [1200, 2100]);
    },
  },
  pick: { // another animal, a paper for the lantern
    secs: 0.5, n: 3, loud: 0.95,
    make(t) {
      t.bubble(0, 420, 0.9, 0.09, 0.9);
      t.noise(0, 0.014, 0.4, 2200, { env: hit(0.001, 4) });
      t.cloth(0.03, 0.4, 0.26, [900, 2300], { folds: 13 });
      t.mallet(0.05, pick([523.3, 587.3, 659.3]), 0.4, 0.4);
    },
  },
  card: { // a card is laid down
    secs: 0.5, n: 3, loud: 0.6,
    make(t) {
      t.cloth(0.04, 0.24, 0.32, [700, 1900]);
      t.cloth(0.2, 0.2, 0.3, [1500, 640], { top: 0.12 });
      t.thud(0.2, 150, 0.4, 0.12);
    },
  },
  page: { // the handbook
    secs: 0.62, n: 3, loud: 0.85,
    make(t) {
      t.noise(0, 0.36, 0.22, [1700, 4600], { env: hill(0.6), am: (() => { const w = wander(60); return (x) => 0.3 + 1.4 * w(x); })() });
      t.many(0.02, 0.36, 120, (at) => t.grain(at, rand(0.1, 0.5), rand(2200, 5600), 0.004));
      t.noise(0.36, 0.09, 0.42, [2600, 1200], { env: hit(0.002, 4) });
      t.thud(0.365, 190, 0.4, 0.09);
    },
  },
  map: { // the big map is unfolded
    secs: 0.95, n: 2, loud: 0.85,
    make(t) {
      for (const [at, a] of [[0, 0.7], [0.24, 0.9], [0.5, 1]]) {
        t.many(at, 0.2, 170, (x) => t.grain(x, a * rand(0.1, 0.6), rand(1700, 5200), rand(0.003, 0.009)));
        t.noise(at, 0.2, 0.18 * a, [1400, 3200], { env: hill(0.5) });
        t.noise(at + 0.17, 0.05, 0.45 * a, 1900, { env: hit(0.001, 4) });
      }
      t.thud(0.68, 160, 0.2, 0.12);
      t.cloth(0.66, 0.26, 0.2, [1500, 700]);
    },
  },
  zoom: { secs: 0.22, n: 2, loud: 0.7, make: (t) => (t.cloth(0, 0.18, 0.4, [900, 2300]), t.wood(0, 0.3, 0.6)) },
  tick: { secs: 0.09, n: 4, loud: 0.6, gap: 0.045, make: (t) => (t.wood(0, 0.8, 0.55), t.noise(0, 0.03, 0.25, 1500, { env: hit(0.001, 4) })) },
  talk: { // somebody begins to speak (sound.js: every kind of animal at its own pitch)
    secs: 0.42, n: 4, loud: 0.62,
    make(t) {
      for (const [at, a] of [[0, 1], [0.15, 0.8], [0.27, 0.6]]) {
        t.cloth(at, 0.14, 0.4 * a, [rand(560, 760), rand(1000, 1500)], { top: 0.35 });
        t.tone(at, 0.12, 0.3 * a, [rand(210, 250), rand(240, 300)], { parts: [[1, 1], [2, 0.5], [3, 0.35], [4, 0.12]], env: hill(0.35) });
      }
    },
  },
  letter: {
    secs: 0.085, n: 8, loud: 0.34, gap: 0.055,
    make(t) {
      t.cloth(0, 0.07, 0.4, [rand(650, 950), rand(900, 1500)], { top: 0.3 });
      t.tone(0, 0.065, 0.32, [rand(200, 260), rand(220, 300)], { parts: [[1, 1], [2, 0.5], [3, 0.3]], env: hill(0.3) });
    },
  },
  no: {
    secs: 0.48, n: 2, loud: 0.85,
    make(t) {
      for (const [at, hz] of [[0, 300], [0.17, 225]]) {
        t.tone(at, 0.17, 0.8, [hz, hz * 0.88], { parts: [[1, 1], [2, 0.35], [3, 0.12]], env: hit(0.004, 4) });
        t.cloth(at, 0.16, 0.24, [900, 460], { top: 0.12 });
      }
    },
  },
  right: { // the right answer
    secs: 1.5, loud: 0.95, wet: 0.35,
    make(t) {
      [[0, 5], [0.12, 7], [0.24, 8], [0.42, 10]].forEach(([at, i]) => t.mallet(at, C[i], 0.7, 1));
      t.cloth(0, 0.6, 0.14, [900, 2400], { folds: 11 });
    },
  },
  stamp: { // 蓋章
    secs: 0.75, loud: 1.1,
    make(t) {
      t.cloth(0, 0.16, 0.12, [700, 1300]);
      t.thud(0.16, 105, 1, 0.16);
      t.wood(0.16, 0.7, 1.3);
      t.noise(0.162, 0.05, 0.5, [1500, 700], { env: hit(0.001, 4) });
      t.noise(0.4, 0.12, 0.16, [900, 1900], { q: 2, env: hill(0.6) }); // the ink lets go
      t.wood(0.54, 0.22, 0.9);
    },
  },
  ending: { // the mission is done
    secs: 3.2, loud: 1, wet: 0.45,
    make(t) {
      [[0, 0], [0.13, 2], [0.26, 3], [0.39, 5], [0.58, 7], [0.58, 3], [0.86, 8], [1.14, 10], [1.14, 5]].forEach(([at, i]) => t.mallet(at, C[i], 0.62, 1.7));
      for (const i of [0, 3, 5]) t.tone(0.5, 2.6, 0.075, C[i], { parts: [[1, 1], [2, 0.3]], env: hill(0.25), vib: [4.4, 0.003] });
      t.cloth(0, 0.7, 0.13, [600, 1900]);
      t.wings(0.95, 1.7, 0.2, 14, 0.9, hill(0.2));
      t.wings(1.2, 1.7, 0.14, 11, 1.2, hill(0.3));
    },
  },
  heal: { // the colours come back
    secs: 4.2, loud: 0.72, wet: 0.5,
    make(t) {
      t.noise(0, 3.6, 0.12, [420, 2600], { q: 0.8, env: hill(0.55) });
      t.leaves(0.3, 3.2, 0.24, { rate: (k) => 40 + 260 * k, env: hill(0.6), breath: 0 });
      for (const i of [0, 2, 3, 5]) t.tone(0.1, 3.9, 0.07, C[i], { parts: [[1, 1], [2, 0.35], [3, 0.1]], env: hill(0.5), vib: [rand(3.6, 4.6), 0.004] });
      for (let i = 0; i < 15; i++) t.mallet(0.4 + i * 0.19 + rand(0, 0.08), C[clamp(Math.round(i * 0.55 + rand(0, 2.6)), 0, 10)], 0.1 + 0.18 * Math.sin((Math.PI * i) / 15), 1);
    },
  },

  // ================================================================ on the way to another place
  whoosh: { secs: 1.2, n: 2, loud: 0.8, make: (t) => (t.noise(0, 1.05, 0.4, [260, 1500], { env: hill(0.6) }), t.cloth(0.25, 0.8, 0.26, [900, 2400], { folds: 12 })) },
  open: { secs: 1.1, n: 2, loud: 0.75, make: (t) => (t.noise(0, 0.95, 0.4, [1700, 320], { env: hill(0.25) }), t.leaves(0.1, 0.8, 0.25, { rate: 160, breath: 0 })) },
  patter: { secs: 0.14, n: 6, loud: 0.62, gap: 0.09, make: (t) => (t.thud(0, rand(105, 130), 0.9, 0.09), t.noise(0.002, 0.06, 0.4, [900, 480], { env: hit(0.003, 4) }), t.leaves(0.01, 0.1, 0.16, { rate: 200, breath: 0 })) },

  // ================================================================ the tools of the missions
  shutter: { // a camera: the mirror flies up, the curtain runs, the mirror falls, the film winds on
    secs: 0.95, n: 2, loud: 1.15,
    make(t) {
      const box = [[620, 0.5, 0.045], [1240, 0.5, 0.032], [2350, 0.45, 0.022], [3900, 0.3, 0.014], [5600, 0.16, 0.009]];
      t.ring(0, box, 0.9);
      t.noise(0, 0.012, 0.75, 4200, { env: hit(0.0005, 4) });
      t.thud(0, 210, 0.35, 0.05);
      t.noise(0.022, 0.035, 0.24, [2600, 5200], { env: hill(0.5) });
      t.ring(0.085, box.map(([h, a, g]) => [h * 0.86, a, g * 1.2]), 0.75);
      t.noise(0.085, 0.014, 0.55, 3200, { env: hit(0.0005, 4) });
      t.thud(0.086, 180, 0.4, 0.05);
      // the little wheel
      t.tone(0.23, 0.5, 0.045, [150, 235], { parts: [[1, 1], [2, 0.8], [3, 0.6], [5, 0.4], [8, 0.25]], env: flat(0.04) });
      for (let i = 0; i < 17; i++) t.ring(0.23 + i * 0.029, [[1750, 0.5, 0.012], [3300, 0.5, 0.008]], 0.2);
      t.ring(0.76, [[900, 0.6, 0.03], [2100, 0.5, 0.02]], 0.35);
    },
  },
  focus: { // it is in the frame: the camera's two small beeps
    secs: 0.26, loud: 0.42, gap: 0.8,
    make(t) {
      for (const at of [0.03, 0.12]) t.tone(at, 0.055, 0.5, 1960, { parts: [[1, 1], [2, 0.1]], env: flat(0.006) });
      t.ring(0, [[1400, 0.4, 0.02], [2600, 0.3, 0.012]], 0.3);
    },
  },
  print: { // the photograph slides out
    secs: 0.85, loud: 0.8,
    make(t) {
      t.noise(0, 0.5, 0.26, [1500, 3000], { q: 1.1, env: hill(0.7), am: (x) => 0.75 + 0.25 * Math.sin(x * 210) });
      t.tone(0, 0.5, 0.025, [170, 200], { parts: [[1, 1], [2, 0.6], [3, 0.5]], env: flat(0.05) });
      t.noise(0.52, 0.1, 0.42, [2500, 1100], { env: hit(0.002, 4) });
      t.wood(0.53, 0.25, 0.8);
    },
  },
  can: { // the watering can is picked up: tin, and the water slops in it
    secs: 1, loud: 0.85,
    make(t) {
      t.metal(0, 0.55, 1.35, 0.8);
      t.metal(0.09, 0.28, 0.9, 0.5);
      for (const [at, a] of [[0.14, 1], [0.44, 0.75], [0.7, 0.5]]) {
        t.noise(at, 0.24, 0.24 * a, [420, 900], { q: 1.2, env: hill(0.4) });
        t.gurgle(at + 0.05, 3, 0.42 * a, [300, 620]);
      }
    },
  },
  pour: { // water from the rose of the can onto leaves
    secs: 4, loop: true, loud: 0.8,
    make(t) {
      bed(t, 0.13, 3900, { q: 0.6 });
      bed(t, 0.04, 1300, { q: 0.8 });
      t.many(0, 4, 230, (at) => t.grain(at, rand(0.05, 0.75) ** 1.6, rand(1500, 6400), rand(0.002, 0.008), 1.6)); // on the leaves
      t.many(0, 4, 42, (at) => t.bubble(at, rand(650, 2300), rand(0.08, 0.34), rand(0.015, 0.04), rand(0.2, 0.8))); // in the puddles
      t.many(0, 4, 4.5, (at) => t.bubble(at, rand(230, 360), 0.17, 0.09, 0.5)); // the can breathes
    },
  },
  soak: { // the earth has drunk enough, something shoots up
    secs: 0.95, n: 3, loud: 0.85, wet: 0.2,
    make(t) {
      [620, 520, 440, 370].forEach((hz, i) => t.bubble(i * 0.06, hz * rand(0.95, 1.05), 0.5, 0.07, 0.3));
      t.bubble(0.3, 460, 0.9, 0.08, 1.3);
      t.leaves(0.32, 0.34, 0.5, { rate: 210 });
      t.mallet(0.34, pick([659.3, 784, 880]), 0.36, 0.6);
    },
  },
  lens: { // the magnifying glass is taken in the hand
    secs: 0.6, loud: 0.75,
    make: (t) => (t.wood(0, 0.45, 0.8), t.cloth(0, 0.28, 0.2, [700, 1600]), t.glass(0.1, 0.4, 2050, 0.45)),
  },
  search: { // the glass passes over the leaves
    secs: 4, loop: true, loud: 0.42,
    make: (t) => (t.many(0, 4, 150, (at) => t.grain(at, rand(0.1, 0.8) ** 2, rand(1400, 5400), rand(0.004, 0.014), 1.3)), bed(t, 0.045, 2100, { am: swell(4, 0.3, 4) })),
  },
  glint: { // something shines in it
    secs: 0.7, n: 2, loud: 0.5, gap: 0.6, wet: 0.4,
    make: (t) => [2093, 2637, 3136].forEach((hz, i) => t.glass(i * 0.045, 0.4, hz, 0.6)),
  },
  found: { // the golden pupa
    secs: 2.4, loud: 0.95, wet: 0.45,
    make(t) {
      [0, 2, 3, 5, 7, 8, 10].forEach((i, k) => (t.mallet(k * 0.085, C[i], 0.5, 1.2), t.glass(k * 0.085 + 0.02, 0.1, C[i] * 4, 0.7)));
      t.tone(0.4, 1.9, 0.1, C[5], { parts: [[1, 1], [1.5, 0.6], [2, 0.3]], env: hill(0.25), vib: [5, 0.004] });
      t.leaves(0, 0.5, 0.2, { rate: 120, breath: 0 });
    },
  },
  pin: { // a pin is pulled out of the cork, the wings are free (sound.js: each a little higher)
    secs: 0.62, n: 4, loud: 0.95, gap: 0.05,
    make(t) {
      t.creak(0, 0.05, 0.4, () => 170, 0.7);
      t.bubble(0.05, 520, 0.6, 0.035, 1.2);
      t.ring(0.055, [[2850, 0.6, 0.16], [4470, 0.4, 0.11], [6900, 0.2, 0.06]], 0.55);
      t.wings(0.09, 0.5, 0.6, 17, 0.7, hill(0.12));
    },
  },
  wake: { // a sleeping butterfly shakes its wings and flies off
    secs: 1.3, n: 3, loud: 0.95, gap: 0.09, wet: 0.25,
    make(t) {
      t.cloth(0, 0.18, 0.3, [600, 1500]);
      t.wings(0.08, 1, 0.55, 15, 0.9, hill(0.15));
      t.mallet(0.03, 523.3, 0.6, 0.9);
      t.mallet(0.14, 784, 0.42, 0.9);
    },
  },
  wings: { // one's own wings in flight (sound.js: faster and louder with the speed)
    secs: 2.2, loop: true, loud: 0.55,
    make(t) {
      for (let i = 0; i < 20; i++) t.flap(i * 0.11 + rand(0, 0.008), 0.6 * rand(0.8, 1.05), 1.15);
      bed(t, 0.035, 700);
    },
  },
  flock: { // hundreds of them rise at once
    secs: 6, loud: 1, wet: 0.4,
    make(t) {
      for (let i = 0; i < 34; i++) t.wings(rand(0, 1) ** 1.4 * 3, rand(1.4, 2.8), rand(0.1, 0.3), rand(10, 18), rand(0.6, 1.4), hill(0.35));
      t.noise(0, 5.6, 0.12, (k) => 500 + 1500 * Math.sin(Math.PI * Math.min(1, k * 1.2)), { env: hill(0.4) });
      t.leaves(0.4, 4.4, 0.16, { rate: 150, breath: 0 });
      [0, 3, 5, 7, 8, 10].forEach((i, k) => t.mallet(0.5 + k * 0.42, C[i], 0.24, 1.8));
    },
  },
  creak: { secs: 0.6, n: 4, loud: 0.42, gap: 0.5, make: (t) => t.creak(0, 0.5, 0.6, (k) => 38 + 34 * Math.sin(Math.PI * k), 1.25) }, // the rope of the basket
  aim: { secs: 0.14, n: 2, loud: 0.55, gap: 0.12, make: (t) => (t.wood(0, 0.7, 0.45), t.mallet(0, 880, 0.3, 0.13)) }, // now it is right over the roof
  release: { // the rope runs through the pulley
    secs: 0.6, n: 2, loud: 0.8,
    make(t) {
      t.wood(0, 0.7, 0.8);
      for (let i = 0, at = 0.03; i < 15; i++) t.wood(at, 0.22, 0.5), (at += 0.042 - i * 0.0014);
      t.noise(0.03, 0.5, 0.26, [420, 1500], { env: hill(0.75) });
    },
  },
  land: { // a wicker basket full of earth and flowers
    secs: 1.3, n: 2, loud: 1.05,
    make(t) {
      t.thud(0, 92, 1, 0.2);
      t.many(0, 0.13, 130, (at, k) => t.wood(at, 0.32 * (1 - k), rand(0.35, 0.7)));
      t.earth(0.02, 0.45, 0.6, 170);
      t.leaves(0.1, 1, 0.5, { rate: 230, env: hill(0.2) });
      t.mallet(0.12, pick([523.3, 659.3, 784]), 0.3, 0.8);
    },
  },

  // ================================================================ what happens in the scenes
  hit: { // a car rushes by, and a small soft body
    secs: 0.95, n: 4, loud: 1, gap: 0.42,
    make(t) {
      t.noise(0, 0.55, 0.3, [900, 330], { env: hill(0.22) });
      t.thud(0.08, 128, 0.7, 0.13);
      t.noise(0.08, 0.05, 0.6, [1100, 420], { env: hit(0.001, 4) });
      t.wings(0.17, 0.6, 0.34, 21, 0.8, hill(0.08)); // it tumbles down
    },
  },
  truck: { // the road crew arrives
    secs: 3, loud: 0.75,
    make(t) {
      const rough = wander(30);
      t.tone(0, 2.7, 0.3, (k) => 74 - 34 * smooth(clamp(k * 1.5)), { parts: [[1, 1], [2, 0.7], [3, 0.5], [4, 0.35], [6, 0.2]], env: hill(0.3), am: (x) => 0.6 + 0.7 * rough(x) });
      t.noise(0, 2.6, 0.2, [700, 210], { env: hill(0.3) });
      t.noise(1.75, 0.5, 0.26, [3800, 2100], { env: hit(0.01, 3) }); // the brake lets its air go
      t.metal(2.25, 0.35, 1.9, 0.6);
    },
  },
  cone: { // plastic cones, one after another
    secs: 1.9, loud: 0.9,
    make(t) {
      for (let i = 0; i < 6; i++) {
        const at = i * 0.27 + rand(0, 0.03);
        t.ring(at, [[270 + i * 9, 0.8, 0.09], [560 + i * 16, 0.5, 0.06], [1090, 0.3, 0.035], [1720, 0.15, 0.02]], 0.75);
        t.noise(at + 0.004, 0.09, 0.22, [1500, 800], { env: hit(0.002, 3) });
      }
    },
  },
  net: { // poles are set up, the net runs along them
    secs: 3.2, loud: 0.95,
    make(t) {
      [0, 0.62, 1.24, 1.86].forEach((at, i) => (t.metal(at, 0.62, 1.15 - i * 0.07, 1.5), t.thud(at, 118, 0.3, 0.12)));
      t.cloth(0.3, 2.5, 0.34, [700, 2300], { folds: 9, top: 0.6 });
      for (let i = 0; i < 52; i++) t.ring(0.35 + i * 0.045, [[2100, 0.5, 0.02], [3400, 0.4, 0.014]], 0.13 * rand(0.5, 1));
      t.creak(2.4, 0.55, 0.3, (k) => 55 + 60 * k, 0.9);
      t.metal(2.95, 0.3, 0.8, 0.5);
    },
  },
  plant: { // a hole, the root ball, two pats of the hand
    secs: 1.25, n: 3, loud: 1,
    make(t) {
      t.earth(0, 0.3, 0.7, 210);
      t.thud(0.3, 95, 0.9, 0.16);
      t.leaves(0.32, 0.5, 0.42, { rate: 240 });
      for (const at of [0.68, 0.88]) t.thud(at, 120, 0.7, 0.1), t.earth(at, 0.09, 0.42, 160);
    },
  },
  vine: { // tendrils stretch, leaf after leaf opens
    secs: 2.7, n: 2, loud: 0.9, wet: 0.2,
    make(t) {
      t.creak(0, 2.1, 0.3, (k) => 26 + 46 * k, 0.8, hill(0.5));
      for (let i = 0; i < 15; i++) {
        const at = 0.12 + i * 0.145 + rand(0, 0.05);
        t.bubble(at, 380 + i * 34, 0.36, 0.05, 1.1);
        t.leaves(at, 0.16, 0.42, { rate: 190, breath: 0.2 });
      }
      t.leaves(1.1, 1.5, 0.3, { rate: 230 });
    },
  },
  sprout: { secs: 0.6, n: 4, loud: 0.8, make: (t) => (t.bubble(0, rand(380, 470), 0.8, 0.07, 1.2), t.leaves(0.03, 0.4, 0.6, { rate: 240, env: hill(0.2) }), t.thud(0, 150, 0.12, 0.08)) },
  dig: { // a spade, twice
    secs: 1.6, loud: 1,
    make(t) {
      for (const at of [0, 0.74]) {
        t.noise(at, 0.17, 0.42, [2800, 1300], { q: 1.6, env: hill(0.5) });
        t.metal(at + 0.13, 0.2, 1.25, 0.35);
        t.thud(at + 0.14, 105, 0.75, 0.13);
        t.earth(at + 0.32, 0.32, 0.8, 230);
      }
    },
  },
  grow: { // a tree grows up: the trunk groans, the crown spreads
    secs: 5.2, loud: 1, wet: 0.35,
    make(t) {
      t.creak(0, 3.9, 0.6, (k) => 15 + 34 * k * (0.7 + 0.5 * Math.sin(k * 17)), 2.5, hill(0.45));
      t.creak(0.7, 2.9, 0.26, (k) => 24 + 30 * Math.sin(k * 7) ** 2, 1.4, hill(0.6));
      t.noise(0, 4.4, 0.08, [85, 190], { type: 'low', env: hill(0.5) });
      t.leaves(0.8, 4.2, 0.62, { rate: (k) => 60 + 520 * k, env: hill(0.68) });
      t.leaves(4.1, 1, 0.55, { rate: 380, env: hill(0.2) });
      t.thud(0, 78, 0.8, 0.3);
    },
  },
  tree: { // one stage of the camphor wood, one tree of the street
    secs: 1.5, n: 4, loud: 0.95, gap: 0.12, wet: 0.25,
    make(t) {
      t.creak(0, 0.75, 0.5, (k) => 24 + 44 * k, rand(1.4, 2.2));
      t.thud(0, rand(82, 105), 0.7, 0.2);
      t.leaves(0.12, 1.25, 0.68, { rate: (k) => 420 - 240 * k, env: hill(0.3) });
    },
  },
  notch: { secs: 0.07, n: 4, loud: 0.72, gap: 0.035, make: (t) => (t.ring(0, [[820, 0.7, 0.03], [1690, 0.5, 0.02], [2700, 0.25, 0.012]], 0.8, { stray: 0.03 }), t.grain(0, 0.3, 3000, 0.004)) }, // the wheel of the years
  crates: { // boxes are pushed away
    secs: 1.9, loud: 0.8,
    make(t) {
      for (const [at, long] of [[0, 0.6], [0.85, 0.55]]) {
        t.noise(at, long, 0.36, [330, 560], { q: 1.3, env: hill(0.5), am: (() => { const w = wander(42); return (x) => 0.3 + 1.3 * w(x); })() });
        t.creak(at, long, 0.2, () => 48, 1.6);
        t.wood(at + long, 0.8, 1.5);
        t.thud(at + long, 100, 0.6, 0.14);
      }
    },
  },
  lid: { // the specimen case: the latch, the old hinge, the glass lid comes to rest
    secs: 2.5, loud: 1,
    make(t) {
      t.metal(0, 0.5, 0.75, 0.35);
      t.metal(0.09, 0.62, 0.95, 0.4);
      t.creak(0.26, 1.55, 0.62, (k) => 30 + 66 * Math.sin(Math.PI * k) ** 2 + 18 * Math.sin(k * 31), 0.92, hill(0.45));
      t.wood(1.92, 1, 1.45);
      t.thud(1.92, 98, 0.8, 0.18);
      for (const [at, a] of [[1.93, 0.35], [2.0, 0.22], [2.06, 0.12]]) t.glass(at, a, 1750, 0.24);
    },
  },
  dam: { // engines, concrete, hammers on steel
    secs: 3.8, loud: 1.05, wet: 0.3,
    make(t) {
      const rough = wander(21);
      t.noise(0, 3.6, 0.28, [80, 170], { type: 'low', env: hill(0.5), am: (x) => 0.55 + 0.9 * rough(x) });
      t.tone(0, 3.5, 0.18, [44, 52], { parts: [[1, 1], [2, 0.8], [3, 0.5], [4, 0.4]], env: hill(0.4), am: (x) => 0.6 + 0.7 * rough(x) });
      [0.12, 0.95, 1.8, 2.7].forEach((at) => (t.thud(at, 64, 1, 0.42), t.earth(at, 0.5, 0.75, 210)));
      [0.45, 0.68, 1.35, 1.52, 2.2, 2.42, 2.6].forEach((at) => t.metal(at, rand(0.24, 0.4), rand(1, 1.4), 1.2));
    },
  },
  flood: { // the water comes up
    secs: 5.4, loud: 1, wet: 0.3,
    make(t) {
      const roll = wander(2.4);
      t.noise(0, 5.2, 0.4, [190, 620], { type: 'low', env: hill(0.6), am: (x) => 0.55 + 0.8 * roll(x) });
      t.noise(0.4, 4.7, 0.17, [900, 2100], { env: hill(0.6), am: (x) => 0.4 + roll(x + 1) });
      t.many(0, 5, (k) => 14 + 80 * k, (at, k) => t.bubble(at, rand(170, 950), 0.34 * rand(0.3, 1) * (0.4 + k) * Math.min(1, (1 - k) * 6), rand(0.03, 0.1), rand(0.2, 0.9)));
    },
  },
  recede: { // …and runs away again
    secs: 4.2, loud: 0.85, wet: 0.3,
    make(t) {
      const roll = wander(3);
      t.noise(0, 3.8, 0.34, [800, 210], { type: 'low', env: hill(0.2), am: (x) => 0.55 + 0.8 * roll(x) });
      t.noise(0, 3.4, 0.14, [2200, 1000], { env: hill(0.2) });
      t.many(0, 3.6, (k) => 70 - 56 * k, (at) => t.bubble(at, rand(220, 800), rand(0.1, 0.3), rand(0.03, 0.08), 0.5));
      t.gurgle(3.05, 9, 0.62, [190, 420]);
    },
  },
  ribbons: { // the yellow ribbons go up in the wind, many feet gather
    secs: 2.6, loud: 0.9,
    make(t) {
      t.cloth(0, 2.5, 0.5, [700, 1500], { folds: 7, top: 0.3 });
      t.cloth(0.2, 2.2, 0.26, [1500, 2700], { folds: 12, top: 0.4 });
      t.many(0, 2.3, 9, (at) => (t.thud(at, rand(85, 125), rand(0.14, 0.4), 0.09), t.earth(at, 0.07, 0.16, 120)));
    },
  },
  egg: { // it knocks, the shell cracks, out comes the baby
    secs: 1.35, loud: 0.95,
    make(t) {
      for (const at of [0, 0.13, 0.4, 0.5]) t.ring(at, [[640, 0.7, 0.04], [1420, 0.45, 0.025], [2500, 0.2, 0.014]], 0.62), t.thud(at, 210, 0.25, 0.05);
      t.many(0.66, 0.34, 75, (at) => t.ring(at, [[rand(2100, 4600), 0.7, 0.008]], rand(0.2, 0.7)));
      t.bubble(1, 430, 0.95, 0.09, 1.2);
      t.leaves(1.03, 0.26, 0.26, { rate: 130, breath: 0 });
    },
  },
  knock: { secs: 0.36, n: 3, loud: 0.62, make: (t) => [0, 0.09, 0.19].forEach((at, i) => (t.ring(at, [[560, 0.8, 0.04], [1250, 0.35, 0.02]], 0.7 - i * 0.14), t.thud(at, 190, 0.3, 0.05))) },
  munch: { // crisp little bites out of a leaf
    secs: 0.95, n: 3, loud: 0.8,
    make(t) {
      for (let i = 0; i < 5; i++) {
        const at = i * 0.17 + rand(0, 0.02);
        t.many(at, 0.075, 340, (x) => t.grain(x, rand(0.2, 0.9), rand(1500, 4700), rand(0.003, 0.008), 1.5));
        t.noise(at, 0.07, 0.24, [900, 500], { env: hit(0.004, 3) });
      }
    },
  },
  silk: { // it spins its thread and hangs, the twig gives a little
    secs: 1.7, n: 3, loud: 0.65,
    make(t) {
      t.noise(0, 1.3, 0.2, [2300, 3900], { q: 3, env: hill(0.4), am: (x) => 0.6 + 0.4 * Math.sin(x * 46) });
      t.creak(0.35, 1, 0.42, (k) => 32 + 30 * Math.sin(Math.PI * k), 1);
      t.leaves(0.2, 1.2, 0.16, { rate: 110, breath: 0 });
    },
  },
  emerge: { // the pupa splits, the wings unfold, the first beats
    secs: 2.5, loud: 1, wet: 0.2,
    make(t) {
      t.many(0, 0.45, 95, (at) => t.grain(at, rand(0.2, 0.8), rand(1500, 3900), rand(0.004, 0.01), 2));
      t.cloth(0.35, 1.1, 0.42, [500, 2100], { folds: 6, top: 0.6 });
      for (const [at, a] of [[1.35, 0.9], [1.68, 1], [1.96, 0.85], [2.16, 0.6]]) t.flap(at, a, 3.4);
      t.mallet(1.35, 523.3, 0.3, 1);
      t.mallet(1.5, 784, 0.26, 1);
    },
  },
  beat: { secs: 0.24, n: 4, loud: 0.62, gap: 0.1, make: (t) => t.flap(0, 1, 3.6) }, // one beat of the giant wings
  flit: { secs: 0.7, n: 6, loud: 0.3, make: (t) => t.wings(0, 0.62, 0.6, rand(12, 17), rand(0.7, 1), hill(0.4)) }, // one flies past the ear

  // ================================================================ the things of the island
  splash: { // an animal jumps into the lake
    secs: 1.2, n: 4, loud: 0.95, gap: 0.12, wet: 0.2,
    make(t) {
      t.noise(0, 0.32, 0.6, [1500, 520], { env: hit(0.004, 4) });
      t.bubble(0.02, 210, 0.8, 0.16, 0.5);
      t.noise(0.05, 0.6, 0.2, [3300, 2100], { env: hit(0.02, 4) });
      t.many(0.12, 0.85, (k) => 75 - 60 * k, (at, k) => t.bubble(at, rand(500, 1900), rand(0.12, 0.45) * (1 - k * 0.6), rand(0.02, 0.05), 0.6));
    },
  },
  plop: { secs: 0.14, n: 8, loud: 0.45, make: (t) => t.bubble(0, rand(420, 980), 0.8, rand(0.05, 0.1), rand(0.4, 1.1)) },
  tock: { // the pendulum of the big clock, to and fro
    secs: 0.25, n: 2, loud: 0.75, wet: 0.2,
    make: (t) => (t.wood(0, 0.9, 1.25), t.metal(0.004, 0.13, 0.9, 0.3), t.thud(0, 130, 0.4, 0.09)),
  },
  gears: { secs: 0.16, n: 4, loud: 0.62, gap: 0.05, make: (t) => [0, 0.045].forEach((at) => t.ring(at, [[1150, 0.5, 0.04], [2240, 0.5, 0.03], [3500, 0.3, 0.02]], 0.6, { stray: 0.06 })) }, // its hands are turned
  gong: { // it strikes the hour; and the bell of 長春祠, lower
    secs: 4.6, loud: 0.8, wet: 0.5,
    make: (t) => (t.ring(0, [[196, 0.5, 4.2], [392, 0.7, 3.4], [470, 0.35, 2.6], [588, 0.4, 2.1], [790, 0.24, 1.4], [1180, 0.12, 0.7]], 0.8, { attack: 0.003, stray: 0.002 }), t.noise(0, 0.05, 0.24, 700, { env: hit(0.002, 4) })),
  },
  horn: { // the ferry says good-bye
    secs: 2.6, loud: 0.95, wet: 0.6,
    make: (t) => [138.6, 174.6, 207.7].forEach((hz) => t.tone(0, 2.3, 0.3, hz, { parts: [[1, 1], [2, 0.6], [3, 0.4], [4, 0.24], [5, 0.12]], env: (x, l) => Math.min(1, x / 0.12, (l - x) / 0.35) })),
  },
  whistle: { // the little train of 阿里山
    secs: 1.9, n: 2, loud: 0.85, wet: 0.6,
    make(t) {
      for (const [at, long] of [[0, 0.4], [0.55, 1.05]]) {
        for (const hz of [587, 740, 880]) t.tone(at, long, 0.24, (k) => hz * (0.97 + 0.03 * Math.min(1, k * 8)), { parts: [[1, 1], [2, 0.3], [3, 0.12]], env: (x, l) => Math.min(1, x / 0.05, (l - x) / 0.16) });
        t.noise(at, long, 0.12, 1900, { q: 0.8, env: flat(0.05) });
      }
    },
  },
  burner: { // the flame of the balloon
    secs: 2.6, n: 2, loud: 0.95,
    make(t) {
      const w = wander(24);
      t.noise(0, 2.4, 0.55, [260, 380], { type: 'low', env: (x, l) => Math.min(1, x / 0.08, (l - x) / 0.5), am: (x) => 0.65 + 0.6 * w(x) });
      t.noise(0, 2.3, 0.2, 2300, { env: (x, l) => Math.min(1, x / 0.05, (l - x) / 0.4) });
      t.metal(0, 0.16, 1, 0.3);
    },
  },
  bell: { // of the bicycle: a small brass bell, twice
    secs: 1.3, loud: 0.85, wet: 0.2, gap: 0.15,
    make: (t) => [[0, 1], [0.14, 0.75]].forEach(([at, a]) => (t.ring(at, [[1568, 0.7, 1], [2110, 0.35, 0.7], [3950, 0.16, 0.25]], 0.6 * a, { stray: 0.001 }), t.grain(at, 0.2, 3000, 0.004))),
  },
  spokes: { secs: 0.03, n: 6, loud: 0.3, gap: 0.03, make: (t) => t.ring(0, [[2300, 0.6, 0.012], [3900, 0.4, 0.008]], 0.7, { stray: 0.05 }) }, // it coasts
  stand: { secs: 0.45, n: 2, loud: 0.8, make: (t) => (t.metal(0, 0.55, 1.1, 0.4), t.metal(0.11, 0.35, 0.8, 0.35), t.thud(0.11, 130, 0.35, 0.08)) }, // on the saddle, into the dock
  board: { secs: 0.7, n: 2, loud: 0.85, make: (t) => [0, 0.27].forEach((at) => (t.wood(at, 0.8, 1.7), t.thud(at, 90, 0.7, 0.14))) }, // two steps onto the planks
  match: { // the lantern is lit and swells
    secs: 2.4, loud: 0.85,
    make(t) {
      t.noise(0, 0.14, 0.4, [3000, 4600], { env: hill(0.7) });
      t.noise(0.12, 0.5, 0.42, [2300, 700], { env: hit(0.01, 3.5) });
      t.noise(0.4, 1.9, 0.24, 210, { type: 'low', env: hill(0.4), am: (() => { const w = wander(13); return (x) => 0.4 + w(x); })() });
      t.cloth(0.9, 1.2, 0.26, [1100, 2300], { folds: 6 });
    },
  },
  rocket: { secs: 1.4, n: 4, loud: 0.55, wet: 0.5, make: (t) => (t.noise(0, 1.3, 0.3, [600, 2300], { q: 3.5, env: hill(0.4) }), t.noise(0, 0.25, 0.4, 420, { env: hit(0.004, 4) })) },
  boom: {
    secs: 2.2, n: 4, loud: 1.1, wet: 0.8,
    make(t) {
      t.noise(0, 1.7, 0.7, [420, 70], { type: 'low', env: hit(0.004, 6) });
      t.thud(0, 62, 1, 0.5);
      t.noise(0, 0.05, 0.42, 1500, { env: hit(0.001, 4) });
      t.noise(0.15, 1.7, 0.09, [900, 300], { env: hit(0.05, 4) });
    },
  },
  crackle: { secs: 2.4, n: 2, loud: 0.62, wet: 0.5, make: (t) => t.many(0, 2.2, (k) => 95 * (1 - k) + 6, (at, k) => t.grain(at, rand(0.2, 1) * (1 - 0.6 * k), rand(1900, 5600), rand(0.004, 0.012))) },

  // ================================================================ feet
  path: { secs: 0.2, n: 8, loud: 0.42, make: (t) => (t.thud(0, rand(92, 118), 0.6, 0.08), t.earth(0.004, 0.09, 0.55, 260), t.earth(0.075, 0.07, 0.24, 180)) },
  grass: { secs: 0.28, n: 8, loud: 0.4, make: (t) => (t.leaves(0, 0.22, 0.75, { rate: 420, env: hill(0.3), hz: [1500, 4800] }), t.thud(0, rand(80, 100), 0.32, 0.08)) },
  deck: { secs: 0.24, n: 8, loud: 0.5, make: (t) => (t.wood(0, 0.6, rand(1.5, 2)), t.thud(0, rand(120, 145), 0.6, 0.1), t.creak(0.05, 0.12, 0.05, () => 60, 1.6)) },
  sand: { secs: 0.26, n: 8, loud: 0.42, make: (t) => (t.noise(0, 0.19, 0.4, [1500, 2700], { q: 0.8, env: hill(0.35), am: (() => { const w = wander(130); return (x) => 0.3 + 1.4 * w(x); })() }), t.thud(0, 78, 0.22, 0.08)) },

  // ================================================================ beds: what is always there
  wind: {
    secs: 14, loop: true, loud: 0.5,
    make: (t) => (bed(t, 0.34, 330, { q: 0.5, am: swell(14, 0.35, 5) }), bed(t, 0.12, 760, { q: 0.9, am: swell(14, 0.1, 7) })),
  },
  hollow: { // the high mountains: the wind has a voice there
    secs: 13, loop: true, loud: 0.42, wet: 0.4,
    make(t) {
      const w = (base, far, n) => { const s = swell(13, 0, n); return (k) => base + far * s(k * 13); };
      bed(t, 0.26, w(300, 190, 3), { q: 7, am: swell(13, 0.15, 4) });
      bed(t, 0.16, w(520, 260, 4), { q: 9, am: swell(13, 0.05, 5) });
      bed(t, 0.2, 240, { q: 0.5, am: swell(13, 0.4, 3) });
    },
  },
  rustle: { // the leaves of the trees
    secs: 11, loop: true, loud: 0.42,
    make(t) {
      const s = swell(11, 0.12, 6);
      t.many(0, 11, 430, (at) => t.grain(at, rand(0.05, 0.7) ** 1.5 * s(at), rand(1700, 6000), rand(0.004, 0.016), 1.3));
      bed(t, 0.07, 2900, { q: 0.6, am: s });
      bed(t, 0.05, 1100, { q: 0.7, am: s });
    },
  },
  far: { secs: 13, loop: true, loud: 0.5, make: (t) => (bed(t, 0.4, 170, { type: 'low', am: swell(13, 0.45, 4) }), bed(t, 0.08, 620, { am: swell(13, 0.2, 5) })) }, // the open sea
  wave: { // one wave on the sand: it swells, falls over, fizzes and draws back over the pebbles
    secs: 8, n: 4, loud: 0.95,
    make(t) {
      const top = rand(2, 2.7);
      t.noise(0, top + 1.4, 0.5, (k) => 130 + 560 * smooth(clamp(k * 1.25)), { type: 'low', env: hill(0.68) });
      t.noise(top - 0.35, 2.3, 0.4, [1500, 620], { q: 0.45, env: hill(0.16) });
      t.noise(top - 0.1, 3.6, 0.12, [3700, 2500], { q: 0.6, env: hill(0.13) });
      t.many(top, 3.8, (k) => 240 * (1 - k) ** 1.4 + 8, (at, k) => t.grain(at, rand(0.05, 0.36) * (1 - k * 0.6), rand(2300, 6800), rand(0.002, 0.007), 1.6)); // foam
      t.noise(top + 1.7, 3.1, 0.14, [1250, 2200], { q: 0.9, env: hill(0.4) });
      t.many(top + 1.9, 2.4, 34, (at) => t.ring(at, [[rand(900, 2300), 0.7, 0.014]], rand(0.04, 0.2))); // pebbles
    },
  },
  brook: { // running water: no two bubbles alike
    secs: 9, loop: true, loud: 0.75,
    make(t) {
      t.many(0, 9, 62, (at) => t.bubble(at, 260 * 2 ** rand(0, 2.6), rand(0.06, 0.42) ** 1.2, rand(0.025, 0.1), rand(0.1, 0.9)));
      bed(t, 0.07, 780, { q: 0.7, am: swell(9, 0.5, 6) });
      bed(t, 0.045, 2500, { q: 0.6, am: swell(9, 0.4, 7) });
    },
  },
  falls: { // 龍吟瀑布
    secs: 9, loop: true, loud: 0.95, wet: 0.2,
    make(t) {
      bed(t, 0.42, 420, { type: 'low', am: swell(9, 0.75, 7) });
      bed(t, 0.2, 1500, { q: 0.5, am: swell(9, 0.7, 6) });
      bed(t, 0.1, 4200, { q: 0.5 });
      t.many(0, 9, 55, (at) => t.bubble(at, rand(180, 900), rand(0.06, 0.26), rand(0.03, 0.08), 0.6));
    },
  },
  fountain: {
    secs: 7, loop: true, loud: 0.8,
    make(t) {
      bed(t, 0.09, 2700, { q: 0.55, am: swell(7, 0.7, 6) });
      bed(t, 0.07, 900, { q: 0.6 });
      t.many(0, 7, 120, (at) => t.bubble(at, rand(600, 2600), rand(0.04, 0.3), rand(0.012, 0.045), rand(0.2, 0.9)));
      t.many(0, 7, 150, (at) => t.grain(at, rand(0.03, 0.3), rand(2300, 6500), rand(0.002, 0.006)));
    },
  },
  lap: { // a lake against its bank
    secs: 11, loop: true, loud: 0.5,
    make(t) {
      for (let at = 0.4; at < 10.6; at += rand(1.1, 2)) {
        t.noise(at, 0.8, 0.14, [420, 760], { q: 1.1, env: hill(0.35) });
        t.gurgle(at + rand(0.1, 0.4), 2 + ((Math.random() * 4) | 0), rand(0.2, 0.46), [280, 700]);
      }
      bed(t, 0.03, 500);
    },
  },
  cicadas: { // in the trees by day
    secs: 9, loop: true, loud: 0.3, soft: 5200, wet: 0.3,
    make(t) {
      for (const [hz, beat, a] of [[4150, 96, 0.3], [4420, 121, 0.22], [3790, 78, 0.2]]) {
        const s = swell(9, 0.03, 4);
        bed(t, a, hz, { q: 14, am: (x) => s(x) ** 1.5 * (0.5 + 0.5 * Math.sin(TAU * beat * x)) });
      }
    },
  },
  crickets: { // each sits in its own place and has its own pace
    secs: 9.6, loop: true, loud: 0.34, soft: 5600, wet: 0.2,
    make(t) {
      for (const [hz, every, pulses, a] of [[4350, 0.6, 3, 0.4], [3900, 0.8, 4, 0.3], [4700, 0.48, 2, 0.2], [3350, 1.2, 9, 0.2]]) {
        for (let at = rand(0, every); at < 9.6; at += every) {
          const k = a * rand(0.75, 1);
          for (let i = 0; i < pulses; i++) t.tone((at + i * 0.034) % 9.6, 0.026, k, hz, { env: hill(0.4), parts: [[1, 1], [2, 0.05]] });
        }
      }
    },
  },
  bees: { // over the flowers
    secs: 6, loop: true, loud: 0.3,
    make(t) {
      for (const [hz, a] of [[186, 0.3], [231, 0.22]]) {
        const s = swell(6, 0, 4);
        const p = swell(6, 0, 3);
        t.tone(0, 6, a, (k) => hz * (0.94 + 0.12 * p(k * 6)), { parts: [[1, 1], [2, 0.7], [3, 0.5], [4, 0.34], [6, 0.2]], env: flat(0.03), am: (x) => s(x) ** 2 });
      }
    },
  },
  city: { // the streets: a hum, scooters, a far horn
    secs: 14, loop: true, loud: 0.6, wet: 0.25,
    make(t) {
      bed(t, 0.34, 130, { type: 'low', am: swell(14, 0.6, 5) });
      bed(t, 0.1, 640, { q: 0.6, am: swell(14, 0.4, 6) });
      for (const [at, hz, long] of [[1.2, 96, 3], [5.6, 122, 2.4], [9.4, 108, 3.2]]) {
        t.tone(at, long, 0.12, (k) => hz * (1.12 - 0.24 * smooth(k)), { parts: [[1, 1], [2, 0.8], [3, 0.5], [4, 0.4], [6, 0.22]], env: hill(0.5) });
        t.noise(at, long, 0.1, [900, 600], { env: hill(0.5) });
      }
      for (const [at, long] of [[4.2, 0.12], [4.4, 0.2], [12.3, 0.16]]) t.tone(at, long, 0.07, 440, { parts: [[1, 1], [1.26, 0.9], [2, 0.4], [3, 0.2]], env: flat(0.02) });
    },
  },
  car: { // tyres and an engine (sound.js: higher as it comes, lower as it goes)
    secs: 4, loop: true, loud: 0.85,
    make(t) {
      bed(t, 0.26, 760, { q: 0.55 });
      bed(t, 0.3, 170, { type: 'low' });
      t.tone(0, 4, 0.13, 78, { parts: [[1, 1], [2, 0.8], [3, 0.4], [4, 0.3], [6, 0.12]], env: () => 1 });
    },
  },
  train: { // wheels over the joints of the rails
    secs: 3.2, loop: true, loud: 0.85,
    make(t) {
      bed(t, 0.2, 210, { type: 'low' });
      bed(t, 0.06, 1300, { am: swell(3.2, 0.5, 5) });
      for (const at of [0, 1.6]) {
        for (const [x, a] of [[0, 1], [0.17, 0.85], [0.62, 0.7], [0.79, 0.6]]) t.metal(at + x, 0.3 * a, 2.1, 0.3), t.thud(at + x, 96, 0.62 * a, 0.1);
      }
    },
  },
  engine: { // a ship: slow strokes deep below, water along the hull
    secs: 5, loop: true, loud: 0.8,
    make(t) {
      for (let i = 0; i < 25; i++) t.thud(i * 0.2, 62, 0.5 * rand(0.85, 1.05), 0.17);
      bed(t, 0.14, 95, { type: 'low' });
      bed(t, 0.15, 900, { q: 0.5, am: swell(5, 0.4, 4) });
      t.many(0, 5, 20, (at) => t.bubble(at, rand(240, 700), rand(0.05, 0.2), 0.06, 0.5));
    },
  },
  putt: { // a small boat
    secs: 3, loop: true, loud: 0.7,
    make(t) {
      for (let i = 0; i < 18; i++) t.thud(i / 6, 88, 0.6 * rand(0.8, 1.05), 0.1), t.noise(i / 6, 0.07, 0.16, 520, { env: hit(0.004, 4) });
      bed(t, 0.07, 900, { am: swell(3, 0.4, 3) });
      t.many(0, 3, 15, (at) => t.bubble(at, rand(300, 800), rand(0.06, 0.2), 0.05, 0.5));
    },
  },
  flags: { secs: 7, loop: true, loud: 0.5, make: (t) => { const s = swell(7, 0.15, 5); const w = wander(7); bed(t, 0.3, 950, { am: (x) => s(x) * (0.1 + 1.5 * w(x) ** 1.5) }); } }, // sails and ribbons
  wheel: { // the Ferris wheel
    secs: 6, loop: true, loud: 0.55,
    make(t) {
      t.tone(0, 6, 0.12, 60, { parts: [[1, 1], [2, 0.6], [3, 0.3], [5, 0.1]], env: () => 1 });
      bed(t, 0.08, 300);
      t.creak(1, 0.8, 0.3, (k) => 24 + 18 * k, 1.5);
      t.creak(4.1, 0.6, 0.2, (k) => 34 - 12 * k, 1.2);
      for (let i = 0; i < 12; i++) t.metal(i * 0.5, 0.07, 1.4, 0.3);
    },
  },
  turbine: { secs: 6.2, loop: true, loud: 0.6, make: (t) => (bed(t, 0.09, 180, { type: 'low' }), [0, 1, 2].forEach((i) => t.noise(i * 2.0667, 1.5, 0.3, [300, 720], { q: 0.7, env: hill(0.5) }))) }, // three blades go by
  tyres: { secs: 3, loop: true, loud: 0.4, make: (t) => (bed(t, 0.2, 520, { q: 0.7 }), t.many(0, 3, 110, (at) => t.grain(at, rand(0.05, 0.4), rand(600, 2400), 0.006))) },

  // ================================================================ voices (after the calls of real ones; docs/08)
  bulbul: { // 白頭翁
    secs: 1.3, n: 4, loud: 0.62, wet: 0.5, soft: 6000,
    make(t) {
      const b = rand(0.94, 1.06);
      [[0, [1900, 2350], 0.1], [0.14, [2500, 2150], 0.12], [0.3, [2050, 2700, 2300], 0.17], [0.52, [2300, 1850], 0.16]].forEach(([at, f, l]) => t.note(at, f.map((h) => h * b), l, 0.6));
    },
  },
  whiteeye: { // 綠繡眼: a thin quick twitter
    secs: 1.2, n: 4, loud: 0.42, wet: 0.45, soft: 6500,
    make(t) {
      for (let i = 0, at = 0; i < 7; i++) t.note(at, [rand(3300, 3900), rand(4100, 4700), rand(3400, 3800)], 0.075, rand(0.35, 0.6), { over: 0.03 }), (at += rand(0.1, 0.17));
    },
  },
  barbet: { // 五色鳥: a wooden knocking from high up in the trees
    secs: 2.5, n: 3, loud: 0.62, wet: 0.6,
    make(t) {
      const hz = rand(860, 980);
      let at = 0;
      const n = 7 + ((Math.random() * 5) | 0);
      for (let i = 0; i < n; i++) t.note(at, [hz * 0.93, hz, hz * 0.9], 0.085, 0.6 * Math.min(1, 0.5 + i * 0.12), { over: 0.22 }), (at += i % 5 === 3 ? 0.29 : 0.17);
    },
  },
  dove: { // 斑鳩
    secs: 2, n: 3, loud: 0.62, wet: 0.45,
    make(t) {
      const hz = rand(510, 590);
      [[0, 0.24, 0.8], [0.36, 0.24, 0.9], [0.74, 0.62, 1]].forEach(([at, l, a]) => t.note(at, [hz * 0.9, hz * 1.05, hz * 0.94], l, 0.6 * a, { over: 0.16, breath: 0.12, vib: [21, 0.012] }));
    },
  },
  partridge: { // 台灣竹雞: 雞狗乖、雞狗乖
    secs: 3.2, n: 2, loud: 0.62, wet: 0.6,
    make(t) {
      for (let i = 0; i < 4; i++) {
        const at = i * 0.76;
        const a = 0.35 + 0.1 * i;
        t.note(at, [1450, 1900], 0.12, a, { over: 0.3 });
        t.note(at + 0.17, [1500, 1750], 0.12, a, { over: 0.3 });
        t.note(at + 0.35, [1650, 2300, 1950], 0.25, a * 1.15, { over: 0.3 });
      }
    },
  },
  eagle: { // 大冠鷲, circling over the hills
    secs: 2.9, n: 2, loud: 0.55, wet: 0.8,
    make(t) {
      t.note(0, [2050, 2150], 0.24, 0.5);
      t.note(0.42, [2100, 2250], 0.3, 0.6);
      t.note(0.95, [2150, 2620, 2500], 0.75, 0.7, { vib: [9, 0.008] });
      t.note(1.9, [2500, 2150], 0.62, 0.5, { vib: [9, 0.008] });
    },
  },
  sparrow: { // 麻雀, in the streets
    secs: 0.9, n: 5, loud: 0.42, wet: 0.35, soft: 6500,
    make(t) {
      for (let i = 0, at = 0; i < 4; i++) t.note(at, [rand(3600, 4200), rand(2700, 3100)], 0.06, rand(0.4, 0.65), { over: 0.2 }), (at += rand(0.13, 0.26));
    },
  },
  gull: { // over the beach
    secs: 2.1, n: 3, loud: 0.55, wet: 0.6,
    make(t) {
      const b = rand(0.92, 1.08);
      [[0, 0.46, 1], [0.6, 0.36, 0.8], [1.08, 0.3, 0.6], [1.5, 0.26, 0.45]].forEach(([at, l, a]) => t.note(at, [900 * b, 1560 * b, 1250 * b, 980 * b], l, 0.6 * a, { over: 0.5, breath: 0.16 }));
    },
  },
  owl: { // 領角鴞: one soft note, a long wait
    secs: 0.8, n: 2, loud: 0.55, wet: 0.7,
    make: (t) => t.note(0, [580, 640, 560], 0.36, 0.7, { over: 0.06, breath: 0.08 }),
  },
  frogs: { // 澤蛙 and others by the water
    secs: 2.2, n: 4, loud: 0.5, wet: 0.35,
    make(t) {
      const hz = rand(300, 460);
      const n = 6 + ((Math.random() * 8) | 0);
      for (let i = 0; i < n; i++) t.tone(i * 0.15, 0.1, 0.5 * Math.min(1, 0.4 + i * 0.12), [hz, hz * 1.12], { parts: [[1, 0.5], [2, 1], [3, 0.7], [4, 0.5], [5, 0.3]], env: hill(0.35), am: (x) => 0.5 + 0.5 * Math.sin(x * TAU * 62) });
    },
  },
  treefrog: { // 白頷樹蛙: like knocking on bamboo
    secs: 1.1, n: 3, loud: 0.5, wet: 0.4,
    make: (t) => { for (let i = 0; i < 6; i++) t.ring(i * 0.13, [[880, 0.8, 0.04], [1760, 0.4, 0.025], [2600, 0.15, 0.015]], 0.6 * (1 - i * 0.07)); },
  },
  gecko: { // 壁虎 on a wall
    secs: 1.3, n: 3, loud: 0.4, wet: 0.3,
    make: (t) => { for (let i = 0; i < 6; i++) t.noise(i * 0.17, 0.035, 0.6 * (1 - i * 0.06), 2300, { q: 2.4, env: hit(0.004, 4) }), t.tone(i * 0.17, 0.03, 0.25, [1500, 1100]); },
  },
};

/** the finished takes of a sound: one Float32Array, mono, at SR */
export function bake(name) {
  const s = SOUNDS[name];
  const t = new Tape(s.secs, s.loop);
  s.make(t);
  return t.even();
}
