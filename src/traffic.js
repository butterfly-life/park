import * as THREE from 'three';

// The cars on the 國道 3 號 beside 紫蝶幽谷 (Z7_Play_Car_1..n in the .blend; the road's middle line, the lanes and the
// starts come from data/play.json, made by moving.traffic). Since 2026-12-27 the freeway has its own line apart from
// the road people walk on: the cars come out of the north tunnel, drive south along the net and go into the south
// tunnel, and turn round inside the hills where nobody sees them. setClosed(true) keeps them out of the outer lane, as
// when it is closed for the butterflies.

const GAP = 4.8; // keep this far behind the car in front (middle to middle; the coach is 4.6 long)

export class Traffic {
  /** cars: the objects; road: [[x, y, z]…] Blender coordinates, 1 unit apart, south to north; lanes: [outer, middle,
   *  inner] to the left of the middle line; start: [[s, lat]…]; move: { ext, speed, length } */
  constructor(cars, { road, lanes, cars: start, move }) {
    this.pts = road.map(([x, y, z]) => new THREE.Vector3(x, z, -y));
    this.ext = move.ext;
    this.speed = move.speed;
    this.length = Math.min(move.length, this.pts.length - 1);
    this.middle = this.pts[this.pts.length >> 1];
    this.p = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.q = new THREE.Quaternion();
    this.cars = cars.map((o, i) => {
      const [s, lat] = start[i];
      // with all three lanes open every third car keeps to the outer one
      return { o, s, lat, closedLat: lat, openLat: i % 3 === 0 ? lanes[0] : lat, v: move.speed };
    });
    this.closed = true;
  }

  /** the place s units from the south end, lat to the left of the middle line, and the heading there; before the start
   *  and after the end it runs straight on into the hill */
  at(s, lat, out = this.p) {
    const t = THREE.MathUtils.clamp(s, 0, this.length - 1e-3);
    const i = Math.floor(t);
    const a = this.pts[Math.max(0, i - 1)];
    const b = this.pts[Math.min(this.pts.length - 1, i + 2)];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / l;
    const dz = (b.z - a.z) / l;
    out.lerpVectors(this.pts[i], this.pts[Math.min(i + 1, this.pts.length - 1)], t - i);
    out.x += dz * lat + dx * (s - t);
    out.z += -dx * lat + dz * (s - t);
    return { p: out, h: Math.atan2(dx, dz) };
  }

  setClosed(closed, now = false) {
    this.closed = closed;
    if (now) for (const c of this.cars) c.lat = closed ? c.closedLat : c.openLat;
  }

  update(dt) {
    const lap = this.length + 2 * this.ext;
    for (const c of this.cars) {
      const want = this.closed ? c.closedLat : c.openLat;
      c.lat += THREE.MathUtils.clamp(want - c.lat, -0.8 * dt, 0.8 * dt);
      let v = this.speed;
      for (const o of this.cars) {
        if (o === c || Math.abs(o.lat - c.lat) > 1) continue;
        const gap = (((c.s - o.s) % lap) + lap) % lap; // they drive toward s = 0
        if (gap < GAP + 1.5) v = Math.min(v, this.speed * THREE.MathUtils.clamp((gap - GAP) / 1.5, 0, 1));
      }
      c.v += (v - c.v) * Math.min(1, dt * (v < c.v ? 6 : 1.5));
      c.s -= c.v * dt;
      if (c.s < -this.ext) c.s += lap; // inside the hill: round to the north tunnel
      const { p, h } = this.at(c.s, c.lat);
      c.o.position.copy(p);
      // the model's local +x points forward, and forward is against the line (southward)
      c.o.quaternion.copy(this.q.setFromAxisAngle(this.up, h + Math.PI / 2));
      c.dir ??= new THREE.Vector3();
      c.dir.set(-Math.sin(h), 0, -Math.cos(h)); // the way it drives
      c.o.visible = c.s > -2.6 && c.s < this.length + 2.6;
    }
  }
}
