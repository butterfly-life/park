import * as THREE from 'three';

// What each kind of animal does that the others do not (2026-12-29, the user's wish: "fish swim, birds fly a little"):
//   台灣藍鵲        takes wing and flies on along the road, one behind the other, beating a few times and gliding
//   櫻花鉤吻鮭      jumps into the nearest water, swims about, leaps out of it, waves, and jumps ashore again
//   台灣梅花鹿      bounds on in high leaps
//   石虎            crouches, wriggles and pounces
//   台灣獼猴        turns a somersault
//   台灣黑熊        sits down for a rest, pats its belly, gets up and stretches
// and all of them jump (the space bar). ACTS are movements on the spot or along the way: they write lift, pitch, sq, arms,
// sit… of an animal (people.js draws them). Swim takes an animal over altogether, from the bank and back. Strollers do it
// (walkers.js), the guides now and then (guides.js), and the visitor (character.js).

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const soft = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k));
/** 0 → 1 in a seconds, back to 0 in the last b of T */
const swell = (t, T, a, b) => soft(t / a) * soft((T - t) / b);
const arc = (k) => 4 * k * (1 - k);

// ---------------------------------------------------------------- how a movement is drawn (2026-12-30)
// The user found the jumps and tricks stiff and sent a drawn jump to go by: it gathers itself first, stretches as it goes up,
// hangs at the top with its arms in the air, drops fast, is squashed on the ground and wobbles back, and arms, ears, hat
// and tail always come a little after the body. So every act is a few smooth tracks over time (no corners in them), and two
// springs (springs(), below) let arms and loose ends follow by themselves.
//   sq      stretched (+) and squashed (-), from the feet      lean    the upper body bends forward, the feet stay
//   arms    -1 back and down … 1 up in the air (armsTo)         reach   arms stretched out to the front
//   legs    both legs swing: + forward, - back                 tuck    knees drawn up
//   sway    the upper body leans to one side                   lag     loose ends blown up (falling) or down (rising)

/** a smooth line through [t, v, t, v, …], level at its peaks, so that it never overshoots */
function track(...q) {
  const n = q.length / 2;
  const T = Array.from({ length: n }, (_, i) => q[i * 2]);
  const Y = Array.from({ length: n }, (_, i) => q[i * 2 + 1]);
  const s = T.slice(1).map((t, i) => (Y[i + 1] - Y[i]) / (t - T[i]));
  const m = T.map((_, i) => (i === 0 || i === n - 1 || s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  return (t) => {
    if (t <= T[0]) return Y[0];
    if (t >= T[n - 1]) return Y[n - 1];
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i];
    const k = (t - T[i]) / h;
    const a = k * k * (3 - 2 * k);
    return Y[i] * (1 - a) + Y[i + 1] * a + h * k * (1 - k) * (m[i] * (1 - k) - m[i + 1] * k);
  };
}

/** height in the air, k from 0 to 1: up quickly, a moment of hanging, down quickly */
const hang = (k) => (k <= 0 || k >= 1 ? 0 : 1 - Math.abs(2 * k - 1) ** 2.5);

/** hops one after another: [take-off, landing, height]. Gives { T, sq, lift, k (0..1 in the air, else -1), i } */
function hops(list, amp = 1, rest = 0.42) {
  const q = [0, 0];
  list.forEach(([a, b, h], i) => {
    const w = amp * Math.min(1.15, 0.55 + h);
    const gap = i ? a - list[i - 1][1] : a;
    if (!i) q.push(a - Math.min(0.1, gap * 0.4), -0.25 * w); // gathers itself
    q.push(a + 0.05, 0.19 * w, a + (b - a) * 0.45, 0.03 * w, b - 0.02, 0.12 * w);
    const next = list[i + 1];
    if (next) q.push((b + next[0]) / 2, -0.24 * w);
    else q.push(b + 0.09, -0.28 * w, b + 0.23, 0.075 * w, b + 0.34, -0.025 * w, b + rest, 0);
  });
  const sq = track(...q);
  return {
    T: list.at(-1)[1] + rest,
    sq,
    at(t) {
      const i = list.findIndex(([a, b]) => t > a && t < b);
      if (i < 0) return { i, k: -1, lift: 0 };
      const [a, b, h] = list[i];
      const k = (t - a) / (b - a);
      return { i, k, lift: h * hang(k) };
    },
  };
}

const JUMP = hops([[0.2, 0.8, 0.62]]);
const J = { lean: track(0, 0, 0.13, 0.2, 0.26, -0.05, 0.55, -0.09, 0.8, 0.02, 0.9, 0.17, 1.12, 0), tuck: track(0, 0, 0.2, 0, 0.42, 0.45, 0.62, 0.3, 0.78, 0) };
const FLUTTER = hops([[0.18, 1.5, 0.5]], 0.7);
const BOUND = hops([[0.2, 0.66, 0.4], [0.8, 1.28, 0.46], [1.42, 1.94, 0.52]], 0.9);
const PRANCE = hops([[0.2, 0.52, 0.2], [0.64, 1.28, 0.62]]);
const SALMON = hops([[0.2, 0.92, 0.72]]);
const FLIP = hops([[0.3, 1.08, 0.86], [1.26, 1.46, 0.09]]);
const POUNCE = hops([[1.26, 1.78, 0.56]]);
const C = {
  lean: track(0, 0, 0.32, 0.52, 1.14, 0.58, 1.3, 0.02, 1.62, 0.06, 1.84, 0.42, 2.3, 0),
  sq: track(0, 0, 0.34, -0.15, 0.95, -0.17, 1.16, -0.29, 1.32, 0.2, 1.52, 0.05, 1.76, 0.1, 1.87, -0.27, 2.02, 0.07, 2.14, -0.02, 2.3, 0),
  reach: track(0, 0, 0.32, 0.38, 1.16, 0.3, 1.36, 1, 1.76, 0.95, 2.05, 0.25, 2.3, 0),
  legs: track(0, 0, 1.16, 0, 1.34, -0.85, 1.58, -0.2, 1.76, 0.45, 1.9, 0),
  pitch: track(1.2, 0, 1.34, -0.3, 1.52, 0.08, 1.74, 0.42, 1.92, 0.12, 2.1, 0),
};
const B = {
  lean: track(0, 0, 0.4, 0.42, 0.72, 0.1, 0.95, -0.14, 1.4, -0.08, 4.5, -0.06, 4.95, 0.62, 5.3, 0.42, 5.62, -0.12, 6.1, -0.05, 6.5, 0),
  sq: track(0, 0, 0.42, -0.13, 0.7, 0.05, 0.82, -0.2, 0.98, 0.06, 1.12, -0.03, 1.3, 0, 4.5, 0, 5.0, -0.13, 5.5, 0.05, 5.8, 0.13, 6.15, 0.02, 6.5, 0),
  sit: track(0.36, 0, 0.72, 1, 0.84, 1.14, 1.0, 0.96, 1.14, 1, 4.85, 1, 5.35, 0),
  drop: track(0.36, 0, 0.72, 1, 4.85, 1, 5.35, 0),
  reach: track(0, 0, 0.45, 0.42, 0.85, 0.1, 1.5, 0.3, 4.4, 0.3, 4.95, 0.6, 5.4, 0),
};
/** arms for a jump: back while it gathers itself, up at the top, down after it has landed */
const throwArms = (t, a, b, up = 1) => (t < a ? -0.55 * soft(t / Math.max(0.05, a * 0.7)) : t < a + 0.07 ? -0.35 : t < b + 0.05 ? up : 0);

/** T: how long; pace: how much faster it gets on along the road; dash(t): how fast the visitor's own animal gets on by
 *  itself; pose(p, t, T, dt) */
export const ACTS = {
  // the jump of everybody
  jump: {
    T: () => JUMP.T, pace: 1,
    pose(p, t) {
      const { lift, k } = JUMP.at(t);
      p.sq = JUMP.sq(t);
      p.lift = lift;
      p.armsTo = throwArms(t, 0.2, 0.8);
      p.lean = J.lean(t);
      p.tuck = J.tuck(t);
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  fly: {
    T: () => rand(3.8, 5.6), pace: 2.6,
    pose(p, t, T, dt) {
      const k = swell(t - 0.16, T - 0.3, 0.8, 1.2);
      const beats = t < 1.1 || T - t < 1.3 || (t % 2) < 1.15; // a few wing beats, then a glide
      p.beat += ((beats ? 1 : 0) - p.beat) * Math.min(1, dt * 7);
      p.flap += dt * (4 + 20 * p.beat);
      p.fly = k;
      p.lift = k * (1.45 + 0.1 * Math.sin(t * 2.3) + 0.06 * p.beat * Math.sin(p.flap));
      p.pitch = 1.02 * k - 0.35 * soft((T - t) / 1.2) * soft(1 - (T - t) / 1.2) * 4 * 0.5;
      p.roll = 0.16 * k * Math.sin(t * 1.3);
      p.sq = -0.2 * bump(t, 0, 0.12, 0.3) + 0.13 * bump(t, 0.16, 0.3, 0.6) - 0.2 * bump(t, T - 0.24, T - 0.13, T);
    },
  },
  flutter: {
    T: () => FLUTTER.T,
    pose(p, t, T, dt) {
      const { lift, k } = FLUTTER.at(t);
      const up = k < 0 ? 0 : soft(k * 5) * soft((1 - k) * 4);
      p.beat = 1;
      p.flap += dt * 25;
      p.fly = up;
      p.lift = lift;
      p.sq = FLUTTER.sq(t);
      p.pitch = 0.22 * up;
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  // three bounds: the legs trail as it goes up and come forward for the ground, the nose goes up and down with them
  bound: {
    T: () => BOUND.T, pace: 2.3, dash: (t) => (t > 0.2 && t < 1.94 ? 3.6 : 0),
    pose(p, t) {
      const { lift, k } = BOUND.at(t);
      const w = boundWave(t);
      p.lift = lift;
      p.sq = BOUND.sq(t);
      p.pitch = 0.27 * w;
      p.legs = 0.75 * w;
      p.armsTo = t < 0.2 ? -0.5 : t < 1.94 ? 0.25 - 0.3 * w : 0;
      p.reach = 0.62 * soft((t - 0.2) / 0.2) * soft((2.05 - t) / 0.25) * (0.75 - 0.25 * w);
      p.tuck = k < 0 ? 0 : 0.4 * Math.sin(Math.PI * k);
      p.leap = t > 0.1 && t < 2 ? 1 : 0;
    },
  },
  // on the spot: a little hop, then a high one with a look round
  prance: {
    T: () => PRANCE.T,
    pose(p, t) {
      const { lift, k, i } = PRANCE.at(t);
      p.lift = lift;
      p.sq = PRANCE.sq(t);
      p.armsTo = i === 0 ? 0.25 : throwArms(t - 0.44, 0.2, 0.84, 0.85);
      p.sway = 0.13 * Math.sin(t * 6.2) * soft(t / 0.2) * soft((PRANCE.T - t) / 0.4);
      p.legs = i === 1 ? -0.55 * Math.cos(Math.PI * k) * Math.sin(Math.PI * k) : 0;
      p.tuck = k < 0 ? 0 : (i ? 0.7 : 0.3) * Math.sin(Math.PI * k);
      p.lean = 0.16 * bump(t, 0, 0.12, 0.24) + 0.14 * bump(t, 1.28, 1.38, 1.6);
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  // low on its paws, the hind end wriggles; then the leap, paws first, and it shakes itself
  pounce: {
    T: () => 2.35, pace: 1,
    pace_at: (t) => (t < 1.2 ? 0.05 : t < 1.82 ? 3.6 : 0.3),
    dash: (t) => (t > 1.26 && t < 1.78 ? 3.4 : 0),
    pose(p, t) {
      const { lift, k } = POUNCE.at(t);
      p.lift = lift;
      p.sq = C.sq(t);
      p.lean = C.lean(t);
      p.reach = C.reach(t);
      p.legs = C.legs(t);
      p.pitch = C.pitch(t);
      p.sway = 0.15 * Math.sin((t - 0.36) * 19) * soft((t - 0.36) / 0.2) * soft((1.16 - t) / 0.14) + 0.09 * Math.sin((t - 1.95) * 26) * soft((t - 1.95) / 0.08) * soft((2.3 - t) / 0.25);
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  // a somersault: rolled up while it turns, opened out for the ground, a small hop with its arms up
  flip: {
    T: () => FLIP.T, pace: 1.2,
    pose(p, t) {
      const { lift, k, i } = FLIP.at(t);
      p.lift = lift;
      p.sq = FLIP.sq(t);
      const turn = i === 0 ? clamp((k - 0.1) / 0.78, 0, 1) : 0;
      p.pitch = Math.PI * 2 * (turn - (0.5 / Math.PI) * Math.sin(Math.PI * 2 * turn) * 0.8);
      const ball = i === 0 ? soft((k - 0.12) / 0.2) * soft((0.86 - k) / 0.2) : 0;
      p.tuck = ball;
      p.legs = 0.9 * ball;
      p.reach = 0.75 * ball;
      p.lean = 0.24 * bump(t, 0, 0.2, 0.34) + 0.5 * ball + 0.2 * bump(t, 1.08, 1.17, 1.3);
      p.armsTo = t < 0.3 ? -0.6 : ball > 0.3 ? 0 : t < 1.1 ? 0.95 : t < 1.2 ? 0.1 : t < 1.62 ? 1 : 0;
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  leap: {
    T: () => SALMON.T,
    pose(p, t) {
      const { lift, k } = SALMON.at(t);
      const up = k < 0 ? 0 : Math.sin(Math.PI * k);
      p.lift = lift;
      p.sq = SALMON.sq(t);
      p.pitch = k < 0 ? 0 : -0.95 * Math.cos(Math.PI * k) * soft(up * 1.4);
      p.swim = soft(up * 1.6);
      p.flap = t * 15;
      p.armsTo = throwArms(t, 0.2, 0.92, 0.3);
      p.leap = k >= 0 ? 1 : 0;
    },
  },
  // looks for a place behind it, drops onto its seat with a wobble, pats its belly, gets up over its knees and stretches
  sit: {
    T: () => 6.5, pace: 0,
    pose(p, t) {
      p.sit = B.sit(t);
      p.lift = -0.125 * B.drop(t);
      p.lean = B.lean(t);
      const calm = soft((t - 1.3) / 0.6) * soft((4.6 - t) / 0.5);
      p.sq = B.sq(t) + 0.018 * calm * Math.sin(t * 2.6);
      p.sway = 0.07 * calm * Math.sin(t * 1.5);
      p.reach = B.reach(t) + 0.2 * soft((t - 1.7) / 0.3) * soft((3.5 - t) / 0.3) * Math.abs(Math.sin(t * 6.2));
      p.armsTo = t > 5.5 && t < 6.1 ? 0.95 : 0;
    },
  },
};
/** 0 at a, 1 at b, 0 at c, smooth */
function bump(t, a, b, c) {
  return t <= a || t >= c ? 0 : t < b ? soft((t - a) / (b - a)) : soft((c - t) / (c - b));
}
/** -1 as a bound takes off, 1 as it comes down, back in between while it is on the ground */
const boundWave = track(0.08, 0, 0.24, -1, 0.62, 1, 0.84, -1, 1.24, 1, 1.46, -1, 1.9, 1, 2.12, 0);

/** what a kind does on a walk, and standing where it is */
export const TRICK = { magpie: 'fly', salmon: 'leap', deer: 'bound', cat: 'pounce', macaque: 'flip', bear: 'sit' };
export const ON_THE_SPOT = { magpie: 'flutter', salmon: 'leap', deer: 'prance', cat: 'pounce', macaque: 'flip', bear: 'sit' };

const REST = { lift: 0, pitch: 0, roll: 0, fly: 0, swim: 0, sit: 0, leap: 0, sq: 0, lean: 0, armsTo: 0, reach: 0, legs: 0, tuck: 0, sway: 0 };
/** the fields an animal needs for all this */
export const traitFields = () => ({ ...REST, flap: 0, beat: 0, act: null, arms: 0, armsV: 0, lag: 0, lagV: 0, was: 0, easing: 0 });

/** wait: seconds before it begins */
export function perform(p, name, wait = 0) {
  if (p.act || !ACTS[name]) return false;
  p.act = { ...ACTS[name], name, t: -wait };
  p.act.T = ACTS[name].T();
  return true;
}

/** how fast it gets on just now, as a share of its walk */
export const pace = (p) => (p.act && p.act.t > 0 ? (p.act.pace_at?.(p.act.t) ?? p.act.pace ?? 0) : 1);
/** units per second the visitor's animal gets on by itself */
export const dash = (p) => (p.act && p.act.t > 0 ? (p.act.dash?.(p.act.t) ?? 0) : 0);

/** arms, and what hangs loose, follow the body like something on a spring */
function springs(p, dt) {
  const v = (p.lift - p.was) / Math.max(dt, 1e-3);
  p.was = p.lift;
  const blown = p.act && !p.fly && !p.swim ? clamp(-v * 0.24, -0.75, 1) : 0;
  if (!p.act && Math.abs(p.arms) + Math.abs(p.armsV) + Math.abs(p.lag) + Math.abs(p.lagV) < 0.004) return void (p.arms = p.armsV = p.lag = p.lagV = 0);
  for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 60) {
    const h = Math.min(left, 1 / 60);
    p.armsV += ((p.armsTo - p.arms) * 210 - p.armsV * 17) * h;
    p.arms += p.armsV * h;
    p.lagV += ((blown - p.lag) * 260 - p.lagV * 15) * h;
    p.lag += p.lagV * h;
  }
}

export function actStep(p, dt) {
  const a = p.act;
  if (a) {
    a.t += dt;
    if (a.t >= a.T) {
      Object.assign(p, REST);
      p.act = null;
    } else if (a.t >= 0) a.pose(p, a.t, a.T, dt);
  } else if (p.easing > 0) {
    // broken off: back to standing in a moment, not at once
    p.easing -= dt;
    const k = p.easing <= 0 ? 0 : Math.exp(-dt * 13);
    for (const n in REST) p[n] *= k;
  }
  springs(p, dt);
}

/** soft: it straightens up in a moment */
export function stopAct(p, soft_ = false) {
  p.act = null;
  if (soft_) return void ((p.easing = 0.4), (p.leap = 0), (p.armsTo = 0));
  Object.assign(p, REST);
  p.easing = 0;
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
    this.onSplash?.({ x, y, z }, k); // (main.js: one hears it)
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
