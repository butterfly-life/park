import * as THREE from 'three';
import { LooseButterflies } from './butterflies.js';
import { Traffic } from './traffic.js';
import { PLAYS } from './plays.js';
import { pinTo } from './interact.js';

// The hands-on scene of each zone: the guide's mission (guides.js starts it). This file is the stage: the camera
// that flies over and back, the panel with the words and buttons, and small tools the scenes use. What
// happens in each zone is written in plays.js, one short script per zone, in the order it plays.
//
// Where the scenes are and what they need (paths, spots, camera) comes from public/data/play.json, written
// by zone_themes.py in the .blend. The full scene always stands in the park; a play only replays how it came
// to be, and reset() puts every part back where Blender had it.

const FLY = 1.8; // seconds for the camera to fly over
const smooth = (t) => t * t * (3 - 2 * t);
export const pop = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // grows a little too big, then settles
export const V = ([x, y, z = 0]) => new THREE.Vector3(x, z, -y); // Blender -> three.js
const UNBUILT = ['Z5_Play_Dam_Built', 'Z5_Play_Flood']; // the dam that was never built: only a play shows it
const _v = new THREE.Vector3();

export class Play {
  constructor({ scene, island, data, camera, controls, labels, butterflies, walk, sound, fade }) {
    Object.assign(this, { scene, island, camera, controls, labels, butterflies, walk, sound, fade });
    this.data = data.zones;
    this.spots = Object.keys(PLAYS)
      .filter((key) => this.data[key])
      .map((key) => {
        const d = this.data[key];
        const [x, y] = d.at;
        const p = new THREE.Vector3(x, 0, -y);
        const h = walk.height(p.x, p.z);
        p.y = (Number.isFinite(h) && h > -50 ? h : d.cam[1][2]) + 1.5;
        return { key, p, play: PLAYS[key], data: d };
      });
    this.state = 'off'; // off -> in -> on -> out -> off
    this.busy = false;
    this.now = null; // the spot being played
    this.done = new Set();
    this.tweens = [];
    this.parts = new Map();
    this.shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.from = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.t = 0;
    this.near0 = fade.near.value;
    this.from0 = fade.from.value;
    this.fov0 = camera.fov;
    this.back = 1;
    this.down = 0; // how much of the screen's height the panel takes: the scene is shown above it

    for (const n of UNBUILT) {
      const o = this.part(n);
      if (o) o.visible = false;
    }
    this.loose = new LooseButterflies();
    scene.add(this.loose.mesh);

    const m = this.data.maolin;
    const cars = (m?.cars ?? []).map((_, i) => island.getObjectByName(`Z7_Play_Car_${i + 1}`));
    this.traffic = cars.length && cars.every(Boolean) ? new Traffic(cars, m) : null;
    this.stream = m && butterflies ? butterflies.stream('Z7_Stream_Butterflies', m.stream.map(V), 0.2) : null;

    // ---- the page's elements
    this.el = document.getElementById('play');
    this.name = this.el.querySelector('.name');
    this.zh = this.el.querySelector('.zh');
    this.en = this.el.querySelector('.en');
    this.row = this.el.querySelector('.row');
    this.range = this.el.querySelector('.range');
    this.marks = document.getElementById('play-marks');
    this.el.querySelector('.leave').addEventListener('click', () => this.leave());
    this.pins = []; // { el, p } things to tap in the scene
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.state === 'on') this.leave();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && this.state === 'on' && document.activeElement?.tagName !== 'BUTTON') this.row.querySelector('button')?.click();
    });
    this.doneLabel = '繼續逛 ▸'; // the button after the last sentence
    this.finished = false; // seen to its end this time?
    this.onLeave = null; // (spot, finished)
  }

  /** the zone key ('maolin') of a label's zone ('Z7_Maolin'), if it has a play */
  keyOf(zone) {
    const key = zone.split('_')[1].toLowerCase();
    return this.spots.some((s) => s.key === key) ? key : null;
  }

  // ---------------------------------------------------------------- start and leave
  start(key) {
    if (this.busy) return;
    const s = this.spots.find((q) => q.key === key);
    if (!s) return;
    this.now = s;
    this.busy = true;
    this.state = 'in';
    this.t = 0;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.controls.look);
    this.shot.pos.copy(V(s.data.cam[0]));
    this.shot.look.copy(V(s.data.cam[1]));
    this.focus = this.shot.look.clone();
    this.finished = false;
    this.labels.only = new Set();
    document.body.classList.add('playing');
    this.name.textContent = s.play.title;
    this.el.classList.add('on');
    this.run();
  }

  async run() {
    const s = this.now;
    this.reset();
    this.shot.pos.copy(V(s.data.cam[0]));
    this.shot.look.copy(V(s.data.cam[1]));
    s.play.before?.(this, s.data);
    await s.play.script(this, s.data);
    this.done.add(s.key);
    this.finished = true;
    this.sound?.chime('ending');
    if ((await this.ask(this.doneLabel, '再玩一次')) === 1) this.run();
    else this.leave();
  }

  leave() {
    if (this.state === 'off' || this.state === 'out') return;
    this.state = 'out';
    this.t = 0;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.lookNow);
    this.reset();
    this.el.classList.remove('on');
    document.body.classList.remove('playing');
    this.onLeave?.(this.now, this.finished);
  }

  /** everything back as Blender left it; a script still waiting for a click never goes on */
  reset() {
    this.tweens = [];
    for (const p of this.pins) p.el.remove();
    this.pins = [];
    this.row.innerHTML = '';
    this.range.style.display = 'none';
    this.loose.clear();
    for (const [o, b] of this.parts) {
      o.position.copy(b.position);
      o.quaternion.copy(b.quaternion);
      o.scale.copy(b.scale);
      o.visible = b.visible;
    }
    this.butterflies?.show(/./, 1);
    if (this.stream) this.stream.open = true;
    this.traffic?.setClosed(true);
  }

  // ---------------------------------------------------------------- tools for the scripts
  /** an object of the island by its Blender name, with its original place remembered */
  part(name) {
    const o = this.island.getObjectByName(name);
    if (!o) return null;
    if (!this.parts.has(o)) this.parts.set(o, { position: o.position.clone(), quaternion: o.quaternion.clone(), scale: o.scale.clone(), visible: !UNBUILT.includes(name) });
    return o;
  }

  /** size of the named objects, 0 (gone) .. 1 */
  grow(names, k) {
    for (const n of [names].flat()) {
      const o = this.part(n);
      if (!o) continue;
      o.scale.copy(this.parts.get(o).scale).multiplyScalar(Math.max(k, 1e-3));
      o.visible = k > 0.01;
    }
  }

  /** the named objects come up out of the ground: 0 (depth units below their place) .. 1 */
  rise(names, k, depth) {
    for (const n of [names].flat()) {
      const o = this.part(n);
      if (!o) continue;
      o.position.y = this.parts.get(o).position.y - depth * (1 - k);
      o.visible = k > 0.01;
    }
  }

  turnX(name, angle) {
    const o = this.part(name);
    if (o) o.quaternion.setFromAxisAngle(_v.set(1, 0, 0), angle).multiply(this.parts.get(o).quaternion);
  }

  say(zh, en) {
    this.zh.textContent = zh;
    this.en.textContent = en;
  }

  /** fn(0..1) over secs */
  tween(secs, fn, ease = smooth) {
    fn(ease(0));
    return new Promise((done) => this.tweens.push({ t: 0, secs, fn, ease, done }));
  }

  wait(secs) {
    return this.tween(secs, () => {});
  }

  /** move the camera: Blender coordinates */
  look(cam, target, secs = 1.6) {
    const a = this.shot.pos.clone();
    const b = this.shot.look.clone();
    const c = V(cam);
    const d = V(target);
    return this.tween(secs, (k) => {
      this.shot.pos.lerpVectors(a, c, k);
      this.shot.look.lerpVectors(b, d, k);
    });
  }

  /** buttons; gives the number of the one pressed */
  ask(...labels) {
    this.row.innerHTML = '';
    return new Promise((done) => {
      labels.forEach((text, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        if (i) b.className = 'plain';
        b.addEventListener('click', () => {
          this.row.innerHTML = '';
          this.sound?.chime('card');
          done(i);
        });
        this.row.appendChild(b);
      });
    });
  }

  /** things to tap in the scene: points [{ p: Vector3, text }]; hit(i, how many so far). Done after the last */
  tap(points, hit) {
    let n = 0;
    return new Promise((done) => {
      points.forEach(({ p, text }, i) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'pin';
        el.innerHTML = '<i>＋</i>';
        el.setAttribute('aria-label', text);
        el.title = text;
        const pin = { el, p };
        el.addEventListener('click', () => {
          el.remove();
          this.pins.splice(this.pins.indexOf(pin), 1);
          n++;
          this.sound?.chime('card');
          hit(i, n);
          if (n === points.length) done();
        });
        this.marks.appendChild(el);
        this.pins.push(pin);
      });
    });
  }

  /** a slider 0..max; fn(value) while it moves. Done once it has reached the end */
  slide(max, unit, fn) {
    const input = this.range.querySelector('input');
    const out = this.range.querySelector('output');
    this.range.style.display = '';
    input.max = max;
    input.value = 0;
    return new Promise((done) => {
      input.oninput = () => {
        const v = Number(input.value);
        out.textContent = unit(v);
        fn(v);
        if (v >= max) done();
      };
      input.oninput();
    });
  }

  // ---------------------------------------------------------------- every frame
  /** call after controls.update() and intro.update(): the play's camera overrides the chase camera */
  update(dt) {
    if (this.traffic && this.camera.position.distanceToSquared(this.traffic.middle) < 110 * 110) this.traffic.update(dt);
    this.loose.update(dt);
    for (const w of [...this.tweens]) {
      w.t = Math.min(w.secs, w.t + dt);
      w.fn(w.ease(w.t / w.secs));
      if (w.t >= w.secs) {
        const i = this.tweens.indexOf(w);
        if (i >= 0) this.tweens.splice(i, 1), w.done();
      }
    }
    if (this.busy) this.fly(dt);
    this.camera.updateMatrixWorld(); // the camera's last word this frame: the buttons are placed with it
    for (const p of this.pins) pinTo(p.el, this.state === 'on' ? p.p : null, this.camera);
  }

  fly(dt) {
    const cam = this.camera;
    this.t += dt;
    this.lookNow ??= new THREE.Vector3();
    const chase = cam.position.clone(); // where controls.update() has just put it
    // the scene must fit the screen's width and stand above the panel. On a narrow screen the camera pulls back, as far
    // as the hills behind it leave room; the rest it makes up with a wider lens
    const wide = THREE.MathUtils.clamp(1.3 / cam.aspect, 1, 2.1);
    const room = this.room(wide);
    this.back = this.t === dt && this.state === 'in' ? room : this.back + (room - this.back) * Math.min(1, dt * 3);
    const back = this.back;
    const a = 0.05 * Math.sin(this.t * 0.35);
    const to = this.shot.pos.clone().sub(this.shot.look).multiplyScalar(back).applyAxisAngle(cam.up, this.state === 'on' ? a : 0);
    to.add(this.shot.look);
    const panel = this.el.getBoundingClientRect();
    const want = Math.max(0, 1 - panel.top / window.innerHeight) * 0.8;
    this.down += (want - this.down) * Math.min(1, dt * 3); // the panel grows and shrinks with the words: follow gently
    let k = 1; // 0: the chase camera, 1: the scene's
    if (this.state === 'in') {
      k = smooth(Math.min(1, this.t / FLY));
      cam.position.lerpVectors(this.from.pos, to, k);
      this.lookNow.lerpVectors(this.from.look, this.shot.look, k);
      if (this.t >= FLY) (this.state = 'on'), (this.t = 0);
    } else if (this.state === 'on') {
      cam.position.copy(to);
      this.lookNow.copy(this.shot.look);
    } else {
      const q = smooth(Math.min(1, this.t / FLY));
      k = 1 - q;
      cam.position.lerpVectors(this.from.pos, chase, q);
      this.lookNow.lerpVectors(this.from.look, this.controls.look, q);
      if (this.t >= FLY) {
        this.state = 'off';
        this.busy = false;
        this.now = null;
        this.labels.only = null;
      }
    }
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.fov0 / 2)) * THREE.MathUtils.lerp(1, wide / back, k)));
    cam.updateProjectionMatrix();
    cam.lookAt(this.lookNow);
    cam.rotateX(-Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * this.down) * k);
    this.focus.copy(this.lookNow);
    // plants in the near half of the view (and all that the pulled-back camera has behind its proper place) are cut away
    this.fade.near.value = this.busy ? THREE.MathUtils.lerp(this.near0, to.distanceTo(this.shot.look) * (1 - 0.5 / back), k) : this.near0;
    this.fade.from.value = this.busy ? THREE.MathUtils.lerp(this.from0, 0.85, k) : this.from0;
  }

  /** how far (1 .. most) the camera can pull back from the scene without a hill coming into the near half of the view */
  room(most) {
    const { pos, look } = this.shot;
    const dx = pos.x - look.x;
    const dz = pos.z - look.z;
    const clear = (q) => {
      for (const near of [0, 0.15, 0.3, 0.45]) {
        const d = q * (1 - near);
        for (const side of [-0.42, 0, 0.42]) {
          const w = side * q * near; // sideways: the view widens with the distance
          const y = look.y + (pos.y - look.y) * d;
          if (this.walk.height(look.x + dx * d - dz * w, look.z + dz * d + dx * w) > y - 0.9 * (1 - near)) return false;
        }
      }
      return true;
    };
    let f = 1;
    while (f < most && clear(f + 0.05)) f += 0.05;
    return Math.min(most, f);
  }
}
