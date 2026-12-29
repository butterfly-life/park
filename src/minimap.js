// Minimap: the whole Taiwan-shaped island in a corner, so visitors always see where they are on the
// island and which butterfly homes they have met. The picture is Blender's straight-down render of the
// island (02_專案資料/taiwan_scripts/export_minimap.py -> public/data/minimap.jpg, map.jpg + minimap.json).
// Dots: the 8 story stops (filled = seen, ring = not yet, pulsing = the "next stop"); the orange arrow is
// the character, pointing where the camera looks.
// Click it or press M for the big map (2026-12-27: a real one): the wheel, two fingers or ＋ － zoom in, dragging moves
// it, and a click on any place, on the map or in the list beside it, takes the visitor there (travel.js).

const BASE = import.meta.env.BASE_URL;
const SMALL_DOT = 4.5; // px (CSS) on the small map
const BIG_DOT = 9;
const MOST = 6; // the closest zoom
const TOUCH = 17; // px round a dot that still count as the dot
const FONT = '"Microsoft JhengHei", "PingFang TC", sans-serif';

export class Minimap {
  /** stories: the StoryGuide (its stops, seen set, nextStop); places: where one can go, [{ name, x, z, kind ('stop', 'zone',
   *  'team', 'bike'), color, zone, done() }]; go(place) takes the visitor there */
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
    this.el.querySelector('.close').addEventListener('click', (e) => (e.stopPropagation(), this.toggle()));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) this.toggle();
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
      b.style.setProperty('--zone', p.color);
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
      const n = this.stories.stops.findIndex((s) => s.zone === p.zone);
      const mark = p.kind === 'stop' ? (p.done?.() ? '✓' : String(n + 1)) : { zone: '●', team: '★', bike: '車', night: '燈' }[p.kind];
      this.rows[i].innerHTML = `<i>${mark}</i>${p.name}`;
      this.rows[i].classList.toggle('done', Boolean(p.done?.()));
    });
    const st = this.stories;
    this.legend.innerHTML = `<b>點一下，直接過去</b><span>已認識 ${st.seen.size} / ${st.stops.length} 個蝴蝶的家</span>`;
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
    g.strokeStyle = `rgba(225, 121, 69, ${1 - k})`;
    g.lineWidth = wide;
    g.beginPath();
    g.arc(x, y, r + 2 + k * r * 1.6, 0, Math.PI * 2);
    g.stroke();
  }

  drawStops(g) {
    const st = this.stories;
    const next = st.nextStop();
    for (const s of st.stops) {
      const [x, y] = this.toMap(s.x, s.z);
      const seen = st.seen.has(s.zone);
      if (s === next) this.pulse(g, x, y, SMALL_DOT, 2);
      dot(g, x, y, SMALL_DOT, seen ? s.color || '#e17945' : '#fffaf0', seen ? '#fffaf0' : s.color || '#e17945', 1.8);
    }
  }

  drawPlaces(g, w) {
    const st = this.stories;
    const next = st.nextStop();
    const grow = Math.min(1.35, 1 + (this.view.k - 1) * 0.12);
    // the quiet ones first, so a butterfly home is never covered
    for (const p of [...this.places].sort((a, b) => (a.kind === 'stop') - (b.kind === 'stop'))) {
      const on = p === this.hover;
      const [x, y] = this.toMap(p.x, p.z);
      if (x < -60 || y < -30 || x > w + 60) continue;
      const stop = p.kind === 'stop';
      if (p.kind === 'bike' && this.view.k < 1.5 && !on) continue;
      const r = (stop ? BIG_DOT : p.kind === 'zone' ? 7 : 8) * grow * (on ? 1.3 : 1);
      if (stop && next && p.zone === next.zone) this.pulse(g, x, y, r, 3);
      const seen = stop && st.seen.has(p.zone);
      dot(g, x, y, r, stop && !seen ? '#fffaf0' : p.color, stop && !seen ? p.color : '#fffaf0', 3);
      g.fillStyle = stop && !seen ? p.color : '#fff';
      g.font = `700 ${(p.kind === 'zone' ? 9 : 11) * grow}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const n = stop ? st.stops.findIndex((s) => s.zone === p.zone) + 1 : 0;
      g.fillText(stop ? (seen ? '✓' : String(n)) : { zone: '', team: '★', bike: '車', night: '燈' }[p.kind], x, y + 0.5);
      // west-coast stops (金獅湖, 黃蝶翠谷, 嘉大) write their names out over the sea, on the left,
      // so 金獅湖's name does not run over 紫蝶幽谷 next door
      g.font = `700 ${(stop || on ? 14 : 12) * (w < 300 ? 0.88 : 1)}px ${FONT}`;
      const west = p.x < this.bounds[0] + (this.bounds[2] - this.bounds[0]) * 0.33 || p.kind === 'team';
      side(g, on ? `${p.name} ▸` : p.name, x, y, r + 5, west, w, on ? '#c2501c' : stop ? '#3a2c24' : 'rgba(70, 55, 45, 0.85)');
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

/** a name beside its dot, gap px away: on the left when asked, or whenever the right side runs off the
 * map's edge (and back to the right if the left would too) */
function side(g, text, x, y, gap, left, w, color) {
  const tw = g.measureText(text).width;
  if (left && x - gap - tw < 2) {
    // no room on the left either (a narrow screen): centre it under the dot
    g.textAlign = 'center';
    label(g, text, Math.min(Math.max(x, tw / 2 + 2), w - tw / 2 - 2), y + gap + 6, color);
    g.textAlign = 'left';
    return;
  }
  if (!left && x + gap + tw > w - 2) left = true;
  g.textAlign = left ? 'right' : 'left';
  label(g, text, left ? x - gap : x + gap, y, color);
  g.textAlign = 'left';
}

/** text with a soft paper-coloured halo, so it reads over the forest */
function label(g, text, x, y, color) {
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(255, 250, 240, 0.9)';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}
