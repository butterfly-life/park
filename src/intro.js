import * as THREE from 'three';

// The opening (docs/08, "30 秒體驗"): the first 5 seconds show the whole island from the air with the
// zone names and a title card — Taiwan, the Butterfly Kingdom: 400+ species, from catching butterflies to
// protecting them. "開始走走" (or Enter / Space) flies the camera down to the character at the entrance.
// The ending (src/ending.js) uses the same aerial view: start(el, { rise: true }) first flies the camera up
// from the character, shows its own card, and go() flies back down.

const CENTRE = new THREE.Vector3(-5, 0, 16); // aim point: middle of the island, a little south so the tail stays on screen
const AERIAL_R = 165; // camera distance south of the centre...
const AERIAL_H = 280; // ...and height
const ELEV_SIN = AERIAL_H / Math.hypot(AERIAL_R, AERIAL_H); // the aerial view looks down this steeply
const ISLAND = [125, 235]; // the island's width and its length as seen from the aerial camera (units)
const FLY_TIME = 3.4; // seconds
const FOG_AIR = [320, 1500]; // no haze over the island while up in the air
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Intro {
  /** onDone runs once the camera is back at the character (start() can give another one) */
  constructor(camera, scene, labels, controls, onDone) {
    this.camera = camera;
    this.scene = scene;
    this.labels = labels;
    this.controls = controls;
    this.defaultDone = onDone;
    this.onDone = onDone;
    this.fogDay = [scene.fog.near, scene.fog.far];
    this.introEl = document.getElementById('intro');
    this.el = this.introEl; // the overlay showing now: the opening's or the ending's
    this.state = 'off'; // off -> (rise ->) air -> fly -> off
    this.t = 0;
    this.from = new THREE.Vector3();
    this.fromLook = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.airPos = new THREE.Vector3();
    this.airLook = new THREE.Vector3();
    this.introEl.querySelector('button.go').addEventListener('click', () => this.go());
    window.addEventListener('keydown', (e) => {
      if (this.state === 'air' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) this.go();
    });
  }

  /** the camera is the opening's (the character should not walk) */
  get busy() {
    return this.state !== 'off';
  }

  /** el: the overlay to show; rise: fly up from the chase camera first (the ending) */
  start(el = this.introEl, { rise = false, done = this.defaultDone } = {}) {
    if (this.state !== 'off') return;
    this.el = el;
    this.onDone = done;
    this.state = rise ? 'rise' : 'air';
    this.t = 0;
    if (rise) {
      this.from.copy(this.camera.position);
      this.fromLook.copy(this.controls.look);
    } else {
      this.scene.fog.near = FOG_AIR[0];
      this.scene.fog.far = FOG_AIR[1];
    }
    this.labels.only = new Set(['zone']);
    this.el.classList.add('on');
    document.body.classList.add('intro');
    this.far = this.camera.far; // a narrow screen pulls the aerial camera far back
    this.camera.far = 1600;
    this.camera.updateProjectionMatrix();
  }

  go() {
    if (this.state !== 'air') return;
    this.state = 'fly';
    this.t = 0;
    this.from.copy(this.camera.position);
    this.fromLook.copy(this.look);
    this.el.classList.remove('on');
    document.body.classList.remove('intro');
  }

  /** the aerial camera (into airPos / airLook) for drift angle a */
  aerial(a) {
    // fit the island into the screen space the card leaves free: right of it on a wide screen,
    // above it on a narrow one (there the card sits at the bottom). Pull back far enough for the island
    // to fit, then slide camera and aim together so the island sits in the middle of that space
    const card = this.el.querySelector('.card').getBoundingClientRect();
    const W = window.innerWidth;
    const H = window.innerHeight;
    const wide = W > 700;
    const fw = wide ? 1 - card.right / W : 1; // free fraction of the width / height
    const fh = wide ? 1 : Math.max(0.25, card.top / H);
    const cx = wide ? (card.right / W + 1) / 2 : 0.5; // middle of the free space, as screen fractions
    const cy = wide ? 0.5 : fh / 2;
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const base = Math.hypot(AERIAL_R, AERIAL_H);
    const d = Math.max(base, ISLAND[1] / (fh * 2 * tanV), ISLAND[0] / (fw * 2 * tanV * this.camera.aspect));
    const s = d / base;
    const halfW = d * tanV * this.camera.aspect;
    const halfH = d * tanV;
    const right = -(cx - 0.5) * 2 * halfW; // move the camera this far east (negative: west)...
    const back = ((0.5 - cy) * 2 * halfH) / ELEV_SIN; // ...and this far further south
    const ra = Math.cos(a);
    const rb = -Math.sin(a); // the camera's right on the ground
    const ox = ra * right + Math.sin(a) * back;
    const oz = rb * right + Math.cos(a) * back;
    this.airLook.set(CENTRE.x + ox, 0, CENTRE.z + oz);
    this.airPos.set(this.airLook.x + Math.sin(a) * AERIAL_R * s, AERIAL_H * s, this.airLook.z + Math.cos(a) * AERIAL_R * s);
  }

  fog(f) {
    this.scene.fog.near = THREE.MathUtils.lerp(this.fogDay[0], FOG_AIR[0], f);
    this.scene.fog.far = THREE.MathUtils.lerp(this.fogDay[1], FOG_AIR[1], f);
  }

  /** call after controls.update(): it overrides the chase camera while the opening runs */
  update(dt) {
    if (this.state === 'off') return;
    this.t += dt;
    if (this.state === 'air') {
      this.aerial(0.2 * Math.sin(this.t * 0.12)); // drift slowly round the island
      this.look.copy(this.airLook);
      this.camera.position.copy(this.airPos);
      this.camera.lookAt(this.look);
      return;
    }
    if (this.state === 'rise') {
      // fly up from the character to the aerial view (the drift starts from angle 0)
      const k = ease(Math.min(1, this.t / FLY_TIME));
      this.aerial(0);
      this.look.lerpVectors(this.fromLook, this.airLook, k);
      this.camera.position.lerpVectors(this.from, this.airPos, k);
      this.camera.lookAt(this.look);
      this.fog(Math.min(1, k * 5)); // the haze opens as fast as the camera climbs
      if (k >= 1) {
        this.state = 'air';
        this.t = 0;
      }
      return;
    }
    // fly down to where the chase camera is (controls.update has just put the camera there)
    const k = ease(Math.min(1, this.t / FLY_TIME));
    const chase = this.camera.position.clone();
    this.look.lerpVectors(this.fromLook, this.controls.look, k);
    this.camera.position.lerpVectors(this.from, chase, k);
    this.camera.lookAt(this.look);
    this.fog(1 - ease(Math.min(1, this.t / (FLY_TIME * 0.9))));
    if (k >= 1) {
      this.state = 'off';
      this.labels.only = null;
      this.scene.fog.near = this.fogDay[0];
      this.scene.fog.far = this.fogDay[1];
      this.camera.far = this.far;
      this.camera.updateProjectionMatrix();
      this.onDone?.();
    }
  }
}
