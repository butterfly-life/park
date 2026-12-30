import * as THREE from 'three';
import { pinTo } from './interact.js';
import { TOUCH } from './controls.js';
import { PICS } from './drawings.js';

// The tools of the hands-on scenes (2026-12-29, the user's wish: "building, operating, keyboard, more than clicking").
// A script in plays.js uses one after another, always with a purpose the words above it explain:
//
//   press   press again and again (or ← → in turn): count, dig, pump      hold    keep it pressed: water, let years pass
//   crank   turn a wheel: winch up the net, wind a thread                 trace   pull along a line in the scene: cones, ribbons
//   sweep   pass over things: open the pins, water the seedlings          tray    carry a card into the scene: build, feed
//   lens    search with a magnifying glass                                shots   take photographs
//   still   keep still                                                    fly     steer a butterfly
//   trigger the right moment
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
  did(sound = 'tick') {
    this.idle = 0;
    if (sound) this.play.sound?.chime(sound);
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

  // ---------------------------------------------------------------- press, hold, turn
  /** n times; turns: ← and → one after the other. fn(share, count) */
  press({ label, n, fn, turns = false, tip }) {
    let c = 0;
    let last = null;
    const html = turns
      ? `<div class="pads"><button type="button" data-k="left" aria-label="左">←</button><span>${label}</span><button type="button" data-k="right" aria-label="右">→</button></div>`
      : `<button type="button" class="big">${label}</button>`;
    const hit = (k) => {
      if (turns && (k === last || (k !== 'left' && k !== 'right'))) return;
      if (!turns && k !== 'go') return;
      last = k;
      c++;
      this.box.querySelectorAll('.dots i')[c - 1]?.classList.add('on');
      if (turns) this.box.querySelectorAll('.pads button').forEach((b) => b.classList.toggle('next', b.dataset.k !== k));
      this.did();
      fn(c / n, c);
      if (c >= n) this.finish();
    };
    let wait = 0;
    return this.open('press', `${html}<div class="dots">${'<i></i>'.repeat(n)}</div>`, tip ?? (TOUCH ? '一下一下點按鈕' : turns ? `左右輪流按 ${key('←', '→')}` : `一下一下按 ${key('空白鍵')}，或點按鈕`), {
      ready: () =>
        this.box.querySelectorAll('.big, .pads button').forEach((b) =>
          b.addEventListener('pointerdown', (e) => (e.preventDefault(), hit(b.dataset.k ?? 'go'))),
        ),
      key: hit,
      auto: (dt) => (wait -= dt) < 0 && ((wait = 0.22), hit(turns ? (last === 'left' ? 'right' : 'left') : 'go')),
    });
  }

  /** keep it pressed for secs in all. fn(0..1); text(k) stands beside the button */
  hold({ label, secs, fn, text, tip }) {
    let k = 0;
    let on = false;
    let ten = 0;
    fn(0);
    return this.open('hold', `<button type="button" class="big"><i class="fill"></i><span>${label}</span></button>${text ? `<output>${text(0)}</output>` : ''}`, tip ?? (TOUCH ? '按住按鈕不要放' : `按住 ${key('空白鍵')} 或 ${key('→')}，或按住按鈕`), {
      ready: () => this.box.querySelector('.big').addEventListener('pointerdown', (e) => (e.preventDefault(), (on = true))),
      up: () => (on = false),
      frame: (dt) => {
        const go = on || this.auto || this.held.has('go') || this.held.has('right');
        this.box.querySelector('.big').classList.toggle('down', go);
        if (!go) return;
        k = Math.min(1, k + dt / secs);
        this.did(k * 8 > ten + 1 ? (ten++, 'tick') : null);
        this.box.querySelector('.fill').style.width = `${k * 100}%`;
        if (text) this.box.querySelector('output').textContent = text(k);
        fn(k);
        if (k >= 1) this.finish();
      },
      auto: () => {},
    });
  }

  /** a wheel to turn round and round. fn(0..1) */
  crank({ label, turns, fn, text, tip, pic = 'wheel' }) {
    let k = 0;
    let a = 0;
    let last = null;
    let ten = 0;
    fn(0);
    const angle = (e) => {
      const r = this.box.querySelector('.dial').getBoundingClientRect();
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
    };
    const turn = (d) => {
      a += d;
      k = Math.min(1, k + Math.abs(d) / (TAU * turns));
      this.did(k * turns * 4 > ten + 1 ? (ten++, 'tick') : null);
      this.box.querySelector('.dial').style.transform = `rotate(${a}rad)`;
      if (text) this.box.querySelector('output').textContent = text(k);
      fn(k);
      if (k >= 1) this.finish();
    };
    return this.open('crank', `<div class="dial" role="button" aria-label="${label}">${PICS[pic]}</div><div class="read"><b>${label}</b>${text ? `<output>${text(0)}</output>` : ''}</div>`, tip ?? (TOUCH ? '用手指按住轉盤，一直畫圈' : `按住轉盤畫圈，或按住 ${key('→')}`), {
      ready: () => this.box.querySelector('.dial').addEventListener('pointerdown', (e) => (e.preventDefault(), (last = angle(e)))),
      up: () => (last = null),
      move: (e) => {
        if (last === null) return;
        const now = angle(e);
        const d = Math.atan2(Math.sin(now - last), Math.cos(now - last));
        last = now;
        turn(clamp(d, -0.9, 0.9));
      },
      frame: (dt) => (this.auto || this.held.has('right') || this.held.has('go')) && turn(dt * 4.2),
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- along a line of the scene
  /** pull the handle along points (Vector3) to the end. fn(0..1). secs: how long the keys take */
  trace({ points, fn, secs = 5, grip = '→', tip, label = '拉', text }) {
    const len = [0];
    for (let i = 1; i < points.length; i++) len.push(len[i - 1] + points[i].distanceTo(points[i - 1]));
    const all = len.at(-1);
    const at = (k, out) => {
      const s = clamp(k, 0, 1) * all;
      let i = 1;
      while (i < points.length - 1 && len[i] < s) i++;
      return out.lerpVectors(points[i - 1], points[i], (s - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]));
    };
    let k = 0;
    let drag = false;
    let ten = 0;
    const h = this.mark(`<i>${grip}</i>`, 'grip', new THREE.Vector3());
    const go = (to) => {
      if (to <= k) return;
      k = Math.min(1, to);
      this.did(k * 10 > ten + 1 ? (ten++, 'tick') : null);
      if (text) this.box.querySelector('output').textContent = text(k);
      fn(k);
      if (k >= 1) this.finish();
    };
    const kept = [h];
    fn(0);
    return this.open('trace', text ? `<output>${text(0)}</output>` : '', tip ?? (TOUCH ? `按住圓點，沿著虛線${label}過去` : `按住圓點，沿著虛線${label}過去，或按住 ${key('→')}`), {
      ready: () => {
        // open() has cleared the marks: put the handle back
        this.marks = kept;
        this.play.marks.appendChild(h.el);
        this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        this.svg.setAttribute('class', 'path');
        this.svg.innerHTML = '<polyline class="all"/><polyline class="got"/>';
        this.play.marks.prepend(this.svg);
        at(0, h.p);
      },
      down: () => (drag = this.far(h.p) < 70),
      up: () => (drag = false),
      frame: (dt) => {
        if (this.auto || this.held.has('right') || this.held.has('go') || this.held.has('up')) go(k + dt / secs);
        else if (drag) {
          // the nearest place ahead on the line; it follows no faster than a brisk hand
          let best = k;
          let bd = Infinity;
          for (let q = k; q <= Math.min(1, k + 0.25) + 1e-6; q += 0.01) {
            const d = this.far(at(q, _w));
            if (d < bd) (bd = d), (best = q);
          }
          if (bd < 130) go(Math.min(best, k + dt * 1.6));
        }
        if (!this.svg) return;
        at(k, h.p);
        const line = (from, to) => {
          const out = [];
          for (let i = 0; i <= 40; i++) {
            const s = this.screen(at(from + ((to - from) * i) / 40, _w));
            if (s.on) out.push(`${s.x.toFixed(1)},${s.y.toFixed(1)}`);
          }
          return out.join(' ');
        };
        this.svg.children[0].setAttribute('points', line(k, 1));
        this.svg.children[1].setAttribute('points', line(0, k));
      },
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- passing over things
  /** points: Vector3 each, or functions giving one. dwell: seconds over each (watering). fn(i, how far 0..1, how many done) */
  sweep({ points, fn, r = 46, dwell = 0, cursor = '', dot = '', tip, order = false }) {
    const got = points.map(() => 0);
    let n = 0;
    let wait = 0;
    const list = [];
    const place = (i) => (typeof points[i] === 'function' ? points[i]() : points[i]);
    const add = (i, d) => {
      if (got[i] >= 1) return;
      got[i] = dwell ? Math.min(1, got[i] + d / dwell) : 1;
      const full = got[i] >= 1;
      if (full) n++, this.did(), list[i] && this.drop(list[i]);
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
        if (at !== null) add(at, dt);
        if (this.now) list.forEach((m, i) => m && (m.p = got[i] < 1 ? place(i) : null));
      },
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- cards that are carried into the scene
  /** items: [{ id, zh, note, pic, n }] (n: how many there are); slots: [{ p, zh }]. fits(item, slot index) gives true, or
   *  [zh, en] why not. put(item, slot index, how many are in) */
  tray({ items, slots, fits, put, tip }) {
    const left = items.map((q) => q.n ?? 1);
    const full = slots.map(() => false);
    let sel = null;
    let aim = 0;
    let ghost = null;
    let moved = 0;
    let wait = 0.4;
    const marks = [];
    const cards = () => [...this.box.querySelectorAll('.card')];
    const show = () => {
      cards().forEach((c, i) => {
        c.classList.toggle('sel', i === sel);
        c.classList.toggle('out', left[i] <= 0);
        const b = c.querySelector('b');
        if (b) b.textContent = `× ${left[i]}`;
      });
      while (full[aim] && full.includes(false)) aim = (aim + 1) % slots.length;
      marks.forEach((m, i) => (m.el.classList.toggle('aim', sel !== null && i === aim), m.el.classList.toggle('full', full[i])));
    };
    const drop = (i, j) => {
      const why = fits(items[i], j);
      if (why !== true) {
        this.play.say(...why);
        this.did('no');
        const c = cards()[i];
        c.classList.remove('no');
        void c.offsetWidth; // so that it can shake again
        c.classList.add('no');
        return;
      }
      left[i]--;
      full[j] = true;
      if (left[i] <= 0) sel = null;
      this.did('card');
      put(items[i], j, full.filter(Boolean).length);
      show();
      if (!full.includes(false)) this.finish();
    };
    const pick = (i) => left[i] > 0 && ((sel = i), show());
    return this.open('tray', `<div class="cards">${items.map((q, i) => `<button type="button" class="card" data-i="${i}">${PICS[q.pic]}<span>${q.zh}</span>${q.note ? `<small>${q.note}</small>` : ''}${q.n > 1 ? '<b></b>' : ''}</button>`).join('')}</div>`, tip ?? (TOUCH ? '把卡片拖到畫面上的圓圈' : `把卡片拖到圓圈裡；鍵盤：${items.length > 1 ? `${key('1')}～${key(items.length)}` : key('1')} 選卡片，${slots.length > 1 ? `${key('←', '→')} 選位置，` : ''}${key('空白鍵')} 放下`), {
      ready: () => {
        slots.forEach((s, j) => {
          const m = this.mark(`<i></i><span>${s.zh ?? ''}</span>`, 'slot', s.p, 'button');
          m.el.addEventListener('click', () => (m.el.blur(), sel !== null && !full[j] && drop(sel, j)));
          marks.push(m);
        });
        cards().forEach((c, i) =>
          c.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            pick(i);
            if (left[i] <= 0) return;
            moved = 0;
            ghost = this.mark(PICS[items[i].pic], 'ghost');
            ghost.x = e.clientX;
            ghost.y = e.clientY;
            ghost.el.style.display = 'none';
          }),
        );
        if (items.length === 1) sel = 0;
        show();
      },
      move: (e) => {
        if (!ghost) return;
        moved = Math.max(moved, Math.hypot(e.clientX - ghost.x, e.clientY - ghost.y));
        if (moved < 8) return;
        ghost.el.style.display = '';
        ghost.el.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -60%)`;
        let bd = 95;
        marks.forEach((m, j) => {
          const d = full[j] ? Infinity : this.far(slots[j].p);
          if (d < bd) (bd = d), (aim = j);
        });
        ghost.on = bd < 95;
        marks.forEach((m, j) => m.el.classList.toggle('aim', ghost.on && j === aim));
      },
      up: () => {
        if (!ghost) return;
        const { on } = ghost;
        this.drop(ghost);
        ghost = null;
        if (moved >= 8 && on) drop(sel, aim);
        else show();
      },
      key: (k) => {
        if (typeof k === 'number') return k <= items.length && pick(k - 1);
        if (k === 'left' || k === 'right') {
          do aim = (aim + (k === 'left' ? slots.length - 1 : 1)) % slots.length;
          while (full[aim]);
          show();
        }
        if (k === 'go' && sel !== null) drop(sel, aim);
      },
      frame: () => {},
      auto: (dt) => {
        if ((wait -= dt) > 0) return;
        wait = 0.7;
        const j = full.indexOf(false);
        const i = items.findIndex((q, n) => left[n] > 0 && fits(q, j) === true);
        if (i >= 0) drop(i, j);
      },
    });
  }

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
    let move;
    let m;
    const size = Math.min(150, innerWidth * 0.3);
    return this.open('lens', '', tip ?? (TOUCH ? '用手指移動放大鏡，停在牠身上' : `移動滑鼠或按 ${key('←', '↑', '↓', '→')}，把放大鏡停在牠身上`), {
      patience: 11,
      ready: () => {
        m = this.mark('', 'lens');
        m.el.style.width = m.el.style.height = `${size}px`;
        move = this.follower(m.el, size, size);
      },
      frame: (dt) => {
        const at = move(dt);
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
        t = i < 0 ? 0 : t + dt;
        m.el.classList.toggle('on', i >= 0);
        if (t > 0.7) this.finish(i);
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
      this.did('card');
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
        m.el.classList.toggle('on', !!inside());
        if (!this.auto) return;
        const q = who().map((o) => this.screen(o.p)).find((s) => s.on && s.x > W && s.x < innerWidth - W && s.y > H && s.y < innerHeight * 0.6);
        if (q) (this.mouse.x = q.x), (this.mouse.y = q.y), (this.mouse.seen = this.mouse.down = true), (this.mouse.panel = false);
        if ((wait -= dt) < 0 && inside()) (wait = 0.7), fire();
      },
      auto: () => {},
    });
  }

  // ---------------------------------------------------------------- patience, steering, the right moment
  /** hands off for secs: moving the mouse or pressing a key takes some of it back. fn(0..1) */
  still({ secs, fn, tip, oops }) {
    let k = 0;
    let calm = 0;
    let x = null;
    let y = null;
    const stir = () => {
      if (this.auto || calm < 0.4) return;
      if (k > 0.08) this.play.say(...oops), this.did('no');
      calm = 0;
      k = Math.max(0, k - 0.25);
    };
    fn(0);
    return this.open('still', '<div class="bar"><i class="fill"></i></div>', tip ?? (TOUCH ? '手離開螢幕，安靜等一下' : '手離開滑鼠和鍵盤，安靜等一下'), {
      key: stir,
      down: stir,
      move: (e) => {
        if (x === null || Math.hypot(e.clientX - x, e.clientY - y) > 9) {
          if (x !== null) stir();
          x = e.clientX;
          y = e.clientY;
        }
      },
      frame: (dt) => {
        calm += dt;
        if (calm < 0.4) return;
        this.idle = 0;
        k = Math.min(1, k + dt / secs);
        this.box.querySelector('.fill').style.width = `${k * 100}%`;
        fn(k);
        if (k >= 1) this.finish();
      },
      auto: () => {},
    });
  }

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
