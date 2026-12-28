import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// Floating place names from public/data/labels.json (made by labels.py, see docs/06). A label shows
// while the camera-to-label distance is inside its "show" range.

const SHOW_KINDS = new Set(['zone', 'main', 'landmark', 'nature', 'nature_s', 'trail', 'gate', 'theme', 'service', 'social']);

export class Labels {
  constructor(scene, container) {
    this.renderer = new CSS2DRenderer();
    this.renderer.domElement.className = 'labels-layer';
    container.appendChild(this.renderer.domElement);
    this.scene = scene;
    this.items = [];
    this.visible = true;
    this.zones = [];
    this.only = null; // a Set of kinds to show (the opening's aerial view shows zone names only), or null
  }

  async load(url) {
    const data = await fetch(url).then((r) => r.json());
    for (const l of data.labels) {
      if (l.kind === 'zone') this.zones.push({ zh: l.zh, zone: l.zone, color: l.color, x: l.three[0], z: l.three[2], spots: [[l.three[0], l.three[2]]] });
      // its main building and theme scenes are the zone too: Taipei's street is some way from the garden on the hill
      if (l.kind === 'main' || l.kind === 'theme') this.zones.find((q) => q.zone === l.zone)?.spots.push([l.three[0], l.three[2]]);
      if (!SHOW_KINDS.has(l.kind)) continue;
      const el = document.createElement('div');
      el.className = `lb ${l.kind}`;
      el.textContent = l.zh;
      if (l.en) {
        const s = document.createElement('small');
        s.textContent = l.en;
        el.appendChild(s);
      }
      if (l.kind === 'zone' && l.color) el.style.background = l.color;
      const obj = new CSS2DObject(el);
      obj.position.set(l.three[0], l.three[1] + (l.kind === 'zone' ? 2 : 0.6), l.three[2]);
      obj.center.set(0.5, 1);
      this.scene.add(obj);
      this.items.push({ obj, el, show: l.show, kind: l.kind });
    }
  }

  toggle() {
    this.visible = !this.visible;
    this.renderer.domElement.style.display = this.visible ? '' : 'none';
  }

  /** nearest zone name to (x, z), within 26 units */
  zoneAt(x, z) {
    let best = null;
    let bd = 26 * 26;
    for (const zn of this.zones) {
      const d = Math.min(...zn.spots.map((s) => (s[0] - x) ** 2 + (s[1] - z) ** 2));
      if (d < bd) (bd = d), (best = zn.zh);
    }
    return best;
  }

  setSize(w, h) {
    this.renderer.setSize(w, h);
  }

  /** maxDist: extra cap on top of each label's own show range */
  render(camera, maxDist = Infinity) {
    if (!this.visible) return;
    for (const it of this.items) {
      const d = camera.position.distanceTo(it.obj.position);
      it.obj.visible = d >= it.show[0] && d <= Math.min(it.show[1], maxDist) && (!this.only || this.only.has(it.kind));
    }
    this.renderer.render(this.scene, camera);
  }
}
