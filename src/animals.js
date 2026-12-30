import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The animals of Taiwan that live on the island (2026-12-28): the visitor plays one of them, and the guides and the
// strollers are of the same six kinds. Each stands on two feet, about 0.8 units tall (1 unit = 2 m), faces +z, and is one
// body with every hat, bag and tool on it, of which each animal wears a few (people.js moves and dresses them).
//
// What the cards say about them was looked up on 2026-12-28; the sources are in 02_專案資料/docs/08, section 9.

export const SPECIES = {
  bear: {
    zh: '台灣黑熊', trick: '坐下來休息', en: 'Formosan black bear', size: 1.05, tall: 0.86, color: '#5a4a48',
    fact: ['台灣唯一的原生熊，胸前有一個 V 字。目前是瀕臨絕種的保育類動物。', 'Taiwan\'s only native bear, with a V on its chest. It is endangered and protected.'],
  },
  macaque: {
    zh: '台灣獼猴', trick: '翻筋斗', en: 'Formosan macaque', size: 0.95, tall: 0.82, color: '#a07a58',
    fact: ['只住在台灣的猴子，也是台灣唯一的野生猴子。看到牠們，請不要餵食。', 'A monkey found only in Taiwan, and the only wild one here. Please do not feed it.'],
  },
  salmon: {
    zh: '櫻花鉤吻鮭', trick: '跳出水面', en: 'Formosan landlocked salmon', size: 0.96, tall: 0.8, color: '#d4808a',
    fact: ['住在高山冰冷的溪水裡。曾經只剩 253 尾，經過保育，2020 年調查超過 1 萬尾。', 'It lives in cold mountain streams. Once down to 253 fish; a 2020 survey counted over 10,000.'],
  },
  deer: {
    zh: '台灣梅花鹿', trick: '連續跳躍', en: 'Formosan sika deer', size: 1.03, tall: 0.86, color: '#c07a42',
    fact: ['1969 年左右在野外消失。1984 年起在墾丁復育，才又回到山野。', 'Gone from the wild around 1969. Since 1984 it has been brought back, in Kenting.'],
  },
  cat: {
    zh: '石虎', trick: '壓低身體，撲上去', en: 'Leopard cat', size: 0.93, tall: 0.86, color: '#c89a4e',
    fact: ['台灣的野生貓，耳朵後面有白斑。野外估計不到 500 隻，過馬路是牠們的大難題。', 'Taiwan\'s wild cat, with white spots behind its ears. Fewer than 500 are left; roads are a great danger.'],
  },
  magpie: {
    zh: '台灣藍鵲', trick: '張開翅膀小飛一段', en: 'Taiwan blue magpie', size: 0.95, tall: 0.8, color: '#3f7fc4',
    fact: ['只住在台灣的長尾鳥。哥哥姊姊會留下來，幫爸媽照顧弟弟妹妹。', 'A long-tailed bird found only in Taiwan. Older brothers and sisters stay to help raise the young.'],
  },
};
export const KINDS = Object.keys(SPECIES);

// what an animal can wear or carry: bit numbers in the instance's mask (0 = always there)
export const WEAR = { straw: 1, cap: 2, scarf: 3, vest: 4, apron: 5, pack: 6, wings: 7, book: 8, can: 9, flag: 10, camera: 11, glasses: 12, boba: 13, bag: 14, antlers: 15 };
const SLOT = { own: 0, top: 1, accent: 2 };
const PART = { body: 0, legL: 1, legR: 2, armL: 3, armR: 4, head: 5, tail: 6 };
/** the joints, the same for all (the shader in people.js turns the limbs about them) */
export const JOINT = { hip: [0.056, 0.15], shoulder: [0.1, 0.4], neck: 0.46, tail: [0.2, -0.09] };

const HEAD = 1.2;
const headY = (y) => 0.452 + (y - 0.47) * HEAD;

const V = THREE.Vector3;
const DARK = '#2b2423';
const WHITE = '#f8f2e6';

// ---------------------------------------------------------------- modelling tools
function noise(x, y, z) {
  const h = (a, b, c) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const i = [x, y, z].map(Math.floor);
  const f = [x, y, z].map((v, k) => v - i[k]).map((v) => v * v * (3 - 2 * v));
  let out = 0;
  for (let k = 0; k < 8; k++) {
    const d = [k & 1, (k >> 1) & 1, k >> 2];
    out += h(i[0] + d[0], i[1] + d[1], i[2] + d[2]) * d.reduce((w, on, a) => w * (on ? f[a] : 1 - f[a]), 1);
  }
  return out * 2 - 1;
}

/** hand-pressed: the surface pushed in and out a little */
function lumpy(g, amount, freq = 15, seed = 0) {
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const k = noise(p.getX(i) * freq + seed, p.getY(i) * freq, p.getZ(i) * freq) * amount;
    p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

const lathe = (rows, seg = 18) => new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);
const place = (g, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c)), new V(sx, sy, sz)));

/** a bent rod through pts, its radius r(t) for t 0..1, closed and rounded at both ends */
function rod(pts, r, seg = 12, round = 7) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, round);
  const p = g.attributes.position;
  const c = new V();
  const v = new V();
  const at = typeof r === 'function' ? r : () => r;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, c);
    const k = i === 0 || i === seg ? at(t) * 0.35 : at(t);
    for (let j = 0; j <= round; j++) {
      const n = i * (round + 1) + j;
      v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** a thin leaf (feather, fin, ear): outline points [x, y] in its own plane, a little thick */
function leaf(outline, thick = 0.012) {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: thick * 0.45, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -thick / 2);
  return g;
}

const ray = new THREE.Raycaster();
const lookAt = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

class Maker {
  constructor() {
    this.all = [];
  }

  /** colour: '#hex', a function (x, y, z, normal) => '#hex', or 'top' / 'accent': the colours of the clothes */
  add(g, part, colour, { wear = null, eye = 0 } = {}) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const n = P.count;
    const info = new Float32Array(n * 4);
    const tint = new Float32Array(n * 3);
    const slot = colour === 'top' || colour === 'accent' ? colour : 'own';
    const c = new THREE.Color('#ffffff');
    if (slot === 'own' && typeof colour === 'string') c.set(colour);
    for (let i = 0; i < n; i++) {
      info.set([PART[part], SLOT[slot], wear ? WEAR[wear] : 0, eye], i * 4);
      if (typeof colour === 'function') c.set(colour(P.getX(i), P.getY(i), P.getZ(i), [N.getX(i), N.getY(i), N.getZ(i)]));
      tint.set([c.r, c.g, c.b], i * 3);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', P);
    out.setAttribute('normal', N);
    out.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    out.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    out.setIndex(g.index ? [...g.index.array] : [...Array(n).keys()]);
    this.all.push(out);
    return g;
  }

  ball(part, colour, at, r, opt = {}) {
    const [w, h] = opt.seg ?? [14, 10];
    return this.add(place(new THREE.SphereGeometry(1, w, h), at, opt.rot, r), part, colour, opt);
  }

  /** a patch painted on the skin of g: seen from `from` toward `to`, an oval rx × ry turned by a */
  spot(g, part, colour, from, to, rx, ry = rx, a = 0, opt = {}) {
    const o = new V(...from);
    const d = new V(...to).sub(o).normalize();
    const side = new V().crossVectors(d, Math.abs(d.y) > 0.9 ? new V(0, 0, 1) : new V(0, 1, 0)).normalize();
    const up = new V().crossVectors(side, d);
    const seg = opt.seg ?? 9;
    const pts = [[0, 0]];
    const rings = Math.max(rx, ry) > 0.02 ? [0.5, 1] : [1]; // a big patch must bend with the skin
    for (const q of rings) {
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const x = Math.cos(t) * rx * q;
        const y = Math.sin(t) * ry * q;
        pts.push([x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
      }
    }
    const idx = [];
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      idx.push(0, 1 + i, 1 + j);
      if (rings.length > 1) idx.push(1 + i, 1 + seg + i, 1 + seg + j, 1 + i, 1 + seg + j, 1 + j);
    }
    return this.paint(g, part, colour, pts.map(([x, y]) => o.clone().addScaledVector(side, x).addScaledVector(up, y)), d, idx, opt);
  }

  /** a stroke painted on the skin of g along path ([x, y] as seen from the front, or from behind), widths per point */
  stroke(g, part, colour, path, width, opt = {}) {
    const back = opt.behind ? -1 : 1;
    const fine = [];
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y]) => new V(x, y, 0)));
    const n = opt.steps ?? 8;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      const t = curve.getTangent(i / n);
      const w = (typeof width === 'function' ? width(i / n) : width) / 2;
      for (const s of [-1, 0, 1]) pts.push(new V(p.x - t.y * w * s, p.y + t.x * w * s, back));
      fine.push(i);
    }
    const idx = [];
    for (let i = 0; i < n; i++) for (const k of [0, 1]) idx.push(i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3);
    return this.paint(g, part, colour, pts, new V(0, 0, -back), idx, opt);
  }

  paint(g, part, colour, origins, d, idx, opt) {
    lookAt.geometry = g;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    lookAt.updateMatrixWorld();
    const pos = [];
    const nor = [];
    let last = null;
    for (const o of origins) {
      ray.set(o, d);
      const hit = ray.intersectObject(lookAt)[0];
      const n = hit ? (hit.normal ?? hit.face.normal).clone() : last?.n ?? d.clone().negate();
      if (n.dot(d) > 0) n.negate();
      // off the edge of the shape: as deep as the point before
      const p = hit ? hit.point.clone() : o.clone().addScaledVector(d, last?.far ?? o.length());
      p.addScaledVector(n, opt.lift ?? 0.003);
      last = { n, far: hit?.distance ?? last?.far };
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
    }
    // the outside is the side the painter stood on
    const a = new V().fromArray(pos, idx[0] * 3);
    const b = new V().fromArray(pos, idx[1] * 3);
    const c = new V().fromArray(pos, idx[2] * 3);
    if (b.sub(a).cross(c.sub(a)).dot(d) > 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setIndex(idx);
    this.add(out, part, colour, opt);
  }

  /** both eyes: white ball, big dark pupil, a spark of light. x, y, z of the left one; r; turn: how far they look apart */
  eyes(x, y, z, r, { turn = 0.35, white = WHITE, pupil = 0.62, rim = null } = {}) {
    for (const s of [-1, 1]) {
      const put = (g, dx, dy, dz) => g.translate(dx, dy, dz).applyMatrix4(new THREE.Matrix4().makeRotationY(s * turn)).translate(s * x, y, z);
      if (rim) this.add(put(new THREE.SphereGeometry(r * 1.32, 12, 8).scale(1, 1, 0.55), 0, 0, -r * 0.12), 'head', rim);
      this.add(put(new THREE.SphereGeometry(r, 14, 10).scale(1, 1.06, 0.7), 0, 0, 0), 'head', white, { eye: y });
      this.add(put(new THREE.SphereGeometry(r * pupil, 12, 8).scale(1, 1.1, 0.45), -s * r * 0.12, 0, r * 0.52), 'head', '#1c1617', { eye: y });
      this.add(put(new THREE.SphereGeometry(r * 0.2, 8, 6).scale(1, 1, 0.5), r * 0.16, r * 0.26, r * 0.82), 'head', '#ffffff', { eye: y });
    }
  }

  // -------------------------------------------------------------- the common plush body
  /** legs with feet; skin, sole: colours */
  legs(skin, sole, { r = 0.05, foot = [0.05, 0.03, 0.066] } = {}) {
    for (const [part, s] of [['legL', -1], ['legR', 1]]) {
      const x = s * JOINT.hip[0];
      this.add(place(lathe([[0, 0.004], [r * 0.92, 0.008], [r, 0.04], [r, 0.12], [r * 0.8, 0.17], [0, 0.18]], 12), [x, 0, 0]), part, skin);
      this.ball(part, sole, [x, foot[1], 0.022], foot, { seg: [12, 8] });
    }
  }

  /** an arm hanging from its shoulder, with a hand */
  arms(skin, hand, { r = 0.034, len = 0.2, hr = 0.036 } = {}) {
    for (const [part, s] of [['armL', -1], ['armR', 1]]) {
      const x = s * JOINT.shoulder[0];
      const y = JOINT.shoulder[1];
      this.add(place(lathe([[0, -len], [r * 0.85, -len + 0.01], [r * 0.95, -len * 0.5], [r, -0.03], [r * 0.7, 0.012], [0, 0.02]], 10), [x, y, 0]), part, skin);
      this.ball(part, hand, [x, y - len, 0.002], [hr, hr, hr], { seg: [10, 8] });
    }
  }

  torso(colour, k = 1, seed = 1) {
    const rows = [[0, 0.1], [0.07, 0.102], [0.112, 0.14], [0.126, 0.2], [0.122, 0.27], [0.107, 0.34], [0.088, 0.4], [0.074, 0.45], [0, 0.48]];
    return this.add(lumpy(lathe(rows.map(([r, y]) => [r * k, y]), 24).scale(1, 1, 0.94), 0.003, 14, seed), 'body', colour);
  }

  /** clothes, bags and tools that fit every kind. hat: where the crown is; chest: how far the front stands out */
  outfit({ hat = [0, 0.75, -0.01], brow = 1, chest = 0.112, back = 0.115, hand = 0.2, wide = 1 } = {}) {
    const [hx, hy, hz] = hat;
    const W = (wear) => ({ wear });
    // 斗笠: the bamboo hat, with its ribbon
    this.add(place(lathe([[0.205, 0], [0.207, 0.008], [0.14, 0.05], [0.07, 0.098], [0.018, 0.13], [0, 0.133]], 24), [hx, hy - 0.035, hz], [-0.1, 0, 0]), 'head', (x, y, z) => (Math.floor(Math.hypot(x - hx, z - hz) / 0.026) % 2 ? '#e3c07a' : '#eed39a'), W('straw'));
    this.add(place(lathe([[0.2, 0.004], [0.1, 0.045], [0, 0.09]], 20), [hx, hy - 0.043, hz], [-0.1, 0, 0]), 'head', '#c79f5c', W('straw'));
    this.add(place(new THREE.TorusGeometry(0.128, 0.009, 5, 22), [hx, hy + 0.019, hz - 0.002], [Math.PI / 2 - 0.1, 0, 0]), 'head', 'top', W('straw'));
    // a cap with a visor
    this.add(place(new THREE.SphereGeometry(0.105, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), [hx, hy - 0.022, hz], [-0.08, 0, 0], [1.02, 0.78, 1.05]), 'head', 'accent', W('cap'));
    this.add(place(new THREE.CylinderGeometry(0.115, 0.12, 0.014, 16, 1, false, -1.15, 2.3), [hx, hy - 0.016, hz + 0.035], [0.12, 0, 0], [0.9, 1, 1.25]), 'head', 'accent', W('cap'));
    this.ball('head', 'top', [hx, hy + 0.062, hz], [0.014, 0.01, 0.014], W('cap'));
    // a butterfly on the head
    for (const s of [-1, 1]) {
      this.ball('head', 'accent', [hx + s * 0.05, hy + 0.055, hz + 0.02], [0.052, 0.038, 0.009], { rot: [-0.5, s * -0.35, s * 0.55], wear: 'wings', seg: [10, 6] });
      this.ball('head', 'accent', [hx + s * 0.038, hy + 0.02, hz + 0.034], [0.034, 0.028, 0.007], { rot: [-0.5, s * -0.35, s * -0.35], wear: 'wings', seg: [8, 6] });
    }
    this.ball('head', DARK, [hx, hy + 0.04, hz + 0.032], [0.011, 0.034, 0.011], W('wings'));
    // round glasses are per kind (they sit on the eyes); a scarf
    this.add(place(new THREE.TorusGeometry(0.083 * wide, 0.027, 8, 22), [0, 0.445, 0], [Math.PI / 2, 0, 0], [1, 1, 0.85]), 'body', 'accent', W('scarf'));
    this.add(rod([[0.05, 0.435, chest - 0.026], [0.062, 0.37, chest + 0.004], [0.066, 0.3, chest + 0.012]], (t) => 0.024 + 0.01 * t, 8, 6), 'body', 'accent', W('scarf'));
    this.ball('body', 'accent', [0.05, 0.437, chest - 0.02], [0.03, 0.028, 0.024], W('scarf'));
    // a sleeveless jacket, open in front
    const vest = new THREE.LatheGeometry([[0.128, 0.19], [0.13, 0.22], [0.127, 0.27], [0.112, 0.34], [0.094, 0.4], [0.086, 0.43]].map(([r, y]) => new THREE.Vector2(r * wide, y)), 26, 0.42, Math.PI * 2 - 0.84);
    this.add(vest.scale(1, 1, 0.96), 'body', 'accent', W('vest'));
    // an apron of Hakka flower cloth: red with peonies
    const apron = new THREE.CylinderGeometry(0.106 * wide, 0.133 * wide, 0.23, 16, 4, true, -1.0, 2.0).translate(0, 0.262, 0.0).scale(1, 1, 0.98);
    this.add(apron, 'body', 'accent', W('apron'));
    for (const [x, y, r, c] of [[-0.05, 0.33, 0.021, '#f7dfe0'], [0.036, 0.3, 0.024, '#f4b6bd'], [-0.026, 0.25, 0.024, '#f4b6bd'], [0.062, 0.232, 0.02, '#f7dfe0'], [-0.07, 0.205, 0.019, '#f4b6bd'], [0.016, 0.19, 0.019, '#f7dfe0']]) {
      this.spot(apron, 'body', c, [x, y, 1], [x, y, 0], r, r, 0, { wear: 'apron', lift: 0.004, seg: 7 });
      this.spot(apron, 'body', '#e9b93f', [x, y, 1], [x, y, 0], r * 0.34, r * 0.34, 0, { wear: 'apron', lift: 0.007, seg: 5 });
    }
    // a backpack
    this.add(place(lumpy(new THREE.SphereGeometry(1, 14, 10), 0.02, 3), [0, 0.32, -back - 0.028], [0, 0, 0], [0.083, 0.1, 0.055]), 'body', 'accent', W('pack'));
    this.ball('body', 'top', [0, 0.27, -back - 0.075], [0.05, 0.036, 0.02], W('pack'));
    // a camera on the chest
    this.add(place(new THREE.BoxGeometry(0.068, 0.046, 0.034), [0, 0.33, chest + 0.008]), 'body', '#4a4550', W('camera'));
    this.add(place(new THREE.CylinderGeometry(0.017, 0.017, 0.024, 12), [0, 0.329, chest + 0.034], [Math.PI / 2, 0, 0]), 'body', '#d8dce0', W('camera'));
    // ---- in the hands (the arm hangs straight down here)
    const [sx, sy] = JOINT.shoulder;
    const y = sy - hand;
    this.add(place(new THREE.BoxGeometry(0.088, 0.024, 0.118), [-sx, y - 0.006, 0.045]), 'armL', 'accent', W('book'));
    this.add(place(new THREE.BoxGeometry(0.081, 0.017, 0.122), [-sx, y - 0.006, 0.047]), 'armL', '#f6efdf', W('book'));
    this.add(place(new THREE.CylinderGeometry(0.042, 0.046, 0.075, 14), [sx, y - 0.06, 0.03], [-1, 0, 0]), 'armR', 'accent', W('can'));
    this.add(place(new THREE.CylinderGeometry(0.008, 0.013, 0.1, 8), [sx, y - 0.09, 0.09], [-0.2, 0, 0]), 'armR', 'accent', W('can'));
    this.add(place(new THREE.TorusGeometry(0.034, 0.007, 6, 12), [sx, y - 0.018, 0.01], [0, Math.PI / 2, 0]), 'armR', DARK, W('can'));
    this.add(place(new THREE.CylinderGeometry(0.007, 0.007, 0.5, 6), [sx, y, 0.13], [1.2, 0, 0]), 'armR', '#8f6038', W('flag'));
    this.add(place(new THREE.ConeGeometry(0.08, 0.18, 3, 1), [sx, y + 0.13, 0.32], [1.2, 0, 0], [0.14, 1, 1]), 'armR', 'accent', W('flag'));
    // 珍珠奶茶: milk tea with pearls at the bottom and a fat straw
    const cup = [sx, y + 0.005, 0.05];
    this.add(place(lathe([[0, -0.05], [0.025, -0.05], [0.034, 0.045], [0, 0.046]], 14), cup, [1.15, 0, 0]), 'armR', '#d9ab7c', W('boba'));
    this.add(place(lathe([[0.0262, -0.052], [0.0285, -0.02], [0, -0.019]], 14), cup, [1.15, 0, 0]), 'armR', '#4a2f28', W('boba'));
    this.add(place(new THREE.CylinderGeometry(0.037, 0.037, 0.009, 14), [cup[0], cup[1] + 0.0195, cup[2] + 0.043], [1.15, 0, 0]), 'armR', '#fbf4e6', W('boba'));
    this.add(place(new THREE.CylinderGeometry(0.0065, 0.0065, 0.09, 6), [cup[0], cup[1] + 0.035, cup[2] + 0.078], [1.15, 0, 0]), 'armR', 'accent', W('boba'));
    // 茄芷袋: the red, blue and green striped market bag
    const bag = new THREE.BoxGeometry(0.036, 0.125, 0.155, 1, 1, 12);
    this.add(place(bag, [-sx - 0.004, y - 0.125, 0.004]), 'armL', (_x, _y, z) => ['#c8453c', '#c8453c', '#3a6fa8', '#3a6fa8', '#5a9a5a', '#5a9a5a'][((Math.floor((z + 0.3) / 0.0129) % 6) + 6) % 6], W('bag'));
    for (const q of [-1, 1]) this.add(rod([[-sx - 0.004 + q * 0.014, y - 0.065, -0.036], [-sx - 0.004 + q * 0.01, y - 0.015, -0.022], [-sx - 0.004 + q * 0.01, y - 0.015, 0.026], [-sx - 0.004 + q * 0.014, y - 0.065, 0.042]], 0.006, 8, 5), 'armL', '#c8453c', W('bag'));
  }

  glasses(x, y, z, r, turn = 0.3) {
    for (const s of [-1, 1]) this.add(new THREE.TorusGeometry(r, r * 0.13, 6, 20).applyMatrix4(new THREE.Matrix4().makeRotationY(s * turn)).translate(s * x, y, z), 'head', '#5b4636', { wear: 'glasses' });
    this.add(rod([[-x + r * 0.8, y, z + 0.012], [0, y + 0.008, z + 0.018], [x - r * 0.8, y, z + 0.012]], 0.005, 6, 5), 'head', '#5b4636', { wear: 'glasses' });
  }

  /** all in one geometry; the head a good deal bigger than life, and close on the shoulders */
  done() {
    const g = mergeGeometries(this.all);
    const { position: P, aInfo: I } = g.attributes;
    for (let i = 0; i < P.count; i++) {
      if (I.getX(i) !== PART.head) continue;
      P.setXYZ(i, P.getX(i) * HEAD, headY(P.getY(i)), P.getZ(i) * HEAD);
      if (I.getW(i)) I.setW(i, headY(I.getW(i)));
    }
    return g;
  }
}

// ---------------------------------------------------------------- the six
const headBall = (m, at, r, colour, seed = 3) => m.add(lumpy(place(new THREE.SphereGeometry(1, 24, 16), at, [0, 0, 0], r), 0.003, 13, seed), 'head', colour);

const BUILD = {
  // 台灣黑熊: black fur, the cream V on the chest, a light muzzle, round ears
  bear(m) {
    const fur = '#473d42';
    const body = m.torso(fur, 1.1);
    m.stroke(body, 'body', '#f6e8c4', [[-0.088, 0.4], [-0.058, 0.352], [0, 0.312], [0.058, 0.352], [0.088, 0.4]], (t) => 0.016 + 0.026 * Math.sin(t * Math.PI), { steps: 14, lift: 0.004 });
    m.legs(fur, '#5d5054', { r: 0.056, foot: [0.056, 0.034, 0.072] });
    m.arms(fur, '#5d5054', { r: 0.041, hr: 0.043 });
    const head = headBall(m, [0, 0.615, 0], [0.163, 0.143, 0.146], fur);
    for (const s of [-1, 1]) {
      m.ball('head', fur, [s * 0.112, 0.585, 0.0], [0.066, 0.076, 0.082]); // the ruff on its cheeks
      m.ball('head', fur, [s * 0.112, 0.742, -0.012], [0.052, 0.052, 0.03]);
      m.ball('head', '#8a7470', [s * 0.112, 0.74, 0.008], [0.031, 0.032, 0.02], { seg: [10, 8] });
      m.spot(head, 'head', '#8d7a6c', [s * 0.071, 0.7, 1], [s * 0.071, 0.7, 0], 0.018, 0.011, s * -0.3);
    }
    m.ball('head', '#b99c80', [0, 0.578, 0.125], [0.069, 0.054, 0.062]);
    m.ball('head', '#241d1f', [0, 0.606, 0.184], [0.026, 0.019, 0.016], { seg: [12, 8] });
    m.add(rod([[-0.028, 0.56, 0.174], [0, 0.549, 0.187], [0.028, 0.56, 0.174]], 0.0052, 8, 5), 'head', '#5a3c34');
    m.eyes(0.068, 0.645, 0.125, 0.033, { turn: 0.38, pupil: 0.72 });
    m.ball('tail', fur, [0, 0.19, -0.125], [0.034, 0.03, 0.03], { seg: [10, 8] });
    m.glasses(0.068, 0.645, 0.15, 0.044, 0.3);
    m.outfit({ hat: [0, 0.752, -0.012], chest: 0.124, back: 0.125, wide: 1.1 });
    return head;
  },

  // 台灣獼猴: grey-brown fur, a bare pink face with whiskers round it, a long thick tail
  macaque(m) {
    const fur = '#a18f74';
    const pale = '#d6cab0';
    const skin = '#e6a48c';
    m.torso((x, y, z, n) => (n[2] > 0.55 && y < 0.42 ? pale : fur), 0.97);
    m.legs(fur, '#b98472', { r: 0.045 });
    m.arms(fur, '#c98f7a', { r: 0.031, len: 0.22, hr: 0.034 });
    const head = headBall(m, [0, 0.615, -0.008], [0.146, 0.138, 0.138], fur);
    for (const s of [-1, 1]) {
      m.ball('head', pale, [s * 0.108, 0.582, 0.03], [0.05, 0.072, 0.05], { rot: [0, 0, s * -0.25] }); // whiskers
      m.ball('head', skin, [s * 0.15, 0.63, -0.005], [0.018, 0.036, 0.028], { seg: [10, 8] });
      m.ball('head', skin, [s * 0.036, 0.642, 0.108], [0.056, 0.05, 0.034]); // the face: a heart
    }
    m.ball('head', skin, [0, 0.592, 0.112], [0.078, 0.058, 0.045]);
    m.ball('head', '#eab7a0', [0, 0.57, 0.137], [0.05, 0.036, 0.036]);
    for (const s of [-1, 1]) m.ball('head', '#8a4c40', [s * 0.0105, 0.592, 0.172], [0.0055, 0.0075, 0.005], { seg: [6, 5] });
    m.add(rod([[-0.03, 0.562, 0.163], [0, 0.55, 0.176], [0.03, 0.562, 0.163]], 0.0048, 8, 5), 'head', '#8a4238');
    m.eyes(0.047, 0.647, 0.133, 0.031, { turn: 0.24, pupil: 0.7 });
    m.ball('head', '#8a785e', [0, 0.722, -0.004], [0.085, 0.046, 0.085]); // the flat whorl of hair on its crown
    m.add(rod([[0, 0.17, -0.1], [0, 0.13, -0.2], [0.02, 0.17, -0.29], [0.035, 0.29, -0.315], [0.03, 0.39, -0.275]], (t) => 0.026 - 0.008 * t, 16, 8), 'tail', '#93816a');
    m.glasses(0.047, 0.647, 0.157, 0.041, 0.2);
    m.outfit({ hat: [0, 0.752, -0.008] });
    return head;
  },

  // 櫻花鉤吻鮭: olive back with black dots, a cherry flank with dark ovals, a hooked jaw; it goes ashore in rain boots
  salmon(m) {
    const skin = (x, y, z, n) => (n[2] < -0.42 ? '#76917f' : n[2] > 0.5 ? '#fbf1e4' : n[2] < -0.12 ? '#a9ab98' : '#eba79f');
    const body = m.add(lumpy(lathe([[0, 0.1], [0.055, 0.105], [0.075, 0.14], [0.096, 0.21], [0.111, 0.3], [0.114, 0.39], [0.108, 0.45], [0, 0.49]], 26).scale(0.94, 1, 1.12), 0.002, 14, 1), 'body', skin);
    const head = headBall(m, [0, 0.6, 0.018], [0.118, 0.132, 0.17], (x, y, z, n) => (n[1] > 0.42 || (n[2] < -0.45 && n[1] > -0.4) ? '#76917f' : n[1] < -0.35 && z > -0.02 ? '#fbf1e4' : n[1] > 0.18 ? '#a9ab98' : '#eba79f'));
    // the snout, the lower jaw hooked up at its tip
    m.ball('head', '#8fa08d', [0, 0.605, 0.152], [0.07, 0.052, 0.068]);
    m.ball('head', '#fbf1e4', [0, 0.561, 0.148], [0.062, 0.032, 0.066]);
    m.ball('head', '#eba79f', [0, 0.578, 0.212], [0.018, 0.022, 0.014], { seg: [10, 8] });
    m.add(rod([[-0.062, 0.571, 0.165], [-0.04, 0.581, 0.202], [0, 0.584, 0.217], [0.04, 0.581, 0.202], [0.062, 0.571, 0.165]], 0.006, 12, 5), 'head', '#8c4a44');
    m.eyes(0.083, 0.653, 0.112, 0.037, { turn: 0.72, white: '#f9e9b8', pupil: 0.66 });
    for (const s of [-1, 1]) {
      for (const y of [0.175, 0.255, 0.335, 0.415]) m.spot(body, 'body', '#6c7f88', [s, y, -0.012], [0, y, -0.012], 0.021, 0.03);
      m.spot(head, 'head', '#6c7f88', [s, 0.6, -0.055], [0, 0.6, -0.055], 0.021, 0.034);
      for (const [y, z] of [[0.24, -0.075], [0.33, -0.088], [0.42, -0.08]]) m.spot(body, 'body', '#39443f', [s, y, z], [0, y, z], 0.0085);
      for (const [y, z] of [[0.68, -0.03], [0.665, -0.09], [0.7, 0.035]]) m.spot(head, 'head', '#39443f', [s, y, z], [0, y, z], 0.0085);
      // gill cover
      m.add(rod([[s * 0.108, 0.665, 0.03], [s * 0.119, 0.61, 0.012], [s * 0.108, 0.545, 0.028]], 0.006, 8, 5), 'head', '#c97f7a');
      // the side fins are its arms
      const [sx, sy] = JOINT.shoulder;
      const fin = leaf([[-0.022, 0.012], [0.024, 0.012], [0.052, -0.09], [0.046, -0.17], [0.014, -0.2], [-0.02, -0.19], [-0.034, -0.1]], 0.016);
      m.add(place(fin, [s * (sx + 0.008), sy, 0.004], [0, (s * Math.PI) / 2 + (s < 0 ? Math.PI : 0), 0]), s < 0 ? 'armL' : 'armR', (x, y) => (y < 0.25 ? '#f3c2b4' : '#eba79f'));
    }
    m.add(place(leaf([[-0.05, 0.11], [0.0, 0.085], [0.075, 0.05], [0.082, -0.005], [0.03, -0.045], [-0.02, -0.07]], 0.014), [0, 0.35, -0.118], [0, Math.PI / 2, 0]), 'body', '#93a893');
    m.ball('body', '#e79a8c', [0, 0.205, -0.112], [0.008, 0.026, 0.018], { rot: [-0.5, 0, 0], seg: [8, 6] });
    // the forked tail, spread out behind
    m.add(place(leaf([[-0.03, 0.02], [0.03, 0.02], [0.075, -0.07], [0.115, -0.17], [0.05, -0.145], [0, -0.115], [-0.05, -0.145], [-0.115, -0.17], [-0.075, -0.07]], 0.016), [0, 0.165, -0.085], [1.12, 0, 0]), 'tail', (x, y, z) => (z < -0.2 ? '#f0b3a6' : '#93a893'));
    // rain boots
    for (const [part, s] of [['legL', -1], ['legR', 1]]) {
      const x = s * JOINT.hip[0];
      m.add(place(lathe([[0, 0.004], [0.044, 0.006], [0.046, 0.05], [0.049, 0.108], [0.049, 0.126], [0, 0.128]], 14), [x, 0, 0]), part, '#f0c04a');
      m.add(place(new THREE.TorusGeometry(0.048, 0.008, 6, 16), [x, 0.124, 0], [Math.PI / 2, 0, 0]), part, WHITE);
      m.ball(part, '#f0c04a', [x, 0.034, 0.028], [0.049, 0.036, 0.066], { seg: [12, 8] });
      m.ball(part, WHITE, [x, 0.008, 0.024], [0.051, 0.012, 0.07], { seg: [12, 6] });
    }
    m.glasses(0.083, 0.653, 0.14, 0.047, 0.6);
    m.outfit({ hat: [0, 0.738, -0.02], chest: 0.12, back: 0.13, wide: 1.03 });
    return head;
  },

  // 台灣梅花鹿: chestnut with white spots, a dark line down the back, leaf ears, antlers
  deer(m) {
    const coat = '#c98550';
    const cream = '#f6ead3';
    const body = m.torso((x, y, z, n) => (n[2] > 0.62 && y < 0.44 ? cream : coat), 0.98);
    m.stroke(body, 'body', '#7a4a30', [[0, 0.45], [0, 0.35], [0, 0.17]], 0.018, { behind: true });
    for (const s of [-1, 1]) {
      for (const [x, y, r] of [[0.034, 0.41, 0.0115], [0.038, 0.35, 0.0135], [0.04, 0.285, 0.0145], [0.038, 0.22, 0.0135], [0.075, 0.375, 0.0115], [0.082, 0.315, 0.0135], [0.088, 0.25, 0.0135]]) m.spot(body, 'body', '#fffaf0', [s * x, y, -1], [s * x, y, 0], r);
      for (const [y, z, r] of [[0.345, 0.012, 0.0115], [0.28, 0.022, 0.013], [0.215, 0.012, 0.0125]]) m.spot(body, 'body', '#fffaf0', [s, y, z], [0, y, z], r);
    }
    m.legs(coat, '#5a4034', { r: 0.041, foot: [0.045, 0.03, 0.055] });
    m.arms(coat, '#5a4034', { r: 0.03, hr: 0.032 });
    const head = headBall(m, [0, 0.62, -0.004], [0.13, 0.132, 0.13], coat);
    m.ball('head', cream, [0, 0.578, 0.115], [0.058, 0.05, 0.08]);
    m.ball('head', coat, [0, 0.61, 0.112], [0.05, 0.036, 0.07]);
    m.ball('head', '#2f2523', [0, 0.605, 0.186], [0.022, 0.017, 0.015], { seg: [12, 8] });
    m.add(rod([[-0.022, 0.556, 0.174], [0, 0.549, 0.186], [0.022, 0.556, 0.174]], 0.0045, 8, 5), 'head', '#7a4438');
    for (const s of [-1, 1]) {
      m.ball('head', coat, [s * 0.158, 0.694, -0.022], [0.066, 0.036, 0.02], { rot: [0, s * -0.3, s * 0.36] });
      m.ball('head', '#f3cdb6', [s * 0.156, 0.694, -0.006], [0.049, 0.024, 0.013], { rot: [0, s * -0.3, s * 0.36], seg: [10, 8] });
      m.spot(head, 'head', '#fffaf0', [s * 0.036, 0.712, 1], [s * 0.036, 0.712, 0], 0.0115);
      const horn = (pts, r) => m.add(rod(pts, (t) => r * (1 - 0.45 * t), 8, 7), 'head', '#b08d66', { wear: 'antlers' });
      horn([[s * 0.05, 0.735, -0.012], [s * 0.072, 0.81, -0.035], [s * 0.1, 0.88, -0.045], [s * 0.096, 0.955, -0.028]], 0.0165);
      horn([[s * 0.066, 0.795, -0.032], [s * 0.07, 0.832, 0.012], [s * 0.074, 0.875, 0.026]], 0.0125);
      horn([[s * 0.097, 0.87, -0.045], [s * 0.132, 0.905, -0.052], [s * 0.147, 0.945, -0.046]], 0.0115);
    }
    m.eyes(0.069, 0.652, 0.1, 0.034, { turn: 0.55, pupil: 0.76 });
    m.ball('tail', '#fffaf0', [0, 0.205, -0.128], [0.026, 0.042, 0.026], { rot: [0.5, 0, 0], seg: [10, 8] });
    m.glasses(0.069, 0.652, 0.128, 0.045, 0.45);
    m.outfit({ hat: [0, 0.75, -0.01] });
    return head;
  },

  // 石虎: tan with dark spots, two white stripes from the eyes up the brow, white-spotted ears, a thick tail
  cat(m) {
    const fur = '#d3a864';
    const cream = '#faf0dc';
    const ink = '#5b4030';
    const body = m.torso((x, y, z, n) => (n[2] > 0.6 && y < 0.43 ? cream : fur), 0.96);
    for (const s of [-1, 1]) {
      for (const [x, y, rx, ry] of [[0.026, 0.41, 0.0095, 0.019], [0.03, 0.345, 0.0115, 0.021], [0.032, 0.275, 0.012, 0.021], [0.032, 0.205, 0.012, 0.018], [0.072, 0.38, 0.0115, 0.015], [0.08, 0.315, 0.0125, 0.017], [0.086, 0.25, 0.0125, 0.017], [0.078, 0.185, 0.0115, 0.014]]) m.spot(body, 'body', ink, [s * x, y, -1], [s * x, y, 0], rx, ry);
      for (const [y, z, r] of [[0.35, 0.026, 0.0115], [0.29, 0.0, 0.0135], [0.285, 0.048, 0.0115], [0.225, 0.028, 0.0135], [0.17, 0.0, 0.0115]]) m.spot(body, 'body', ink, [s, y, z], [0, y, z], r, r * 1.2);
    }
    m.legs(fur, cream, { r: 0.045 });
    m.arms((x, y) => (Math.abs(y - 0.33) < 0.012 || Math.abs(y - 0.27) < 0.012 ? ink : fur), cream, { r: 0.032 });
    const head = headBall(m, [0, 0.61, 0], [0.152, 0.132, 0.136], fur);
    m.ball('head', cream, [0, 0.568, 0.105], [0.066, 0.042, 0.05]);
    m.ball('head', cream, [0, 0.545, 0.085], [0.05, 0.03, 0.05]);
    m.ball('head', '#c4685e', [0, 0.594, 0.152], [0.0165, 0.0115, 0.011], { seg: [10, 7] });
    for (const s of [-1, 1]) m.add(rod([[0, 0.575, 0.158], [s * 0.014, 0.563, 0.156], [s * 0.031, 0.568, 0.147]], 0.0045, 8, 5), 'head', '#6b4236');
    for (const s of [-1, 1]) {
      m.stroke(head, 'head', '#fff8ea', [[s * 0.03, 0.655], [s * 0.031, 0.695], [s * 0.034, 0.733]], 0.019, { steps: 6 });
      m.stroke(head, 'head', ink, [[s * 0.0095, 0.668], [s * 0.0115, 0.7], [s * 0.013, 0.735]], 0.0125, { steps: 6 });
      m.stroke(head, 'head', ink, [[s * 0.055, 0.7], [s * 0.056, 0.716], [s * 0.054, 0.735]], 0.0125, { steps: 5, lift: 0.0025 });
      m.stroke(head, 'head', ink, [[s * 0.099, 0.62], [s * 0.121, 0.608], [s * 0.138, 0.6]], 0.0125, { steps: 5 });
      m.stroke(head, 'head', ink, [[s * 0.09, 0.578], [s * 0.112, 0.566], [s * 0.125, 0.558]], 0.0115, { steps: 5 });
      m.spot(head, 'head', '#fff8ea', [s * 0.083, 0.594, 1], [s * 0.083, 0.594, 0], 0.017, 0.012);
      // dark lines over the crown and down the nape
      m.stroke(head, 'head', ink, [[s * 0.022, 0.735], [s * 0.026, 0.67], [s * 0.022, 0.575]], 0.015, { behind: true, steps: 7 });
      m.stroke(head, 'head', ink, [[s * 0.062, 0.725], [s * 0.07, 0.67], [s * 0.062, 0.6]], 0.014, { behind: true, steps: 7 });
      // ears: rounded triangles, black behind with a white spot
      const ear = leaf([[-0.047, -0.03], [-0.04, 0.03], [-0.016, 0.066], [0.01, 0.068], [0.034, 0.035], [0.045, -0.03]], 0.018);
      m.add(place(ear, [s * 0.097, 0.732, -0.012], [-0.08, s * 0.25, s * -0.3]), 'head', (x, y, z, n) => (n[2] < -0.3 ? '#3a2d2a' : fur));
      m.add(place(leaf([[-0.028, -0.024], [-0.022, 0.02], [0.0, 0.045], [0.02, 0.018], [0.026, -0.024]], 0.006), [s * 0.098, 0.732, 0.003], [-0.08, s * 0.25, s * -0.3]), 'head', '#f0c4ae');
      m.ball('head', '#fff8ea', [s * 0.099, 0.74, -0.025], [0.017, 0.019, 0.007], { seg: [8, 6], rot: [-0.08, s * 0.25, 0] });
    }
    m.eyes(0.062, 0.636, 0.11, 0.035, { turn: 0.34, white: '#f3df9a', pupil: 0.62 });
    m.add(rod([[0, 0.17, -0.1], [0, 0.12, -0.19], [-0.03, 0.14, -0.285], [-0.05, 0.24, -0.325], [-0.045, 0.33, -0.3]], (t) => 0.034 + 0.004 * Math.sin(t * 9), 20, 9), 'tail', (x, y, z) => (y > 0.3 ? '#3f302b' : Math.sin((y * 0.9 - z * 1.1) * 88) > 0.45 ? ink : fur));
    m.glasses(0.062, 0.636, 0.137, 0.046, 0.28);
    m.outfit({ hat: [0, 0.745, -0.006] });
    return head;
  },

  // 台灣藍鵲: blue, a black head and breast, red beak and feet, yellow eyes, a very long tail with white tips
  magpie(m) {
    const blue = '#4f8fd4';
    const black = '#38343f';
    m.torso((x, y, z, n) => (y > 0.37 ? black : n[2] > 0.5 ? '#9cc4e6' : blue), 0.96);
    for (const [part, s] of [['legL', -1], ['legR', 1]]) {
      const x = s * JOINT.hip[0];
      m.add(place(lathe([[0, 0.01], [0.017, 0.012], [0.017, 0.1], [0.042, 0.13], [0.046, 0.17], [0, 0.185]], 12), [x, 0, 0]), part, (_x, y) => (y > 0.115 ? blue : '#dd5a42'));
      for (const a of [-0.45, 0, 0.45]) m.ball(part, '#dd5a42', [x + Math.sin(a) * 0.034, 0.013, 0.012 + Math.cos(a) * 0.036], [0.0125, 0.012, 0.036], { rot: [0, a, 0], seg: [8, 6] });
      m.ball(part, '#dd5a42', [x, 0.013, -0.024], [0.011, 0.011, 0.024], { seg: [8, 6] });
    }
    for (const [part, s] of [['armL', -1], ['armR', 1]]) {
      const [sx, sy] = JOINT.shoulder;
      m.add(place(new THREE.SphereGeometry(1, 14, 12), [s * sx, sy - 0.095, -0.012], [0.12, 0, 0], [0.024, 0.128, 0.064]), part, (x, y) => (y < 0.215 ? '#f7f5ee' : y < 0.245 ? black : blue));
      m.ball(part, '#6aa6e0', [s * (sx + 0.008), sy - 0.035, 0.0], [0.024, 0.052, 0.05], { seg: [12, 8] });
    }
    const head = headBall(m, [0, 0.605, 0], [0.138, 0.136, 0.134], black);
    m.spot(head, 'head', '#aac4e0', [0, 0.76, -1], [0, 0.66, 0], 0.036, 0.055);
    // the beak: long, a little bent down, red
    m.add(rod([[0, 0.602, 0.112], [0, 0.603, 0.17], [0, 0.591, 0.222], [0, 0.57, 0.25]], (t) => 0.034 * (1 - t * 0.8), 10, 9), 'head', '#e2523c');
    m.add(rod([[0, 0.58, 0.112], [0, 0.577, 0.16], [0, 0.573, 0.205]], (t) => 0.024 * (1 - t * 0.75), 8, 8), 'head', '#c4412f');
    m.eyes(0.066, 0.64, 0.104, 0.034, { turn: 0.5, white: '#f7d34c', pupil: 0.62 });
    // tail feathers: the middle pair is the longest; each with a black band and a white tip
    for (const [x, len, dy] of [[0.0, 0.47, 0.012], [0.03, 0.39, 0.002], [-0.03, 0.39, 0.002], [0.056, 0.28, -0.008], [-0.056, 0.28, -0.008]]) {
      const w = 0.024;
      const tone = (y) => (y < -len * 0.86 ? '#f8f5ec' : y < -len * 0.7 ? black : blue);
      // in three pieces: feather, band, tip
      for (const [a, b] of [[0, 0.7], [0.7, 0.86], [0.86, 1]]) {
        const wa = w * (0.6 + 0.55 * Math.min(1, a / 0.88));
        const wb = b === 1 ? w * 0.62 : w * (0.6 + 0.55 * Math.min(1, b / 0.88));
        const piece = leaf([[-wa, -len * a], [wa, -len * a], [wb, -len * b], [-wb, -len * b]], 0.011);
        m.add(place(piece, [x * 0.7, 0.215 + dy, -0.09], [1.28, 0, x * 1.9]), 'tail', tone(-len * (a + b) * 0.5));
      }
    }
    m.glasses(0.066, 0.64, 0.132, 0.045, 0.42);
    m.outfit({ hat: [0, 0.74, -0.008] });
    return head;
  },
};

const cache = {};
/** the whole animal as one geometry: position, normal, aTint (its own colour), aInfo (limb, colour slot, clothes bit, eye) */
export function animalGeometry(kind) {
  if (!cache[kind]) {
    const m = new Maker();
    BUILD[kind](m);
    cache[kind] = m.done();
  }
  return cache[kind];
}
