import * as THREE from 'three';

// Going on board (2026-12-29): the ferry round the island, a boat on 日月潭, a balloon over the mountains and the Ferris
// wheel. Each has a place where one gets on (a button, interact.js); a ripple (travel.js) puts the visitor on board, the
// thing goes on its way, and at the end, or at "下船", a ripple puts them back where they came from.
// On board the camera is ours: it goes with the ride, turns when one drags the picture, and has two or three views.

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const smooth = (t) => t * t * (3 - 2 * t);
const v3 = ([x, y, z]) => new THREE.Vector3(x, z, -y); // Blender -> three
const TAU = Math.PI * 2;

// views: r how far, up how high the camera aims over the feet, yaw from the ride's own direction (0: from behind),
// pitch down; eye: through the visitor's own eyes; whole: about the middle of the thing
const BESIDE = { r: 2.7, up: 0.75, yaw: 0.9, pitch: 0.2 };
const EYE = { eye: true, r: 0, up: 0.72, yaw: 0, pitch: 0.1 };

// the lake boat's round (Blender x, y): from the jetty south about 拉魯島, up the west side and back along the north shore
// (the hull keeps clear of the banks and the jetty all the way: checked against water.bin)
const LAKE = [[-11.4, 11], [-12.4, 9.1], [-14.6, 7.6], [-17.2, 7.2], [-19.4, 8.4], [-21.6, 10], [-23.4, 11.8], [-23.8, 13.6], [-22.6, 15], [-20.4, 15], [-18.2, 14.8]];
// the balloon's (x, y, height of its middle): from its field over 玉山 to 日月潭, north to 拉拉山 and back along the coast
const SKYWAY = [[33.9, 25.2, 4.27], [33.9, 25.2, 7], [36.5, 23, 13], [36, 10, 20], [25, -4, 26], [6, -9, 30], [-10, 2, 29], [-15, 20, 27], [-4, 40, 26], [14, 54, 25], [32, 52, 21], [42, 40, 15], [37.5, 28.5, 9.5], [33.9, 25.2, 7], [33.9, 25.2, 4.27]];

export class Rides {
  constructor({ island, data, motion, ships, interact, travel, controls, camera, scene, labels, sound, walk, getHero, setHeading, toast }) {
    Object.assign(this, { motion, ships, travel, controls, camera, scene, labels, sound, walk, getHero, setHeading, toast });
    this.now = null;
    this.k = 0;
    this.seat = new THREE.Vector3();
    this.turn = { yaw: 0, pitch: 0 };
    this.el = document.getElementById('ride');
    this.what = this.el.querySelector('.what');
    this.leave = this.el.querySelector('.leave');
    this.leave.addEventListener('click', () => (this.leave.blur(), this.end()));
    this.el.querySelector('.view').addEventListener('click', (e) => (e.currentTarget.blur(), this.view((this.v + 1) % this.now.views.length)));
    window.addEventListener('keydown', (e) => e.code === 'Escape' && this.now && this.end());
    this.drag();
    const get = (n) => island.getObjectByName(n);
    this.list = [];
    const add = (r) => {
      if (!r.obj) return;
      this.list.push(r);
      r.floor = r.spot[1] ?? walk.height(r.spot[0], r.spot[2]);
      const p = new THREE.Vector3(r.spot[0], r.floor + 1.35, r.spot[2]);
      r.button = interact.add({ p, near: r.near ?? 2.6, html: () => `<b>${r.go}</b>${r.say}`, act: () => this.board(r) });
    };

    const ferry = ships?.list.find((b) => b.o.name === 'Sea_Ferry');
    if (ferry && data.pier) {
      const [x, y, z] = data.pier.at;
      const dock = ships.nearest(x + 6, -(y - 3));
      add({
        key: 'ferry', name: '環島渡輪', go: '搭渡輪', say: '繞台灣一圈', out: '下船', obj: ferry.o, spot: [x, z, -y], face: Math.PI / 2, near: 3,
        // the bow, the island to starboard: one looks over the rail at it
        seat: [4.7, 0, 0], look: -Math.PI / 2, middle: 2.6,
        views: [{ ...BESIDE, r: 3.3, yaw: 0.45, pitch: 0.16 }, { r: 19, up: 2, yaw: 2.2, pitch: 0.24, whole: true }, EYE],
        start: () => {
          ships.shift(dock - ships.where(ferry));
          this.went = 0;
          ships.pace = 0;
        },
        move: (dt) => {
          const left = ships.len - this.went;
          const want = Math.min(8.5, 0.6 + this.t * 1.1, 0.5 + left * 0.16);
          ships.pace += (want - ships.pace) * Math.min(1, dt * 1.5);
          this.went += ships.pace * dt;
          return this.went >= ships.len - 0.5;
        },
        stop: () => (ships.pace = null),
      });
    }

    const boat = motion.floaters.find((f) => f.o.name === 'Z3_Lake_Boat_2');
    if (boat) {
      const line = curve(LAKE.map(([x, y]) => [x, y, 0]), false);
      // the other boats make room: one goes west, whoever is still in the way stays ashore
      const others = motion.floaters.filter((f) => f.kind === 'boat' && f !== boat).map((f) => ({ f, p: f.p.clone() }));
      const room = (f) => LAKE.every(([x, y]) => Math.hypot(f.p.x - x, f.p.z + y) > 3.9);
      add({
        key: 'lake', name: '日月潭遊湖船', go: '搭遊湖船', say: '在日月潭繞一圈', out: '下船', obj: boat.o, spot: [-13.6, null, -14.1], face: 0,
        seat: [0, 0, 1.55], look: 0, middle: 0.6,
        views: [{ ...BESIDE, r: 3, yaw: 0.75, pitch: 0.2 }, { r: 8, up: 0.6, yaw: 0.7, pitch: 0.34, whole: true }, EYE],
        start: () => {
          boat.held = true;
          for (const { f } of others) {
            if (!room(f) && f.p.x < -23) f.p.set(-29, f.p.y, -16);
            f.o.visible = room(f);
          }
        },
        move: () => {
          const T = 46;
          const u = smooth(Math.min(1, this.t / T)) * 0.35 + Math.min(1, this.t / T) * 0.65;
          line.getPointAt(u, _a);
          line.getTangentAt(u, _b);
          boat.o.position.set(_a.x, boat.p.y + 0.02 * Math.sin(this.t * 1.1), _a.z);
          boat.o.rotation.set(0.012 * Math.sin(this.t * 0.9), Math.atan2(_b.x, _b.z), 0.02 * Math.sin(this.t * 1.3), 'YXZ'); // the bow is local +z
          return this.t >= T;
        },
        stop: () => {
          boat.held = false;
          for (const { f, p } of others) {
            f.p.copy(p);
            f.o.visible = true;
          }
        },
      });
    }

    const balloon = motion.floaters.find((f) => f.o.name === 'Z8_Balloon_1');
    if (balloon && data.balloon_pad) {
      const [x, y, z] = data.balloon_pad.at;
      const line = curve(SKYWAY, false);
      const fog = [scene.fog.near, scene.fog.far];
      add({
        key: 'balloon', name: '蝴蝶谷熱氣球', go: '搭熱氣球', say: '從天上看台灣', out: '降落', obj: balloon.o, spot: [x, z, -y], face: Math.PI, near: 3.2,
        seat: [0, -3.87, 0.1], fixed: true, look: 0, middle: -0.4,
        views: [{ ...BESIDE, r: 3.4, up: 0.55, yaw: 0.5, pitch: 0.2 }, { r: 17, up: 0, yaw: 0.5, pitch: 0.12, whole: true }, { ...EYE, pitch: 0.35 }],
        start: () => {
          balloon.held = true;
          labels.only = new Set(['zone']);
        },
        move: (dt) => {
          const T = 78;
          const u = Math.min(1, this.t / T);
          line.getPointAt(0.12 * smooth(u) + 0.88 * u, _a);
          const s = Math.min(1, this.t / 6, (T - this.t) / 6);
          balloon.o.position.set(_a.x, _a.y + 0.12 * Math.sin(this.t * 0.8) * Math.max(0, s), _a.z);
          line.getTangentAt(Math.min(0.999, 0.12 * smooth(u) + 0.88 * u), _b);
          // it turns slowly the way it drifts
          const h = Math.atan2(_b.x, _b.z);
          if (Math.hypot(_b.x, _b.z) > 0.2) this.drift += Math.atan2(Math.sin(h - this.drift), Math.cos(h - this.drift)) * Math.min(1, dt * 0.5);
          balloon.o.quaternion.setFromAxisAngle(UP, this.drift);
          const high = Math.max(0, _a.y - 6);
          scene.fog.near = fog[0] + high * 5;
          scene.fog.far = fog[1] + high * 14;
          return this.t >= T;
        },
        stop: () => {
          balloon.held = false;
          balloon.o.quaternion.copy(balloon.q);
          labels.only = null;
          [scene.fog.near, scene.fog.far] = fog;
        },
      });
    }

    const cabin = get('Z1_Miramar_Ride_Cabin');
    const wheel = motion.wheel;
    if (cabin && wheel) {
      motion.cabin = { o: cabin, hub: wheel.o.position.clone(), z: cabin.position.z, r: wheel.o.position.y - cabin.position.y };
      add({
        key: 'wheel', name: '美麗華摩天輪', go: '搭摩天輪', say: '轉到最高點看台北', out: '下車', obj: cabin, spot: [43.6, null, -107.6], face: Math.PI, near: 3.4,
        seat: [0, -0.46, 0.05], fixed: true, look: 0, middle: 0,
        views: [{ ...BESIDE, r: 2.8, up: 0.5, yaw: 2.4, pitch: 0.12 }, { ...EYE, pitch: 0.16 }, { r: 13, up: 0, yaw: 0.45, pitch: 0.05, hub: true }],
        start: () => {
          motion.wheelTurn = 0;
          motion.wheelPace = TAU / 48;
        },
        move: () => motion.wheelTurn >= TAU,
        stop: () => (motion.wheelPace = null),
      });
    }
  }

  get busy() {
    return this.now !== null;
  }

  /** where one gets on, for the map: [x, z, heading] */
  arrive(key) {
    const r = this.list.find((q) => q.key === key);
    if (!r) return null;
    const [x, , z] = r.spot;
    const h = r.face;
    const back = this.walk.nearestWalkable(x - Math.sin(h) * 1.6, z - Math.cos(h) * 1.6) ?? { x, z };
    return [back.x, back.z, h];
  }

  board(r) {
    if (this.now || this.travel.busy) return;
    this.travel.blink(() => {
      this.now = r;
      this.t = 0;
      this.drift = r.face;
      this.over = false;
      r.obj.updateWorldMatrix(true, true);
      if (!r.fixed) this.deck(r);
      r.start();
      this.what.textContent = r.name;
      this.leave.textContent = r.out;
      this.el.classList.add('on');
      document.body.classList.add('riding');
      this.view(0);
      this.sound?.play('board', { delay: 0.1 });
      if (r.key === 'ferry') this.sound?.play('horn', { delay: 1.1 });
      if (!this.told) this.toast('按住畫面拖一拖，可以轉頭看風景', 5);
      this.told = true;
      this.place(0, r);
    });
  }

  /** the height of the deck at the seat */
  deck(r) {
    const o = r.obj;
    const m = o.matrixWorld;
    _a.set(r.seat[0], 9, r.seat[2]).applyMatrix4(m);
    const ray = new THREE.Raycaster(_a, _b.set(0, -1, 0), 0, 14);
    const hit = ray.intersectObject(o, true).find((h) => !h.object.isPoints && !/Foam/.test(h.object.material?.name ?? ''));
    if (hit) r.seat = [r.seat[0], o.worldToLocal(hit.point.clone()).y, r.seat[2]];
    r.fixed = true;
  }

  view(i) {
    this.v = i;
    this.turn = { yaw: 0, pitch: 0 };
  }

  end() {
    const r = this.now;
    if (!r || this.travel.busy) return;
    this.travel.blink(() => {
      r.stop();
      this.now = null;
      this.el.classList.remove('on');
      document.body.classList.remove('riding');
      const hero = this.getHero();
      const p = this.walk.nearestWalkable(r.spot[0], r.spot[2]);
      hero.position.set(p.x, this.walk.height(p.x, p.z), p.z);
      hero.scale.setScalar(1);
      hero.quaternion.identity();
      this.setHeading(r.face + Math.PI);
      this.controls.snap(hero.position, r.face + Math.PI);
      this.controls.holding = false;
      this.camera.near = 0.12;
      this.camera.updateProjectionMatrix();
    });
  }

  /** drag the picture to look about */
  drag() {
    const dom = this.controls.dom;
    let at = null;
    dom.addEventListener('pointerdown', (e) => (at = this.now ? [e.clientX, e.clientY] : null));
    dom.addEventListener('pointermove', (e) => {
      if (!at || !this.now) return;
      const w = 3.4 / Math.min(1100, window.innerWidth);
      const eye = this.now.views[this.v].eye ? 0.6 : 1;
      this.turn.yaw -= (e.clientX - at[0]) * w * eye;
      this.turn.pitch = THREE.MathUtils.clamp(this.turn.pitch + (e.clientY - at[1]) * w * 0.7 * eye, -0.9, 0.95);
      at = [e.clientX, e.clientY];
    });
    for (const n of ['pointerup', 'pointercancel']) dom.addEventListener(n, () => (at = null));
  }

  /** after motion and ships have moved: the visitor in the seat */
  place(dt, r = this.now) {
    const hero = this.getHero();
    const o = r.obj;
    o.updateWorldMatrix(true, false);
    this.seat.set(...r.seat).applyMatrix4(o.matrixWorld);
    // which way the thing is going: heading (0 = +z)
    let h;
    if (r.key === 'ferry') h = _b.set(1, 0, 0).transformDirection(o.matrixWorld) && Math.atan2(_b.x, _b.z);
    else h = _b.set(0, 0, 1).transformDirection(o.matrixWorld) && Math.atan2(_b.x, _b.z);
    this.h = h;
    hero.position.copy(this.seat);
    hero.quaternion.setFromAxisAngle(UP, h + r.look);
    hero.userData.animate(dt, 0);
  }

  /** moves the thing on; before motion.update() and ships.update() */
  update(dt) {
    const r = this.now;
    if (!r) return;
    this.t += dt;
    if (r.move(dt) && !this.over && !this.travel.busy) {
      this.over = true;
      this.end();
    }
  }

  /** after everything has moved, and after controls.update() */
  look(dt) {
    const r = this.now;
    if (!r) return;
    this.place(dt, r);
    const v = r.views[this.v];
    const hero = this.getHero();
    hero.visible = !v.eye;
    const yaw = this.h + r.look + v.yaw + this.turn.yaw;
    const pitch = THREE.MathUtils.clamp(v.pitch + this.turn.pitch, -0.7, 1.35);
    if (v.hub) _a.copy(this.motion.cabin.hub);
    else if (v.whole) _a.set(0, r.middle, 0).applyMatrix4(r.obj.matrixWorld);
    else _a.copy(this.seat);
    _a.y += v.up;
    const c = this.camera;
    const near = v.r && v.r < 5 ? 0.12 : v.eye ? 0.06 : 0.12;
    if (c.near !== near) (c.near = near), c.updateProjectionMatrix();
    _b.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); // where it looks
    if (v.eye) {
      c.position.copy(_a).addScaledVector(_b.clone().setY(0).normalize(), 0.16);
      _a.copy(c.position).add(_b);
    } else {
      c.position.copy(_a).addScaledVector(_b, -v.r);
      const floor = Math.max(this.walk.height(c.position.x, c.position.z), -0.45) + 0.35;
      if (c.position.y < floor) c.position.y = floor;
    }
    c.lookAt(_a);
    this.controls.target.copy(hero.position);
    this.controls.yaw = yaw; // the map's arrow, the way sounds come
  }
}

function curve(points, closed) {
  const c = new THREE.CatmullRomCurve3(points.map(v3), closed, 'centripetal');
  c.arcLengthDivisions = 600;
  return c;
}
