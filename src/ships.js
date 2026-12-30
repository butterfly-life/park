import * as THREE from 'three';
import { noLines } from './watercolor.js';

// The ships that sail round the island all day (2026-12-27): a ferry, a whale-watching boat, two fishing boats and two
// sailboats, one behind the other on a closed line off the coast (zone_extras.py in the .blend works out the line: clear
// of the capes, the islets and the wind turbines). They bob, lean into the bends and draw a wake.

const SWELL = 0.05; // units: how far a ship rises and sinks

export class Ships {
  /** data: play.json's zones._moving.ships */
  constructor(island, data) {
    this.path = data.path;
    this.len = data.length;
    this.z = data.z;
    this.speed = data.speed;
    this.time = 0;
    this.gone = 0; // how far all of them have come along the line
    this.pace = null; // another speed than theirs: the visitor is on the ferry (rides.js)
    this.group = new THREE.Group();
    const foam = wakeTexture();
    this.list = [];
    for (const [name, s, L, W] of data.ships) {
      const o = island.getObjectByName(name);
      if (!o) continue;
      o.rotation.order = 'YXZ';
      const mat = new THREE.MeshBasicMaterial({ map: foam, transparent: true, depthWrite: false, opacity: 0.75 });
      noLines(mat);
      const wake = new THREE.Mesh(wakeGeometry(L, W), mat);
      wake.renderOrder = 2;
      this.group.add(wake);
      this.list.push({ o, s, L, W, wake, seed: s, sail: /Sail/.test(name) ? 1 : 0 });
    }
  }

  /** a point of the line, s units along it: out.set(x, 0, z) */
  at(s, out) {
    const n = this.path.length;
    const u = ((((s % this.len) + this.len) % this.len) / this.len) * n;
    const i = Math.floor(u) % n;
    const j = (i + 1) % n;
    const k = u - Math.floor(u);
    const [ax, ay] = this.path[i];
    const [bx, by] = this.path[j];
    return out.set(ax + (bx - ax) * k, 0, -(ay + (by - ay) * k));
  }

  /** the point of the line nearest to (x, z), as a length along it */
  nearest(x, z) {
    let best = 0;
    let bd = Infinity;
    for (let s = 0; s < this.len; s += 0.5) {
      this.at(s, _a);
      const d = (_a.x - x) ** 2 + (_a.z - z) ** 2;
      if (d < bd) (bd = d), (best = s);
    }
    return best;
  }

  where(b) {
    return (b.s + this.gone) % this.len;
  }

  /** all of them this much farther on (they keep their distances) */
  shift(d) {
    this.gone += d;
  }

  update(dt) {
    this.time += dt;
    this.gone += (this.pace ?? this.speed) * dt;
    const t = this.time;
    for (const b of this.list) {
      const s = b.s + this.gone;
      this.at(s + b.L * 0.35, _a);
      this.at(s - b.L * 0.35, _b);
      this.at(s + b.L * 1.2 + 4, _c);
      const yaw = Math.atan2(-(_a.z - _b.z), _a.x - _b.x); // +X forward
      const ahead = Math.atan2(-(_c.z - _a.z), _c.x - _a.x);
      const bend = Math.atan2(Math.sin(ahead - yaw), Math.cos(ahead - yaw));
      const small = 6 / (b.L + 3); // little boats dance, the ferry hardly moves
      const { o } = b;
      o.position.set((_a.x + _b.x) / 2, this.z + SWELL * small * Math.sin(t * 1.1 + b.seed), (_a.z + _b.z) / 2);
      o.rotation.set(0.03 * small * Math.sin(t * 0.9 + b.seed * 2) + bend * 0.18 + b.sail * 0.09, yaw, 0.022 * small * Math.sin(t * 1.3 + b.seed));
      b.wake.position.set(o.position.x, this.z + 0.045, o.position.z);
      b.wake.rotation.y = yaw;
      b.wake.material.opacity = 0.62 + 0.12 * Math.sin(t * 2.3 + b.seed);
    }
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** a widening V behind the stern, flat on the water, the ship pointing to +x */
function wakeGeometry(L, W) {
  const n = 14;
  const len = L * 1.1 + 3;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = L * 0.32 - t * len;
    const h = W * (0.5 + t * 1.25);
    pos.push(x, 0, -h, x, 0, h);
    uv.push(t, 0, t, 1);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function wakeTexture() {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const v = Math.abs(y / h - 0.5) * 2; // 0 in the middle, 1 at the arms of the V
      const ragged = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(y * 0.9) * 2.4) * Math.sin(x * 0.13 + y * 0.31);
      const arm = Math.exp(-(((v - 0.8) / 0.13) ** 2)) * (0.45 + 0.55 * ragged);
      const churn = Math.exp(-((v / 0.42) ** 2)) * (1 - t) ** 1.6 * (0.55 + 0.45 * ragged);
      const a = Math.min(1, arm * (1 - t) ** 1.1 + churn) * Math.min(1, t * 14);
      const k = (y * w + x) * 4;
      img.data[k] = img.data[k + 1] = 255;
      img.data[k + 2] = 250;
      img.data[k + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
