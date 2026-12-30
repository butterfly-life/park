import * as THREE from 'three';
import { ZONES } from './world.js';

// Where the sounds of the island come from (2026-12-30). sound.js knows how to play them; here stands what makes them:
//   things that stand     the fountain, three waterfalls, the Ferris wheel, wind turbines, the festival stage, the big clock
//   things that go about  the cars of the freeway, the little train of 阿里山, ferry, boats and sails, balloons
//   what kind of place    how many trees, flowers and butterflies there are round about, whether it is town or mountain,
//                         and whether its mission is done: a place that is waiting is quiet, a healed one full of voices
// Nothing is heard farther away than its `reach` (units; 1 unit = 2 m).

const V = (x, y, z = 0) => new THREE.Vector3(x, z, -y); // Blender -> three
const CELL = 4;

/** towns and high places: [Blender x, y, how far, how much] */
const TOWNS = [[45, 100, 24, 1], [-32, -75, 13, 0.7]];
const HEIGHTS = [[9, 77, 20, 1], [21, 58, 17, 0.9], [20, 37, 16, 1], [33, 47, 12, 0.7], [-5, -8, 15, 1], [-13, -10, 12, 0.6]];

/** a grid that counts things: near(x, z, r) gives how many there are within r units */
class Count {
  constructor(list) {
    this.n = new Map();
    for (const [x, y] of list) {
      const k = this.key(x, -y);
      this.n.set(k, (this.n.get(k) ?? 0) + 1);
    }
  }

  key(x, z) {
    return Math.round(x / CELL) * 1000 + Math.round(z / CELL);
  }

  near(x, z, r) {
    let s = 0;
    for (let i = -r; i <= r; i += CELL) for (let j = -r; j <= r; j += CELL) if (i * i + j * j <= r * r) s += this.n.get(this.key(x + i, z + j)) ?? 0;
    return s;
  }
}

export class Soundscape {
  /** trees: [[x, y, …]] (vegetation.json); flock: butterflies.json; the rest: the park's own things */
  constructor({ sound, trees, flock, motion, ships, traffic, bigClock, daynight, world, island }) {
    Object.assign(this, { sound, motion, ships, traffic, bigClock, daynight, world });
    this.trees = new Count(trees);
    this.flowers = new Count(flock?.flowers ?? []);
    this.swarms = (flock?.groups ?? []).filter((g) => !g.indoor).map((g) => ({ x: g.centre[0], z: -g.centre[1], r: g.radius + 2.5 }));
    sound.placeAt = (x, z) => this.what(x, z);
    this.t = 0;
    this.burnT = 1;
    this.shrineT = 12;
    this.hour = Math.floor(daynight.hour);

    const at = (name, fall) => {
      const o = island.getObjectByName(name);
      return o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : fall;
    };
    this.standing = [
      { id: 'fountain', name: 'fountain', p: at('Z0_Butterfly_Fountain', V(-23.3, -124.6, 2)), reach: 20, loud: 1 },
      { id: 'falls1', name: 'falls', p: at('Z8_Longyin_Waterfall', V(7.3, 2.7, 6)), reach: 30, loud: 1 },
      { id: 'falls2', name: 'falls', p: at('Z7_Lovers_Valley_Falls', V(-24, -53, 5)), reach: 24, loud: 0.75, rate: 1.12 },
      { id: 'falls3', name: 'falls', p: at('S2_Changchun_Falls', V(33, 47, 4)), reach: 22, loud: 0.65, rate: 1.2 },
      { id: 'stage', name: 'flags', p: at('Z5_Festival_Stage', V(-43, -40, 3)), reach: 13, loud: 0.7 },
      { id: 'gateflags', name: 'flags', p: at('Z0_Butterfly_Flags', V(-21, -112, 3)), reach: 14, loud: 0.6, rate: 1.1 },
    ];
    if (motion.wheel) this.standing.push({ id: 'wheel', name: 'wheel', p: motion.wheel.o.position, reach: 20, loud: 1 });
    motion.spinners.forEach((s, i) => this.standing.push({ id: `turbine${i}`, name: 'turbine', p: s.o.position, reach: 24, loud: 1, rate: 1 - 0.07 * ((i + 1) % 3) }));
    this.shrine = at('S2_Changchun_Shrine', V(33, 47, 4));
  }

  /** what kind of place this is, everything 0..1 */
  what(x, z) {
    const share = (list) => list.reduce((most, [a, b, r, k]) => Math.max(most, k * THREE.MathUtils.smoothstep(r - Math.hypot(a - x, b + z), 0, r * 0.6)), 0);
    let life = 1;
    let healed = 0;
    for (const key in ZONES) {
      const { at, r } = ZONES[key];
      const d = Math.hypot(at[0] - x, at[1] + z);
      if (d > r + 3) continue;
      if (this.world.isDone(key)) healed = 1;
      else life = Math.min(life, 0.25);
    }
    return {
      wood: Math.min(1, this.trees.near(x, z, 12) / 34),
      flowers: Math.min(1, this.flowers.near(x, z, 4) / 9),
      city: share(TOWNS),
      high: share(HEIGHTS),
      wings: this.swarms.some((s) => Math.hypot(s.x - x, s.z - z) < s.r) ? 1 : healed * 0.7,
      life: Math.min(life, 1) * (1 + 0.6 * healed),
    };
  }

  /** pos: where one listens */
  update(dt, pos) {
    const { sound } = this;
    if (!sound.live) return;
    this.t += dt;
    const far = (p, r) => Math.hypot(p.x - pos.x, p.z - pos.z) > r;
    const keep = (name, id, at, reach, loud, rate = 1) => !far(at, reach) && sound.keep(name, { id, at, reach, loud, rate, group: 'air' });
    for (const s of this.standing) keep(s.name, s.id, s.p, s.reach, s.loud, s.rate);

    // the freeway: every car is higher as it comes and lower as it goes
    this.traffic?.cars.forEach((c, i) => {
      if (!c.o.visible || !c.dir || far(c.o.position, 26)) return;
      const p = c.o.position;
      const d = Math.hypot(pos.x - p.x, pos.z - p.z) || 1;
      const comes = (c.dir.x * (pos.x - p.x) + c.dir.z * (pos.z - p.z)) / d;
      const big = Math.min(1, Math.max(0, ((c.long ?? 1) - 1) / 1.4)); // the coach: lower and louder
      keep('car', `car${i}`, p, 26, 0.75 + 0.35 * big, (1.06 - 0.3 * big + 0.05 * (i % 3)) * (1 + 0.09 * comes * (c.v / this.traffic.speed)));
    });

    // the little train, and its whistle when it comes out of the hill
    const cars = this.motion.train?.cars;
    if (cars?.length) {
      const engine = cars[0].o;
      const seen = cars.filter((c) => c.o.visible);
      if (seen.length) keep('train', 'train', seen[seen.length >> 1].o.position, 30, 1);
      if (engine.visible && this.train === false) sound.play('whistle', { at: engine.position, reach: 60, group: 'air' });
      this.train = engine.visible;
    }

    for (const b of this.ships?.list ?? []) {
      const p = b.o.position;
      if (b.sail) keep('flags', b.o.name, p, 18, 0.9, 0.85);
      else if (b.L > 10) keep('engine', b.o.name, p, 34, 1);
      else keep('putt', b.o.name, p, 24, 0.9, 0.95);
    }
    for (const f of this.motion.floaters) {
      if (f.kind === 'boat') f.o.visible && keep('putt', f.o.name, f.o.position, 13, f.held ? 0.8 : 0.55, 1.12);
    }
    this.burnT -= dt;
    if (this.burnT <= 0) {
      this.burnT = 4 + Math.random() * 5;
      const near = this.motion.floaters.filter((f) => f.kind === 'balloon' && !far(f.o.position, 30));
      const one = near.find((f) => f.held) ?? near[(Math.random() * near.length) | 0];
      if (one) sound.play('burner', { at: one.o.position, reach: 30, group: 'air' });
    }

    // the big clock: its pendulum, its hands when they are turned, the hour it strikes
    const c = this.bigClock;
    if (c?.dial) {
      const beat = Math.floor((c.t * 2.1) / Math.PI + 0.5);
      if (beat !== this.beat && !far(c.dial, 14)) sound.play('tock', { at: c.dial, reach: 14, rate: beat % 2 ? 1 : 0.88, group: 'air' });
      this.beat = beat;
      const h = this.daynight.hour;
      if (c.open && Math.floor(h * 6) !== Math.floor((this.was ?? h) * 6)) sound.play('gears');
      if (Math.floor(h) !== this.hour) {
        this.hour = Math.floor(h);
        if (this.daynight.rush === null && !c.open) sound.play('gong', { at: c.dial, reach: 34, rate: 1.25, group: 'air' });
      }
      this.was = h;
    }
    this.shrineT -= dt;
    if (this.shrineT <= 0) {
      this.shrineT = 26 + Math.random() * 30;
      sound.play('gong', { at: this.shrine, reach: 30, rate: 0.62, group: 'air' });
    }
  }
}
