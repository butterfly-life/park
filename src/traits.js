import * as THREE from 'three';

// What each kind of animal does that the others do not (2026-12-29, the user's wish: "fish swim, birds fly a little"):
//   台灣藍鵲        takes wing and flies on along the road, one behind the other, beating a few times and gliding
//   櫻花鉤吻鮭      jumps into the nearest water, swims about, leaps out of it, waves, and jumps ashore again
//   台灣梅花鹿      bounds on in high leaps
//   石虎            crouches, wriggles and pounces
//   台灣獼猴        turns a somersault
//   台灣黑熊        sits down for a rest and looks about
// ACTS are movements on the spot or along the way: they write lift, pitch, roll, fly, sit… of an animal (people.js draws
// them). Swim takes an animal over altogether, from the bank and back. Strollers do it (walkers.js), the guides now and then
// (guides.js), and the visitor with the space bar (character.js).

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const soft = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k));
/** 0 → 1 in a seconds, back to 0 in the last b of T */
const swell = (t, T, a, b) => soft(t / a) * soft((T - t) / b);
const arc = (k) => 4 * k * (1 - k);

/** T: how long; pace: how much faster it gets on along the road; pose(p, t, T, dt) */
export const ACTS = {
  fly: {
    T: () => rand(3.8, 5.6), pace: 2.6,
    pose(p, t, T, dt) {
      const k = swell(t, T, 0.8, 1.2);
      const beats = t < 1.1 || T - t < 1.1 || (t % 2) < 1.15; // a few wing beats, then a glide
      p.beat += ((beats ? 1 : 0) - p.beat) * Math.min(1, dt * 7);
      p.flap += dt * (4 + 20 * p.beat);
      p.fly = k;
      p.lift = k * (1.45 + 0.1 * Math.sin(t * 2.3) + 0.06 * p.beat * Math.sin(p.flap));
      p.pitch = 1.02 * k - 0.35 * soft((T - t) / 1.2) * soft(1 - (T - t) / 1.2) * 4 * 0.5;
      p.roll = 0.16 * k * Math.sin(t * 1.3);
    },
  },
  flutter: {
    T: () => 1.7,
    pose(p, t, T, dt) {
      const k = swell(t, T, 0.45, 0.6);
      p.beat = 1;
      p.flap += dt * 25;
      p.fly = Math.min(1, k * 1.3);
      p.lift = k * 0.46;
      p.pitch = 0.22 * k;
    },
  },
  bound: {
    T: () => 2.1, pace: 2.3,
    pose(p, t, T) {
      const s = (t / T) * 3;
      const k = s % 1;
      p.lift = 0.44 * arc(k);
      p.pitch = 0.32 * Math.cos(Math.PI * k) * -1 + 0.12;
      p.leap = 1;
    },
  },
  pounce: {
    T: () => 1.9, pace: 1,
    pace_at: (t) => (t < 0.95 ? 0.12 : t < 1.5 ? 3.4 : 0.6),
    pose(p, t) {
      if (t < 0.95) {
        const k = soft(t / 0.4);
        p.pitch = 0.42 * k;
        p.lift = -0.045 * k;
        p.roll = 0.07 * k * Math.sin(t * 24) * soft((t - 0.35) / 0.2);
      } else {
        const k = clamp((t - 0.95) / 0.55, 0, 1);
        p.lift = 0.5 * arc(k) - 0.045 * (1 - k);
        p.pitch = 0.5 * Math.cos(Math.PI * k) * -1 * arc(k) + 0.4 * (1 - k) * (1 - k) + 0.25 * arc(clamp((t - 1.5) / 0.4, 0, 1));
        p.roll = 0;
        p.leap = k < 1 ? 1 : 0;
      }
    },
  },
  flip: {
    T: () => 1.25, pace: 1.5,
    pose(p, t) {
      const k = clamp((t - 0.3) / 0.72, 0, 1);
      p.lift = t < 0.3 ? -0.05 * soft(t / 0.3) : 0.62 * arc(k) - 0.05 * (1 - k);
      p.pitch = 0.2 * soft(t / 0.3) * (1 - k) + Math.PI * 2 * soft(k);
      p.leap = k > 0 && k < 1 ? 1 : 0;
    },
  },
  leap: {
    T: () => 1.0,
    pose(p, t, T) {
      const k = clamp((t - 0.15) / (T - 0.25), 0, 1);
      p.lift = 0.55 * arc(k);
      p.pitch = 1.1 * Math.cos(Math.PI * k) * -1 * Math.sqrt(arc(k));
      p.swim = Math.sqrt(arc(k));
      p.flap = t * 15;
    },
  },
  sit: {
    T: () => rand(4.5, 6.5), pace: 0,
    pose(p, t, T) {
      const k = swell(t, T, 0.7, 0.6);
      p.sit = k;
      p.lift = -0.125 * k;
      p.pitch = -0.1 * k;
    },
  },
};
/** what a kind does on a walk, and standing where it is */
export const TRICK = { magpie: 'fly', salmon: 'leap', deer: 'bound', cat: 'pounce', macaque: 'flip', bear: 'sit' };
export const ON_THE_SPOT = { magpie: 'flutter', salmon: 'leap', deer: 'leapUp', cat: 'pounce', macaque: 'flip', bear: 'sit' };
ACTS.leapUp = { T: () => 0.95, pose: (p, t, T) => ((p.lift = 0.4 * arc(clamp(t / T, 0, 1))), (p.pitch = -0.25 * Math.sin((t / T) * Math.PI * 2)), (p.leap = 1)) };

const REST = { lift: 0, pitch: 0, roll: 0, fly: 0, swim: 0, sit: 0, leap: 0 };
/** the fields an animal needs for all this */
export const traitFields = () => ({ ...REST, flap: 0, beat: 0, act: null });

/** wait: seconds before it begins */
export function perform(p, name, wait = 0) {
  if (p.act || !ACTS[name]) return false;
  p.act = { ...ACTS[name], name, t: -wait };
  p.act.T = ACTS[name].T();
  return true;
}

/** how fast it gets on just now, as a share of its walk */
export const pace = (p) => (p.act && p.act.t > 0 ? (p.act.pace_at?.(p.act.t) ?? p.act.pace ?? 0) : 1);

export function actStep(p, dt) {
  const a = p.act;
  if (!a) return;
  a.t += dt;
  if (a.t < 0) return;
  if (a.t >= a.T) {
    Object.assign(p, REST);
    p.act = null;
  } else a.pose(p, a.t, a.T, dt);
}

export function stopAct(p) {
  Object.assign(p, REST);
  p.act = null;
}

// ---------------------------------------------------------------- water
const RINGS = 28;
const DROPS = 90;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();

/** the still and running water of the island (not the sea): how far from the bank, how high its surface; rings and drops */
export class Pools {
  /** walk: the WalkMap; water: water.bin; sea: 1 where it is the sea (sound.js); meshes: the water surfaces (water.js) */
  constructor({ walk, water, sea, meshes, scene, noLines }) {
    this.walk = walk;
    this.water = new Uint8Array(water);
    this.sea = sea;
    for (const m of meshes) m.geometry.boundsTree ?? m.geometry.computeBoundsTree?.();
    this.meshes = meshes;
    this.ray = new THREE.Raycaster();
    this.ray.firstHitOnly = true;
    this.bright = { value: 1 };
    this.boats = []; // [Object3D, radius]: they keep out of their way

    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.8, 1, 36).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uBright: this.bright },
      vertexShader: 'attribute float aK; varying float vK; void main(){ vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uBright; varying float vK; void main(){ gl_FragColor = vec4(vec3(0.95, 0.99, 1.0) * uBright, 0.75 * vK); }',
      transparent: true, depthWrite: false,
    }), RINGS);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(RINGS), 1).setUsage(THREE.DynamicDrawUsage);
    this.rings.geometry.setAttribute('aK', this.fade);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#e4f5f8' }), DROPS);
    for (const o of [this.rings, this.drops]) {
      o.frustumCulled = false;
      o.count = 0;
      o.renderOrder = 4;
      noLines?.(o.material);
      scene.add(o);
    }
    this.ringList = [];
    this.dropList = [];
  }

  /** units from the bank at Three.js (x, z); 0 on land and in the sea */
  shore(x, z) {
    const c = this.walk.cell(x, z);
    if (c < 0 || this.sea[c]) return 0;
    let d = (this.water[c * 4 + 1] / 255) * 8;
    for (const [o, r] of this.boats) d = Math.min(d, Math.max(0, Math.hypot(o.position.x - x, o.position.z - z) - r));
    return d;
  }

  /** height of the surface there, or null */
  level(x, z) {
    this.ray.set(_v.set(x, 40, z), DOWN);
    const hit = this.ray.intersectObjects(this.meshes, false)[0];
    return hit ? hit.point.y : null;
  }

  /** a spot at least room from the bank, not farther than reach from (x, z) */
  near(x, z, reach = 7, room = 0.55) {
    let best = null;
    let bs = Infinity;
    for (let r = 1; r <= reach; r += 0.5) {
      for (let a = 0; a < 6.28; a += 0.5 / r) {
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        const d = this.shore(px, pz);
        if (d < room) continue;
        const s = r - Math.min(d, 1.4) * 1.5;
        if (s < bs) (bs = s), (best = { x: px, z: pz });
      }
      if (best && r > bs + 2.5) break;
    }
    if (!best) return null;
    best.y = this.level(best.x, best.z);
    return best.y === null ? null : best;
  }

  splash(x, y, z, k = 1) {
    this.ring(x, y, z, 0.9 * k);
    this.ring(x, y, z, 0.55 * k, 0.16);
    for (let i = 0; i < 9 * k && this.dropList.length < DROPS; i++) {
      const a = Math.random() * 6.28;
      const v = rand(0.3, 1) * k;
      this.dropList.push({ x, y: y + 0.03, z, vx: Math.cos(a) * v, vy: rand(1.3, 2.6) * Math.sqrt(k), vz: Math.sin(a) * v, r: rand(0.014, 0.034), end: y });
    }
  }

  /** a watering can over the place p */
  sprinkle(p, r, height) {
    for (let i = 0; i < 3 && this.dropList.length < DROPS; i++) {
      const a = Math.random() * 6.28;
      const q = Math.sqrt(Math.random()) * r;
      this.dropList.push({ x: p.x + Math.cos(a) * q, y: p.y + height, z: p.z + Math.sin(a) * q, vx: 0, vy: 0, vz: 0, r: rand(0.014, 0.028), end: p.y });
    }
  }

  ring(x, y, z, size, wait = 0) {
    if (this.ringList.length < RINGS) this.ringList.push({ x, y: y + 0.015, z, size, t: -wait });
  }

  update(dt, night) {
    this.bright.value = 1 - 0.62 * night;
    this.drops.material.color.set('#e4f5f8').multiplyScalar(1 - 0.62 * night);
    _q.identity();
    this.ringList = this.ringList.filter((r) => (r.t += dt) < 1.5);
    this.ringList.forEach((r, i) => {
      const k = clamp(r.t / 1.5, 0, 1);
      this.rings.setMatrixAt(i, _m.compose(_v.set(r.x, r.y, r.z), _q, _s.setScalar(0.08 + r.size * Math.sqrt(k))));
      this.fade.setX(i, r.t < 0 ? 0 : (1 - k) ** 1.4);
    });
    this.dropList = this.dropList.filter((d) => {
      d.vy -= 6.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      return d.y > d.end - 0.02;
    });
    this.dropList.forEach((d, i) => this.drops.setMatrixAt(i, _m.compose(_v.set(d.x, d.y, d.z), _q, _s.setScalar(d.r))));
    this.rings.count = this.ringList.length;
    this.drops.count = this.dropList.length;
    this.rings.instanceMatrix.needsUpdate = this.drops.instanceMatrix.needsUpdate = this.fade.needsUpdate = true;
  }
}
const DOWN = new THREE.Vector3(0, -1, 0);

const FLAT = 1.42; // lying in the water, nose ahead
/** an animal in the water: update() until it says true (ashore again) */
export class Swim {
  /** p: the animal (people.js); spot: { x, y, z } in the water; stay: seconds in it (Infinity: it lives there);
   *  home: { x, z, r } it keeps to */
  constructor(pools, p, spot, stay = rand(9, 14), home = null) {
    Object.assign(this, { pools, p, spot, stay, home });
    this.level = spot.y;
    this.t = 0;
    this.leapT = rand(2.5, 5);
    this.hello = 0;
    this.v = 0.9;
    this.look = 0;
    this.from = p.pos.clone();
    this.state = stay === Infinity ? 'swim' : 'in';
    if (this.state === 'swim') p.pos.set(spot.x, spot.y - this.low, spot.z);
    this.T = 0.55 + 0.13 * Math.hypot(spot.x - p.pos.x, spot.z - p.pos.z);
    stopAct(p);
  }

  /** how deep its feet would be below the surface */
  get low() {
    return this.p.size * 0.35;
  }

  /** a jump from a to b, over the bank */
  jump(dt, a, b, y0, y1, p0, p1) {
    const { p } = this;
    this.t += dt;
    const k = clamp(this.t / this.T, 0, 1);
    p.pos.set(a.x + (b.x - a.x) * k, y0 + (y1 - y0) * k, a.z + (b.z - a.z) * k);
    p.lift = arc(k) * (0.55 + this.T * 0.45);
    p.pitch = p0 + (p1 - p0) * soft(k) - 0.4 * Math.cos(Math.PI * k) * arc(k);
    p.swim = soft(k * 2) * (p1 > 1 ? 1 : soft((1 - k) * 2));
    p.flap += dt * 12;
    p.speed = 0;
    p.h += Math.atan2(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - p.h), Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - p.h)) * Math.min(1, dt * 9);
    return k >= 1;
  }

  /** visitor: { x, z, face }; back: where it goes ashore ({ x, y, z }) */
  update(dt, visitor, back) {
    const { p, pools } = this;
    if (this.state === 'in') {
      if (this.jump(dt, this.from, this.spot, this.from.y, this.spot.y - this.low, 0, 2.1)) {
        this.state = 'swim';
        this.t = 0;
        pools.splash(p.pos.x, this.level, p.pos.z, 1.4);
      }
      return false;
    }
    if (this.state === 'out') return this.jump(dt, this.from, back, this.from.y, back.y, 0.9, 0) && (stopAct(p), true);

    // swimming: ahead, away from the bank, back towards home
    this.t += dt;
    this.leapT -= dt;
    p.speed = 0;
    p.swim = 1;
    const near = visitor?.face && Math.hypot(visitor.x - p.pos.x, visitor.z - p.pos.z) < 7.5;
    this.hello -= dt;
    if (near && this.hello < -16 && !this.up) (this.hello = 3), (this.up = true);
    if (this.hello <= 0) this.up = false;
    const speed = this.up ? 0 : this.v * (1 + 0.35 * Math.sin(this.t * 1.7));
    const ahead = (a, d) => pools.shore(p.pos.x + Math.sin(p.h + a) * d, p.pos.z + Math.cos(p.h + a) * d);
    let want = Math.sin(this.t * 0.6 + p.seed * 9) * 0.5;
    if (ahead(0, 1) < 0.5) want = ahead(-0.8, 0.9) > ahead(0.8, 0.9) ? -2.6 : 2.6;
    else if (this.home && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) > this.home.r) {
      const to = Math.atan2(this.home.x - p.pos.x, this.home.z - p.pos.z) - p.h;
      want = clamp(Math.atan2(Math.sin(to), Math.cos(to)) * 2, -1.5, 1.5);
    }
    if (this.up) {
      const to = Math.atan2(visitor.x - p.pos.x, visitor.z - p.pos.z) - p.h;
      want = clamp(Math.atan2(Math.sin(to), Math.cos(to)) * 4, -3, 3);
    }
    this.look += (want - this.look) * Math.min(1, dt * 4);
    p.h += this.look * dt;
    const nx = p.pos.x + Math.sin(p.h) * speed * dt;
    const nz = p.pos.z + Math.cos(p.h) * speed * dt;
    if (pools.shore(nx, nz) > 0.28) (p.pos.x = nx), (p.pos.z = nz);
    else p.h += 3 * dt;
    this.levelT = (this.levelT ?? 0) - dt;
    if (this.levelT < 0) {
      this.levelT = 0.3;
      this.level = pools.level(p.pos.x, p.pos.z) ?? this.level;
    }
    p.pos.y += (this.level - this.low - p.pos.y) * Math.min(1, dt * 5);
    p.flap += dt * (this.up ? 5 : 9);
    p.waveTo = this.up && this.hello < 2.6 ? 1 : 0;
    // upright to say hello, else flat; now and then out of the water in an arch
    const flat = this.up ? 0.12 : FLAT;
    if (this.arch === undefined && this.leapT < 0 && !this.up) {
      this.arch = 0;
      pools.splash(p.pos.x, this.level, p.pos.z, 0.8);
    }
    if (this.arch !== undefined) {
      this.arch += dt / 0.85;
      const k = clamp(this.arch, 0, 1);
      p.lift = 0.72 * arc(k);
      p.pitch = FLAT - 0.75 * Math.cos(Math.PI * k);
      const f = Math.min(1, dt * 1.5);
      if (pools.shore(p.pos.x + Math.sin(p.h) * f, p.pos.z + Math.cos(p.h) * f) > 0.3) (p.pos.x += Math.sin(p.h) * f), (p.pos.z += Math.cos(p.h) * f);
      if (k >= 1) {
        this.arch = undefined;
        this.leapT = rand(3.5, 8);
        pools.splash(p.pos.x, this.level, p.pos.z, 1.1);
      }
    } else {
      p.pitch += (flat - p.pitch) * Math.min(1, dt * 4);
      p.lift += ((this.up ? 0.06 : 0.03 * Math.sin(this.t * 2.4)) - p.lift) * Math.min(1, dt * 6);
      p.roll = this.up ? 0 : -this.look * 0.12;
      if ((this.ringT = (this.ringT ?? 0) - dt) < 0) {
        this.ringT = this.up ? 0.7 : 0.45;
        pools.ring(p.pos.x + Math.sin(p.h) * 0.2, this.level, p.pos.z + Math.cos(p.h) * 0.2, 0.42);
      }
    }
    if (this.t > this.stay && this.arch === undefined && !this.up && back) {
      this.state = 'out';
      this.t = 0;
      this.from.copy(p.pos);
      this.T = 0.55 + 0.13 * Math.hypot(back.x - p.pos.x, back.z - p.pos.z);
      p.waveTo = 0;
      pools.splash(p.pos.x, this.level, p.pos.z, 1.3);
    }
    return false;
  }
}

// ---------------------------------------------------------------- the salmon that live in the water
/** [Blender x, y, how far they range, how many]: 日月潭 by the jetty, 金獅湖, the river below 拉拉山, the pool in the east */
const HOMES = [[-13.4, 10, 3.2, 2], [-33.9, -62.1, 1.9, 1], [22.6, 79.4, 1.6, 1], [11.4, 0.9, 1.6, 1], [35.4, 44.9, 1.2, 1]];
const COLOURS = ['#6f9fc8', '#f0c25a', '#7fb58a', '#b48ac6', '#e58a72', '#5fa8a0'];

export class Swimmers {
  constructor(people, pools) {
    this.list = [];
    for (const [x, y, r, n] of HOMES) {
      for (let i = 0; i < n; i++) {
        const at = pools.near(x + i * 1.2, -y + i * 0.8, 3, 0.4);
        if (!at) continue;
        const p = people.add({ kind: 'salmon', top: COLOURS[this.list.length % COLOURS.length], accent: '#ffffff', wear: [], size: rand(0.86, 1) });
        p.h = rand(0, 6);
        this.list.push(new Swim(pools, p, at, Infinity, { x, z: -y, r }));
      }
    }
  }

  update(dt, visitor) {
    for (const s of this.list) {
      const far = Math.hypot(s.p.pos.x - visitor.x, s.p.pos.z - visitor.z);
      s.p.shown = far < 70;
      if (s.p.shown) s.update(dt, visitor, null);
    }
  }
}
