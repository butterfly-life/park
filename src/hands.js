import * as THREE from 'three';
import { pinTo } from './interact.js';
import { TOUCH } from './controls.js';
import { higher } from './sound.js';

// The tools of the hands-on scenes. Since 2026-12-30 only the five the user liked are left (the turning, dragging and
// pressing again and again are gone; they are in 04_備用回溯/1_改版前備份/2026-12-30_還原任務前). A script in plays.js uses one
// where it has a purpose the words above it explain:
//
//   sweep    pass over things: free the butterflies, water the plants      lens   search with a magnifying glass
//   shots    take a photograph                                             fly    steer a butterfly
//   trigger  the right moment: let the basket down
//
// Every one works with the mouse, with the keys and with a finger, and gives a promise that is kept when it is done. Whoever
// gets stuck is offered 「幫我完成」 after a while, so nobody is left standing in an exhibition (that is auto(), which the
// tests use as well).

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'go', Enter: 'go', NumpadEnter: 'go' };
const PATIENCE = 14; // seconds without getting on until help is offered
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const key = (...names) => names.map((k) => `<kbd>${k}</kbd>`).join('');
const _v = new THREE.Vector3();

export class Hands {
  constructor(play) {
    this.play = play;
    this.box = play.el.querySelector('.hand');
    this.chip = play.el.querySelector('.step');
    this.held = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, seen: false, panel: false };
    this.now = null;
    this.auto = false;
    this.marks = [];
    window.addEventListener('keydown', (e) => {
      const k = KEYS[e.code];
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (!this.now || (!k && !digit)) return;
      if (k === 'go' && document.activeElement?.tagName === 'BUTTON') return; // the button's own click
      e.preventDefault();
      if (e.repeat) return; // still down from the tool before: that does not count
      if (k) this.held.add(k);
      this.now.key?.(k ?? Number(digit));
    });
    window.addEventListener('keyup', (e) => this.held.delete(KEYS[e.code]));
    window.addEventListener('blur', () => (this.held.clear(), (this.mouse.down = false)));
    const at = (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.panel = !!e.target?.closest?.('#play');
      this.mouse.seen = true;
    };
    window.addEventListener('pointermove', (e) => (at(e), this.now?.move?.(e)));
    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      at(e);
      this.mouse.down = true;
      this.now?.down?.(e);
    });
    const up = (e) => {
      at(e);
      this.mouse.down = false;
      this.now?.up?.(e);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  /** the step's number and name at the top of the card */
  step(i, n, name) {
    this.chip.textContent = i ? `第 ${i} 步／${n}・${name}` : '';
    this.chip.style.display = i ? '' : 'none';
  }

  open(kind, html, tip, spec) {
    this.stop();
    return new Promise((done) => {
      this.box.className = `hand ${kind}`;
      this.box.innerHTML = `${html}<p class="tip">${tip}<button type="button" class="help" style="display:none">幫我完成</button></p>`;
      this.box.querySelector('.help').addEventListener('click', (e) => (e.currentTarget.blur(), (this.auto = true)));
      this.now = { ...spec, done };
      this.idle = 0;
      this.auto = !!this.always;
      this.now.ready?.();
    });
  }

  finish(value) {
    const { done } = this.now;
    this.stop();
    done(value);
  }

  stop() {
    this.now = null;
    this.held.clear();
    this.mouse.down = false;
    for (const m of this.marks) m.el.remove();
    this.marks = [];
    this.svg?.remove();
    this.svg = null;
    this.box.className = 'hand';
    this.box.innerHTML = '';
  }

  /** something got on: the offer of help goes away */
  did(sound = 'tick', how) {
    this.idle = 0;
    if (sound) this.play.sound?.play(sound, how);
  }

  mark(html, cls, p = null, tag = 'div') {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    el.className = cls;
    el.innerHTML = html;
    this.play.marks.appendChild(el);
    const m = { el, p, pinned: p !== null };
    this.marks.push(m);
    return m;
  }

  drop(m) {
    m.el.remove();
    this.marks.splice(this.marks.indexOf(m), 1);
  }

  /** a word that rises from a place and is gone */
  float(html, p) {
    this.play.marks.querySelector('.float')?.remove();
    const el = document.createElement('div');
    el.className = 'float';
    el.innerHTML = `<span>${html}</span>`;
    this.play.marks.appendChild(el);
    pinTo(el, p, this.play.camera);
    setTimeout(() => el.remove(), 900);
  }

  /** a place of the scene on the screen */
  screen(p) {
    const cam = this.play.camera;
    const z = _v.copy(p).applyMatrix4(cam.matrixWorldInverse).z;
    _v.copy(p).project(cam);
    return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v.y * 0.5) * innerHeight, on: z < -0.3 };
  }

  far(p) {
    const s = this.screen(p);
    return s.on ? Math.hypot(s.x - this.mouse.x, s.y - this.mouse.y) : Infinity;
  }

  /** is the pointer at work in the scene? (a mouse always is, a finger while it touches) */
  get pointing() {
    return this.mouse.seen && !this.mouse.panel && (!TOUCH || this.mouse.down);
  }

  /** where the pointer meets the level y */
  ground(y, out) {
    const ray = (this.ray ??= new THREE.Raycaster());
    ray.setFromCamera(new THREE.Vector2((this.mouse.x / innerWidth) * 2 - 1, 1 - (this.mouse.y / innerHeight) * 2), this.play.camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), out);
  }

  update(dt) {
    const n = this.now;
    if (!n) return;
    this.idle += dt;
    if (this.idle > (n.patience ?? PATIENCE) && !this.auto) this.box.querySelector('.help').style.display = '';
    if (this.auto) n.auto?.(dt);
    if (this.now === n) n.frame?.(dt);
    this.place();
  }

  place() {
    for (const m of this.marks) if (m.pinned) pinTo(m.el, m.p, this.play.camera);
  }




  // ---------------------------------------------------------------- along a line of the scene

  // ---------------------------------------------------------------- passing over things
  /** points: Vector3 each, or functions giving one. dwell: seconds over each (watering). fn(i, how far 0..1, how many done).
   *  sound: when one is done, each a little higher than the last; during: what is heard as long as one is at it */
  sweep({ points, fn, r = 46, dwell = 0, cursor = '', dot = '', tip, order = false, sound = 'tick', during = null }) {
    const got = points.map(() => 0);
    let n = 0;
    let wait = 0;
    const list = [];
    const place = (i) => (typeof points[i] === 'function' ? points[i]() : points[i]);
    const add = (i, d) => {
      if (got[i] >= 1) return;
      got[i] = dwell ? Math.min(1, got[i] + d / dwell) : 1;
      const full = got[i] >= 1;
      if (full) n++, this.did(sound, { rate: higher(((n - 1) % 10) - 2) }), list[i] && this.drop(list[i]);
      else this.did(null), list[i]?.el.style.setProperty('--k', got[i]);
      fn(i, got[i], n);
      if (n === points.length) this.finish();
    };
    let cur = null;
    const first = () => got.findIndex((g) => g < 1);
    return this.open('sweep', '', tip, {
      ready: () => {
        points.forEach((_, i) => (list[i] = this.mark(dot, 'dot', place(i))));
        if (cursor) cur = this.mark(cursor, 'cursor');
      },
      key: (k) => k === 'go' && !dwell && add(first(), 0),
      frame: (dt) => {
        let at = null;
        if (this.auto || (dwell && (this.held.has('go') || this.held.has('right')))) at = first();
        if (this.auto && !dwell) {
          if ((wait -= dt) > 0) at = null;
          else wait = 0.12;
        }
        if (at === null && this.pointing) {
          let bd = r;
          points.forEach((_, i) => {
            if (got[i] >= 1 || (order && i !== first())) return;
            const d = this.far(place(i));
            if (d < bd) (bd = d), (at = i);
          });
        }
        if (cur) {
          const s = at !== null ? this.screen(place(at)) : this.pointing ? { ...this.mouse, y: this.mouse.y } : null;
          cur.el.style.display = s ? '' : 'none';
          cur.el.classList.toggle('on', at !== null);
          if (s) cur.el.style.transform = `translate(${s.x}px, ${s.y - 34}px) translate(-20%, -100%)`;
        }
        if (at !== null && during) this.play.sound?.keep(during);
        if (at !== null) add(at, dt);
        if (this.now) list.forEach((m, i) => m && (m.p = got[i] < 1 ? place(i) : null));
      },
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- cards that are carried into the scene

  // ---------------------------------------------------------------- searching and taking pictures
  /** something round the pointer: moved by the mouse, a finger or the arrow keys */
  follower(el, w, h) {
    const at = { x: innerWidth / 2, y: innerHeight * 0.38 };
    return (dt) => {
      const v = 420 * dt;
      const { held } = this;
      const byKey = ['left', 'right', 'up', 'down'].some((k) => held.has(k));
      if (byKey) {
        at.x += (held.has('right') - held.has('left')) * v;
        at.y += (held.has('down') - held.has('up')) * v;
        this.byKey = true;
      } else if (this.pointing && (!this.byKey || this.mouse.x !== this.mx || this.mouse.y !== this.my)) {
        at.x = this.mouse.x;
        at.y = this.mouse.y;
        this.byKey = false;
      }
      this.mx = this.mouse.x;
      this.my = this.mouse.y;
      at.x = clamp(at.x, w / 2, innerWidth - w / 2);
      at.y = clamp(at.y, h / 2, innerHeight - h / 2);
      el.style.transform = `translate(${at.x - w / 2}px, ${at.y - h / 2}px)`;
      return at;
    };
  }

  /** find: Vector3s, any of them will do. Gives its number */
  lens({ find, tip }) {
    let t = 0;
    let was = null;
    let pace = 0;
    let move;
    let m;
    const size = Math.min(150, innerWidth * 0.3);
    return this.open('lens', '', tip ?? (TOUCH ? '用手指移動放大鏡，停在牠身上' : `移動滑鼠或按 ${key('←', '↑', '↓', '→')}，把放大鏡停在牠身上`), {
      patience: 11,
      ready: () => {
        m = this.mark('', 'lens');
        m.el.style.width = m.el.style.height = `${size}px`;
        move = this.follower(m.el, size, size);
        this.play.sound?.play('lens');
      },
      frame: (dt) => {
        const at = move(dt);
        // the leaves rustle under it, the faster it goes the more
        const v = was ? Math.hypot(at.x - was.x, at.y - was.y) / Math.max(dt, 1e-3) : 0;
        was = { x: at.x, y: at.y };
        pace += (Math.min(1, v / 500) - pace) * Math.min(1, dt * 9);
        if (pace > 0.02) this.play.sound?.keep('search', { loud: pace, rate: 0.85 + 0.35 * pace });
        if (this.auto) {
          const s = this.screen(find[0]);
          this.mouse.x = at.x + (s.x - at.x) * Math.min(1, dt * 4);
          this.mouse.y = at.y + (s.y - at.y) * Math.min(1, dt * 4);
          this.mouse.seen = this.mouse.down = true;
          this.mouse.panel = false;
        }
        const i = find.findIndex((p) => {
          const s = this.screen(p);
          return s.on && Math.hypot(s.x - at.x, s.y - at.y) < size * 0.33;
        });
        if (i >= 0 && !t) this.play.sound?.play('glint');
        t = i < 0 ? 0 : t + dt;
        m.el.classList.toggle('on', i >= 0);
        if (t > 0.7) this.did('found'), this.finish(i);
      },
      auto: () => {},
    });
  }

  /** n pictures. who(): [{ p: Vector3, zh, id }] that may be in it. shot(who, how many): gives the picture (data URL) */
  shots({ n, who, shot, tip }) {
    let c = 0;
    let move;
    let m;
    let at = null;
    let wait = 0.6;
    let sharp = false; // somebody is in the frame
    const W = Math.min(210, innerWidth * 0.46);
    const H = W * 0.7;
    const inside = () => {
      let best = null;
      let bd = Infinity;
      for (const q of who()) {
        const s = this.screen(q.p);
        const dx = Math.abs(s.x - at.x) / (W / 2);
        const dy = Math.abs(s.y - at.y) / (H / 2);
        if (s.on && dx < 0.92 && dy < 0.92 && dx + dy < bd) (bd = dx + dy), (best = q);
      }
      return best;
    };
    const fire = () => {
      if (!at) return;
      const q = inside();
      m.el.classList.remove('flash');
      void m.el.offsetWidth;
      m.el.classList.add('flash');
      if (!q) {
        this.did('no');
        this.play.say('差一點！等牠飛進框框裡，再按快門。', 'Nearly! Wait until one flies into the frame.');
        return;
      }
      c++;
      this.did('shutter');
      this.play.sound?.play('print', { delay: 0.72 });
      const img = document.createElement('figure');
      img.innerHTML = `<img src="${shot(q, c)}" alt="" /><figcaption>${q.zh}</figcaption>`;
      this.box.querySelector('.film').appendChild(img);
      if (c >= n) {
        const film = this.box.querySelector('.film').cloneNode(true);
        this.finish();
        this.box.className = 'hand kept'; // the photographs stay on the card
        this.box.appendChild(film);
      }
    };
    return this.open('shots', `<div class="film"></div><button type="button" class="big">按快門</button>`, tip ?? (TOUCH ? '用手指移動相機框，再按快門' : `移動滑鼠或 ${key('←', '↑', '↓', '→')} 對準，點一下或按 ${key('空白鍵')} 拍照`), {
      ready: () => {
        m = this.mark('<i></i><i></i><i></i><i></i>', 'finder');
        m.el.style.width = `${W}px`;
        m.el.style.height = `${H}px`;
        move = this.follower(m.el, W, H);
        this.box.querySelector('.big').addEventListener('pointerdown', (e) => (e.preventDefault(), fire()));
      },
      key: (k) => k === 'go' && fire(),
      down: () => !TOUCH && !this.mouse.panel && fire(),
      frame: (dt) => {
        at = move(dt);
        const q = !!inside();
        if (q && !sharp) this.play.sound?.play('focus');
        sharp = q;
        m.el.classList.toggle('on', q);
        if (!this.auto) return;
        const to = who().map((o) => this.screen(o.p)).find((s) => s.on && s.x > W && s.x < innerWidth - W && s.y > H && s.y < innerHeight * 0.6);
        if (to) (this.mouse.x = to.x), (this.mouse.y = to.y), (this.mouse.seen = this.mouse.down = true), (this.mouse.panel = false);
        if ((wait -= dt) < 0 && inside()) (wait = 0.7), fire();
      },
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- patience, steering, the right moment

  /** steer something over the ground: frame(dt, dir: Vector3, length 0..1) gives true when it is done; at: where it is now;
   *  goal(): where help would take it */
  fly({ at, frame, goal, ready, tip }) {
    const dir = new THREE.Vector3();
    const f = new THREE.Vector3();
    const to = new THREE.Vector3();
    return this.open('fly', '', tip ?? (TOUCH ? '手指按在畫面上，蝴蝶就往那裡飛' : `按 ${key('←', '↑', '↓', '→')}，或移動滑鼠，蝴蝶就往那裡飛`), {
      ready,
      frame: (dt) => {
        const x = this.held.has('right') - this.held.has('left');
        const z = this.held.has('up') - this.held.has('down');
        dir.set(0, 0, 0);
        if (this.auto) dir.subVectors(goal(), at).setY(0).clampLength(0, 1);
        else if (x || z) {
          this.byKey = true;
          this.play.camera.getWorldDirection(f).setY(0).normalize();
          dir.copy(f).multiplyScalar(z).add(_w.set(-f.z, 0, f.x).multiplyScalar(x)).normalize();
        } else if (this.pointing && !(this.byKey && this.mouse.x === this.mx)) {
          this.byKey = false;
          if (this.ground(at.y, to)) dir.subVectors(to, at).setY(0).clampLength(0, 1);
          if (dir.length() < 0.12) dir.set(0, 0, 0);
        }
        this.mx = this.mouse.x;
        if (frame(dt, dir)) this.finish();
      },
      auto: () => {},
    });
  }

  /** one moment to catch: fire() on the button, the space bar or a click in the scene; it gives true when all is done.
   *  ripe(): is this the moment? (for the help) */
  trigger({ label, frame, fire, ripe, ready, tip }) {
    const go = () => (this.did(null), fire() && this.finish());
    let wait = 0;
    return this.open('trigger', `<button type="button" class="big">${label}</button>`, tip ?? (TOUCH ? '看準時機，點按鈕' : `看準時機，按 ${key('空白鍵')} 或點一下畫面`), {
      ready: () => {
        this.box.querySelector('.big').addEventListener('pointerdown', (e) => (e.preventDefault(), e.stopPropagation(), go()));
        ready?.();
      },
      key: (k) => k === 'go' && go(),
      down: () => !this.mouse.panel && go(),
      frame,
      auto: (dt) => (wait -= dt) < 0 && ripe() && ((wait = 0.3), go()),
    });
  }
}
const _w = new THREE.Vector3();
