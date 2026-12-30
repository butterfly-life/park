import * as THREE from 'three';
import { pinTo } from './interact.js';
import { SMALL_TALK, KIND_TALK, NIGHT_TALK } from './quests.js';
import { KINDS } from './animals.js';
import { wrap } from './people.js';
import { perform, pace, stopAct, TRICK, Pools, Swim, Swimmers } from './traits.js';

// Animals (2026-12-28; animals.js) strolling along the island's roads and footpaths: alone, in pairs, now and then with
// a child, with a 斗笠, a 茄芷袋 or a cup of 珍珠奶茶. They keep to the right, stop to look about, greet the visitor with a
// wave and a word, and step aside: nobody ever stands in the way. Now and then each does what its kind does: magpies fly on
// a little, salmon go for a swim, deer bound, … (traits.js). The lines they follow are the middles of the roads from the .blend (data/ways.json, export_web.py).
// Only a couple of dozen exist: who falls far behind the visitor turns up again on a road farther on.

const GROUPS = [1, 1, 2, 1, 3, 1, 2, 1, 1, 2, 1, 1, 2, 1, 3]; // how many walk together
const FAR = 60; // units from the visitor: farther away they are moved
const BORN = [18, 50]; // …to somewhere this far from the visitor
const JOIN = 2.3; // two lines this close to each other meet
const GREET = 2.6;
const pick = (a) => a[(Math.random() * a.length) | 0];
const rand = (a, b) => a + Math.random() * (b - a);

const TOP = ['#e58a72', '#6f9fc8', '#f0c25a', '#7fb58a', '#b48ac6', '#d9776a', '#5fa8a0', '#e8a0b4'];
const ACCENT = ['#6f9fc8', '#f0c25a', '#5fa8a0', '#c8453c', '#7d68c8', '#e8a0b4', '#7fb58a']; // (orange scarves are the visitor's)

let turn = (Math.random() * KINDS.length) | 0;
/** kind: the same as the one it walks with, or the next of the six, so that all of them are about */
function randomLook(child, kind = KINDS[turn++ % KINDS.length]) {
  const wear = [];
  const chance = (p, ...what) => Math.random() < p && wear.push(pick(what));
  if (kind === 'deer' && !child && Math.random() < 0.6) wear.push('antlers');
  else if (child) chance(0.45, 'wings', 'cap');
  else chance(0.45, 'straw', 'straw', 'cap');
  chance(0.3, 'boba');
  if (!child) chance(0.28, 'bag');
  if (!child) chance(0.4, 'vest', 'camera', 'scarf');
  chance(0.25, 'pack');
  return { kind, top: pick(TOP), accent: pick(ACCENT), wear, size: child ? rand(0.62, 0.72) : rand(0.94, 1.05) };
}

export class Walkers {
  /** ways: ways.json; hero: () => { pos, radius } the visitor, or the bicycle they ride */
  constructor({ people, walk, ways, camera, pools }) {
    this.people = people;
    this.pools = pools; // where one can swim
    this.swimmers = pools && new Swimmers(people, pools);
    this.walk = walk;
    this.camera = camera;
    this.ways = ways.ways.flatMap(({ name, w, pts }) => {
      // a line may end inside a building (the hall of 台北101): people go as far as its door
      const q = pts.map(([x, y]) => [x, -y]);
      const shut = ([x, z]) => walk.open(x, z) < 0.6;
      while (q.length && shut(q[0])) q.shift();
      while (q.length && shut(q.at(-1))) q.pop();
      return q.length > 1 ? [line(name, w, q)] : [];
    });
    this.meet();
    this.starts = [];
    for (const way of this.ways) {
      for (let s = 1; s < way.len - 1; s += 2) {
        const p = at(way, s);
        if (walk.open(p.x, p.z) > 0.9) this.starts.push({ way, s, x: p.x, z: p.z });
      }
    }
    this.groups = GROUPS.map((n) => ({
      n,
      kind: KINDS[turn++ % KINDS.length], // a family is of one kind, friends need not be
      mixed: n === 2 && Math.random() < 0.5,
    })).map(({ n, kind, mixed }) => ({
      n,
      members: Array.from({ length: n }, (_, i) => ({ p: people.add(randomLook(i === 2 || (n === 2 && !mixed && Math.random() < 0.4 && i === 1), i && mixed ? undefined : kind)), lat: n === 1 ? 0 : i === 2 ? 0 : (i - 0.5) * 0.56, back: i === 2 ? 0.55 : 0 })),
      way: null,
    }));
    this.bubble = document.createElement('div');
    this.bubble.className = 'bubble';
    document.getElementById('play-marks').appendChild(this.bubble);
    this.said = null;
    this.quiet = 0;
    this.first = true;
  }

  /** where the lines meet: at their ends, and where another line's end touches them on the way */
  meet() {
    for (const a of this.ways) a.joins = [];
    for (const a of this.ways) {
      if (a.loop) continue;
      for (const s of [0, a.len]) {
        const p = at(a, s);
        for (const b of this.ways) {
          if (b === a) continue;
          const q = nearest(b, p.x, p.z);
          if (q.d > JOIN) continue;
          a.joins.push({ s, way: b, to: q.s, end: true });
          b.joins.push({ s: q.s, way: a, to: s, end: false });
        }
      }
    }
  }

  place(g, hero, first) {
    for (let k = 0; k < 40; k++) {
      const c = pick(this.starts);
      const d = Math.hypot(c.x - hero.x, c.z - hero.z);
      if (d < (first ? 6 : BORN[0]) || d > BORN[1]) continue;
      if (this.groups.some((o) => o !== g && o.way && Math.hypot(o.x - c.x, o.z - c.z) < 4)) continue;
      if (!first && d < 34 && this.inView(c)) continue; // nobody pops up before one's eyes
      Object.assign(g, { way: c.way, s: c.s, x: c.x, z: c.z, dir: Math.random() < 0.5 ? 1 : -1, speed: rand(0.75, 1.15) * (g.n > 1 ? 0.85 : 1), pause: 0, next: rand(5, 16), trick: rand(3, 14), greeted: 0, last: null });
      for (const m of g.members) {
        m.swim = null;
        stopAct(m.p);
        m.p.waveTo = 0;
        this.aim(g, m);
        m.p.pos.set(m.x, this.walk.height(m.x, m.z), m.z);
        m.p.h = this.course(g);
        m.p.scale = 0;
      }
      return;
    }
  }

  inView({ x, z }) {
    _v.set(x, this.camera.position.y, z).project(this.camera);
    return Math.abs(_v.x) < 1.1 && _v.z < 1;
  }

  course(g) {
    const a = at(g.way, g.s - 0.4);
    const b = at(g.way, g.s + 0.4);
    return Math.atan2((b.x - a.x) * g.dir, (b.z - a.z) * g.dir);
  }

  /** where a member should be now: its place in the group, on the right half of the road, on open ground */
  aim(g, m) {
    const s = g.s - m.back * g.dir;
    const p = at(g.way, s);
    const h = this.course(g);
    const rx = -Math.cos(h);
    const rz = Math.sin(h); // to the right of the way it goes
    const half = g.way.w / 2;
    const keep = Math.max(0, Math.min(half - 0.35, half * 0.55)) + (g.n > 1 ? -0.15 : 0);
    for (const k of [1, 0.6, 0.2, -0.3]) {
      const l = keep * k + m.lat * (k > 0.5 ? 1 : 0.7);
      m.x = p.x + rx * l;
      m.z = p.z + rz * l;
      if (this.walk.open(m.x, m.z) >= 0.6 && !this.walk.solidAt(m.x, m.z)) return true;
    }
    m.x = p.x;
    m.z = p.z;
    return this.walk.open(p.x, p.z) >= 0.5;
  }

  /** visitor: { x, z, r (how much room it needs), face: true when people should greet it, talk: for how long it has been
   *  talking to a guide (then the room is the picture of the talk) } */
  update(dt, visitor) {
    this.swimmers?.update(dt, visitor);
    this.quiet -= dt;
    for (const g of this.groups) {
      if (!g.way || Math.hypot(g.x - visitor.x, g.z - visitor.z) > FAR) {
        this.place(g, visitor, this.first);
        if (!g.way) continue;
      }
      this.stroll(g, dt, visitor);
    }
    this.first = false;
    const s = this.said;
    if (s) {
      s.t -= dt;
      if (s.t < 0) this.said = null;
      s.p.set(s.m.p.pos.x, s.m.p.pos.y + s.m.p.lift + s.m.p.tall + 0.28, s.m.p.pos.z);
    }
    pinTo(this.bubble, this.said && visitor.face ? s.p : null, this.camera);
  }

  /** what this kind does: all of one kind together, one after the other */
  trick(g, dt) {
    g.trick -= dt;
    if (g.trick > 0 || g.pause > 0 || g.meet > 0 || g.members.some(({ p, swim }) => p.act || swim)) return;
    g.trick = rand(11, 24);
    const c = at(g.way, g.s);
    g.members.forEach((m, i) => {
      const { p } = m;
      const spot = p.kind === 'salmon' && this.pools?.near(p.pos.x, p.pos.z);
      if (spot && Math.abs(spot.y - p.pos.y) < 2.2 && !this.walk.solidAt(spot.x, spot.z)) {
        m.swim = new Swim(this.pools, p, spot);
        g.trick = rand(30, 50);
      } else perform(p, p.kind === 'magpie' && this.low(c) ? 'flutter' : TRICK[p.kind], i * 0.38);
    });
  }

  /** a roof, a bridge or a gate over the road: no flying there */
  low({ x, z }) {
    return this.walk.open(x, z) < 0.5;
  }

  stroll(g, dt, visitor) {
    const lead = g.members[0].p;
    const d = Math.hypot(lead.pos.x - visitor.x, lead.pos.z - visitor.z);
    g.greeted -= dt;
    // a greeting: stop, turn, wave, a word
    if (visitor.face && d < GREET && g.greeted < 0 && !this.said && this.quiet < 0) {
      g.greeted = 40;
      this.quiet = rand(26, 40); // a word now and then, not at every step
      g.pause = 3.6;
      g.meet = 3.4;
      this.bubble.textContent = pick(this.dark?.() && Math.random() < 0.6 ? NIGHT_TALK : Math.random() < 0.4 ? KIND_TALK[lead.kind] : SMALL_TALK);
      this.said = { m: g.members[0], t: 3.6, p: new THREE.Vector3() };
    }
    g.meet = Math.max(0, (g.meet ?? 0) - dt);
    g.next -= dt;
    if (g.next < 0) {
      g.next = rand(9, 24);
      if (!g.pause) g.pause = rand(2, 5);
    }
    if (!visitor.talk) this.trick(g, dt);
    const same = g.members.every(({ p }) => p.kind === lead.kind);
    const rush = same ? Math.max(...g.members.map(({ p }) => pace(p))) : 1;
    if (g.members.some((m) => m.swim)) g.pause = Math.max(g.pause, 0.5); // the others wait on the bank
    let go = 0;
    if (g.pause > 0) g.pause = Math.max(0, g.pause - dt);
    else {
      // wait for a member who fell behind
      const gap = Math.max(...g.members.map((m) => Math.hypot(m.p.pos.x - m.x, m.p.pos.z - m.z)));
      if (gap < 0.8 * Math.max(1, rush)) go = g.speed * dt * rush;
    }
    if (go) this.advance(g, go);
    const c = at(g.way, g.s);
    g.x = c.x;
    g.z = c.z;
    for (const m of g.members) {
      const { p } = m;
      if (!this.aim(g, m) && go) {
        g.dir *= -1; // a closed gate ahead: back the way they came
        this.aim(g, m);
      }
      if (m.swim) {
        if (m.swim.update(dt, visitor, { x: m.x, y: this.walk.height(m.x, m.z), z: m.z })) m.swim = null;
        p.turnTo = 0;
        p.scale = Math.min(1, p.scale + dt * 2.2);
        continue;
      }
      // walk to that place at walking pace, stepping aside for the visitor
      let tx = m.x - p.pos.x;
      let tz = m.z - p.pos.z;
      const dist = Math.hypot(tx, tz);
      const step = Math.min(dist, g.speed * 1.5 * Math.max(1, rush) * dt);
      let mx = dist > 0.03 ? (tx / dist) * step : 0;
      let mz = dist > 0.03 ? (tz / dist) * step : 0;
      const ax = p.pos.x - visitor.x;
      const az = p.pos.z - visitor.z;
      const near = Math.hypot(ax, az) || 1;
      if (near < visitor.r) {
        const push = Math.min(visitor.r - near, 3.2 * dt);
        const x = p.pos.x + (ax / near) * push;
        const z = p.pos.z + (az / near) * push;
        if (this.walk.open(x, z) >= 0.5) (mx = x - p.pos.x), (mz = z - p.pos.z);
      } else if (near < visitor.r + 0.12) {
        // at the edge of that room: round it, not into it
        const into = Math.min(0, (mx * ax + mz * az) / near);
        mx -= (ax / near) * into;
        mz -= (az / near) * into;
      }
      p.pos.x += mx;
      p.pos.z += mz;
      const floor = this.walk.height(p.pos.x, p.pos.z);
      p.pos.y += (floor - p.pos.y) * Math.min(1, dt * 12);
      const moved = Math.hypot(mx, mz) / Math.max(dt, 1e-4);
      p.speed = moved > 0.12 ? Math.min(moved, 1.6) : 0;
      if (moved > 0.12 && dist > 0.03) p.h += wrap(Math.atan2(mx, mz) - p.h) * Math.min(1, dt * 5);
      const to = Math.atan2(visitor.x - p.pos.x, visitor.z - p.pos.z);
      if (g.meet > 0) p.h += wrap(to - p.h) * Math.min(1, dt * 4);
      p.turnTo = g.meet > 0 ? 0 : g.pause > 0 ? 0.8 * Math.sin(p.seed * 20 + g.pause * 1.6) : visitor.face && near < 5 ? THREE.MathUtils.clamp(wrap(to - p.h), -0.9, 0.9) : 0;
      p.waveTo = g.meet > 1.2 ? 1 : 0;
      p.talkTo = g.meet > 0.4 && m === g.members[0] ? 1 : 0;
      // somebody who cannot get out of the picture of a talk is left out of it
      p.scale = visitor.talk && near < visitor.r - 0.5 && visitor.talk > 0.8 ? Math.max(0, p.scale - dt * 4) : Math.min(1, p.scale + dt * 2.2);
    }
  }

  /** along the line; into a side path now and then; at the end into another road, or back */
  advance(g, step) {
    const s0 = g.s;
    g.s += step * g.dir;
    const w = g.way;
    if (w.loop) g.s = ((g.s % w.len) + w.len) % w.len;
    const over = !w.loop && (g.s <= 0 || g.s >= w.len);
    const options = w.joins.filter((j) => {
      if (j.way === g.last) return false;
      if (over && Math.abs(j.s - (g.s <= 0 ? 0 : w.len)) < 1.2) return true;
      return !over && (j.s - s0) * g.dir > 0 && (j.s - g.s) * g.dir <= 0;
    });
    if (options.length && (over || Math.random() < 0.3)) {
      const j = pick(options);
      g.last = w;
      g.way = j.way;
      g.s = j.to;
      const n = j.way;
      g.dir = n.loop ? (Math.random() < 0.5 ? 1 : -1) : j.to < 1.5 ? 1 : j.to > n.len - 1.5 ? -1 : Math.random() < 0.5 ? 1 : -1;
      return;
    }
    if (over) {
      g.s = Math.min(w.len, Math.max(0, g.s));
      g.dir *= -1;
      g.last = null;
      g.pause = rand(2, 5); // they look at what is at the end of the path
    }
  }
}

const _v = new THREE.Vector3();

// ---------------------------------------------------------------- lines on the ground, by the distance along them
function line(name, w, pts) {
  const loop = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1.6 && pts.length > 30;
  if (loop) pts = [...pts, pts[0]];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { name, w, pts, cum, len: cum.at(-1), loop, joins: [] };
}

function at(way, s) {
  const { pts, cum, len, loop } = way;
  s = loop ? ((s % len) + len) % len : Math.min(len, Math.max(0, s));
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= s) lo = m;
    else hi = m;
  }
  const k = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return { x: pts[lo][0] + (pts[hi][0] - pts[lo][0]) * k, z: pts[lo][1] + (pts[hi][1] - pts[lo][1]) * k };
}

function nearest(way, x, z) {
  let best = { d: Infinity, s: 0 };
  way.pts.forEach((p, i) => {
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < best.d) best = { d, s: way.cum[i] };
  });
  return best;
}
