import * as THREE from 'three';
import { grade, patchMaterial } from './look.js';
import { WIND, windGustAt } from './wind.js';
import { cloudShade } from './clouds.js';

// Petals in the wind. export_web.py lists every flower head in the beds and gardens, and the flowering
// senna trees of 黃蝶翠谷 (public/data/flowers.json); the flowers near the character shed petals, more when
// a gust passes (the same gust field that bends the grass). Petals tumble, sway across the wind, drift
// downwind as they fall, lie on the ground a few seconds (a strong gust can lift them again) and fade.

const COUNT = 600; // petals at most, in the air and on the ground
const RANGE = 16; // flowers this close to the character shed petals
const RATE = 0.06; // petals per second per flower in calm air; a full gust sheds four times as many
const MAX_RATE = 40; // ... but never more than this per second
const SIZE = [0.08, 0.12]; // petal length in units (exaggerated like the butterflies, so they read)
const FALL = 0.3; // falling speed in still air, units per second
const LIFT = 0.33; // a full gust holds a petal up (just above FALL: it hovers and sails downwind)
const LIE = [2.5, 6]; // seconds on the ground before fading
const CELL = 4; // flower lookup grid

const AIR = 1;
const GROUND = 2;
const rand = (a, b) => a + Math.random() * (b - a);

// a small cupped teardrop, 1 unit long along +z, lying in the xz plane
function petalGeometry() {
  const v = [
    [0, 0, -0.5],
    [-0.28, 0.06, -0.15], [0.28, 0.06, -0.15],
    [-0.32, 0.1, 0.2], [0.32, 0.1, 0.2],
    [-0.18, 0.08, 0.42], [0.18, 0.08, 0.42],
    [0, 0.05, 0.5],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setIndex([0, 2, 1, 1, 2, 4, 1, 4, 3, 3, 4, 6, 3, 6, 5, 5, 6, 7]);
  g.computeVertexNormals();
  return g;
}

// a little of their own light, so the colour still shows on the shaded side of a tumbling petal
const glow = {
  key: 'petal',
  apply(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.18;',
    );
  },
};

const _m = new THREE.Matrix4();
const _dq = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export class Petals {
  /** walk: the WalkMap (ground heights); data: flowers.json */
  constructor(walk, data) {
    this.walk = walk;
    this.time = 0;
    this.carry = 0;
    this.scan = 0;
    this.near = [];
    const colors = data.colors.map((c) => grade(new THREE.Color(c)));
    this.flowers = data.list.map(([x, y, z, c]) => ({ p: new THREE.Vector3(x, z, -y), color: colors[c] }));
    this.grid = new Map();
    this.flowers.forEach((f, k) => {
      const key = `${Math.floor(f.p.x / CELL)},${Math.floor(f.p.z / CELL)}`;
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(k);
    });

    const material = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide }), glow, cloudShade);
    this.mesh = new THREE.InstancedMesh(petalGeometry(), material, COUNT);
    this.mesh.name = 'Petals';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.petals = [];
    for (let i = 0; i < COUNT; i++) {
      this.petals.push({
        i,
        mode: 0,
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        q: new THREE.Quaternion(),
        axis: new THREE.Vector3(1, 0, 0),
        spin: 0,
        size: 0,
        timer: 0,
        seed: 0,
      });
      this.mesh.setMatrixAt(i, ZERO);
      this.mesh.setColorAt(i, _c.set('#ffffff'));
    }
    this.free = 0; // where to look for an unused petal next
  }

  ground(x, z) {
    const c = this.walk.cell(x, z);
    if (c < 0 || this.walk.f[c] === 0) return -Infinity;
    return this.walk.height(x, z);
  }

  nearFlowers(hero) {
    const out = [];
    const r = Math.ceil(RANGE / CELL);
    const ci = Math.floor(hero.x / CELL);
    const cj = Math.floor(hero.z / CELL);
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        const list = this.grid.get(`${i},${j}`);
        if (!list) continue;
        for (const k of list) {
          const p = this.flowers[k].p;
          if (Math.hypot(p.x - hero.x, p.z - hero.z) < RANGE) out.push(k);
        }
      }
    }
    return out;
  }

  spawn() {
    let b = null;
    for (let n = 0; n < COUNT; n++) {
      const c = this.petals[(this.free + n) % COUNT];
      if (!c.mode) {
        b = c;
        this.free = (c.i + 1) % COUNT;
        break;
      }
    }
    if (!b) return;
    const f = this.flowers[this.near[(Math.random() * this.near.length) | 0]];
    if (Math.random() > 0.3 + 0.7 * windGustAt(f.p.x, f.p.z)) return; // gusty spots shed more
    const d = WIND.dir.value;
    b.mode = AIR;
    b.p.set(f.p.x + rand(-0.08, 0.08), f.p.y + 0.02, f.p.z + rand(-0.08, 0.08));
    b.v.set(d.x * 0.3, rand(0.3, 0.7), d.y * 0.3);
    b.q.setFromEuler(new THREE.Euler(rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)));
    b.axis.set(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize(); // mostly tumbling end over end
    b.spin = rand(2, 6) * (Math.random() < 0.5 ? -1 : 1);
    b.size = rand(SIZE[0], SIZE[1]);
    b.seed = rand(0, 100);
    b.timer = 0;
    _c.copy(f.color).offsetHSL(0, 0, rand(-0.03, 0.06));
    this.mesh.setColorAt(b.i, _c);
    this.mesh.instanceColor.needsUpdate = true;
  }

  kill(b) {
    b.mode = 0;
    this.mesh.setMatrixAt(b.i, ZERO);
  }

  update(dt, hero) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if ((this.scan -= dt) < 0) {
      this.scan = 0.5;
      this.near = this.nearFlowers(hero);
    }
    if (this.near.length) {
      const gust = windGustAt(hero.x, hero.z);
      this.carry += Math.min(MAX_RATE, this.near.length * RATE * (0.6 + 3.4 * gust)) * dt;
      while (this.carry >= 1) {
        this.spawn();
        this.carry -= 1;
      }
    }

    const d = WIND.dir.value;
    const ws = WIND.strength.value / 0.32; // 1 in the ordinary breeze
    const k = Math.min(1, dt * 2);
    for (const b of this.petals) {
      if (!b.mode) continue;
      const g = windGustAt(b.p.x, b.p.z);
      let scale = b.size;
      if (b.mode === AIR) {
        const push = (0.5 + 1.8 * g) * ws; // downwind
        const sway = Math.sin(this.time * 3.1 + b.seed) * 0.35; // across the wind
        b.v.x += (d.x * push - d.y * sway - b.v.x) * k;
        b.v.z += (d.y * push + d.x * sway - b.v.z) * k;
        b.v.y += (-FALL + g * LIFT * ws + Math.sin(this.time * 4.3 + b.seed * 1.7) * 0.15 - b.v.y) * k;
        b.p.addScaledVector(b.v, dt);
        b.q.multiply(_dq.setFromAxisAngle(b.axis, b.spin * dt));
        const gr = this.ground(b.p.x, b.p.z);
        if (Number.isFinite(gr) && b.p.y <= gr + 0.004) {
          b.mode = GROUND;
          b.p.y = gr + 0.004;
          b.timer = rand(LIE[0], LIE[1]);
          b.q.setFromAxisAngle(UP, rand(0, 6.3)); // flat on the ground
        } else if (b.p.y < hero.y - 30) {
          this.kill(b); // blown off the island's edge
          continue;
        }
      } else {
        b.timer -= dt;
        if (g > 0.8 && Math.random() < dt * 0.5) {
          b.mode = AIR; // a strong gust picks it up again
          b.v.set(d.x * 0.6, 0.55, d.y * 0.6);
        } else if (b.timer < 0) {
          this.kill(b);
          continue;
        }
        scale *= Math.min(1, b.timer / 0.8); // shrink away at the end
      }
      if (Math.hypot(b.p.x - hero.x, b.p.z - hero.z) > RANGE + 12) {
        this.kill(b);
        continue;
      }
      _m.compose(b.p, b.q, _s.setScalar(scale));
      this.mesh.setMatrixAt(b.i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** petals in the air and on the ground (for checking in the console) */
  stats() {
    let air = 0;
    let ground = 0;
    for (const b of this.petals) (b.mode === AIR ? air++ : b.mode === GROUND && ground++);
    return { air, ground, flowersNear: this.near.length };
  }
}
