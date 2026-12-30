import * as THREE from 'three';

// Keyboard + mouse/touch input and the chase camera (like Coastal World): the camera sits a little behind
// and above the character's head at a fixed distance, and swings round behind it as it turns.
// Walk: WASD / arrow keys (relative to the camera), Shift to run, or hold the left mouse button (or a
// finger) and the character walks toward the pointer. No zoom and no manual turning: the view is fixed.

const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
};

// camera rig in units (1 unit = 2 m; the character is 0.8 tall); a bicycle has its own (bike.js sets controls.rig)
const WALK = {
  back: 4.6, // behind the character
  up: 1.9, // above its feet: a little over the head
  ahead: 3.5, // the camera aims this far in front of the character...
  lookUp: 0.75, // ...at this height, so the character sits in the lower middle of the screen
};
const FOLLOW_RATE = 2.2; // how fast the camera swings behind a turning character (per second)
const NO_FOLLOW = 2.3; // walking back toward the camera (turn bigger than this, radians): do not swing round

/** a phone or a tablet: no keys, one walks and rides toward the finger */
export const TOUCH = window.matchMedia('(pointer: coarse)').matches;
if (TOUCH) document.body.classList.add('touch');

export class Controls {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.down = new Set();
    this.yaw = Math.PI; // direction the camera looks, as a heading (same convention as the character)
    this.target = new THREE.Vector3();
    this.pointer = new THREE.Vector2();
    this.holding = false; // left button / finger held: walk toward the pointer
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hit = new THREE.Vector3();
    this.groundAt = null; // (x, z) => floor height, set by main.js so the camera stays above the ground
    this.blockers = []; // solid meshes (with bounds trees) the camera must not look through
    this.camRay = new THREE.Raycaster();
    this.camRay.firstHitOnly = true;
    this.camLen = 1; // current camera distance from the head, as a fraction of the full rig distance
    this.head = new THREE.Vector3();
    this.want = new THREE.Vector3();
    this.rig = null; // another rig than WALK
    this.size = { ...WALK }; // the rig as it is now: it changes gently
    this.lift = 0; // 1: high up in the air, just arrived (travel.js); sinks to 0
    this.look = new THREE.Vector3(); // the point the chase camera aims at (the opening flies down to it)

    window.addEventListener('keydown', (e) => {
      this.down.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.holding = false;
    });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dom.setPointerCapture(e.pointerId);
      this.setPointer(e);
      this.holding = true;
    });
    dom.addEventListener('pointermove', (e) => this.setPointer(e));
    const up = (e) => {
      if (e.button === 0 || e.type === 'pointercancel') this.holding = false;
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', (e) => e.preventDefault(), { passive: false }); // no zoom: keep the page still
  }

  setPointer(e) {
    const r = this.dom.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  is(name) {
    return KEYS[name].some((k) => this.down.has(k));
  }

  /** wanted walk direction on the ground (x, z), unit length or zero, from keys or the held pointer */
  direction(charPos) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw); // camera forward on the ground
    let x = 0;
    let z = 0;
    if (this.is('forward')) (x += fx), (z += fz);
    if (this.is('back')) (x -= fx), (z -= fz);
    if (this.is('left')) (x += fz), (z -= fx);
    if (this.is('right')) (x -= fz), (z += fx);
    if (x || z) {
      const l = Math.hypot(x, z);
      return { x: x / l, z: z / l };
    }
    if (this.holding) {
      this.plane.constant = -charPos.y;
      this.ray.setFromCamera(this.pointer, this.camera);
      if (this.ray.ray.intersectPlane(this.plane, this.hit)) {
        const dx = this.hit.x - charPos.x;
        const dz = this.hit.z - charPos.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.4) return { x: dx / l, z: dz / l, far: l > 6 };
        return { x: 0, z: 0 };
      }
      // pointer above the horizon: head that way, turning by how far left or right it is
      const a = this.yaw - this.pointer.x * 0.9;
      return { x: Math.sin(a), z: Math.cos(a), far: true };
    }
    return { x: 0, z: 0 };
  }

  /** heading: the character's facing (radians); moving: whether it walked this frame; round: swing round behind it
   *  whatever the angle (a bicycle turning out of its dock) */
  update(dt, charPos, heading, moving, round = false) {
    if (moving || round) {
      let diff = heading - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (round || Math.abs(diff) < NO_FOLLOW) this.yaw += diff * (1 - Math.exp(-dt * FOLLOW_RATE));
    }
    const k = 1 - Math.exp(-dt * 10);
    this.target.x += (charPos.x - this.target.x) * k;
    this.target.y += (charPos.y - this.target.y) * k;
    this.target.z += (charPos.z - this.target.z) * k;

    const rig = this.rig ?? WALK;
    const size = this.size;
    for (const n in WALK) size[n] += (rig[n] - size[n]) * (1 - Math.exp(-dt * 2.6));
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const cx = this.target.x - fx * size.back;
    const cz = this.target.z - fz * size.back;
    let cy = this.target.y + size.up;
    if (this.groundAt) cy = Math.max(cy, this.groundAt(cx, cz) + 0.6); // never under a hillside behind us

    // something solid between the head and the camera (a wall, a statue, a ridge): move the camera in
    // front of it at once; when the way is clear again, ease back out
    this.head.set(this.target.x, this.target.y + 0.7, this.target.z);
    this.want.set(cx, cy, cz).sub(this.head);
    const full = this.want.length();
    this.want.divideScalar(full);
    let frac = 1;
    if (this.blockers.length) {
      this.camRay.set(this.head, this.want);
      this.camRay.far = full + 0.3;
      const hit = this.camRay.intersectObjects(this.blockers, false)[0];
      if (hit) frac = Math.max(0.15, (hit.distance - 0.35) / full);
    }
    this.camLen = frac < this.camLen ? frac : this.camLen + (frac - this.camLen) * (1 - Math.exp(-dt * 2.5));
    this.camera.position.copy(this.head).addScaledVector(this.want, full * this.camLen);
    this.look.set(this.target.x + fx * size.ahead, this.target.y + size.lookUp, this.target.z + fz * size.ahead);
    if (this.lift > 0) {
      // sinking down to the visitor after a jump on the map
      this.lift = Math.max(0, this.lift - dt / 2.2);
      const k = this.lift * this.lift * (3 - 2 * this.lift);
      this.camera.position.x -= fx * 7 * k;
      this.camera.position.z -= fz * 7 * k;
      this.camera.position.y = Math.max(this.camera.position.y + 11 * k, this.groundAt ? this.groundAt(this.camera.position.x, this.camera.position.z) + 0.8 : 0);
    }
    this.camera.lookAt(this.look);
  }

  snap(charPos, heading) {
    this.target.copy(charPos);
    this.yaw = heading;
  }
}
