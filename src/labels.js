import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// Floating place names from public/data/labels.json (made by labels.py, see docs/06). Since 2026-12-29 they are plain
// writing, Chinese with a small line of English, and only a few at a time: on a walk the nearest places in view (MOST), one
// zone further off to walk to, and the guides. A name never lies over another one, nor over the button or the bubble that somebody is reading (avoid).

const ROOM = new Set(['main', 'landmark', 'theme', 'nature', 'nature_s']); // what a walk shows; the zones and guides have their own rule
const MOST = 3;
const NEAR = 24; // units: names of places
const ZONE = [20, 62]; // one zone name between these two
// from the air the west's names stand to the left of their places and the east's to the right: neighbours do not touch
const SIDE = { Z4_Chiayi: 0.72, Z6_Jinshi: 0.88, Z7_Maolin: 0.14, Z8_Fuyuan: 0.36 };
const _v = new THREE.Vector3();

export class Labels {
  constructor(scene, container) {
    this.renderer = new CSS2DRenderer();
    this.renderer.domElement.className = 'labels-layer';
    container.appendChild(this.renderer.domElement);
    this.scene = scene;
    this.items = [];
    this.zones = [];
    this.hush = false; // something to look at stands right here: only the guides' names
    this.only = null; // a Set of kinds to show (the opening's aerial view shows zone names only), or null
    this.avoid = []; // elements that no name may cover
    this.next = 0;
  }

  async load(url) {
    const data = await fetch(url).then((r) => r.json());
    for (const l of data.labels) {
      if (/^S\d/.test(l.zone) && l.kind === 'zone') l.kind = 'main'; // 宜蘭 and 太魯閣: scenery, a name on the way, no zone of their own
      if (l.kind === 'zone') this.zones.push({ zh: l.zh, en: l.en, zone: l.zone, color: l.color, butterfly: l.butterfly, x: l.three[0], z: l.three[2], spots: [[l.three[0], l.three[2]]] });
      // its main building and theme scenes are the zone too: Taipei's street is some way from the garden on the hill
      if (l.kind === 'main' || l.kind === 'theme') this.zones.find((q) => q.zone === l.zone)?.spots.push([l.three[0], l.three[2]]);
      if (l.kind !== 'zone' && !ROOM.has(l.kind)) continue;
      this.add(l.kind, new THREE.Vector3(l.three[0], l.three[1] + (l.kind === 'zone' ? 2 : 0.6), l.three[2]), l.show, l.zh, l.en).zone = l.zone;
    }
  }

  /** a name at p; gives { obj, el, text, show, kind } (text: the element with the words) */
  add(kind, p, show, zh = '', en = '') {
    const el = document.createElement('div');
    el.className = `lb ${kind}`;
    const text = document.createElement('span');
    text.textContent = zh;
    if (en) text.appendChild(Object.assign(document.createElement('small'), { textContent: en }));
    el.appendChild(text);
    const obj = new CSS2DObject(el);
    obj.position.copy(p);
    obj.center.set(0.5, 1);
    obj.visible = false;
    this.scene.add(obj);
    const it = { obj, el, text, show, kind, off: 0 };
    this.items.push(it);
    return it;
  }

  /** the nearest zone to (x, z), within 26 units */
  zoneAt(x, z) {
    let best = null;
    let bd = 26 * 26;
    for (const zn of this.zones) {
      const d = Math.min(...zn.spots.map((s) => (s[0] - x) ** 2 + (s[1] - z) ** 2));
      if (d < bd) (bd = d), (best = zn);
    }
    return best;
  }

  setSize(w, h) {
    this.renderer.setSize(w, h);
  }

  /** which names are read now */
  choose(camera) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const pick = new Set();
    if (this.only) {
      for (const it of this.items) if (this.only.has(it.kind)) pick.add(it);
      for (const it of pick) if (it.kind === 'zone') it.obj.center.x = SIDE[it.zone] ?? 0.5;
      return pick;
    }
    const taken = this.avoid.filter((el) => el.style.display !== 'none' && el.offsetWidth).map((el) => {
      const r = el.getBoundingClientRect();
      return [r.left - 6, r.top - 6, r.right + 6, r.bottom + 6];
    });
    const list = [];
    for (const it of this.items) {
      if (this.hush && it.kind !== 'guide') continue;
      const d = camera.position.distanceTo(it.obj.position);
      const [a, b] = it.kind === 'zone' ? ZONE : it.kind === 'guide' ? it.show : [it.show[0], Math.min(it.show[1], NEAR)];
      if (d < a || d > b) continue;
      _v.copy(it.obj.position).project(camera);
      if (_v.z > 1 || Math.abs(_v.x) > 0.94 || Math.abs(_v.y) > 0.92) continue;
      it.obj.center.x = 0.5;
      const w = it.el.offsetWidth || 90;
      const x = (_v.x * 0.5 + 0.5) * W;
      const y = (0.5 - _v.y * 0.5) * H - 12;
      // a guide first; then what is near and in the middle; a name that is there stays a little longer
      const rank = it.kind === 'guide' ? d - 100 : d * (1 + 0.5 * Math.abs(_v.x)) * (it.see ? 0.8 : 1) * (it.kind === 'nature_s' ? 1.4 : 1) + (it.kind === 'zone' ? 100 : 0);
      list.push([rank, it, [x - w / 2, y - (it.kind === 'zone' ? 50 : 38), x + w / 2, y]]);
    }
    list.sort((a, b) => a[0] - b[0]);
    let n = 0;
    let zones = 0;
    for (const [, it, r] of list) {
      if (it.kind === 'zone' ? zones >= 1 : it.kind !== 'guide' && n >= MOST) continue;
      if (taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
      taken.push(r);
      pick.add(it);
      if (it.kind === 'zone') zones++;
      else if (it.kind !== 'guide') n++;
    }
    return pick;
  }

  render(camera) {
    const now = performance.now();
    if (now > this.next || this.only !== this.was) {
      this.next = now + 160;
      this.was = this.only;
      const pick = this.choose(camera);
      for (const it of this.items) {
        const see = pick.has(it);
        if (see !== Boolean(it.see)) {
          it.see = see;
          it.off = now + 400; // it fades before it goes
          if (see) (it.obj.visible = true), requestAnimationFrame(() => it.el.classList.toggle('see', it.see));
          else it.el.classList.remove('see');
        } else if (!see && now > it.off) it.obj.visible = false;
      }
    }
    this.renderer.render(this.scene, camera);
  }
}
