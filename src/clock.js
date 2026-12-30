import * as THREE from 'three';

// The big clock by the entrance avenue (zone_extras.py: Park_Clock), like the loudspeaker the one switch of its kind: its
// hands, its pendulum and the sun and moon behind the little window show the island's hour (daynight.js), and a click at
// it lets the visitor turn them. While the panel is open the camera stands in front of it, the sky behind.

const TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0); // the hands turn about the axle, which comes out of the dial
const _q = new THREE.Quaternion();
const PRESETS = [['日出', 5.9], ['白天', 10], ['夕陽', 17.5], ['夜晚', 21]];

export class BigClock {
  /** data: play.json's _extras.clock; goTo(): to the west coast, to watch the sun go down */
  constructor({ island, data, daynight, interact, camera, sound, toSunset, isFree }) {
    Object.assign(this, { daynight, camera, sound, isFree });
    this.open = false;
    this.k = 0; // how far the camera has come to the clock
    this.t = 0;
    const part = (n) => {
      const o = island.getObjectByName(`Park_Clock_${n}`);
      return o && { o, q: o.quaternion.clone() };
    };
    this.parts = { hour: part('Hour'), minute: part('Minute'), sky: part('Sky'), swing: part('Pendulum') };
    this.el = document.getElementById('clock');
    this.now = this.el.querySelector('.now');
    this.input = this.el.querySelector('input');
    this.input.addEventListener('input', () => daynight.set(Number(this.input.value)));
    this.el.querySelector('.leave').addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => e.code === 'Escape' && this.open && this.close());
    const row = this.el.querySelector('.row');
    const button = (text, act, plain) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (plain) b.className = 'plain';
      b.addEventListener('click', act);
      row.appendChild(b);
    };
    for (const [name, h] of PRESETS) button(name, () => (daynight.go(h), sound?.chime('card')), true);
    button('去西海岸看夕陽', () => {
      this.close();
      daynight.go(17.2);
      toSunset();
    });
    if (!data) return;
    const at = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
    this.dial = at(data.dial);
    const out = new THREE.Vector3(Math.cos(data.face), 0, -Math.sin(data.face));
    const side = new THREE.Vector3(-out.z, 0, out.x);
    this.eye = this.dial.clone().addScaledVector(out, 6.2).addScaledVector(side, 1.1).add(new THREE.Vector3(0, -0.9, 0));
    this.look = this.dial.clone().add(new THREE.Vector3(0, -0.75, 0));
    this.stand = new THREE.Vector3(data.stand[0], 0, -data.stand[1]);
    interact.add({ p: new THREE.Vector3(this.dial.x, this.dial.y - 1.9, this.dial.z).addScaledVector(out, 0.5), near: 5.6, first: 0.7, html: () => `<b>大時鐘</b>現在 ${this.words()}・調時間`, act: () => this.show() });
  }

  words(h = this.daynight.hour) {
    const m = Math.floor((h % 1) * 6) * 10;
    return `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  show() {
    this.open = true;
    this.k = 0;
    this.from = this.camera.position.clone();
    this.el.classList.add('on');
    document.body.classList.add('timing');
    this.sound?.chime('card');
  }

  close() {
    this.open = false;
    this.el.classList.remove('on');
    document.body.classList.remove('timing');
  }

  /** after controls.update(): the camera is ours while the panel is open, and gives it back gently */
  update(dt) {
    const { daynight } = this;
    this.t += dt;
    const h = daynight.hour;
    const { hour, minute, sky, swing } = this.parts;
    const turn = (p, a) => p && p.o.quaternion.copy(p.q).multiply(_q.setFromAxisAngle(X, a));
    turn(hour, (-(h - 10) / 12) * TAU); // modelled at ten o'clock
    turn(minute, -(h % 1) * TAU);
    turn(sky, (-(h - 12) / 24) * TAU);
    turn(swing, 0.12 * Math.sin(this.t * 2.1));
    if (this.open) {
      const text = this.words();
      if (text !== this.now.textContent) this.now.textContent = text;
      if (document.activeElement !== this.input || daynight.rush !== null) this.input.value = h;
    }
    this.k = THREE.MathUtils.clamp(this.k + (this.open ? dt : -dt * 1.4) / 1.1, 0, 1);
    if (!this.k || !this.eye) return;
    const k = THREE.MathUtils.smootherstep(this.k, 0, 1);
    const q0 = this.camera.quaternion.clone();
    this.camera.position.lerp(this.eye, k);
    this.camera.lookAt(this.look);
    this.camera.quaternion.slerp(q0, 1 - k);
  }
}
