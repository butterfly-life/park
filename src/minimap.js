// Minimap: the whole Taiwan-shaped island in a corner, so visitors always see where they are. The picture is Blender's
// straight-down render of the island (02_專案資料/taiwan_scripts/export_minimap.py -> public/data/minimap.jpg, map.jpg +
// minimap.json). The nine homes with a mission are dots: full when the stamp is there, a ring when not yet, one pulsing:
// the mission on the card. The orange arrow is the character, pointing where the camera looks.
// A click opens the big map: the wheel, two fingers or ＋ － zoom in, dragging moves it, and a click on any place, on the
// map or in the list beside it, takes the visitor there (travel.js). There the homes show their own butterflies.

import { butterfly, picture } from './pics.js';

const BASE = import.meta.env.BASE_URL;
const SMALL_DOT = 4.5; // px (CSS) on the small map
const BIG_DOT = 15;
const MOST = 6; // the closest zoom
const TOUCH = 17; // px round a dot that still count as the dot
const FONT = '"Cyrene", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const CLEAR = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif'; // the small English
const TEAL = '#3e9c8f';
const TITLE = '#1f4f42';
const MARKS = { night: '燈', bike: '車', team: '蝶', clock: '時', boat: '船', balloon: '球', wheel: '輪', sight: '景' };

export class Minimap {
  /** stories: the StoryGuide (its target: the mission on the card); places: where one can go, [{ name, x, z, kind ('stop':
   *  a home with a mission, else a key of MARKS), wings, zone, done() }]; go(place) takes the visitor there */
  constructor(stories, places, go) {
    this.stories = stories;
    this.places = places;
    this.go = go;
    this.el = document.getElementById('minimap');
    this.canvas = this.el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.legend = this.el.querySelector('.legend');
    this.big = false;
    this.ready = false;
    this.timer = 0;
    this.t = 0;
    this.pos = { x: 0, z: 0 };
    this.yaw = 0;
    this.view = { k: 1, x: 0, y: 0 }; // zoom, and the picture's corner in px
    this.want = { k: 1, x: 0, y: 0 };
    this.hover = null;

    fetch(`${BASE}data/minimap.json`)
      .then((r) => r.json())
      .then((meta) => {
        this.bounds = meta.bounds; // Blender x0 y0 x1 y1
        this.img = new Image();
        this.img.onload = () => {
          this.ready = true;
          this.el.classList.add('on');
          this.draw();
        };
        this.img.src = `${BASE}data/minimap.jpg`;
      })
      .catch(() => {}); // no picture: no minimap

    this.el.addEventListener('click', () => !this.big && this.toggle());
    this.pics = {};
    for (const p of places) if (p.kind === 'stop') this.pics[p.wings] ??= Object.assign(new Image(), { src: picture(p.wings) });
    this.el.querySelector('.close').addEventListener('click', (e) => (e.stopPropagation(), this.toggle()));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.big) this.toggle();
    });
    const by = (cls, fn) => this.el.querySelector(cls).addEventListener('click', (e) => (e.stopPropagation(), fn()));
    by('.in', () => this.zoom(1.7, ...this.aim()));
    by('.out', () => this.zoom(1 / 1.7));
    by('.all', () => (this.want = { k: 1, x: 0, y: 0 }));
    this.gestures();

    const list = this.el.querySelector('.places');
    this.rows = places.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = p.kind;
      b.hidden = p.kind === 'bike'; // four of them: on the map itself, closer up
      b.addEventListener('click', (e) => (e.stopPropagation(), this.jump(p)));
      b.addEventListener('pointerenter', () => (this.hover = p));
      b.addEventListener('pointerleave', () => (this.hover = null));
      list.appendChild(b);
      return b;
    });
  }

  toggle() {
    if (!this.ready || (!this.big && /\b(intro|playing|talking|travelling)\b/.test(document.body.className))) return;
    this.big = !this.big;
    this.el.classList.toggle('big', this.big);
    document.body.classList.toggle('mapping', this.big);
    this.view = { k: 1, x: 0, y: 0 };
    this.want = { ...this.view };
    this.hover = null;
    if (this.big) {
      this.onOpen?.();
      this.list();
      if (!this.sharp) {
        // the big picture is only fetched when somebody opens the map
        this.sharp = new Image();
        this.sharp.onload = () => (this.img = this.sharp);
        this.sharp.src = `${BASE}data/map.jpg`;
      }
    }
    this.draw();
  }

  /** the words of the list: what is where, and what is done there */
  list() {
    this.places.forEach((p, i) => {
      const name = `<span>${p.name}${p.en ? `<small>${p.en}</small>` : ''}</span>`;
      this.rows[i].innerHTML = p.kind === 'stop' ? `<i>${butterfly(p.wings)}</i>${name}${p.done?.() ? '<em>✓</em>' : ''}` : `<i class="dot">${MARKS[p.kind]}</i>${name}`;
      this.rows[i].classList.toggle('done', Boolean(p.done?.()));
    });
    this.legend.innerHTML = '<b>想去哪裡？</b><span>點一下，直接過去</span>';
  }

  jump(p) {
    if (this.big) this.toggle();
    this.go(p);
  }

  // ---------------------------------------------------------------- zoom and drag
  /** what the ＋ button zooms in on: the visitor while in the picture, else the middle */
  aim() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const [x, y] = this.toMap(this.pos.x, this.pos.z);
    return x > 0 && y > 0 && x < w && y < h ? [x, y] : [w / 2, h / 2];
  }

  zoom(f, cx = this.canvas.clientWidth / 2, cy = this.canvas.clientHeight / 2) {
    const v = this.want;
    const k = Math.min(MOST, Math.max(1, v.k * f));
    const q = k / v.k;
    this.want = this.inside({ k, x: cx - (cx - v.x) * q, y: cy - (cy - v.y) * q });
  }

  /** the picture always fills its frame */
  inside(v) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    v.x = Math.min(0, Math.max(w - w * v.k, v.x));
    v.y = Math.min(0, Math.max(h - h * v.k, v.y));
    return v;
  }

  gestures() {
    const c = this.canvas;
    const fingers = new Map();
    let moved = 0;
    let gap = 0;
    const local = (e) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    c.addEventListener('wheel', (e) => {
      if (!this.big) return;
      e.preventDefault();
      const p = local(e);
      this.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0032), p.x, p.y);
    }, { passive: false });
    c.addEventListener('pointerdown', (e) => {
      if (!this.big) return;
      try {
        c.setPointerCapture(e.pointerId);
      } catch { /* a made-up pointer (tests) */ }
      fingers.set(e.pointerId, local(e));
      if (fingers.size === 1) moved = 0;
      gap = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.big) return;
      const p = local(e);
      const old = fingers.get(e.pointerId);
      if (!old) {
        this.hover = this.under(p);
        c.style.cursor = this.hover ? 'pointer' : 'grab';
        return;
      }
      moved += Math.hypot(p.x - old.x, p.y - old.y);
      fingers.set(e.pointerId, p);
      if (fingers.size === 1) {
        if (moved < 5) return;
        this.want = this.inside({ k: this.want.k, x: this.want.x + p.x - old.x, y: this.want.y + p.y - old.y });
        Object.assign(this.view, { x: this.want.x, y: this.want.y });
        c.style.cursor = 'grabbing';
      } else {
        const [a, b] = [...fingers.values()];
        const g = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) this.zoom(g / gap, (a.x + b.x) / 2, (a.y + b.y) / 2);
        gap = g;
      }
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId) || !this.big) return;
      c.style.cursor = 'grab';
      if (e.type === 'pointercancel' || fingers.size || moved >= 5) return;
      const p = this.under(local(e));
      if (p) this.jump(p);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }

  /** the place under a point of the frame */
  under({ x, y }) {
    let best = null;
    let bd = TOUCH;
    for (const p of this.places) {
      if (p.kind === 'bike' && this.view.k < 1.5) continue; // not drawn yet
      const [px, py] = this.toMap(p.x, p.z);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) (bd = d), (best = p);
    }
    return best;
  }

  /** three.js (x, z) -> canvas px (CSS) */
  toMap(x, z) {
    const [x0, y0, x1, y1] = this.bounds;
    const { k, x: ox, y: oy } = this.view;
    return [((x - x0) / (x1 - x0)) * this.canvas.clientWidth * k + ox, ((y1 + z) / (y1 - y0)) * this.canvas.clientHeight * k + oy]; // Blender y = -z; north up
  }

  // ---------------------------------------------------------------- drawing
  /** pos: the character (three.js coords); yaw: the camera's heading (forward = sin, cos) */
  update(dt, pos, yaw) {
    if (!this.ready) return;
    this.t += dt;
    this.pos.x = pos.x;
    this.pos.z = pos.z;
    this.yaw = yaw;
    if (this.big) {
      const f = Math.min(1, dt * 12);
      for (const n of ['k', 'x', 'y']) this.view[n] += (this.want[n] - this.view[n]) * f;
    }
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.big ? 0 : 0.1; // the big map moves smoothly
    this.draw();
  }

  draw() {
    if (!this.ready) return;
    const c = this.canvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = this.ctx;
    const { k, x: ox, y: oy } = this.view;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(this.img, ox, oy, w * k, h * k);
    if (this.big) this.drawPlaces(g, w);
    else this.drawStops(g);

    // the character: an arrow pointing where the camera looks (three +z is south = down on the map)
    const [hx, hy] = this.toMap(this.pos.x, this.pos.z);
    const s = this.big ? 1.6 : 1;
    g.save();
    g.translate(hx, hy);
    g.rotate(Math.PI - this.yaw);
    g.beginPath();
    g.moveTo(0, -8 * s);
    g.lineTo(6 * s, 6 * s);
    g.lineTo(0, 3 * s);
    g.lineTo(-6 * s, 6 * s);
    g.closePath();
    g.fillStyle = '#e8622c';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
    g.restore();
  }

  pulse(g, x, y, r, wide) {
    const k = (this.t * 0.9) % 1;
    g.strokeStyle = `rgba(217, 119, 47, ${1 - k})`;
    g.lineWidth = wide;
    g.beginPath();
    g.arc(x, y, r + 2 + k * r * 1.6, 0, Math.PI * 2);
    g.stroke();
  }

  drawStops(g) {
    const next = this.stories.target;
    for (const p of this.places) {
      if (p.kind !== 'stop') continue;
      const [x, y] = this.toMap(p.x, p.z);
      if (next && !next.done && p.zone === next.zone) this.pulse(g, x, y, SMALL_DOT, 2);
      const done = p.done?.();
      dot(g, x, y, SMALL_DOT, done ? TEAL : '#fff', done ? '#fff' : TEAL, 1.8);
    }
  }

  drawPlaces(g, w) {
    const next = this.stories.target;
    const small = w < 300 ? 0.72 : 1;
    const grow = Math.min(1.35, 1 + (this.view.k - 1) * 0.12) * small;
    const names = [];
    // the quiet ones first, so a butterfly home is never covered
    for (const p of [...this.places].sort((a, b) => (a.kind === 'stop') - (b.kind === 'stop'))) {
      const on = p === this.hover;
      const [x, y] = this.toMap(p.x, p.z);
      if (x < -60 || y < -30 || x > w + 60) continue;
      const stop = p.kind === 'stop';
      if (p.kind === 'bike' && this.view.k < 1.5 && !on) continue;
      const r = (stop ? BIG_DOT : 8) * grow * (on ? 1.2 : 1);
      if (stop) {
        if (next && !next.done && p.zone === next.zone) this.pulse(g, x, y, r, 3);
        dot(g, x, y, r, '#fff', TEAL, 2.5);
        const pic = this.pics[p.wings];
        if (pic.complete && pic.naturalWidth) {
          const s = (r * 1.7) / Math.max(pic.naturalWidth, pic.naturalHeight);
          g.drawImage(pic, x - (pic.naturalWidth * s) / 2, y - (pic.naturalHeight * s) / 2, pic.naturalWidth * s, pic.naturalHeight * s);
        }
        if (p.done?.()) {
          dot(g, x + r * 0.75, y - r * 0.75, 6.5 * grow, TEAL, '#fff', 1.5);
          g.fillStyle = '#fff';
          g.font = `600 ${9 * grow}px ${FONT}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('✓', x + r * 0.75, y - r * 0.75 + 0.5);
        }
      } else {
        dot(g, x, y, r, TEAL, '#fff', 2);
        g.fillStyle = '#fff';
        g.font = `500 ${10 * grow}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(MARKS[p.kind], x, y + 0.5);
      }
      if (stop || on || this.view.k > 1.6) names.push([p, x, y, r, on, stop]);
    }
    // names of the homes; the other places say theirs under the pointer or closer up
    for (const [p, x, y, r, on, stop] of names) {
      // the west coast's names stand over the sea, on the left, so 金獅湖's does not run over 紫蝶幽谷 next door
      const west = p.x < this.bounds[0] + (this.bounds[2] - this.bounds[0]) * 0.33 || p.kind === 'team';
      side(g, p.name, p.en, (stop || on ? 14 : 12) * (small < 1 ? 0.88 : 1), x, y, r + 6, west, w, on ? '#0c8f7a' : TITLE);
    }
  }
}

function dot(g, x, y, r, fill, edge, wide) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = wide;
  g.strokeStyle = edge;
  g.stroke();
}

/** a name beside its dot, gap px away, the English small under it: on the left when asked, or whenever the right side runs
 * off the map's edge (and back to the right if the left would too) */
function side(g, zh, en, size, x, y, gap, left, w, color) {
  const big = `500 ${size}px ${FONT}`;
  const low = `400 ${(size * 0.74).toFixed(1)}px ${CLEAR}`;
  g.font = big;
  let tw = g.measureText(zh).width;
  g.font = low;
  if (en) tw = Math.max(tw, g.measureText(en).width);
  const say = (px, py) => {
    g.font = big;
    label(g, zh, px, en ? py - size * 0.42 : py, color);
    if (!en) return;
    g.font = low;
    label(g, en, px, py + size * 0.58, color, 0.85);
  };
  if (left && x - gap - tw < 2) {
    // no room on the left either (a narrow screen): centre it under the dot
    g.textAlign = 'center';
    say(Math.min(Math.max(x, tw / 2 + 2), w - tw / 2 - 2), y + gap + size * 0.85);
    g.textAlign = 'left';
    return;
  }
  if (!left && x + gap + tw > w - 2) left = true;
  g.textAlign = left ? 'right' : 'left';
  say(left ? x - gap : x + gap, y);
  g.textAlign = 'left';
}

/** text with a soft white halo, so it reads over the forest */
function label(g, text, x, y, color, clear = 1) {
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3.4;
  g.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  g.strokeText(text, x, y);
  g.globalAlpha = clear;
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.globalAlpha = 1;
}
