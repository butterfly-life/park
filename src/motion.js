import * as THREE from 'three';

// What moves on the island by itself (2026-12-27): the Ferris wheel, the wind turbines, the 阿里山 train that comes out
// of one tunnel and goes into another, the boats on 日月潭 and the hot-air balloons of the rift valley. Each is an
// object of its own in the .blend (02_專案資料/taiwan_scripts/moving.py and the zone files) whose origin is the point it
// turns or travels about; Blender plays the same movements with the space bar. The cars of the 國道 are in traffic.js.

const FAR = 130; // nothing moves farther from the camera than this: nobody would see it
const WHEEL = (Math.PI * 2) / 30; // the real wheel takes 17 minutes for a turn; here half a minute, or it looks still
const TURBINE = (Math.PI * 2) / 6.2;

export class Motion {
  /** data: play.json's zones._moving */
  constructor(island, data) {
    const get = (n) => island.getObjectByName(n);
    this.time = 0;
    this.spinners = [];
    const wheel = get('Z1_Miramar_Wheel_Rotor');
    if (wheel) this.spinners.push({ o: wheel, w: WHEEL, q: wheel.quaternion.clone() });
    for (let i = 1, o; (o = get(`Z3_Turbine_Rotor_${i}`)); i++) this.spinners.push({ o, w: TURBINE * (1 - 0.07 * (i % 3)), q: o.quaternion.clone() });
    this.spin = new THREE.Quaternion();
    this.axis = new THREE.Vector3(0, 0, -1); // Blender's local y: the way the rotors face

    this.floaters = [];
    for (let i = 1, o; (o = get(`Z3_Lake_Boat_${i}`)); i++) this.floaters.push({ o, kind: 'boat', p: o.position.clone(), q: o.quaternion.clone(), seed: i * 1.7, r: 1.1 + 0.35 * (i % 3) });
    for (let i = 1, o; (o = get(`Z8_Balloon_${i}`)); i++) this.floaters.push({ o, kind: 'balloon', p: o.position.clone(), q: o.quaternion.clone(), seed: i * 2.3 });
    this.up = new THREE.Vector3(0, 1, 0);

    const t = data?.train;
    if (t) {
      this.train = { ...t, n: t.path.length, s: t.lead, cars: t.cars.map(([name, back]) => ({ o: get(name), back })).filter((c) => c.o) };
      const c = t.path[Math.floor((((t.open[0] + t.open[1]) / 2) / t.length) * t.path.length)];
      this.train.middle = new THREE.Vector3(c[0], t.z, -c[1]);
    }
  }

  /** a point of the railway's closed line, s units along it: out.set(x, z, y) */
  rail(s, out) {
    const { path, n, length, z } = this.train;
    const u = ((((s % length) + length) % length) / length) * n;
    const i = Math.floor(u) % n;
    const [ax, ay] = path[i];
    const [bx, by] = path[(i + 1) % n];
    const k = u - Math.floor(u);
    return out.set(ax + (bx - ax) * k, z, -(ay + (by - ay) * k));
  }

  update(dt, camera) {
    this.time += dt;
    const t = this.time;
    const near = (p, far = FAR) => camera.position.distanceToSquared(p) < far * far;
    for (const s of this.spinners) {
      if (!near(s.o.position)) continue;
      s.o.quaternion.copy(s.q).multiply(this.spin.setFromAxisAngle(this.axis, (t * s.w) % (Math.PI * 2)));
    }
    for (const f of this.floaters) {
      if (!near(f.p)) continue;
      if (f.kind === 'balloon') {
        f.o.position.set(f.p.x + Math.sin(t * 0.13 + f.seed) * 0.5, f.p.y + Math.sin(t * 0.32 + f.seed) * 0.35, f.p.z + Math.cos(t * 0.11 + f.seed) * 0.5);
      } else {
        // a slow round on the water; the bow (Blender's local -y) points along the way
        const a = t * 0.11 + f.seed;
        f.o.position.set(f.p.x + Math.cos(a) * f.r, f.p.y + Math.sin(t * 1.1 + f.seed) * 0.02, f.p.z + Math.sin(a) * f.r);
        f.o.quaternion.setFromAxisAngle(this.up, Math.atan2(-Math.sin(a), Math.cos(a)));
      }
    }
    if (this.train && near(this.train.middle, 150)) this.ride(dt);
  }

  ride(dt) {
    const T = this.train;
    T.s = (T.s + T.speed * dt) % T.length;
    const a = this.a ?? (this.a = new THREE.Vector3());
    const b = this.b ?? (this.b = new THREE.Vector3());
    for (const { o, back } of T.cars) {
      const s = T.s - back;
      this.rail(s + 0.7, a);
      this.rail(s - 0.7, b); // the two bogies: the car lies on the chord between them
      o.position.addVectors(a, b).multiplyScalar(0.5);
      o.quaternion.setFromAxisAngle(this.up, Math.atan2(-(a.z - b.z), a.x - b.x)); // local +x points forward
      const at = ((s % T.length) + T.length) % T.length;
      o.visible = at > T.open[0] - 3.2 && at < T.open[1] + 3.2; // the way back lies inside the mountain
    }
  }
}
