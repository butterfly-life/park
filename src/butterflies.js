import * as THREE from 'three';
import { patchMaterial } from './look.js';

// Live butterflies. 02_專案資料/taiwan_scripts/export_web.py takes every *Butterflies* swarm out of the
// glb and lists each butterfly (where it was, wingspan, species, which swarm) in
// public/data/butterflies.json, with the flower heads near them. Here they fly: one instanced mesh for
// each species, the wings beat in the vertex shader (aFlap), the flight is worked out on the CPU (888 butterflies is cheap).
//
// What they do: flit between goals round the spots Blender put them (never straight: a wobble on top),
// glide now and then, land on a flower and sit with the wings folded or slowly opening, scatter when the
// character comes close, and now and then two neighbours spiral up round each other (a courtship dance).
// Swarms in the net house, the dome and the greenhouse (indoor) stay inside.
//
// The interactive scenes (src/plays.js) direct them: show() makes a swarm disappear and come back, stream()
// lets a swarm travel along a path (the purple crows over the freeway), and LooseButterflies are extra ones
// that a scene moves itself (specimens that wake up, the butterflies rising from the map).

const CRUISE = [0.55, 1.05]; // flying speed, units per second (1 unit = 2 m)
const FLAP_HZ = [4.5, 7]; // wing beats per second; big ones (crows, swallowtails) beat slower
const WOBBLE = 0.38; // how far off a straight line they flutter
const SCARE_R = 1.6; // the character this close makes them fly off
const LAND = 0.3; // chance that a new goal is a flower, where the swarm has flowers nearby
const SIT = [3, 9]; // seconds on a flower
const DANCE = 0.05; // chance per second that two close neighbours start a dance
const DANCERS = 0.1; // at most this share of a swarm dancing at once (always at least one pair allowed)
const ACTIVE_R = 80; // swarms further than this from the camera stop moving (too small to see)

const FLY = 0;
const LANDING = 1;
const SITTING = 2;
const DANCING = 3;
const STREAMING = 4;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- the wings
// Every butterfly is a real species (2026-12-29): the wings have that species' own outline and pattern, on the upper side
// and on the under side, traced from reference photos (02_專案資料/butterfly_art → textures/butterflies.png + .json; here
// data/wings.json, and the picture comes with the island's glb, where the resting and the big ones use it as well).
let ART = null; // { species, size, tile, map }

/** wings.json and the picture; before the first butterfly is made */
export function useWings(data, map) {
  ART = { ...data, map };
  map.anisotropy = 4;
}

/** the species' Chinese and English name */
export const nameOfSpecies = (key) => [ART.species[key].zh, ART.species[key].en];

// one butterfly, 1 unit from tip to tip. Local space: x across the wings, y up, z forward (head)
function butterflyGeometry(key, fine) {
  const S = ART.species[key];
  const T = ART.tile;
  const [W, H] = ART.size;
  const pos = [];
  const nor = [];
  const uv = [];
  const low = []; // the same place on the picture of the under side
  const side = [];
  const at = (k, part, x, y) => [(S.tiles[k][0] + T.x + x * T.s) / W, (S.tiles[k][1] + T[part] - y * T.s) / H];
  const skin = (u, v) => [(S.tiles[0][0] + 2 + u * (T.w - 4)) / W, (S.tiles[0][1] + T.body + 2 + v * (T.bodyH - 4)) / H];
  const put = (p, n, a, b, s) => (pos.push(...p), nor.push(...n), uv.push(...a), low.push(...b), side.push(s));
  for (const s of [1, -1]) {
    for (const [part, y] of [['hind', -0.004], ['fore', 0.004]]) {
      const ring = S[part + (fine ? '' : 'Low')];
      for (const t of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
        let [a, b, c] = t.map((i) => ring[i]);
        // the corners run so that the front of the face looks up on both sides
        if (((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) * s < 0) [b, c] = [c, b];
        for (const [x, z] of [a, b, c]) put([s * x * 0.5, y, z * 0.5], [0, 1, 0], at(0, part, x, z), at(1, part, x, z), s);
      }
    }
  }
  // the body, turned, skinned with the species' own strip (head 0 .. end 1, its back in the middle)
  const prof = [[0, 0.012], [0.1, 0.04], [0.17, 0.028], [0.32, 0.054], [0.48, 0.036], [0.62, 0.042], [1, 0.006]];
  const N = fine ? 8 : 5;
  const spot = (u, r, i) => {
    const a = (i / N) * TAU;
    return [[Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, (0.27 - 0.72 * u) * 0.5], [Math.sin(a), Math.cos(a), 0], skin(u, 0.5 + (i > N / 2 ? i / N - 1 : i / N))];
  };
  prof.slice(1).forEach(([u1, r1], k) => {
    const [u0, r0] = prof[k];
    for (let i = 0; i < N; i++) {
      const q = [spot(u0, r0, i), spot(u1, r1, i), spot(u1, r1, i + 1), spot(u0, r0, i + 1)];
      for (const j of [0, 2, 1, 0, 3, 2]) put(q[j][0], q[j][1], q[j][2], q[j][2], 0);
    }
  });
  // the feelers, with their little clubs: thin strips
  const dark = skin(0.05, 0.5);
  for (const s of [1, -1]) {
    const line = [[0.012, 0.015, 0.125], [0.05, 0.045, 0.22], [0.1, 0.06, 0.3], [0.118, 0.062, 0.325]];
    const wide = [0.004, 0.004, 0.009, 0.007];
    for (let k = 0; k < 3; k++) {
      const [p, q] = [line[k], line[k + 1]];
      const c = [[s * p[0] - wide[k], p[1], p[2]], [s * p[0] + wide[k], p[1], p[2]], [s * q[0] + wide[k + 1], q[1], q[2]], [s * q[0] - wide[k + 1], q[1], q[2]]];
      for (const j of [0, 2, 1, 0, 3, 2]) put(c[j], [0, 1, 0], dark, dark, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (n, a, w) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, w));
  set('position', pos, 3);
  set('normal', nor, 3);
  set('uv', uv, 2);
  set('aUnder', low, 2);
  set('aSide', side, 1);
  return g;
}

// the wing beat: each wing turns about the body (local z) by aFlap.x, up on the upstroke; its outer half comes a little
// late and so bends (aFlap.y); normals too. The front of a face shows the upper side, its back the under side
const flapPatch = {
  key: 'bfly2',
  apply(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSide;\nattribute vec2 aUnder;\nattribute vec2 aFlap;\nvarying vec2 vUnder;')
      .replace(
        '#include <beginnormal_vertex>',
        `float bfOut = abs(position.x) * 2.0;
float bfPhi = aSide * (aFlap.x + aFlap.y * bfOut * bfOut);
float bfC = cos(bfPhi);
float bfS = sin(bfPhi);
vec3 objectNormal = vec3(bfC * normal.x - bfS * normal.y, bfS * normal.x + bfC * normal.y, normal.z);`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(bfC * position.x - bfS * position.y, bfS * position.x + bfC * position.y, position.z);
vUnder = aUnder;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vUnder;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, gl_FrontFacing ? vMapUv : vUnder);')
      // a touch of their own light, so small wings still read as bright colour in the shade
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.14;');
  },
};

/** the butterflies of one flock: one instanced mesh per species. mesh: the group of them, with the material they share */
class Flock {
  constructor(name, max, fine) {
    Object.assign(this, { max, fine });
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ map: ART.map, roughness: 0.65, side: THREE.DoubleSide }), flapPatch);
    mat.defines = { ...mat.defines, DN_FRESH: '' }; // never dry and pale (daynight.js)
    this.mesh = new THREE.Group();
    this.mesh.name = name;
    this.mesh.material = mat;
    this.sets = {};
  }

  /** room for one more; gives [mesh, its number] */
  slot(species) {
    let m = this.sets[species];
    if (!m) {
      const geo = butterflyGeometry(species, this.fine);
      geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2).setUsage(THREE.DynamicDrawUsage));
      m = this.sets[species] = new THREE.InstancedMesh(geo, this.mesh.material, this.max);
      m.name = `${this.mesh.name}_${species}`;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; // they move; the bounds would be stale
      m.castShadow = this.mesh.castShadow;
      m.count = 0;
      this.mesh.add(m);
    }
    return m.count < this.max ? [m, m.count++] : null;
  }

  put([m, i], matrix, flap, bend) {
    m.setMatrixAt(i, matrix);
    m.geometry.attributes.aFlap.setXY(i, flap, bend);
  }

  empty() {
    for (const m of this.mesh.children) m.count = 0;
  }

  send() {
    for (const m of this.mesh.children) {
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.aFlap.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------- the flight
const _to = new THREE.Vector3();
const _want = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _size = new THREE.Vector3();
const _p = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Butterflies {
  /** walk: the WalkMap (ground heights); data: butterflies.json */
  constructor(walk, data) {
    this.walk = walk;
    this.time = 0;
    this.awake = 1; // share of them that is about (main.js: fewer at night)

    this.groups = data.groups.map((g) => ({
      name: g.name,
      indoor: g.indoor,
      centre: new THREE.Vector3(g.centre[0], g.centre[2], -g.centre[1]),
      radius: g.radius,
      members: [],
      homes: [],
      flowers: [],
      ymin: Infinity, // indoor: the height range they were placed in
      ymax: -Infinity,
      hmin: Infinity, // outdoor: the range of heights above the ground
      hmax: -Infinity,
      active: true,
    }));
    this.flowers = data.flowers.map(([x, y, z]) => ({ p: new THREE.Vector3(x, z + 0.015, -y), taken: false }));

    this.flock = new Flock('Butterflies', Math.max(...data.species.map((_, k) => data.list.filter((b) => b[4] === k).length)), false);
    this.mesh = this.flock.mesh;
    this.bugs = data.list.map(([x, y, z, span, c, gi], i) => {
      const home = new THREE.Vector3(x, z, -y);
      const g = this.groups[gi];
      g.members.push(i);
      g.homes.push(home);
      g.ymin = Math.min(g.ymin, home.y);
      g.ymax = Math.max(g.ymax, home.y);
      const above = home.y - this.ground(home.x, home.z);
      if (Number.isFinite(above)) (g.hmin = Math.min(g.hmin, above)), (g.hmax = Math.max(g.hmax, above));
      const big = THREE.MathUtils.clamp((span - 0.25) / 0.2, 0, 1);
      return {
        slot: this.flock.slot(data.species[c]),
        species: data.species[c],
        g,
        span,
        p: home.clone(),
        v: new THREE.Vector3(rand(-0.3, 0.3), 0, rand(-0.3, 0.3)),
        t: home.clone(),
        mode: FLY,
        timer: 0,
        phase: rand(0, TAU),
        rate: THREE.MathUtils.lerp(FLAP_HZ[1], FLAP_HZ[0], big) * rand(0.9, 1.1),
        cruise: rand(CRUISE[0], CRUISE[1]),
        seed: rand(0, 100),
        flower: -1,
        yaw: rand(0, TAU),
        pitch: 0,
        roll: 0,
        glide: 0, // 0 beating .. 1 gliding
        gliding: false,
        glideTimer: rand(1, 4),
        glideChance: 0.15 + 0.35 * big, // big ones glide more
        open: 0, // sitting: 0 wings folded up .. 1 spread flat
        openWant: 0,
        openTimer: 0,
        dance: null,
        vis: 1, // size on the way in or out: 0 gone .. 1 there (show())
        want: 1,
        sleepy: Math.random(),
      };
    });
    for (const g of this.groups) {
      if (!Number.isFinite(g.hmin)) (g.hmin = 1), (g.hmax = 3);
      g.hmin = Math.max(0.35, g.hmin);
      g.hmax = Math.max(g.hmin + 0.6, g.hmax);
      g.ymin -= 0.1;
      g.ymax += 0.1;
      // flowers to land on: near where the swarm was put (inside the house for indoor swarms)
      const reach = g.indoor ? 0.9 : 2.5;
      this.flowers.forEach((f, k) => {
        if (g.indoor && (f.p.y < g.ymin - 0.8 || f.p.y > g.ymax)) return;
        if (g.homes.some((h) => Math.hypot(h.x - f.p.x, h.z - f.p.z) < reach)) g.flowers.push(k);
      });
    }

    // start: most in the air near their spot, about one in five already on a flower
    for (const b of this.bugs) {
      this.wander(b);
      if (b.g.flowers.length && Math.random() < 0.2) {
        const k = this.freeFlower(b, 2);
        if (k >= 0) this.sit(b, k);
      }
      b.timer = rand(0, b.mode === SITTING ? SIT[1] : 3);
      this.place(b);
    }
  }

  /** let the share `part` (0..1) of every swarm whose name passes test be there; the rest fades out */
  show(test, part = 1) {
    for (const g of this.groups) {
      if (!test.test(g.name)) continue;
      g.members.forEach((i, k) => (this.bugs[i].want = k < Math.round(part * g.members.length) ? 1 : 0));
    }
  }

  /** a swarm that travels: along points (Vector3), over and over. Returns its switch: open = false holds
   * them back, circling, at `hold` (0..1 of the way) */
  stream(name, points, hold, low = null) {
    const g = this.groups.find((q) => q.name === name);
    if (!g) return null;
    const curve = new THREE.CatmullRomCurve3(points);
    const length = curve.getLength();
    g.stream = { curve, length, hold: hold * length, open: true, lowCurve: low && new THREE.CatmullRomCurve3(low), low: 0, lowTo: 0, cars: null, hits: 0 };
    g.members.forEach((i, k) => {
      const b = this.bugs[i];
      this.leaveFlower(b);
      b.mode = STREAMING;
      b.s = ((k + Math.random()) / g.members.length) * length;
      b.off = new THREE.Vector3(rand(-1, 1), rand(-0.45, 0.45), rand(-1, 1)).multiplyScalar(0.75);
      b.speed = rand(1.0, 1.6);
      b.wait = b.s < g.stream.hold ? 1 : 0; // 1: circling at the hold point
      b.back = rand(0, 1.6); // how far before the hold point it waits
    });
    return g.stream;
  }

  travel(b, st, dt) {
    if (b.down > 0) return this.lie(b, st, dt);
    const stop = st.hold - b.back;
    const held = !st.open && b.s <= st.hold;
    if (!held) b.s += b.speed * dt;
    else if (b.s < stop) b.s = Math.min(stop, b.s + b.speed * dt);
    b.wait += ((held && b.s >= stop - 1.5 ? 1 : 0) - b.wait) * Math.min(1, dt * 1.2);
    if (b.s >= st.length) (b.s = 0), (b.vis = 0);
    const end = Math.min(b.s, st.length - b.s); // smaller at both ends, so none pops up or vanishes
    st.curve.getPointAt(Math.min(1, b.s / st.length), _p);
    if (st.low > 0 && st.lowCurve) _p.lerp(st.lowCurve.getPointAt(Math.min(1, b.s / st.length), _to), st.low);
    const w = this.time * 1.3 + b.seed;
    const spread = 0.6 + 0.5 * (b.s / st.length);
    _p.addScaledVector(b.off, spread);
    _p.x += Math.sin(w * 1.7) * 0.22 + Math.cos(w * 0.9) * 1.1 * b.wait;
    _p.y += Math.sin(w * 2.6) * 0.16 + Math.sin(w * 0.8) * 0.4 * b.wait;
    _p.z += Math.cos(w * 1.4) * 0.22 + Math.sin(w * 0.9) * 1.1 * b.wait;
    // flying low across the freeway: a car knocks it down (never when they fly high)
    if (st.low > 0.5 && st.cars && b.vis > 0.5) {
      for (const c of st.cars) {
        const o = c.o.position;
        if (!c.dir || !c.o.visible || Math.abs(_p.x - o.x) > 2.6 || Math.abs(_p.z - o.z) > 2.6 || _p.y > o.y + 1.15) continue;
        const along = (_p.x - o.x) * c.dir.x + (_p.z - o.z) * c.dir.z;
        if (Math.abs(along) > c.long || Math.abs((_p.x - o.x) * c.dir.z - (_p.z - o.z) * c.dir.x) > 0.55) continue;
        if (b.lucky ?? (b.lucky = Math.random() < 0.55)) break; // about half of them slip through
        b.down = 1e-3;
        b.road = o.y + 0.03;
        b.v.set(rand(-0.6, 0.6), rand(1, 1.8), rand(-0.6, 0.6)).addScaledVector(c.dir, 2.4);
        b.spin = rand(7, 12) * (Math.random() < 0.5 ? 1 : -1);
        st.hits++;
        st.onHit?.(b.p);
        return;
      }
    }
    b.v.subVectors(_p, b.p).divideScalar(Math.max(dt, 1e-3));
    if (b.v.lengthSq() > 36) b.v.setLength(1); // the jump back to the start
    b.p.copy(_p);
    b.edge = THREE.MathUtils.clamp(end / 2.5, 0, 1);
  }

  /** hit by a car: it tumbles down, lies still on the road for a while, and fades; another one sets out from the valley */
  lie(b, st, dt) {
    b.down += dt;
    if (b.p.y > b.road || b.v.y > 0) {
      b.v.y -= 5.5 * dt;
      b.p.addScaledVector(b.v, dt);
      b.tumble = (b.tumble ?? 0) + b.spin * dt;
      if (b.p.y <= b.road) {
        b.p.y = b.road;
        b.v.set(0, 0, 0);
        b.tumble = 0;
        b.yaw = rand(0, TAU);
      }
    }
    if (st.low < 0.4 && b.down < 6) b.down = 6; // the net is up: they are gone from the road
    b.edge = THREE.MathUtils.clamp((8 - b.down) / 1.5, 0, 1);
    if (b.down < 8) return;
    b.down = 0;
    b.lucky = undefined;
    b.tumble = 0;
    b.s = 0;
    b.vis = 0;
    b.wait = 0;
  }

  /** ground height under Three.js (x, z); -Infinity off the island */
  ground(x, z) {
    const c = this.walk.cell(x, z);
    if (c < 0 || this.walk.f[c] === 0) return -Infinity;
    return this.walk.height(x, z);
  }

  /** a new goal near one of the swarm's spots */
  wander(b) {
    const g = b.g;
    const h = g.homes[(Math.random() * g.homes.length) | 0];
    if (g.indoor) {
      b.t.set(h.x + rand(-0.4, 0.4), THREE.MathUtils.clamp(h.y + rand(-0.5, 0.5), g.ymin, g.ymax), h.z + rand(-0.4, 0.4));
    } else {
      const x = h.x + rand(-1.8, 1.8);
      const z = h.z + rand(-1.8, 1.8);
      let gr = this.ground(x, z);
      if (!Number.isFinite(gr)) gr = this.ground(h.x, h.z);
      if (!Number.isFinite(gr)) gr = h.y - g.hmax;
      b.t.set(x, gr + THREE.MathUtils.lerp(g.hmin, g.hmax, Math.random() ** 1.5), z);
    }
    b.mode = FLY;
    b.timer = rand(2.5, 6);
  }

  /** a free flower of the swarm, picked from a few at random (the nearest of those); -1 if none */
  freeFlower(b, maxDist = Infinity) {
    const list = b.g.flowers;
    let best = -1;
    let bd = maxDist * maxDist;
    for (let n = 0; n < 6 && list.length; n++) {
      const k = list[(Math.random() * list.length) | 0];
      const f = this.flowers[k];
      const d = f.p.distanceToSquared(b.p);
      if (!f.taken && d < bd) (bd = d), (best = k);
    }
    return best;
  }

  nextGoal(b) {
    if (b.g.flowers.length && Math.random() < LAND) {
      const k = this.freeFlower(b);
      if (k >= 0) {
        b.flower = k;
        this.flowers[k].taken = true;
        b.t.copy(this.flowers[k].p);
        b.mode = LANDING;
        b.timer = 9; // give up if it takes longer
        return;
      }
    }
    this.wander(b);
  }

  sit(b, k) {
    b.flower = k;
    this.flowers[k].taken = true;
    b.p.copy(this.flowers[k].p);
    b.v.set(0, 0, 0);
    b.mode = SITTING;
    b.timer = rand(SIT[0], SIT[1]);
    b.open = 0;
    b.openWant = 0;
    b.openTimer = rand(0.5, 2);
    b.pitch = b.roll = 0;
  }

  leaveFlower(b) {
    if (b.flower >= 0) this.flowers[b.flower].taken = false;
    b.flower = -1;
  }

  takeOff(b, away) {
    this.leaveFlower(b);
    b.v.set(rand(-0.3, 0.3), 1.1, rand(-0.3, 0.3));
    if (away) b.v.addScaledVector(away, 1.2);
    this.wander(b);
  }

  startDance(a, b) {
    const c = new THREE.Vector3().addVectors(a.p, b.p).multiplyScalar(0.5);
    const top = a.g.indoor ? a.g.ymax : c.y + 2.2;
    const spin = Math.random() < 0.5 ? 5 : -5;
    const t = rand(2.5, 4.5);
    const ang = Math.atan2(a.p.z - c.z, a.p.x - c.x);
    a.dance = { c, top, spin, t, ang, drift: new THREE.Vector2(rand(-0.3, 0.3), rand(-0.3, 0.3)) };
    b.dance = { ...a.dance, ang: ang + Math.PI };
    b.dance.c = c; // the same moving centre for both
    a.mode = b.mode = DANCING;
  }

  update(dt, camera, hero) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    for (const g of this.groups) g.active = g.centre.distanceTo(camera.position) < ACTIVE_R + g.radius;

    for (const g of this.groups) {
      if (!g.active) continue;
      const ms = g.members;
      if (g.stream) {
        g.stream.low += THREE.MathUtils.clamp(g.stream.lowTo - g.stream.low, -dt * 0.4, dt * 0.4);
        for (const i of ms) {
          this.fade(this.bugs[i], dt);
          this.travel(this.bugs[i], g.stream, dt);
          this.place(this.bugs[i], dt);
        }
        continue;
      }
      // keep a little apart; a pair that meets may start a courtship spiral (a few pairs per swarm at most)
      let dancers = 0;
      for (const i of ms) if (this.bugs[i].mode === DANCING) dancers++;
      const maxDancers = Math.max(2, Math.round(ms.length * DANCERS));
      for (let x = 0; x < ms.length; x++) {
        const a = this.bugs[ms[x]];
        if (a.mode === SITTING) continue;
        for (let y = x + 1; y < ms.length; y++) {
          const b = this.bugs[ms[y]];
          if (b.mode === SITTING) continue;
          _to.subVectors(a.p, b.p);
          const d2 = _to.lengthSq();
          if (d2 < 0.09 && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            _to.multiplyScalar(((0.3 - d) * 4 * dt) / d);
            a.v.add(_to);
            b.v.sub(_to);
          }
          if (d2 < 0.5 && a.mode === FLY && b.mode === FLY && dancers + 2 <= maxDancers && Math.random() < DANCE * dt) {
            this.startDance(a, b);
            dancers += 2;
          }
        }
      }
      for (const i of ms) this.fly(this.bugs[i], dt, hero);
    }
    this.flock.send();
  }

  fade(b, dt) {
    const want = b.want && (b.g.indoor || b.sleepy < this.awake) ? 1 : 0; // at night most of them are asleep somewhere in the leaves
    if (b.vis !== want) {
      b.vis += (want - b.vis) * Math.min(1, dt * 2.2);
      if (Math.abs(b.vis - want) < 0.01) b.vis = want;
    }
  }

  fly(b, dt, hero) {
    this.fade(b, dt);
    if (b.vis === 0) {
      this.leaveFlower(b);
      if (b.mode !== FLY) this.wander(b);
      this.place(b, 0);
      return;
    }
    if (b.want === 0 && b.mode === SITTING) this.takeOff(b, null);
    // the character: within SCARE_R everything nearby flies off, away and up
    const hx = b.p.x - hero.x;
    const hz = b.p.z - hero.z;
    const hd = Math.hypot(hx, hz);
    const scared = hd < SCARE_R && b.p.y - hero.y < 2.5 ? 1 - hd / SCARE_R : 0;
    const away = scared ? _p.set(hx / (hd || 1), 0, hz / (hd || 1)) : null;

    if (b.mode === SITTING) {
      b.timer -= dt;
      if (scared || b.timer < 0) this.takeOff(b, away);
    }
    if (b.mode !== SITTING) {
      if (b.mode === DANCING) {
        const d = b.dance;
        d.t -= dt;
        d.ang += d.spin * dt;
        if (d.c.y < d.top) d.c.y += 0.35 * dt * 0.5; // both share c: each adds half
        d.c.x += d.drift.x * dt * 0.5;
        d.c.z += d.drift.y * dt * 0.5;
        b.t.set(d.c.x + Math.cos(d.ang) * 0.2, d.c.y + Math.sin(d.ang * 2) * 0.05, d.c.z + Math.sin(d.ang) * 0.2);
        if (d.t < 0 || scared) {
          b.dance = null;
          this.wander(b);
        }
      }
      _to.subVectors(b.t, b.p);
      const dist = _to.length();
      if (b.mode === FLY && (dist < 0.35 || (b.timer -= dt) < 0)) this.nextGoal(b);
      if (b.mode === LANDING) {
        b.timer -= dt;
        if (scared || b.timer < 0) {
          this.leaveFlower(b);
          this.wander(b);
        } else if (dist < 0.05) {
          this.sit(b, b.flower);
        }
      }
    }
    if (b.mode !== SITTING) {
      _to.subVectors(b.t, b.p);
      const dist = _to.length();
      let speed = b.cruise;
      let wob = WOBBLE;
      let grip = 3;
      if (b.mode === LANDING) {
        speed = Math.min(b.cruise, 0.12 + dist * 1.6);
        wob *= Math.min(1, dist * 1.5); // steady on the last bit to the flower
        grip = 5;
      } else if (b.mode === DANCING) {
        speed = Math.min(2.2, dist * 7);
        wob = 0.05;
        grip = 9;
      }
      _want.copy(_to).multiplyScalar(speed / Math.max(dist, 1e-3));
      const w = this.time * 1.7 + b.seed;
      _want.x += Math.sin(w * 1.3) * wob;
      _want.z += Math.cos(w * 1.1) * wob;
      _want.y += Math.sin(w * 2.3) * wob * 0.7;
      if (scared) _want.addScaledVector(away, 2.4 * scared).y += 1.3 * scared;
      b.v.addScaledVector(_want.sub(b.v), Math.min(1, dt * grip));
      const sp = b.v.length();
      if (sp > 2.4) b.v.multiplyScalar(2.4 / sp);
      b.p.addScaledVector(b.v, dt);

      const g = b.g;
      const gr = this.ground(b.p.x, b.p.z);
      // (indoor: the walk map can hold a walkway above them, as in the dome; their height range does instead)
      if (!g.indoor && b.mode !== LANDING && Number.isFinite(gr) && b.p.y < gr + 0.2) {
        b.p.y = gr + 0.2;
        b.v.y = Math.max(b.v.y, 0);
      }
      if (g.indoor) {
        // stay inside: never far from one of the spots they were put in
        let nd = Infinity;
        let near = null;
        for (const h of g.homes) {
          const d = h.distanceToSquared(b.p);
          if (d < nd) (nd = d), (near = h);
        }
        nd = Math.sqrt(nd);
        if (nd > 0.6) b.p.lerp(near, Math.min(1, ((nd - 0.6) / nd) * 0.5));
        b.p.y = THREE.MathUtils.clamp(b.p.y, g.ymin, g.ymax);
      }
    }
    this.place(b, dt);
  }

  /** wing angle, facing and the instance matrix */
  place(b, dt = 0) {
    let flap;
    let bend = 0;
    let bob = 0;
    if (b.mode === SITTING) {
      // folded up over the back, now and then slowly spread flat to bask
      if ((b.openTimer -= dt) < 0) (b.openWant = Math.random() < 0.4 ? 1 : 0), (b.openTimer = rand(1.5, 4));
      b.open += (b.openWant - b.open) * Math.min(1, dt * 1.5);
      flap = THREE.MathUtils.lerp(1.42, 0.12, b.open) + 0.05 * Math.sin(this.time * 7 + b.seed) * (1 - b.open);
      b.pitch += -b.pitch * Math.min(1, dt * 6);
      b.roll += -b.roll * Math.min(1, dt * 6);
    } else {
      if ((b.glideTimer -= dt) < 0) {
        b.gliding = !b.gliding && b.mode === FLY && Math.random() < b.glideChance;
        b.glideTimer = b.gliding ? rand(0.4, 1.2) : rand(0.8, 3);
      }
      b.glide += ((b.gliding ? 1 : 0) - b.glide) * Math.min(1, dt * 8);
      b.phase += dt * b.rate * TAU * (b.mode === DANCING ? 1.3 : 1) * (1 - 0.85 * b.glide);
      flap = THREE.MathUtils.lerp(0.42 + 0.88 * Math.sin(b.phase), 0.3, b.glide);
      bend = -0.3 * Math.cos(b.phase) * (1 - b.glide); // the tips come after
      bob = -0.09 * b.span * Math.cos(b.phase) * (1 - b.glide);
      // face where it flies, nose up when climbing, lean into turns
      const hs = Math.hypot(b.v.x, b.v.z);
      if (hs > 0.05) {
        const dy = wrap(Math.atan2(b.v.x, b.v.z) - b.yaw);
        b.yaw += dy * Math.min(1, dt * 6);
        b.roll += (THREE.MathUtils.clamp(-dy * 1.2, -0.7, 0.7) - b.roll) * Math.min(1, dt * 5);
      }
      const pitch = THREE.MathUtils.clamp(Math.atan2(b.v.y, Math.max(hs, 0.2)) * 0.7, -0.6, 0.6);
      b.pitch += (pitch - b.pitch) * Math.min(1, dt * 5);
    }
    if (b.down > 0) (flap = b.v.lengthSq() ? 0.9 : 0.04), (bob = bend = 0), (b.pitch = b.v.lengthSq() ? b.tumble : 0), (b.roll = b.v.lengthSq() ? b.tumble * 0.7 : 0.05);
    _q.setFromEuler(_e.set(-b.pitch, b.yaw, b.roll, 'YXZ'));
    _m.compose(_s.set(b.p.x, b.p.y + bob, b.p.z), _q, _size.setScalar(b.span * b.vis * (b.edge ?? 1)));
    this.flock.put(b.slot, _m, flap, bend);
  }

  /** how many are flying, landing, sitting, dancing, travelling (for checking in the console) */
  stats() {
    const n = [0, 0, 0, 0, 0];
    for (const b of this.bugs) n[b.mode]++;
    return { flying: n[0], landing: n[1], sitting: n[2], dancing: n[3], streaming: n[4] };
  }
}

/** Butterflies a scene moves itself. add({ species, span, path }): path(t, out) gives the place after t
 * seconds; until go(i) is called it lies still at path(0) with open wings, like a pinned specimen */
export class LooseButterflies {
  constructor(max = 460) {
    this.flock = new Flock('LooseButterflies', max, true);
    this.mesh = this.flock.mesh;
    this.max = max;
    this.clear();
  }

  clear() {
    this.list = [];
    this.flock.empty();
    this.mesh.visible = false;
  }

  add({ species, span, path, yaw = Math.PI, pitch = 0 }) {
    const slot = this.list.length < this.max && this.flock.slot(species);
    if (!slot) return -1;
    this.list.push({ slot, path, span, yaw, pitch, roll: 0, t: -1, wait: 0, phase: rand(0, TAU), hz: rand(4.5, 7), p: path(0, new THREE.Vector3()), size: 1 });
    this.mesh.visible = true;
    return this.list.length - 1;
  }

  /** take off, after wait seconds */
  go(i, wait = 0) {
    this.list[i].t = 0;
    this.list[i].wait = wait;
  }

  update(dt) {
    if (!this.list.length) return;
    for (const b of this.list) {
      let flap = 0.06;
      let bend = 0;
      if (b.t >= 0 && (b.wait -= dt) < 0) {
        b.t += dt;
        b.path(b.t, _p);
        _to.subVectors(_p, b.p);
        const hs = Math.hypot(_to.x, _to.z);
        if (hs > 1e-4) b.yaw += wrap(Math.atan2(_to.x, _to.z) - b.yaw) * Math.min(1, dt * 5);
        const pitch = THREE.MathUtils.clamp(Math.atan2(_to.y, Math.max(hs, 1e-3)) * 0.6, -0.5, 0.7);
        b.pitch += (pitch - b.pitch) * Math.min(1, dt * 4);
        b.p.copy(_p);
        b.phase += dt * b.hz * TAU;
        flap = 0.42 + 0.88 * Math.sin(b.phase);
        bend = -0.3 * Math.cos(b.phase);
      }
      _q.setFromEuler(_e.set(-b.pitch, b.yaw, b.roll, 'YXZ'));
      _m.compose(b.p, _q, _size.setScalar(b.span * b.size));
      this.flock.put(b.slot, _m, flap, bend);
    }
    this.flock.send();
  }
}
