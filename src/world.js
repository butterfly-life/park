import * as THREE from 'three';
import { DRY } from './daynight.js';
import { LooseButterflies } from './butterflies.js';

// Before and after (2026-12-28). Every zone is found as it was when nobody cared for its butterflies: no net beside the
// freeway and the purple crows are hit by cars, bare roofs in the city, a dry garden, a locked case full of specimens...
// The guide's mission changes it in front of the visitor's eyes, and it stays changed: other things stand there, the
// butterflies are back, the colours too. One table (ZONES) says what belongs to which state; the scenes themselves
// (plays.js) play the way from the one to the other.
//
//   at, r     the dry place round the scene: its ground, plants and things are pale until the mission is done (daynight.js)
//   before    objects that stand there only before (Z?_Before_* of the .blend); after: only afterwards
//   bugs      [which swarms (a test for their names), the share of them there before]
//   labels    names of places that are different before: [Chinese, English], or null for no name at all
//   now       one line on the story card: [before, after]
//
// Nothing of this is kept when the page is loaded again: the next visitor finds the island as it was.

const list = (name, n) => Array.from({ length: n }, (_, i) => `${name}${i + 1}`);
const TAU = Math.PI * 2;
const HEAL = 5; // seconds in which the colour comes back
const V = ([x, y, z]) => new THREE.Vector3(x, z, -y);

export const ZONES = {
  entrance: {
    zone: 'Z0_Entrance', at: [-24.2, -101.4], r: 7.5,
    before: [], after: [], bugs: [[/^Z0_Butterflies/, 0.1]],
    labels: { 蝴蝶王國地圖: ['睡著的蝴蝶王國', 'The Sleeping Butterfly Kingdom'] },
  },
  maolin: {
    zone: 'Z7_Maolin', at: [-7.5, -73.5], r: 12,
    before: [], after: ['Z7_Play_Net', 'Z7_Play_Cones', 'Z7_Play_Truck'], bugs: [],
    labels: { '國道 3 號・讓蝶道': ['國道 3 號・還沒有防護網', 'Freeway 3, No Net Yet'] },
    now: ['現在：沒有防護網，紫斑蝶低低飛過國道，被車子撞落。', '你做到了：網子架好了，紫斑蝶飛得比大車還高。'],
  },
  jinshi: {
    zone: 'Z6_Jinshi', at: [-38.3, -68], r: 10,
    before: ['Z6_Before_Dry_Garden'], after: ['Z6_Play_Host_Trellis', 'Z6_Play_Nectar_Beds', 'Z6_Drinking_Idea'], bugs: [[/^Z6_(Demo|Butterflies_Outdoor)/, 0]],
    labels: { '爬森藤・大白斑蝶的食草': ['空空的棚架', 'An Empty Trellis'], 蜜源花圃: ['枯掉的花圃', 'Withered Flower Beds'] },
    now: ['現在：花圃枯了，大白斑蝶停一下就飛走。', '你做到了：食草和蜜源花都種好，大白斑蝶住下來了。'],
  },
  meinong: {
    zone: 'Z5_Meinong', at: [-37, -42.5], r: 15,
    before: ['Z5_Before_Survey', 'Z5_Play_Dam_Outline'], after: ['Z5_Ribbon_Line', 'Z5_Senna_Saplings', 'Z5_Puddling_Butterflies'], bugs: [[/^Z5_/, 0.12]],
    labels: { 沒有蓋成的大壩: ['預定蓋大壩的地方', 'Where the Dam Is Planned'], '新種的鐵刀木・淡黃蝶的食草': null },
    now: ['現在：山谷插滿紅旗，準備蓋水庫，黃蝶越來越少。', '你做到了：水庫沒有蓋，滿谷的黃蝶都在。'],
  },
  chiayi: {
    zone: 'Z4_Chiayi', at: [-42.6, -19], r: 10,
    before: ['Z4_Before_Empty'], after: [...list('Z4_Play_Stage_', 4), 'Z4_Play_Arbour_Vine'], bugs: [[/^Z4_Life/, 0]],
    labels: { '1 卵': null, '2 毛毛蟲': null, '3 蛹': null, '4 黃裳鳳蝶': null, '馬兜鈴・黃裳鳳蝶的食草': ['枯掉的馬兜鈴棚', 'A Withered Pipevine Arbour'] },
    now: ['現在：馬兜鈴枯了，看不到黃裳鳳蝶。', '你做到了：馬兜鈴長回來，黃裳鳳蝶從卵長大，飛起來了。'],
  },
  musheng: {
    zone: 'Z3_Musheng', at: [-6.5, 22.5], r: 10,
    before: ['Z3_Before_Export'], after: ['Z3_Play_Class_Plants'], bugs: [[/^Z3_(Released|Class)/, 0]],
    labels: { 打開的標本箱: ['關著的標本箱', 'The Closed Specimen Case'], 今天的食草教室: ['等著外銷的貨箱', 'Crates for Export'] },
    now: ['現在：標本箱關著，一箱箱蝴蝶等著賣到國外。', '你做到了：蝴蝶飛回天空，貨箱變成了食草教室。'],
  },
  fuyuan: {
    zone: 'Z8_Fuyuan', at: [21, 5.6], r: 13,
    before: ['Z8_Before_Stakes'], after: [...list('Z8_Play_Camphor_', 5), 'Z8_Camphor_Grove'], bugs: [[/^Z8_/, 0]],
    labels: { '樟樹・青帶鳳蝶的食草': ['還沒種樹的空地', 'Bare Ground, No Trees Yet'] },
    now: ['現在：這裡是一片空地，沒有樹，也沒有青帶鳳蝶。', '你做到了：樟樹長成森林，青帶鳳蝶飛來了。'],
  },
  lalashan: {
    zone: 'Z2_Lalashan', at: [5.7, 79.2], r: 11,
    before: ['Z2_Before_Pit'], after: ['Z2_Play_Sassafras', 'Z2_Host_Branch', 'Z2_Fallen_Leaves'], bugs: [[/^Z2_(Sassafras|Butterflies_Maraho)/, 0]],
    labels: { '台灣檫樹・寬尾鳳蝶唯一的食草': ['消失的台灣檫樹', 'The Lost Taiwan Sassafras'] },
    now: ['現在：台灣檫樹不見了，寬尾鳳蝶也不見了。', '你做到了：檫樹種回來，寬尾鳳蝶也飛回來了。'],
  },
  jiannan: {
    zone: 'Z1_Jiannan', at: [48.3, 99.6], r: 11,
    before: [...list('Z1_Before_Roof_', 5), 'Z1_Before_Street'], after: [...list('Z1_Play_Green_', 5), 'Z1_Play_Street_Trees'], bugs: [[/^Z1_City/, 0]],
    labels: { 種滿花的台北街道: ['空空的台北街道', 'A Bare Taipei Street'] },
    now: ['現在：屋頂和陽台空空的，蝴蝶找不到地方停。', '你做到了：整條街都開花，蝴蝶飛進城市了。'],
  },
};
const KEYS = Object.keys(ZONES);

export class World {
  /** play: the stage (its part() remembers where everything belongs); gates: gates.json, the walk map's changes */
  constructor({ play, labels, butterflies, walk, gates, scene, noLines }) {
    Object.assign(this, { play, butterflies, walk });
    this.done = new Set();
    this.front = Object.fromEntries(KEYS.map((k) => [k, -2])); // how far the colour has come back
    this.goal = { ...this.front };
    // names of places, both ways
    this.names = KEYS.map((key) => {
      const out = [];
      for (const it of labels.items) {
        const zh = it.el.childNodes[0]?.nodeValue;
        const z = ZONES[key];
        if (it.kind === 'theme' && zh && zh in z.labels) out.push({ it, now: [zh, it.el.childNodes[1]?.textContent ?? ''], was: z.labels[zh], show: it.show });
      }
      return [key, out];
    });
    // the walk map: what a zone's cells are before and after
    this.cells = Object.fromEntries(KEYS.map((key) => {
      const flat = gates[ZONES[key].zone.split('_')[0]] ?? [];
      const c = [];
      for (let i = 0; i < flat.length; i += 2) c.push([flat[i], walk.f[flat[i]], flat[i + 1]]);
      return [key, c];
    }));
    // butterflies that belong to a state: pinned in the closed case, awake over the little Taiwan
    this.flock = new LooseButterflies(40);
    noLines?.(this.flock.mesh.material);
    scene.add(this.flock.mesh);
    KEYS.forEach((k) => this.put(k));
    this.crowd();
  }

  isDone(key) {
    return this.done.has(key);
  }

  /** the line on the story card */
  status(zone) {
    const key = KEYS.find((k) => ZONES[k].zone === zone);
    return key && ZONES[key].now ? { text: ZONES[key].now[this.done.has(key) ? 1 : 0], done: this.done.has(key) } : null;
  }

  /** everything of a zone as it is now (or as told); the play's reset() calls this for all */
  put(key, after = this.done.has(key)) {
    const z = ZONES[key];
    const P = this.play;
    for (const [names, on] of [[z.before, !after], [z.after, after]]) {
      for (const n of names) {
        const o = P.part(n);
        if (!o) continue;
        const b = P.parts.get(o);
        o.position.copy(b.position);
        o.quaternion.copy(b.quaternion);
        o.scale.copy(b.scale);
        o.visible = on;
      }
    }
    for (const [test, part] of z.bugs) this.butterflies?.show(test, after ? 1 : part);
    for (const { it, now, was, show } of this.names.find(([k]) => k === key)[1]) {
      const words = after ? now : was;
      it.show = words ? show : [0, 0];
      if (words) (it.el.childNodes[0].nodeValue = words[0]), it.el.childNodes[1] && (it.el.childNodes[1].textContent = words[1]);
    }
    for (const [c, was, now] of this.cells[key]) this.walk.setFlag(c, after ? now : was);
    this.goal[key] = this.front[key] = after ? z.r + 3 : -2;
    if (key === 'maolin') {
      P.traffic?.setClosed(after, true);
      if (P.stream) (P.stream.open = true), (P.stream.low = P.stream.lowTo = after ? 0 : 1);
    }
    if (key === 'musheng') {
      const d = P.data.musheng;
      if (!after && d) P.turnX('Z3_Play_Case_Lid', THREE.MathUtils.degToRad(-d.open));
      else P.turnX('Z3_Play_Case_Lid', 0);
      const s = P.part('Z3_Play_Specimens');
      if (s) s.visible = after;
    }
    if (key === 'entrance') for (let i = 1; i <= 8; i++) (P.part(`Z0_Play_Butterfly_${i}`) ?? {}).visible = !after;
  }

  putAll() {
    for (const k of KEYS) this.put(k);
  }

  /** the mission is done: from now on this is how the zone is */
  finish(key) {
    this.done.add(key);
  }

  /** the colour comes back, from the middle outward (a play calls it at the right moment) */
  heal(key) {
    this.goal[key] = ZONES[key].r + 3;
  }

  /** the butterflies that sit in the closed case or fly over the map. hide: a zone whose scene is on (it has its own) */
  crowd(hide = null) {
    const F = this.flock;
    F.clear();
    const { entrance: e, musheng: m } = this.play.data;
    const K = this.play.kinds;
    if (m && !this.done.has('musheng') && hide !== 'musheng') {
      for (const [x, y, z, kind] of m.cells) {
        const p = V([x, y, z]);
        F.add({ colors: K(kind), span: 0.38, path: (t, out) => out.copy(p), pitch: THREE.MathUtils.degToRad(m.tilt) });
      }
    }
    if (e && this.done.has('entrance') && hide !== 'entrance') {
      const kind = { jiannan: 'paris', lalashan: 'maraho', musheng: 'monarch', chiayi: 'troides', meinong: 'lemon', jinshi: 'idea', maolin: 'crow', fuyuan: 'sarpedon' };
      e.homes.forEach(([x, y, z, key], i) => {
        const p = V([x, y, z]);
        const path = (t, out) => {
          const a = i * 1.9 + t * (0.7 + 0.06 * i) * (i % 2 ? 1 : -1);
          return out.set(p.x + Math.cos(a) * 0.75, p.y + 0.9 + 0.3 * Math.sin(t * 0.9 + i), p.z + Math.sin(a) * 0.75);
        };
        F.go(F.add({ colors: K(kind[key]), span: 0.7, path }));
      });
    }
  }

  update(dt, eye) {
    KEYS.forEach((key, i) => {
      const z = ZONES[key];
      const d = this.goal[key] - this.front[key];
      if (d > 0) this.front[key] = Math.min(this.goal[key], this.front[key] + ((z.r + 5) / HEAL) * dt);
      else if (d < 0) this.front[key] = this.goal[key];
      DRY[i].set(z.at[0], -z.at[1], this.front[key] > z.r + 2 ? 0 : z.r, this.front[key]);
    });
    const near = (key) => Math.hypot(ZONES[key].at[0] - eye.x, -ZONES[key].at[1] - eye.z) < 60;
    if (near('entrance') || near('musheng')) this.flock.update(dt);
  }
}
