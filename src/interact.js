import * as THREE from 'three';

// Everything the visitor can do on the spot: talk to a guide, borrow a bicycle, switch the loudspeaker, open a statue's
// link. Each is a place with a button that floats over it when the visitor comes near; E (or a click) does it. Only the
// nearest one shows, so there is never a question which one E means.

const _v = new THREE.Vector3();

export class Interact {
  constructor(camera) {
    this.camera = camera;
    this.items = [];
    this.now = null;
    this.free = false;
    this.chip = document.createElement('button');
    this.chip.type = 'button';
    this.chip.className = 'chip';
    this.chip.addEventListener('click', () => {
      this.chip.blur(); // Space and Enter go back to walking
      this.go();
    });
    document.getElementById('play-marks').appendChild(this.chip);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !e.repeat) this.go();
    });
  }

  /** p: THREE.Vector3 the button floats at (may move); near: units; html(): the button's words; act(); when(): is it on?
   *  first: smaller goes first when several are near (default 1, multiplies the distance) */
  add(item) {
    this.items.push({ first: 1, when: () => true, ...item });
    return item;
  }

  go() {
    if (this.free && this.now) this.now.act();
  }

  update(hero, free) {
    this.free = free;
    let best = null;
    if (free) {
      let bd = Infinity;
      for (const s of this.items) {
        const d = Math.hypot(s.p.x - hero.x, s.p.z - hero.z);
        if (d > s.near || d * s.first >= bd || !s.when()) continue;
        bd = d * s.first;
        best = s;
      }
    }
    this.now = best;
    const html = best ? best.html() : '';
    if (html !== this.html) this.chip.innerHTML = this.html = html;
    pinTo(this.chip, best?.p, this.camera);
  }
}

/** put an element over a point of the park (hidden while the point is behind the camera or null) */
export function pinTo(el, p, camera) {
  const on = p && _v.copy(p).applyMatrix4(camera.matrixWorldInverse).z < -0.4;
  el.style.display = on ? '' : 'none';
  if (!on) return;
  const half = el.offsetWidth / 2 + 8; // the whole sign stays on the screen
  _v.copy(p).project(camera);
  const x = THREE.MathUtils.clamp((_v.x * 0.5 + 0.5) * window.innerWidth, half, window.innerWidth - half);
  const y = THREE.MathUtils.clamp((0.5 - _v.y * 0.5) * window.innerHeight, 70, window.innerHeight - 40);
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
}
