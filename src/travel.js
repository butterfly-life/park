import { butterflySVG } from './stories.js';

// Getting about by the map (2026-12-27): click a place on the big map and the picture is washed over with wet paper, a
// swarm of butterflies carries the page along with the place's name, and the visitor comes down there from the air.
// Everything is drawn on a canvas over the park; Travel.update() moves it on, so nothing depends on timers.

const COVER = 0.75; // seconds until the paper covers everything
const HOLD = 1.35; // …stays (the name can be read, the park gets ready behind it)
const CLEAR = 0.95; // …and dries away
const BLINK = 0.28; // the short one, for a step to the side
const PAPER = '#f6f0e1';
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.min(1, Math.max(0, t));

export class Travel {
  constructor({ controls }) {
    this.controls = controls;
    this.el = document.getElementById('travel');
    this.canvas = this.el.querySelector('canvas');
    this.g = this.canvas.getContext('2d');
    this.card = this.el.querySelector('.card');
    this.state = 'off'; // off, cover, hold, clear
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  get busy() {
    return this.state !== 'off';
  }

  /** place: { name, sub, color, wings, line }; move(): puts the visitor there while nothing can be seen */
  go(place, move) {
    if (this.busy) return;
    this.short = false;
    this.move = move;
    this.color = place.color ?? '#e17945';
    this.card.innerHTML = `<div class="pic">${butterflySVG(place.wings ?? 'tiger')}</div><div class="to">前往</div><h2></h2><p></p>`;
    this.card.querySelector('h2').textContent = place.name;
    this.card.querySelector('p').textContent = place.line ?? '';
    this.card.style.setProperty('--zone', this.color);
    this.begin();
  }

  /** a short wink of paper, no name */
  blink(move) {
    if (this.busy) return move();
    this.short = true;
    this.move = move;
    this.card.innerHTML = '';
    this.begin();
  }

  begin() {
    this.state = 'cover';
    this.t = 0;
    this.el.classList.add('on');
    document.body.classList.add('travelling');
    const w = (this.canvas.width = Math.round(window.innerWidth / 2)); // half size: soft anyway
    const h = (this.canvas.height = Math.round(window.innerHeight / 2));
    const r = Math.hypot(w, h);
    // drops of wet paper: each spreads from its place; together they cover the page
    const drops = (n) => Array.from({ length: n }, (_, i) => ({ x: ((i * 0.618034) % 1) * w, y: ((i + 0.5) / n) * h, r: r * rand(0.24, 0.34), wait: rand(0, 0.4), wob: rand(0, 6) }));
    this.drops = drops(22);
    this.holes = drops(22);
    this.tints = Array.from({ length: 7 }, () => ({ x: rand(0, w), y: rand(0, h), r: r * rand(0.08, 0.2), a: rand(0.05, 0.12) }));
    this.flock = this.short || this.calm ? [] : Array.from({ length: 34 }, (_, i) => ({ a: rand(0, 6.28), d: rand(0.1, 0.75) * r, y: rand(0.05, 0.95) * h, s: rand(7, 19), v: rand(0.7, 1.35), f: rand(9, 15), p: rand(0, 6), c: i % 3 ? this.color ?? '#e17945' : ['#5b3fa8', '#35b5b0', '#f0b93c'][i % 9 % 3] }));
  }

  update(dt) {
    if (this.state === 'off') return;
    this.t += dt;
    const long = this.short ? [BLINK, 0.08, BLINK] : [COVER, HOLD, CLEAR];
    if (this.state === 'cover' && this.t >= long[0]) {
      this.state = 'hold';
      this.t = 0;
      this.move?.();
      this.move = null;
      if (!this.short && !this.calm) this.controls.lift = 1;
    } else if (this.state === 'hold') {
      if (!this.short) this.controls.lift = this.calm ? 0 : 1; // wait up there until the paper dries
      if (this.t >= long[1]) (this.state = 'clear'), (this.t = 0);
    } else if (this.state === 'clear' && this.t >= long[2]) {
      this.state = 'off';
      this.el.classList.remove('on');
      document.body.classList.remove('travelling');
      return;
    }
    this.draw(this.state === 'cover' ? clamp(this.t / long[0]) : 1, this.state === 'clear' ? clamp(this.t / long[2]) : 0, dt);
    this.card.classList.toggle('on', !this.short && ((this.state === 'cover' && this.t > long[0] * 0.55) || this.state === 'hold'));
  }

  /** inn: how much paper has come (0..1); out: how much has dried away (0..1) */
  draw(inn, out, dt) {
    const { g, canvas: c } = this;
    const w = c.width;
    const h = c.height;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.fillStyle = PAPER;
    if (inn >= 1) g.fillRect(0, 0, w, h);
    else if (this.short || this.calm) {
      g.globalAlpha = ease(inn);
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    } else for (const d of this.drops) this.drop(d, ease(clamp((inn - d.wait * 0.5) / 0.8)));
    if (!this.short) {
      g.globalCompositeOperation = 'source-atop';
      for (const t of this.tints) {
        const q = g.createRadialGradient(t.x, t.y, t.r * 0.2, t.x, t.y, t.r);
        q.addColorStop(0, `${this.color}00`);
        q.addColorStop(0.75, this.color + hex(t.a));
        q.addColorStop(0.95, this.color + hex(t.a * 1.7)); // pigment gathers at the edge of a puddle
        q.addColorStop(1, `${this.color}00`);
        g.fillStyle = q;
        g.beginPath();
        g.arc(t.x, t.y, t.r, 0, 7);
        g.fill();
      }
      g.fillStyle = PAPER;
    }
    if (out > 0) {
      g.globalCompositeOperation = 'destination-out';
      if (this.short || this.calm) {
        g.globalAlpha = ease(out);
        g.fillRect(0, 0, w, h);
        g.globalAlpha = 1;
      } else for (const d of this.holes) this.drop(d, ease(clamp((out - d.wait * 0.5) / 0.8)));
    }
    g.globalCompositeOperation = 'source-over';
    for (const b of this.flock) {
      b.p += dt * b.f;
      b.a += dt * 0.9 * b.v;
      const x = ((b.d * Math.cos(b.a) * 0.4 + (this.total(inn, out) * 1.5 * b.v - 0.3 + 0.1 * Math.sin(b.a * 2)) * w + b.d) % (w * 1.3)) - w * 0.1;
      butterfly(g, x, b.y + Math.sin(b.a * 1.7) * 22, b.s, b.p, b.c, Math.min(1, inn * 2.5) * (1 - out));
    }
  }

  total(inn, out) {
    const all = COVER + HOLD + CLEAR;
    return (this.state === 'cover' ? inn * COVER : this.state === 'hold' ? COVER + this.t : COVER + HOLD + out * CLEAR) / all;
  }

  /** a wet drop with a wobbly edge */
  drop(d, k) {
    if (k <= 0) return;
    const { g } = this;
    g.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = d.r * k * (1 + 0.07 * Math.sin(a * 3 + d.wob) + 0.045 * Math.sin(a * 7 + d.wob * 2));
      g[i ? 'lineTo' : 'moveTo'](d.x + Math.cos(a) * r, d.y + Math.sin(a) * r);
    }
    g.fill();
  }
}

const hex = (a) => Math.round(clamp(a) * 255).toString(16).padStart(2, '0');

function butterfly(g, x, y, s, phase, color, alpha) {
  const open = 0.25 + 0.75 * Math.abs(Math.sin(phase));
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(0.35);
  for (const k of [-1, 1]) {
    g.save();
    g.scale(k * open, 1);
    g.fillStyle = '#4a3b32';
    g.beginPath();
    g.ellipse(s * 0.62, -s * 0.34, s * 0.66, s * 0.46, -0.6, 0, 7);
    g.ellipse(s * 0.46, s * 0.38, s * 0.46, s * 0.36, 0.7, 0, 7);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(s * 0.6, -s * 0.33, s * 0.48, s * 0.31, -0.6, 0, 7);
    g.ellipse(s * 0.44, s * 0.36, s * 0.31, s * 0.23, 0.7, 0, 7);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#4a3b32';
  g.beginPath();
  g.ellipse(0, 0, s * 0.09, s * 0.5, 0, 0, 7);
  g.fill();
  g.restore();
}
