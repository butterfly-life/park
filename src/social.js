import * as THREE from 'three';
import { SOCIAL, TEAM } from './settings.js';
import { halo } from './daynight.js';

// 團隊小山丘 (2026-12-29): one thing stands there now, our logo, floating over its stone and shining (zone_extras.py:
// Team_Logo in the .blend). A click at it opens a card that says who we are and leads to our own website; the page only
// opens in a new tab after the visitor says so. Name, words and links are in settings.js.

const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class Social {
  /** data: play.json's zones._extras */
  constructor({ data, island, scene, interact, sound, noLines }) {
    this.el = document.getElementById('link');
    this.row = this.el.querySelector('.row');
    this.el.querySelector('.leave').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => e.target === this.el && this.close());
    window.addEventListener('keydown', (e) => e.code === 'Escape' && this.open && this.close());
    this.sound = sound;
    this.t = 0;
    if (!data.team) return;
    const [x, y, z] = data.team.at;
    interact.add({ p: new THREE.Vector3(x, z + 0.62, -y), near: 5, first: 2.4, html: () => `<b>${TEAM.name}</b>認識我們`, act: () => this.show() });
    this.logo = island.getObjectByName('Team_Logo');
    if (this.logo) {
      this.home = this.logo.position.clone();
      this.turn = this.logo.quaternion.clone();
      this.logo.traverse((o) => {
        if (!o.isMesh) return;
        this.mat = o.material;
        noLines?.(o.material);
      });
      this.base = this.mat?.emissiveIntensity ?? 1;
      const b = new THREE.Box3().setFromObject(this.logo);
      this.mid = b.getCenter(new THREE.Vector3());
      // the light round it: seen by day too, a crown of small sparks that rise and go out
      this.glow = glow(b.getSize(new THREE.Vector3()).length() * 0.62);
      scene.add(this.glow);
      this.sparks = halo(Array.from({ length: 16 }, (_, i) => [0, 0, 0, 0.35 + (i % 3) * 0.12, i % 3 ? '#ffe58a' : '#a6f0d0']));
      scene.add(this.sparks);
    }
  }

  /** is somebody (x, z) up on the hill, in front of the logo? */
  near(p) {
    return Boolean(this.logo) && Math.hypot(p.x - this.home.x, p.z - this.home.z) < 6;
  }

  /** night: 0..1 */
  update(dt, night, camera) {
    if (!this.logo) return;
    this.t += dt;
    const t = this.t;
    const lift = 0.16 * Math.sin(t * 0.9);
    this.logo.position.copy(this.home).setY(this.home.y + lift);
    this.logo.quaternion.copy(this.turn).premultiply(_q.setFromAxisAngle(UP, 0.32 * Math.sin(t * 0.38))); // it sways, its front always to be read
    if (this.mat) this.mat.emissiveIntensity = this.base * (1 + 0.1 * Math.sin(t * 1.5) + 0.12 * night);
    this.glow.position.copy(this.mid).setY(this.mid.y + lift);
    this.glow.quaternion.copy(camera.quaternion);
    this.glow.material.uniforms.uOn.value = (0.34 + 0.4 * night) * (0.88 + 0.12 * Math.sin(t * 1.5));
    const p = this.sparks.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = (t * 0.09 + i * 0.618) % 1;
      const a = i * 2.4 + t * 0.25;
      const r = 1.5 + 0.7 * Math.sin(i * 1.7);
      p.setXYZ(i, this.mid.x + Math.cos(a) * r, this.mid.y - 1.8 + k * 4.4, this.mid.z + Math.sin(a) * r);
    }
    p.needsUpdate = true;
  }

  /** a link that may be opened: only real web addresses */
  static ok(url) {
    return /^https?:\/\/\S+\.\S+/.test(url ?? '');
  }

  button(text, act, plain) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (plain) b.className = 'plain';
    b.addEventListener('click', act);
    this.row.appendChild(b);
  }

  show() {
    this.open = true;
    this.row.innerHTML = '';
    this.el.querySelector('.name').textContent = '認識我們';
    this.el.querySelector('.what').textContent = TEAM.intro;
    this.el.querySelector('.addr').textContent = TEAM.members.join('、');
    const links = Object.entries(SOCIAL).filter(([, s]) => Social.ok(s.url)).sort(([a], [b]) => (b === 'website') - (a === 'website'));
    links.forEach(([, s], i) => this.button(`${s.name} ↗`, () => (window.open(s.url, '_blank', 'noopener'), this.close()), i > 0));
    this.button('留在島上', () => this.close(), links.length > 0);
    this.el.classList.add('on');
    this.sound?.chime('card');
  }

  close() {
    this.open = false;
    this.el.classList.remove('on');
  }
}

/** a soft round light behind something, always turned to the camera */
function glow(size) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 0.4 } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `uniform float uOn; varying vec2 vP;
      void main() {
        float r = length( vP );
        float a = pow( max( 0.0, 1.0 - r ), 1.7 ) * uOn;
        gl_FragColor = vec4( mix( vec3( 1.0, 0.86, 0.42 ), vec3( 0.5, 0.95, 0.72 ), smoothstep( 0.1, 0.8, r ) ) * a, 0.0 );
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), m);
  o.renderOrder = 4;
  return o;
}
