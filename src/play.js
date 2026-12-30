import * as THREE from 'three';
import { LooseButterflies } from './butterflies.js';
import { Traffic } from './traffic.js';
import { PLAYS } from './plays.js';
import { pinTo } from './interact.js';
import { Hands } from './hands.js';

// The hands-on scene of each zone: the guide's mission (guides.js starts it). This file is the stage: the camera
// that flies over and back, the panel with the words and buttons, and small tools the scenes use. What
// happens in each zone is written in plays.js, one short script per zone, in the order it plays.
//
// Where the scenes are and what they need (paths, spots, camera) comes from public/data/play.json, written
// by zone_themes.py in the .blend. Since 2026-12-28 a scene really changes the park: it begins with the zone as it
// was found and ends with it as it stays from then on (world.js says what belongs to which state, and reset() goes
// back to the state the zone is in). A picture is taken at both ends: 任務前 and 任務後.

const FLY = 1.8; // seconds for the camera to fly over
const smooth = (t) => t * t * (3 - 2 * t);
export const pop = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // grows a little too big, then settles
export const V = ([x, y, z = 0]) => new THREE.Vector3(x, z, -y); // Blender -> three.js
const UNBUILT = ['Z5_Play_Dam_Built', 'Z5_Play_Flood']; // the dam that was never built: only a play shows it
const _v = new THREE.Vector3();
const SHOT = [400, 260]; // the pictures of before and after

const ease3 = (t) => t * t * (3 - 2 * t);

/** a mesh standing where m stands, of another geometry */
/** the same material that never looks dry (daynight.js: DN_FRESH); one for each */
const FRESH = new WeakMap();
function freshOf(material) {
  if (material.defines && 'DN_FRESH' in material.defines) return material;
  let m = FRESH.get(material);
  if (!m) {
    m = material.clone();
    m.defines = { ...material.defines, DN_FRESH: '' };
    m.onBeforeCompile = material.onBeforeCompile; // (clone() leaves these two out)
    m.customProgramCacheKey = material.customProgramCacheKey;
    FRESH.set(material, m);
  }
  return m;
}

function like(m, geometry) {
  const o = new THREE.Mesh(geometry, m.material);
  o.matrixAutoUpdate = false;
  o.matrix.copy(m.matrixWorld); // (the island stands at 0 and is not turned)
  o.castShadow = m.castShadow;
  o.receiveShadow = m.receiveShadow;
  o.customDepthMaterial = m.customDepthMaterial;
  o.frustumCulled = false;
  return o;
}

/** the connected parts of a mesh: [{ mesh, tris: indices, c: middle in the park, min: its lowest height }] */
function split(mesh) {
  const pos = mesh.geometry.attributes.position;
  const idx = mesh.geometry.index;
  const n = idx ? idx.count : pos.count;
  const at = (i) => (idx ? idx.getX(i) : i);
  const same = new Map();
  const up = []; // union-find over the places of the corners
  const root = (a) => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  const id = new Map();
  const corner = (v) => {
    let q = id.get(v);
    if (q === undefined) {
      const k = `${Math.round(pos.getX(v) * 500)},${Math.round(pos.getY(v) * 500)},${Math.round(pos.getZ(v) * 500)}`;
      q = same.get(k);
      if (q === undefined) same.set(k, (q = up.push(up.length) - 1));
      id.set(v, q);
    }
    return q;
  };
  for (let i = 0; i < n; i += 3) {
    const a = root(corner(at(i)));
    up[root(corner(at(i + 1)))] = a;
    up[root(corner(at(i + 2)))] = root(a);
  }
  const out = new Map();
  for (let i = 0; i < n; i += 3) {
    const r = root(corner(at(i)));
    let q = out.get(r);
    if (!q) out.set(r, (q = { mesh, tris: [], box: new THREE.Box3() }));
    for (let j = 0; j < 3; j++) {
      const v = at(i + j);
      q.tris.push(v);
      q.box.expandByPoint(_v.fromBufferAttribute(pos, v).applyMatrix4(mesh.matrixWorld));
    }
  }
  return [...out.values()].map((q) => ({ ...q, c: q.box.getCenter(new THREE.Vector3()), min: q.box.min.y }));
}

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
    this.world = null; // world.js: what stands where before and after (main.js sets it)
    this.album = {}; // key -> { before, after }: pictures (data URLs)
    this.photo = null; // (camera, width, height) => data URL (main.js)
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
      o?.traverse((m) => {
        if (!m.isMesh || m.material.name !== 'M_ZT_Flood') return;
        m.material = freshOf(m.material); // water stays blue in the dry valley: everyone sees what has happened to it
        m.material.color.set('#3a9cc4');
        m.material.opacity = 0.9;
      });
    }
    this.loose = new LooseButterflies();
    scene.add(this.loose.mesh);

    const m = this.data.maolin;
    const cars = (m?.cars ?? []).map((_, i) => island.getObjectByName(`Z7_Play_Car_${i + 1}`));
    this.traffic = cars.length && cars.every(Boolean) ? new Traffic(cars, m) : null;
    this.stream = m && butterflies ? butterflies.stream('Z7_Stream_Butterflies', m.stream.map(V), 0.2, this.traffic && this.lowWay(m.stream.map(V))) : null;
    if (this.stream && this.traffic) {
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      for (const c of this.traffic.cars) {
        box.makeEmpty(); // half its length, in its own axes
        c.o.traverse((m) => m.isMesh && (m.geometry.computeBoundingBox(), box.union(m.geometry.boundingBox)));
        c.long = box.getSize(v).x / 2 + 0.1;
      }
      this.stream.cars = this.traffic.cars;
      this.stream.onHit = (p) => this.now?.key === 'maolin' && this.sound?.play('hit', { at: p }); // heard only while one is looking
    }

    // ---- the page's elements
    this.el = document.getElementById('play');
    this.name = this.el.querySelector('.name');
    this.zh = this.el.querySelector('.zh');
    this.en = this.el.querySelector('.en');
    this.row = this.el.querySelector('.row');
    this.range = this.el.querySelector('.range');
    this.cmp = this.el.querySelector('.cmp');
    this.marks = document.getElementById('play-marks');
    this.el.querySelector('.leave').addEventListener('click', () => this.leave());
    this.pins = []; // { el, p } things to tap in the scene
    this.hands = new Hands(this); // building, turning, pulling, watering… (hands.js)
    this.beats = []; // sounds that come again and again (again)
    this.extras = []; // what a scene adds to the park for a while
    this.badges = []; // { el, at } words and arrows that go along with something in the scene
    this.help = this.el.querySelector('.guide');
    this.moving = []; // models that move by themselves (alive)
    for (const s of this.spots) s.play.setup?.(this);
    this.pools = null; // traits.js: drops of water (main.js sets it)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.state === 'on') this.leave();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && this.state === 'on' && document.activeElement?.tagName !== 'BUTTON') this.row.querySelector('button')?.click();
    });
    this.doneLabel = '繼續逛'; // the button after the last sentence
    this.finished = false; // seen to its end this time?
    this.onLeave = null; // (spot, finished)
  }

  /** the zone key ('maolin') of a label's zone ('Z7_Maolin'), if it has a play */
  keyOf(zone) {
    const key = zone.split('_')[1].toLowerCase();
    return this.spots.some((s) => s.key === key) ? key : null;
  }

  /** the way of the purple crows without a net: down over the grass and straight across the lanes, no higher than a car */
  lowWay(points) {
    const curve = new THREE.CatmullRomCurve3(points);
    const out = [];
    const n = 34;
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n);
      let y = this.walk.height(p.x, p.z);
      let d = Infinity;
      for (const q of this.traffic.pts) {
        const e = Math.hypot(q.x - p.x, q.z - p.z);
        if (e < d) (d = e), e < 4 && (y = Math.max(q.y, y > q.y + 1.5 ? q.y : y));
      }
      const up = THREE.MathUtils.smoothstep(d, 2.5, 6); // low over the road, a little higher before and after it
      out.push(p.clone().setY(Math.min(p.y, y + 0.42 + 0.6 * up)));
    }
    return out;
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
    this.world?.put(s.key, false); // as it was found, also when it is played again
    this.world?.crowd(s.key);
    this.shot.pos.copy(V(s.data.cam[0]));
    this.shot.look.copy(V(s.data.cam[1]));
    this.want = 'before';
    s.play.before?.(this, s.data);
    try {
      await s.play.script(this, s.data);
    } catch (e) {
      console.error(`scene ${s.key}:`, e); // never keep the visitor in a scene that cannot go on
      return void this.leave();
    }
    this.hands.step(0);
    this.clearExtras();
    this.world?.finish(s.key);
    this.finished = true;
    this.sound?.chime('ending');
    this.snap('after');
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
    this.world?.crowd();
    this.el.classList.remove('on');
    document.body.classList.remove('playing');
    this.onLeave?.(this.now, this.finished);
  }

  /** a picture of the scene from its first camera: 'before' or 'after'; with the second one both are shown side by side */
  snap(which) {
    if (!this.photo) return;
    const key = this.now.key;
    const cam = (this.eye ??= new THREE.PerspectiveCamera(50, SHOT[0] / SHOT[1], 0.12, 600));
    cam.fov = this.fov0;
    cam.position.copy(V(this.now.data.cam[0]));
    cam.lookAt(V(this.now.data.cam[1]));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const shots = (this.album[key] ??= {});
    shots[which] = this.photo(cam, ...SHOT);
    if (which === 'before' || !shots.before) return;
    this.cmp.innerHTML = `<figure><img src="${shots.before}" alt="" /><figcaption>任務前</figcaption></figure><i>▸</i><figure class="now"><img src="${shots.after}" alt="" /><figcaption>任務後</figcaption></figure>`;
    this.cmp.style.display = '';
  }

  /** the colours of the zone come back (at the moment its butterflies get what they need) */
  heal() {
    if (!this.healed) this.sound?.play('heal');
    this.healed = true;
    this.world?.heal(this.now.key);
  }

  /** things of before sink into the ground */
  sink(names, depth, secs = 1.6) {
    return this.tween(secs, (k) => this.rise(names, 1 - k, depth));
  }

  /** everything as the zones are now; a script still waiting for a click never goes on */
  reset() {
    this.healed = false;
    this.tweens = [];
    this.hands.stop();
    this.hands.step(0);
    this.clearExtras();
    for (const p of this.pins) p.el.remove();
    this.pins = [];
    this.row.innerHTML = '';
    this.range.style.display = 'none';
    this.cmp.style.display = 'none';
    this.want = null;
    this.loose.clear();
    for (const [o, b] of this.parts) {
      o.position.copy(b.position);
      o.quaternion.copy(b.quaternion);
      o.scale.copy(b.scale);
      o.visible = b.visible;
    }
    this.world?.putAll();
  }

  // ---------------------------------------------------------------- tools for the scripts
  /** an object of the island by its Blender name, with its original place remembered */
  part(name) {
    const o = this.island.getObjectByName(name);
    if (!o) return null;
    if (!this.parts.has(o)) this.parts.set(o, { position: o.position.clone(), quaternion: o.quaternion.clone(), scale: o.scale.clone(), visible: !UNBUILT.includes(name) });
    return o;
  }

  /** something only this scene needs */
  extra(o) {
    this.scene.add(o);
    this.extras.push(() => (o.removeFromParent(), o.traverse((m) => m.isMesh && m.geometry.dispose())));
    return o;
  }

  clearExtras() {
    for (const f of this.extras) f();
    this.extras = [];
    for (const b of this.badges) b.el.remove();
    this.badges = [];
    this.beats = [];
    this.guide(null);
  }

  /** words, an arrow… over a place that moves: at() gives it (or null: not to be seen). drop() takes them away */
  badge(html, cls, at) {
    const el = document.createElement('div');
    el.className = `badge ${cls}`;
    el.innerHTML = html;
    this.marks.appendChild(el);
    const b = { el, at, drop: () => (el.remove(), (this.badges = this.badges.filter((q) => q !== b))) };
    this.badges.push(b);
    return b;
  }

  /** what to do, in pictures: [[svg, words], …]; null: away with it */
  guide(list) {
    this.help.innerHTML = (list ?? []).map(([pic, words]) => `<div>${pic}<span>${words}</span></div>`).join('');
    this.help.style.display = list ? '' : 'none';
  }

  /** A model that moves by itself, from now on: fn(v, t) shifts a corner v of the parts of these materials. v is counted from
   *  the object's own place: x east, y up, z south */
  alive(name, test, fn) {
    const o = this.part(name);
    const parts = [];
    o?.traverse((m) => {
      if (!m.isMesh || !test.test(m.material.name)) return;
      const pos = (m.geometry.attributes.position = m.geometry.attributes.position.clone());
      const at = Float32Array.from({ length: pos.count * 3 }, (_, i) => pos.getComponent((i / 3) | 0, i % 3));
      pos.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      parts.push({ pos, at });
    });
    if (parts.length) this.moving.push({ o, parts, fn });
  }

  /** fn() every so many seconds until the scene ends or the function it gives is called; it keeps time with the models that
   *  move by themselves (alive), whose fn(v, t) sees the same clock */
  again(every, fn, shift = 0) {
    const b = { every, fn, shift, n: Math.floor(((this.age ?? 0) + shift) / every) };
    this.beats.push(b);
    return () => (this.beats = this.beats.filter((q) => q !== b));
  }

  stir(dt) {
    this.age = (this.age ?? 0) + dt;
    for (const b of this.beats) {
      const n = Math.floor((this.age + b.shift) / b.every);
      if (n !== b.n) (b.n = n), b.fn();
    }
    for (const { o, parts, fn } of this.moving) {
      if (!o.visible || this.camera.position.distanceToSquared(o.getWorldPosition(_v)) > 26 * 26) continue;
      for (const { pos, at } of parts) {
        for (let i = 0; i < pos.count; i++) {
          fn(_v.fromArray(at, i * 3), this.age);
          pos.setXYZ(i, _v.x, _v.y, _v.z);
        }
        pos.needsUpdate = true;
      }
    }
  }

  /** what the visitor plants keeps its colours, also while the zone round it is still dry (until the scene ends) */
  fresh(names) {
    for (const n of [names].flat()) {
      this.part(n)?.traverse((m) => {
        if (!m.isMesh) return;
        const own = m.material;
        m.material = freshOf(own);
        this.extras.push(() => (m.material = own));
      });
    }
  }

  /** An object in pieces that come one by one (a cone, a tree, a bed of flowers…): [{ p: its foot, set(0..1), show(secs) }].
   *  by: the material (a test for its name) that has one part in each piece; or bins: so many slices along the axis
   *  'x', 'y' (north) or 'z' (up). only: the materials that take part, the rest just stands there. fresh: see above. The whole object is
   *  hidden meanwhile and comes back at the end (clearExtras, then world.js). */
  pieces(name, { by, bins, axis = 'x', only, join = 0.35, fresh = false }) {
    const root = this.part(name);
    if (!root) return [];
    if (fresh) this.fresh(name);
    const parts = []; // connected parts of the meshes: { mesh, tris, c: middle, min }
    const rest = new THREE.Group();
    root.updateWorldMatrix(true, true);
    root.traverse((m) => {
      if (!m.isMesh) return;
      const joins = !only || only.test(m.material.name);
      if (!joins) rest.add(like(m, m.geometry));
      if (joins || by?.test(m.material.name)) parts.push(...split(m).map((q) => ({ ...q, still: !joins })));
    });
    const of = { x: (c) => c.x, y: (c) => -c.z, z: (c) => c.y }[axis];
    let feet = [];
    if (by) {
      for (const q of parts) {
        if (!by.test(q.mesh.material.name)) continue;
        const f = feet.find((o) => Math.hypot(o.x - q.c.x, o.z - q.c.z) < join);
        if (f) f.y = Math.min(f.y, q.min);
        else feet.push(q.c.clone().setY(q.min));
      }
      feet.sort((a, b) => of(a) - of(b));
      for (let i = parts.length; i--; ) if (parts[i].still) parts.splice(i, 1); // they only say where the pieces are
    } else {
      const lo = Math.min(...parts.map((q) => of(q.c)));
      const hi = Math.max(...parts.map((q) => of(q.c))) + 1e-4;
      feet = Array.from({ length: bins }, () => null);
      for (const q of parts) q.bin = Math.floor(((of(q.c) - lo) / (hi - lo)) * bins);
    }
    const list = feet.map((p) => ({ p, tris: new Map(), box: new THREE.Box3() }));
    for (const q of parts) {
      let i = q.bin;
      if (by) {
        let bd = Infinity;
        feet.forEach((f, j) => {
          const d = Math.hypot(f.x - q.c.x, f.z - q.c.z);
          if (d < bd) (bd = d), (i = j);
        });
      }
      const o = list[i];
      if (!o.tris.has(q.mesh)) o.tris.set(q.mesh, []);
      o.tris.get(q.mesh).push(...q.tris);
      o.box.expandByPoint(q.c);
      o.box.min.y = Math.min(o.box.min.y, q.min);
    }
    const all = new THREE.Group();
    all.add(rest);
    const out = [];
    for (const o of list) {
      if (!o.tris.size) continue;
      const g = new THREE.Group();
      for (const [m, tris] of o.tris) {
        const geo = new THREE.BufferGeometry();
        for (const k in m.geometry.attributes) geo.setAttribute(k, m.geometry.attributes[k]);
        geo.setIndex(tris);
        geo.boundingSphere = m.geometry.boundingSphere?.clone() ?? null;
        g.add(like(m, geo));
      }
      const foot = o.p ?? o.box.getCenter(new THREE.Vector3()).setY(o.box.min.y);
      const piece = {
        p: foot,
        group: g,
        on: false,
        set: (k) => {
          g.visible = piece.on = k > 0.01;
          g.scale.setScalar(Math.max(k, 1e-3));
          g.position.copy(foot).multiplyScalar(1 - Math.max(k, 1e-3));
        },
        show: (secs = 0.7) => this.tween(secs, piece.set, pop),
      };
      piece.set(0);
      out.push(piece);
      all.add(g);
    }
    root.parent.add(all);
    root.visible = false;
    this.extras.push(() => (all.removeFromParent(), (root.visible = out.every((q) => q.on))));
    out.rest = rest; // what takes no part
    return out;
  }

  /** the middles of an object's parts of one material: [Vector3] */
  places(name, test, join = 0.3) {
    const out = [];
    const o = this.part(name);
    o?.updateWorldMatrix(true, true);
    o?.traverse((m) => {
      if (!m.isMesh || !test.test(m.material.name)) return;
      for (const q of split(m)) if (!out.some((c) => c.distanceTo(q.c) < join)) out.push(q.c);
    });
    return out;
  }

  /** a group as big as k, about the place c */
  scaleAbout(group, c, k) {
    const s = Math.max(k, 1e-3);
    group.visible = k > 0.01;
    group.scale.setScalar(s);
    group.position.copy(c).multiplyScalar(1 - s);
  }

  /** the pieces come one after another as k goes from 0 to 1 */
  wave(pieces, k) {
    pieces.forEach((q, i) => q.set(ease3(THREE.MathUtils.clamp((k * (pieces.length + 2) - i) / 3, 0, 1))));
  }

  /** drops of water fall on a place */
  water(p, r = 0.4, height = 0.9) {
    this.pools?.sprinkle(p, r, height);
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
    // a line that follows at once (a count) comes without the sound of a card: then one hears what was done
    const now = performance.now();
    if (now - (this.said ?? -1e4) > 2200) this.sound?.play('card', { loud: 0.6 });
    this.said = now;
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
          this.sound?.play('wake');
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
        if (v) this.sound?.play('notch', { rate: 0.85 + 0.4 * (v / max) });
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
    if (this.want === 'before' && this.state === 'on') (this.want = null), this.snap('before');
    this.camera.updateMatrixWorld(); // the camera's last word this frame: the buttons are placed with it
    if (this.busy && this.state !== 'out') this.hands.update(dt);
    for (const b of [...this.badges]) pinTo(b.el, this.busy && this.state !== 'out' ? b.at() : null, this.camera);
    this.stir(dt);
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
