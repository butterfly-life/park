// Where the character may walk, from 02_專案資料/taiwan_scripts/export_web.py.
// The map is in Blender coordinates (x east, y north); Three.js is x = bx, z = -by, y = height.
//
// Two kinds of obstacles (2026-12-27, after the user kept catching on trees, bushes and slopes):
//   walls, water and the mountains are closed cells of a 0.25 grid. Their edge is not used as it is (a staircase of
//     little corners) but smoothed: `open(x, z)` runs from 0 inside a wall to 1 out in the open, and the character is
//     kept where it is 0.5 or more. Its slope points straight out of the wall, so walking along a wall glides.
//   trunks, boulders and rocks are circles (data/solids.json): the character slides round them.
// Bushes, flowers, grass and tree crowns stop nobody.

const MAX_STEP = 0.45; // biggest height change between neighbouring cells (0.25 apart): steeper is a cliff
const SUBSTEP = 0.1; // long moves are done in pieces no longer than this, so no wall is skipped
const BODY = 0.13; // the character's half-width against a trunk or a rock (its cells already carry their own margin)
const HASH = 2; // size of the squares the circles are sorted into
const NUDGE_AFTER = 0.35; // seconds of pushing against something thin before the character steps past it
const NUDGE_REACH = 0.95; // how thin that is: open ground on the far side within this many units

export class WalkMap {
  static async load(base) {
    const [meta, buf, solids] = await Promise.all([
      fetch(`${base}walkmap.json`).then((r) => r.json()),
      fetch(`${base}walkmap.bin`).then((r) => r.arrayBuffer()),
      fetch(`${base}solids.json`).then((r) => r.json()),
    ]);
    return new WalkMap(meta, buf, solids.list);
  }

  constructor(meta, buf, solids = []) {
    Object.assign(this, meta);
    const { nx, ny } = meta;
    const n = nx * ny;
    this.h = new Float32Array(buf, 0, n);
    this.f = new Uint8Array(buf, n * 4, n);
    this.side = 1; // which way move() last went round a trunk met head-on
    this.pushing = 0; // seconds spent walking against something without getting on
    // the share of open cells in the 3 x 3 round each cell (0..9)
    this.w = new Uint8Array(n);
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        let s = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += this.f[(j + dj) * nx + i + di] & 1;
        this.w[j * nx + i] = s;
      }
    }
    this.solids = new Map();
    for (const [x, y, r] of solids) this.addSolid(x, -y, r);
  }

  /** a cell opens or closes (a zone before and after its mission, src/world.js) */
  setFlag(c, flag) {
    if ((this.f[c] & 1) !== (flag & 1)) {
      const d = flag & 1 ? 1 : -1;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) this.w[c + dj * this.nx + di] += d;
    }
    this.f[c] = flag;
  }

  /** a round thing to walk round at Three.js (x, z), radius r (the guides, parked bicycles); returns it for removeSolid */
  addSolid(x, z, r) {
    const s = { x, z, r: r + BODY };
    this.squares(s, (k) => {
      if (!this.solids.has(k)) this.solids.set(k, []);
      this.solids.get(k).push(s);
    });
    return s;
  }

  removeSolid(s) {
    this.squares(s, (k) => {
      const list = this.solids.get(k);
      const i = list ? list.indexOf(s) : -1;
      if (i >= 0) list.splice(i, 1);
    });
  }

  /** the squares of the hash a circle reaches into (with room for a bicycle beside it) */
  squares({ x, z, r }, fn) {
    const reach = r + SUBSTEP + 0.3;
    for (let i = Math.floor((x - reach) / HASH); i <= Math.floor((x + reach) / HASH); i++) {
      for (let j = Math.floor((z - reach) / HASH); j <= Math.floor((z + reach) / HASH); j++) fn(i * 4096 + j);
    }
  }

  /** cell index under Three.js (x, z), or -1 off the map */
  cell(x, z) {
    const i = Math.floor((x - this.x0) / this.res);
    const j = Math.floor((-z - this.y0) / this.res);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return -1;
    return j * this.nx + i;
  }

  walkable(x, z) {
    return this.open(x, z) >= 0.5;
  }

  /** how open the ground is at Three.js (x, z): 0 in a wall, 1 clear of everything, smooth in between */
  open(x, z) {
    const u = (x - this.x0) / this.res - 0.5;
    const v = (-z - this.y0) / this.res - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.ny - 1) return 0;
    const fu = u - i;
    const fv = v - j;
    const c = j * this.nx + i;
    const { w, nx } = this;
    return ((w[c] * (1 - fu) + w[c + 1] * fu) * (1 - fv) + (w[c + nx] * (1 - fu) + w[c + nx + 1] * fu) * fv) / 9;
  }

  /** floor height, smoothed between cell centres but never across a cliff or a bridge edge */
  height(x, z) {
    const c = this.cell(x, z);
    if (c < 0) return 0;
    const base = this.h[c];
    const u = (x - this.x0) / this.res - 0.5;
    const v = (-z - this.y0) / this.res - 0.5;
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const fu = u - i0;
    const fv = v - j0;
    const at = (i, j) => {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return base;
      const val = this.h[j * this.nx + i];
      return Math.abs(val - base) < MAX_STEP ? val : base;
    };
    const a = at(i0, j0) * (1 - fu) + at(i0 + 1, j0) * fu;
    const b = at(i0, j0 + 1) * (1 - fu) + at(i0 + 1, j0 + 1) * fu;
    return a * (1 - fv) + b * fv;
  }

  /** the circle standing deepest over Three.js (x, z), or null; more: extra room round it */
  solidAt(x, z, more = 0) {
    const list = this.solids.get(Math.floor(x / HASH) * 4096 + Math.floor(z / HASH));
    if (!list) return null;
    let best = null;
    let deep = 1e-4;
    for (const s of list) {
      const d = s.r + more - Math.hypot(x - s.x, z - s.z);
      if (d > deep) (deep = d), (best = s);
    }
    return best;
  }

  /** nearest open cell centre to Three.js (x, z), searched outward up to 40 cells; null if none */
  nearestWalkable(x, z) {
    const i0 = Math.floor((x - this.x0) / this.res);
    const j0 = Math.floor((-z - this.y0) / this.res);
    for (let r = 0; r <= 40; r++) {
      let best = null;
      let bd = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) {
        for (let i = i0 - r; i <= i0 + r; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
          if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) continue;
          if (this.w[j * this.nx + i] < 6) continue;
          const px = this.x0 + (i + 0.5) * this.res;
          const pz = -(this.y0 + (j + 0.5) * this.res);
          if (this.solidAt(px, pz)) continue;
          const d = (i - i0) ** 2 + (j - j0) ** 2;
          if (d < bd) (bd = d), (best = { x: px, z: pz });
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Bring p = {x, z}, a wanted place, back onto open ground: out of trunks along their radius, out of walls along the
   *  slope of open(). true when it stands free (within three rounds). */
  settle(p) {
    const e = 0.06;
    for (let round = 0; round < 4; round++) {
      let clear = true;
      const s = this.solidAt(p.x, p.z);
      if (s) {
        clear = false;
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const d = Math.hypot(dx, dz) || 1e-6;
        p.x = s.x + (dx / d) * (s.r + 0.001);
        p.z = s.z + (dz / d) * (s.r + 0.001);
      }
      const o = this.open(p.x, p.z);
      if (o < 0.5) {
        clear = false;
        const gx = (this.open(p.x + e, p.z) - this.open(p.x - e, p.z)) / (2 * e);
        const gz = (this.open(p.x, p.z + e) - this.open(p.x, p.z - e)) / (2 * e);
        const g2 = gx * gx + gz * gz;
        if (g2 < 1e-4) return false; // deep inside: nowhere to go
        const k = Math.min((0.505 - o) / g2, 0.12 / Math.sqrt(g2));
        p.x += gx * k;
        p.z += gz * k;
      }
      if (clear) return true;
    }
    return this.open(p.x, p.z) >= 0.495 && !this.solidAt(p.x, p.z);
  }

  /** the ground at b can be reached from a in one short step (no cliff between them) */
  level(ax, az, bx, bz) {
    const a = this.cell(ax, az);
    const b = this.cell(bx, bz);
    return a < 0 || (b >= 0 && Math.abs(this.h[b] - this.h[a]) < MAX_STEP);
  }

  /** move pos (Vector3) by (dx, dz), gliding along walls and round trunks; returns the distance actually moved. dt: the
   *  time this takes, for the little step past something thin that would otherwise hold the character up. */
  move(pos, dx, dz, dt = 0) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) {
      this.pushing = 0;
      return 0;
    }
    if (this.open(pos.x, pos.z) < 0.45) {
      // somehow in a wall (the map changed, a bad ?at=): back to open ground
      const p = this.nearestWalkable(pos.x, pos.z);
      if (p) (pos.x = p.x), (pos.z = p.z);
    }
    const n = Math.max(1, Math.ceil(len / SUBSTEP));
    const step = len / n;
    const ux = dx / len;
    const uz = dz / len;
    const x0 = pos.x;
    const z0 = pos.z;
    const p = { x: 0, z: 0 };
    let moved = 0;
    for (let k = 0; k < n; k++) {
      const { x, z } = pos;
      let done = false;
      // straight on (settling slides it along whatever is there); met head-on, a little to one side or the other
      for (const a of [0, 0.7, -0.7, 1.25, -1.25]) {
        const c = Math.cos(a);
        const s = Math.sin(a) * this.side;
        const d = a ? step * 0.8 : step;
        p.x = x + (ux * c - uz * s) * d;
        p.z = z + (uz * c + ux * s) * d;
        const round = this.solidAt(p.x, p.z) !== null;
        if (!this.settle(p) || !this.level(x, z, p.x, p.z)) continue;
        const got = Math.hypot(p.x - x, p.z - z);
        const on = (p.x - x) * ux + (p.z - z) * uz;
        if (got > step * 1.6 || got < step * 0.3 || on < (round ? 0 : step * 0.02)) continue;
        if (a) this.side = a > 0 ? this.side : -this.side;
        pos.x = p.x;
        pos.z = p.z;
        moved += got;
        done = true;
        break;
      }
      if (!done) break;
    }
    const on = (pos.x - x0) * ux + (pos.z - z0) * uz;
    if (on < len * 0.25) {
      this.pushing += dt;
      if (this.pushing > NUDGE_AFTER && this.nudge(pos, ux, uz)) this.pushing = 0;
    } else this.pushing = 0;
    return moved;
  }

  /** past something thin (a post, a rail end, a kerb, two trunks close together): open ground at about the same height
   *  just beyond it, straight ahead */
  nudge(pos, ux, uz) {
    const y = this.height(pos.x, pos.z);
    for (let d = 0.3; d <= NUDGE_REACH; d += 0.1) {
      const x = pos.x + ux * d;
      const z = pos.z + uz * d;
      if (this.open(x, z) < 0.6 || this.solidAt(x, z)) continue;
      if (Math.abs(this.height(x, z) - y) > 0.35) return false;
      pos.x = x;
      pos.z = z;
      return true;
    }
    return false;
  }
}
