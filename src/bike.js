import * as THREE from 'three';
import { patchMaterial } from './look.js';
import { cloudShade } from './clouds.js';
import { wrap } from './people.js';
import { TOUCH } from './controls.js';

// 蝴蝶單車 (2026-12-28; golf carts before): the public bicycles, eighteen in four stations (zone_extras.py in the .blend).
// E at a bicycle or at the station's screen borrows one, W pedals, S brakes, A / D steer, Space rings the bell; holding
// the mouse button (or a finger) rides toward the pointer. E gets off anywhere, and gives it back when a station is
// near. It follows the ground, slides along walls and trees, and does not climb steps or go into the water. One that was
// left far away is back in a dock by itself after a while.
// All of them are drawn from the parts of the first one (frame, handlebars, two wheels, cranks), one call per colour.

const TOP = 8.4; // units per second on a road (the visitor runs 6.5)
const REVERSE = 1.7;
const PUSH = 4.6; // acceleration
const BRAKE = 10;
const COAST = 1.3; // it rolls on for a good while
const STEER = 1.95; // the sharpest turn, radians per second
const AXLE = 0.29; // the hubs from the middle
const WHEEL = 0.15;
const CRANK = [-0.035, 0.165]; // ahead, up
const FORK = new THREE.Vector3(-0.42, 0.907, 0).normalize(); // the steering axis, through the front hub
const SADDLE = { ahead: -0.12, up: 0.285 };
const HALF = 0.2; // half its width with the rider, and a little room
const ENDS = 0.5; // half its length, with a little room
const SPINE = [0.3, 0, -0.3]; // …as three circles, for trunks and people
const CLEAR = 0.15;
const STEP = 0.3; // higher than this between two places is a step
const OUT = { roll: 1.02, secs: 0.9 }; // backing out of the dock and turning round
const NEAR = 1.3; // this near the shelter it can be given back
const LEFT = 42; // units: an empty bicycle this far from the visitor…
const HOME_AFTER = 12; // …for this long is taken back to a dock
const RIG = { back: 5.4, up: 2.35, ahead: 4.4, lookUp: 0.72 };

// the outline that must stay on open ground: [ahead, right]
const EDGE = [[0, 0], [ENDS, 0], [ENDS * 0.8, HALF], [ENDS * 0.8, -HALF], [0, HALF], [0, -HALF], [-ENDS * 0.8, HALF], [-ENDS * 0.8, -HALF], [-ENDS, 0]];
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);
const Z = new THREE.Vector3(0, 0, 1);
const ease = (t) => t * t * (3 - 2 * t);
const PARTS = ['', '_Steer', '_Front', '_Rear', '_Crank'];

export class Bikes {
  /** park: { island, walk, controls, interact, toast, data (play.json _extras), getHero, setHeading, sound, lawn (grass.bin) } */
  constructor(park) {
    Object.assign(this, park);
    this.driving = null;
    this.panel = document.getElementById('drive');
    this.panel.querySelector('.leave').addEventListener('click', (e) => (e.currentTarget.blur(), this.off()));
    this.panel.querySelector('.bell').addEventListener('click', (e) => (e.currentTarget.blur(), this.sound?.bell()));
    window.addEventListener('keydown', (e) => {
      if (!this.driving || e.repeat) return;
      if (e.code === 'KeyE' && this.sat > 0.4) this.off();
      if (e.code === 'Space') this.sound?.bell();
    });
    this.stations = (this.data.stations ?? []).map((s) => ({
      ...s,
      mid: new THREE.Vector3(s.mid[0], 0, -s.mid[1]),
      docks: s.docks.map(([x, y, z, h], i) => ({ i, station: s.key, pos: new THREE.Vector3(x, z, -y), h: Math.PI / 2 + h })),
      reach: Math.hypot(...[0, 1].map((k) => s.docks.at(-1)[k] - s.docks[0][k])) / 2 + NEAR,
    }));
    this.list = (this.data.bikes ?? []).flatMap((d) => {
      const dock = this.stations.find((s) => s.key === d.station)?.docks[d.dock];
      if (!dock || !this.island.getObjectByName(d.name)) return [];
      return [{ d, dock, home: dock, pos: dock.pos.clone(), h: dock.h, v: 0, steer: 0, pitch: 0, lean: 0, spin: 0, pedal: Math.random() * 6, gas: 0, away: 0, p: new THREE.Vector3() }];
    });
    this.fleet = this.build();
    this.list.forEach((c, i) => {
      c.i = i;
      this.park(c);
      this.pose(c);
      this.interact.add({ p: c.p, near: 1.45, html: () => '<b>蝴蝶單車</b>借一台，免費<kbd>E</kbd>', act: () => this.on(c), when: () => !this.driving && !c.glide });
    });
    this.send();
    // at a station's screen: the nearest bicycle in its docks
    for (const s of this.stations) {
      const p = new THREE.Vector3(s.desk[0], s.desk[2] + 2.05, -s.desk[1]);
      const free = () => this.list.filter((c) => c.dock?.station === s.key).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
      this.interact.add({
        p,
        near: 2.2,
        first: 1.3,
        html: () => `<b>單車站</b>${free() ? '借一台，免費' : '單車都借出去了'}<kbd>E</kbd>`,
        act: () => {
          const c = free();
          if (c) this.on(c);
          else this.toast('這一站的單車都借出去了，到下一站看看吧', 4);
        },
        when: () => !this.driving,
      });
    }
  }

  /** the drawn fleet: the first bicycle's parts, as many times as there are bicycles; the others' objects go */
  build() {
    const n = this.list.length;
    const group = new THREE.Group();
    group.name = 'Bikes';
    const parts = {};
    this.island.updateMatrixWorld(true);
    const own = new Map();
    PARTS.forEach((tag, k) => {
      const node = n && this.island.getObjectByName(this.list[0].d.name + tag);
      parts[k] = [];
      if (!node) return;
      const back = new THREE.Matrix4().compose(node.getWorldPosition(new THREE.Vector3()), node.getWorldQuaternion(new THREE.Quaternion()), ONE).invert();
      node.traverse((m) => {
        if (!m.isMesh) return;
        // the visitor sits on it: it must not thin out in front of the camera as trees do
        if (!own.has(m.material)) own.set(m.material, patchMaterial(m.material.clone(), cloudShade));
        const mesh = new THREE.InstancedMesh(m.geometry, own.get(m.material), n);
        mesh.userData.rel = new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld);
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.receiveShadow = true;
        parts[k].push(mesh);
        group.add(mesh);
      });
    });
    for (const c of this.list) for (const tag of PARTS) this.island.getObjectByName(c.d.name + tag)?.removeFromParent();
    this.island.add(group);
    this.meshes = group.children;
    return parts;
  }

  send() {
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  /** what the visitor needs room for: the others step aside for it */
  get room() {
    return this.driving ? 1.05 : 0.6;
  }

  // ---------------------------------------------------------------- docks
  /** a dock with no bicycle in it: the nearest to p, of one station or of all */
  freeDock(p, station = null) {
    const taken = new Set(this.list.map((c) => c.dock));
    return this.stations.filter((s) => !station || s === station).flatMap((s) => s.docks).filter((d) => !taken.has(d)).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
  }

  /** the station whose shelter it stands at, if a dock is free there */
  stationNear(c) {
    return this.stations.find((s) => Math.hypot(s.mid.x - c.pos.x, s.mid.z - c.pos.z) < s.reach && this.freeDock(c.pos, s)) ?? null;
  }

  // ---------------------------------------------------------------- on and off
  /** a parked bicycle is something to walk round */
  park(c) {
    const f = [Math.sin(c.h), Math.cos(c.h)];
    c.solids = SPINE.map((a) => this.walk.addSolid(c.pos.x + f[0] * a, c.pos.z + f[1] * a, 0.16));
  }

  on(c) {
    c.solids.forEach((s) => this.walk.removeSolid(s));
    c.solids = [];
    this.driving = c;
    this.sat = 0;
    c.trail = [];
    c.escape = null;
    c.v = c.steer = c.gas = 0;
    if (c.dock) {
      // out of the dock backwards, then round to face the road
      c.out = { t: 0, x: c.pos.x, z: c.pos.z, h: c.h };
      c.dock = null;
    }
    this.bumped = 0;
    this.controls.rig = RIG;
    this.controls.holding = false;
    this.panel.classList.add('on');
    document.body.classList.add('driving');
    this.sound?.chime('card');
    if (!this.told) this.toast(TOUCH ? '按住畫面，往手指的方向騎；放開會慢慢停下來' : '<b>W</b> 踩踏板　<b>S</b> 煞車　<b>A D</b> 轉彎　<b>空白鍵</b> 按鈴　<b>E</b> 下車', 7);
    this.told = true;
  }

  /** the first second: true while it is wheeled out of the dock */
  wheelOut(dt, c) {
    const o = c.out;
    if (!o) return false;
    o.t = Math.min(1, o.t + dt / OUT.secs);
    const back = ease(Math.min(1, o.t / 0.6)) * OUT.roll;
    const x = o.x - Math.sin(o.h) * back;
    const z = o.z - Math.cos(o.h) * back;
    c.went = -Math.hypot(x - c.pos.x, z - c.pos.z);
    c.pos.x = x;
    c.pos.z = z;
    c.h = o.h + Math.PI * ease(Math.max(0, (o.t - 0.4) / 0.6));
    if (o.t >= 1) {
      c.h = wrap(c.h);
      c.out = null;
    }
    return true;
  }

  /** step off on its left (or wherever there is room); at a station it goes back into a dock */
  off(quiet = false) {
    const c = this.driving;
    if (!c) return;
    this.driving = null;
    c.v = c.steer = c.gas = 0;
    c.away = 0;
    c.out = c.escape = null;
    this.controls.rig = null;
    this.panel.classList.remove('on');
    document.body.classList.remove('driving');
    const was = { x: c.pos.x, y: c.pos.y, z: c.pos.z, h: c.h };
    const station = this.stationNear(c);
    if (station) {
      c.dock = this.freeDock(c.pos, station);
      c.glide = { t: 0, from: { pos: c.pos.clone(), h: c.h } };
      const at = { pos: c.dock.pos, h: c.dock.h };
      c.pos.copy(at.pos); // its place is taken at once…
      c.h = at.h;
      this.park(c);
      c.pos.copy(c.glide.from.pos); // …and it rolls there by itself
      c.h = c.glide.from.h;
      if (!quiet) this.toast('還車成功，謝謝你！', 3);
    } else this.park(c);
    const hero = this.getHero();
    if (!quiet) this.sound?.chime('card');
    for (const [a, r] of [[0, -0.62], [0, 0.62], [-0.95, 0], [0.95, 0], [-0.9, -0.6], [-0.9, 0.6], [0, -1.1], [0, 1.1]]) {
      const x = was.x + Math.sin(was.h) * a - Math.cos(was.h) * r;
      const z = was.z + Math.cos(was.h) * a + Math.sin(was.h) * r;
      if (this.walk.open(x, z) < 0.6 || this.walk.solidAt(x, z) || Math.abs(this.walk.height(x, z) - was.y) > 0.5) continue;
      hero.position.set(x, this.walk.height(x, z), z);
      this.setHeading(was.h);
      return;
    }
    const p = this.walk.nearestWalkable(was.x, was.z);
    if (p) hero.position.set(p.x, this.walk.height(p.x, p.z), p.z);
  }

  /** an empty bicycle is taken back: to its own dock, or the nearest free one */
  sendHome(c) {
    c.solids.forEach((s) => this.walk.removeSolid(s));
    c.dock = this.list.some((b) => b.dock === c.home) ? this.freeDock(c.home.pos) : c.home;
    c.pos.copy(c.dock.pos);
    c.h = c.dock.h;
    c.pitch = c.lean = c.away = 0;
    this.park(c);
    this.pose(c);
  }

  // ---------------------------------------------------------------- riding
  /** gas -1..1, wheel -1 (left)..1 (right) from the keys or the held pointer */
  input(c) {
    const k = this.controls;
    let gas = (k.is('forward') ? 1 : 0) - (k.is('back') ? 1 : 0);
    let wheel = (k.is('right') ? 1 : 0) - (k.is('left') ? 1 : 0);
    if (!gas && !wheel && k.holding) {
      const d = k.direction(c.pos);
      if (d.x || d.z) {
        const turn = wrap(Math.atan2(d.x, d.z) - c.h);
        wheel = THREE.MathUtils.clamp(-turn * 1.8, -1, 1);
        gas = Math.abs(turn) > 2 ? 0.35 : 1 - 0.5 * Math.min(1, Math.abs(turn));
      }
    }
    return { gas, wheel };
  }

  /** the place nearest to (x, z) where its whole outline is on open ground and clear of trunks, or null */
  fits(x, z, h) {
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const p = { x, z };
    for (let round = 0; round < 5; round++) {
      let clear = true;
      for (const [a, r] of EDGE) {
        const px = p.x + fx * a - fz * r;
        const pz = p.z + fz * a + fx * r;
        const o = this.walk.open(px, pz);
        if (o >= 0.5) continue;
        clear = false;
        const e = 0.1;
        let gx = this.walk.open(px + e, pz) - this.walk.open(px - e, pz);
        let gz = this.walk.open(px, pz + e) - this.walk.open(px, pz - e);
        let g = Math.hypot(gx, gz);
        if (g < 1e-3) (gx = p.x - px), (gz = p.z - pz), (g = Math.hypot(gx, gz) || 1); // deep in: toward its middle
        p.x += (gx / g) * 0.07;
        p.z += (gz / g) * 0.07;
      }
      for (const a of SPINE) {
        const px = p.x + fx * a;
        const pz = p.z + fz * a;
        const s = this.walk.solidAt(px, pz, CLEAR);
        if (!s) continue;
        clear = false;
        const d = Math.hypot(px - s.x, pz - s.z) || 1e-3;
        const out = s.r + CLEAR - d + 0.005;
        p.x += ((px - s.x) / d) * out;
        p.z += ((pz - s.z) / d) * out;
      }
      if (clear) return p;
    }
    return null;
  }

  drive(dt, c) {
    if (this.wheelOut(dt, c) || this.rollBack(dt, c)) return;
    const { gas, wheel } = this.input(c);
    c.gas = gas;
    if (gas > 0) c.v += (c.v < 0 ? BRAKE : PUSH * gas * (1 - 0.55 * Math.max(0, c.v / TOP))) * dt;
    else if (gas < 0) c.v -= (c.v > 0 ? BRAKE : PUSH * 0.6) * dt;
    else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), COAST * dt);
    // slower off the road, and in a tight bend
    const top = (this.onRoad(c.pos.x, c.pos.z) ? TOP : TOP * 0.7) * (1 - 0.25 * Math.abs(c.steer));
    if (c.v > top) c.v += (top - c.v) * Math.min(1, dt * 2.5);
    c.v = Math.max(-REVERSE, c.v);
    c.steer += (wheel - c.steer) * Math.min(1, dt * (wheel ? 5 : 8));
    const grip = Math.min(1, Math.abs(c.v) / 2.4) * (1 - 0.35 * Math.min(1, Math.abs(c.v) / TOP));
    const turn = -c.steer * STEER * grip * Math.sign(c.v || 1) * dt;

    const n = Math.max(1, Math.ceil((Math.abs(c.v) * dt) / 0.12));
    const x0 = c.pos.x;
    const z0 = c.pos.z;
    let bump = false;
    for (let i = 0; i < n; i++) {
      let h = c.h + turn / n;
      const d = (c.v * dt) / n;
      let p = this.fits(c.pos.x + Math.sin(h) * d, c.pos.z + Math.cos(h) * d, h);
      if (!p) (h = c.h), (p = this.fits(c.pos.x + Math.sin(h) * d, c.pos.z + Math.cos(h) * d, h)); // no room to turn: straight on
      if (!p || !this.even(c.pos.x, c.pos.z, p.x, p.z, h, Math.sign(c.v))) {
        bump = true;
        break;
      }
      c.pos.x = p.x;
      c.pos.z = p.z;
      c.h = h;
    }
    const went = (c.pos.x - x0) * Math.sin(c.h) + (c.pos.z - z0) * Math.cos(c.h);
    const should = c.v * dt;
    if (bump) c.v = -c.v * 0.15;
    else if (Math.abs(should) > 0.01 && went / should < 0.75) c.v *= 1 - Math.min(0.9, dt * 4); // scraping along something
    this.bumped = bump && Math.abs(should) > 0 ? this.bumped + 1 : Math.max(0, this.bumped - dt * 2);
    if (this.bumped > 8 && !this.warned) {
      this.warned = true;
      this.toast('這裡騎不過去：往旁邊繞一下，或下車走過去', 5);
      setTimeout(() => (this.warned = false), 12000);
    }
    c.went = went;
    this.jam(dt, c, bump, gas);
  }

  /** wedged in: it cannot go on nor back. Then it rolls back a little the way it came, which was free */
  jam(dt, c, bump, gas) {
    const t = (c.trail ??= []);
    const last = t.at(-1);
    if (!last || Math.hypot(c.pos.x - last.x, c.pos.z - last.z) > 0.5) {
      t.push({ x: c.pos.x, z: c.pos.z, h: c.h });
      if (t.length > 24) t.shift();
      c.hits = { on: 0, back: 0 };
    }
    if (bump) c.hits[gas < 0 ? 'back' : 'on'] += 1;
    if (c.hits.on > 4 && c.hits.back > 4 && t.length > 4) {
      c.escape = t.splice(-4).reverse();
      c.hits = { on: 0, back: 0 };
    }
  }

  /** rolling back along the trail; true while it does */
  rollBack(dt, c) {
    const to = c.escape?.[0];
    if (!to) return false;
    const dx = to.x - c.pos.x;
    const dz = to.z - c.pos.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 1.6 * dt);
    if (d > 1e-3) (c.pos.x += (dx / d) * step), (c.pos.z += (dz / d) * step);
    c.h += wrap(to.h - c.h) * Math.min(1, dt * 6);
    c.v = 0;
    c.went = -step;
    if (d - step < 0.02) {
      c.h = to.h;
      c.escape.shift();
    }
    return true;
  }

  /** paving or a road, not lawn (grass.bin: its alpha is where grass grows) */
  onRoad(x, z) {
    const c = this.walk.cell(x, z);
    return c >= 0 && this.lawn[c * 4 + 3] < 128;
  }

  /** no step between here and there under the leading axle */
  even(ax, az, bx, bz, h, way) {
    const f = AXLE * (way || 1);
    const a = this.walk.height(ax + Math.sin(h) * f, az + Math.cos(h) * f);
    const b = this.walk.height(bx + Math.sin(h) * f, bz + Math.cos(h) * f);
    return Math.abs(b - a) < STEP;
  }

  // ---------------------------------------------------------------- every frame
  update(dt, free) {
    const hero = this.getHero();
    for (const c of this.list) {
      if (c === this.driving) continue;
      if (c.glide) {
        const g = c.glide;
        g.t = Math.min(1, g.t + dt / 0.7);
        const k = ease(g.t);
        const x = c.pos.x;
        const z = c.pos.z;
        c.pos.lerpVectors(g.from.pos, c.dock.pos, k);
        c.h = g.from.h + wrap(c.dock.h - g.from.h) * k;
        c.pitch *= 1 - k;
        c.lean *= 1 - k;
        c.went = Math.hypot(c.pos.x - x, c.pos.z - z);
        if (g.t >= 1) (c.glide = null), (c.h = c.dock.h);
        this.pose(c);
        continue;
      }
      if (c.dock) continue;
      const d = Math.hypot(c.pos.x - hero.position.x, c.pos.z - hero.position.z);
      c.away = d > LEFT ? c.away + dt : 0;
      if (c.lean !== STAND) (c.lean = STAND), this.pose(c);
      if (c.away > HOME_AFTER) this.sendHome(c);
    }
    const c = this.driving;
    if (c) {
      this.sat += dt;
      if (free) this.drive(dt, c);
      else (c.v = 0), (c.went = 0), (c.gas = 0);
      this.settle(c, dt);
      if (c.gas > 0 && c.went > 0) c.pedal += c.went * PEDAL;
      this.pose(c);
      // the visitor on the saddle
      _v.set(0, SADDLE.up - 0.1 * (hero.userData.size ?? 1), SADDLE.ahead).applyQuaternion(this.tilt(c));
      hero.position.copy(c.pos).add(_v);
      hero.quaternion.copy(_q);
      const kmh = Math.round(Math.abs(c.v) * 2 * 3.6 * 0.38); // the park's scale is a walk in slow motion: say what a bicycle would show
      if (kmh !== this.kmh) this.panel.querySelector('output').textContent = this.kmh = kmh;
      const back = !!this.stationNear(c);
      if (back !== this.back) this.panel.querySelector('.leave').innerHTML = `${(this.back = back) ? '還車' : '下車'} <kbd>E</kbd>`;
    }
    this.sound?.bicycle(dt, c ? Math.abs(c.v) : 0, !!c && c.gas <= 0);
    this.send();
  }

  /** the rider's part of it, for character.js */
  get rider() {
    const c = this.driving;
    return c && { pedal: c.pedal + Math.PI, steer: c.steer };
  }

  /** the wheels on the ground: height, nose up or down; it leans into the bend */
  settle(c, dt) {
    const fx = Math.sin(c.h);
    const fz = Math.cos(c.h);
    const front = this.walk.height(c.pos.x + fx * AXLE, c.pos.z + fz * AXLE);
    const rear = this.walk.height(c.pos.x - fx * AXLE, c.pos.z - fz * AXLE);
    const k = Math.min(1, dt * 12);
    c.pos.y += ((front + rear) / 2 - c.pos.y) * k;
    c.pitch += (Math.atan2(front - rear, AXLE * 2) - c.pitch) * k;
    c.lean += (c.steer * Math.min(1, Math.abs(c.v) / 6) * 0.3 - c.lean) * Math.min(1, dt * 5);
  }

  /** its turn as a quaternion for something that faces +z */
  tilt(c) {
    _e.set(-c.pitch, c.h, c.lean, 'YXZ');
    return _q.setFromEuler(_e);
  }

  /** one part of bicycle c, at (ahead, up) of its frame q and turned by r in it */
  put(c, part, ahead, up, q, r) {
    _v.set(ahead, up, 0).applyQuaternion(q).add(c.pos);
    _m.compose(_v, r.premultiply(q), ONE);
    for (const mesh of this.fleet[part]) mesh.setMatrixAt(c.i, _w.multiplyMatrices(_m, mesh.userData.rel));
  }

  pose(c) {
    // the model's nose is +x: a quarter turn from the figure's +z
    const q = _f.copy(this.tilt(c)).multiply(QUARTER);
    c.spin += (c.went ?? 0) / WHEEL;
    c.went = 0;
    const turn = _t.setFromAxisAngle(FORK, -c.steer * 0.42);
    this.put(c, 0, 0, 0, q, _r.identity());
    this.put(c, 1, AXLE, WHEEL, q, _r.copy(turn));
    this.put(c, 2, AXLE, WHEEL, q, _r.setFromAxisAngle(Z, -c.spin).premultiply(turn));
    this.put(c, 3, -AXLE, WHEEL, q, _r.setFromAxisAngle(Z, -c.spin));
    this.put(c, 4, CRANK[0], CRANK[1], q, _r.setFromAxisAngle(Z, -c.pedal));
    c.p.set(c.pos.x, c.pos.y + 0.85, c.pos.z);
  }
}

const PEDAL = 1 / (WHEEL * 2.6); // radians of the cranks for a unit of road
const STAND = -0.09; // left on its kickstand it leans a little to the left
const QUARTER = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const _w = new THREE.Matrix4();
const _f = new THREE.Quaternion();
const _t = new THREE.Quaternion();
