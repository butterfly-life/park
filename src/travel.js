import * as THREE from 'three';
import { People } from './people.js';
import { heroLook } from './character.js';
import { perform } from './traits.js';
import { LooseButterflies } from './butterflies.js';
import { noLines } from './watercolor.js';

// Getting about by the map (2026-12-30, after the user's video: a small taxi drives over a pale page while the city
// changes behind it). Here the visitor's own animal runs there: the park closes like an eye onto a pale green page, the
// animal runs across it, seen from above at a slant, jumps over a log, grass, flowers and trees go by, the butterfly of
// the place flies along; its name and a little ring stand below. Then a white circle grows from the middle and opens on
// the new place.
//
// The running scene is a scene of its own and is drawn instead of the park while the page covers it (main.js: draw).
// Travel.update() moves everything on, so nothing depends on timers.

const CLOSE = 0.62; // seconds until the park has closed
const RUN = 2.5; // …the run
const OPEN = 0.85; // …and the new place opens
const BLINK = 0.26; // the short one, for a step to the side
const SPEED = 5.4; // units per second the ground goes by
const JUMP_AT = 1.0; // seconds into the run
const ROUND = 17; // units: the length of the strip that goes round and round
const PAGE = '#cdeee3';
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export class Travel {
  /** sound(): the park's sound */
  constructor({ controls, sound }) {
    this.controls = controls;
    this.sound = sound;
    this.el = document.getElementById('travel');
    this.page = this.el.querySelector('.page');
    this.eye = this.el.querySelector('.eye');
    this.card = this.el.querySelector('.card');
    this.name = this.el.querySelector('h2');
    this.line = this.el.querySelector('p');
    this.ring = this.el.querySelector('.ring circle:last-child');
    this.state = 'off'; // off, close, run, open
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.showing = false; // the run is on the screen instead of the park
  }

  get busy() {
    return this.state !== 'off';
  }

  /** place: { name, wings, line }; move(): puts the visitor there while nothing can be seen; kind: who runs */
  go(place, move, kind) {
    if (this.busy) return;
    this.short = false;
    this.move = move;
    this.name.textContent = place.name;
    this.line.textContent = place.line ?? '';
    this.stage ??= new Stage();
    this.stage.begin(kind, place.wings ?? 'troides');
    this.sound?.()?.play('whoosh');
    this.begin();
  }

  /** a short wink, no name */
  blink(move) {
    if (this.busy) return move();
    this.short = true;
    this.move = move;
    this.sound?.()?.play('whoosh', { loud: 0.55, rate: 1.5 });
    this.begin();
  }

  begin() {
    this.state = 'close';
    this.t = 0;
    this.draw();
    this.el.classList.add('on');
    document.body.classList.add('travelling');
  }

  next(state) {
    this.state = state;
    this.t = 0;
  }

  update(dt) {
    if (this.state === 'off') return;
    this.t += dt;
    const [close, run, open] = this.short ? [BLINK, 0.06, BLINK] : [CLOSE, RUN, OPEN];
    if (this.state === 'close' && this.t >= close) {
      this.next('run');
      this.move?.();
      this.move = null;
    } else if (this.state === 'run' && this.t >= run) {
      this.next('open');
      if (!this.short) this.sound?.()?.play('open');
    } else if (this.state === 'open' && this.t >= open) {
      this.state = 'off';
      this.showing = false;
      this.el.classList.remove('on');
      document.body.classList.remove('travelling');
      return;
    }
    if (!this.short) {
      if (this.state !== 'close') this.controls.lift = this.calm ? 0 : this.state === 'run' ? 1 : this.controls.lift; // wait up there until the page opens
      if (this.state !== 'open') this.stage.update(dt, this.state === 'run' ? this.t : -1, this.sound?.());
      // the first and the last moments of the run belong to the park again: it gets ready behind the page
      this.showing = this.state === 'run' && this.t > 0.14 && this.t < run - 0.1;
    }
    this.draw(run);
  }

  draw(run = 1) {
    const st = this.page.style;
    const { t, state, short } = this;
    let shut = state === 'close' ? clamp(t / (short ? BLINK : CLOSE)) : 1;
    let hole = state === 'open' ? clamp(t / (short ? BLINK : OPEN)) : 0;
    if (this.calm) {
      this.el.style.opacity = shut * (1 - hole);
      shut = 1;
      hole = 0;
    }
    // --eye: the round window onto the park, in shares of the way to the corners
    const eye = state === 'open' ? inOut(hole) : 1 - inOut(shut);
    this.el.style.setProperty('--eye', eye.toFixed(4));
    // the page is thin while the run shows through it; at the end the white circle covers it
    const veil = short ? 1 : state === 'run' ? Math.max(1 - clamp((t - 0.16) / 0.3), smooth(clamp((t - run + 0.22) / 0.1))) : 1;
    st.setProperty('--veil', veil.toFixed(3));
    const white = short || state === 'close' ? 0 : state === 'run' ? inOut(clamp((t - run + 0.42) / 0.3)) : 1;
    this.eye.style.transform = `translate(-50%, -50%) scale(${white.toFixed(4)})`;
    this.card.classList.toggle('on', !short && state === 'run' && t > 0.1 && t < run - 0.42);
    if (!short) this.ring.style.strokeDashoffset = (1 - (state === 'close' ? 0 : state === 'run' ? smooth(clamp(t / (run - 0.45))) : 1)).toFixed(3);
  }
}

/** the page the animal runs over */
class Stage {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PAGE);
    this.scene.add(new THREE.HemisphereLight('#f2fbff', '#a9d8c2', 1.75));
    const sun = new THREE.DirectionalLight('#fff3dd', 1.9);
    sun.position.set(-4, 7, 5);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(20, 1, 1, 60);
    this.people = {};
    this.strip = new THREE.Group();
    this.scene.add(this.strip);
    this.things = props(this.strip);
    this.loose = new LooseButterflies(6);
    noLines(this.loose.mesh.material);
    this.scene.add(this.loose.mesh);
    this.lines = Array.from({ length: 11 }, (_, i) => {
      const m = new THREE.Mesh(LINE, new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffffff' : '#7cbfae', transparent: true, opacity: 0, depthWrite: false })); // (what leaves no depth gets no pencil line)
      m.userData = { z: rand(-1, 1) * ROUND * 0.5, x: (i % 2 ? 1 : -1) * rand(0.7, 3.4), y: rand(0.05, 1.5), v: rand(1.7, 2.6), l: rand(0.7, 1.7) };
      this.scene.add(m);
      return m;
    });
    this.dust = Array.from({ length: 9 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
      m.visible = false;
      this.scene.add(m);
      return m;
    });
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8fc9b6', transparent: true, opacity: 0.75, depthWrite: false }));
    this.shadow.position.y = 0.004;
    this.scene.add(this.shadow);
  }

  begin(kind, wings) {
    for (const k in this.people) this.scene.remove(this.people[k].group);
    let who = this.people[kind];
    if (!who) {
      who = this.people[kind] = new People(1);
      who.runner = who.add(heroLook(kind));
      who.runner.seed = 0.42;
    }
    this.scene.add(who.group);
    this.who = who;
    this.t = 0;
    this.foot = 0;
    this.puffs = 0;
    this.jumped = false;
    Object.assign(who.runner, { gait: 0.95, act: null, lift: 0 });
    this.loose.clear();
    [[wings, 0.62, 0], ['lemon', 0.34, 2.1], [wings, 0.4, 4.2]].forEach(([species, span, seed], i) => {
      const at = [[0.95, 1.05, -0.15], [-0.9, 0.75, -0.75], [0.55, 1.35, -1.15]][i];
      this.loose.go(this.loose.add({
        species, span, yaw: 0,
        path: (t, out) => out.set(at[0] + 0.22 * Math.sin(t * 1.7 + seed), at[1] + 0.16 * Math.sin(t * 3.1 + seed), at[2] + 0.3 * Math.sin(t * 1.1 + seed)),
      }));
    });
  }

  /** t: seconds into the run (-1: not yet seen) */
  update(dt, t, sound) {
    const p = this.who.runner;
    this.t += dt;
    if (t > JUMP_AT && !this.jumped) this.jumped = perform(p, 'jump');
    const air = p.leap > 0;
    // the log arrives under its feet at the middle of the jump
    this.strip.children.forEach((o) => {
      const z = o.userData.log ? (JUMP_AT + 0.5 - Math.max(0, t)) * SPEED : ((((o.userData.z - this.t * SPEED) % ROUND) + ROUND * 1.5) % ROUND) - ROUND / 2;
      o.position.z = z;
      const near = smooth(clamp((ROUND / 2 - Math.abs(z)) / 1.6)); // they grow out of the page and sink into it
      o.scale.setScalar(Math.max(0.001, near * (o.userData.size ?? 1)));
      if (o.userData.sway) o.rotation.x = -0.09 + 0.05 * Math.sin(this.t * 7 + o.userData.z);
    });
    p.speed = air ? 0 : 1; // (people.js: a stroll; the run is made here)
    p.phase += air ? 0 : dt * 6.6;
    this.who.update(dt);
    p.gait = air ? p.gait : 1.45; // the arms and legs swing wide
    p.lean = p.act ? p.lean : 0.13;
    this.shadow.scale.setScalar(1 - 0.45 * clamp(p.lift));
    // small clouds of dust where the feet have been
    this.foot += air ? 0 : dt * 5.2;
    if (this.foot > 1) {
      this.foot -= 1;
      const d = this.dust[this.puffs++ % this.dust.length];
      d.userData = { age: 0, x: (this.puffs % 2 ? 0.09 : -0.09) + rand(-0.04, 0.04) };
      d.visible = true;
      if (t > 0) sound?.play('patter', { loud: 0.8 });
    }
    for (const d of this.dust) {
      if (!d.visible) continue;
      const k = (d.userData.age += dt) / 0.6;
      d.visible = k < 1;
      d.position.set(d.userData.x * (1 + k), 0.05 + 0.13 * k, -0.12 - k * 1.5);
      d.scale.setScalar(0.4 + 1.1 * Math.sin(Math.PI * Math.min(1, k * 0.6 + 0.12)));
      d.material.opacity = 0.85 * (1 - k);
    }
    for (const m of this.lines) {
      const u = m.userData;
      const z = ((((u.z - this.t * SPEED * u.v) % ROUND) + ROUND * 1.5) % ROUND) - ROUND / 2;
      m.position.set(u.x, u.y, z);
      m.scale.set(1, 1, u.l);
      m.material.opacity = 0.75 * smooth(clamp((ROUND / 2 - Math.abs(z)) / 3));
    }
    this.loose.update(dt);
    // from above at a slant, close to the animal; a little nearer as it goes on
    const cam = this.camera;
    const wide = innerWidth / innerHeight;
    cam.aspect = wide;
    const far = (wide < 1 ? 14 : 10.8) - 0.9 * smooth(clamp(t / RUN));
    cam.position.set(0.72 * far, 0.56 * far, 0.62 * far);
    cam.lookAt(0, 0.5 + 0.3 * p.lift * 0.5, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}

const LINE = new THREE.CapsuleGeometry(0.011, 1, 3, 6).rotateX(Math.PI / 2);

/** grass, flowers, bushes, trees and one log, in the park's colours */
function props(strip) {
  const mat = {};
  const of = (color) => (mat[color] ??= new THREE.MeshLambertMaterial({ color }));
  const add = (g, geo, color, x, y, z, s = 1) => {
    const m = new THREE.Mesh(geo, of(color));
    m.position.set(x, y, z);
    if (typeof s === 'number') m.scale.setScalar(s);
    else m.scale.set(...s);
    g.add(m);
    return m;
  };
  const ball = new THREE.IcosahedronGeometry(1, 2);
  const blade = new THREE.ConeGeometry(0.035, 0.3, 5).translate(0, 0.15, 0);
  const stick = new THREE.CylinderGeometry(0.5, 0.65, 1, 9).translate(0, 0.5, 0);
  const put = (x, z, make, size = 1, sway = false) => {
    const g = new THREE.Group();
    make(g);
    g.position.x = x;
    g.userData = { z, size, sway };
    strip.add(g);
  };
  const grass = (g) => {
    for (let i = 0; i < 5; i++) {
      const b = add(g, blade, i % 2 ? '#8cc66d' : '#74b364', (i - 2) * 0.055, 0, rand(-0.05, 0.05), rand(0.7, 1.1));
      b.rotation.z = (2 - i) * 0.2;
    }
  };
  const flower = (color) => (g) => {
    grass(g);
    add(g, stick, '#5e9c58', 0, 0, 0, [0.03, 0.3, 0.03]);
    for (let i = 0; i < 5; i++) add(g, ball, color, Math.cos(i * 1.257) * 0.075, 0.33, Math.sin(i * 1.257) * 0.075, [0.055, 0.03, 0.055]);
    add(g, ball, '#f6d36b', 0, 0.35, 0, 0.038);
  };
  const tree = (c1, c2) => (g) => {
    add(g, stick, '#8f6a4c', 0, 0, 0, [0.17, 0.75, 0.17]);
    add(g, ball, c1, 0, 1.02, 0, [0.5, 0.45, 0.5]);
    add(g, ball, c2, 0.24, 0.86, 0.2, 0.3);
    add(g, ball, c1, -0.27, 0.84, 0.1, 0.27);
  };
  const bush = (g) => (add(g, ball, '#82bd6c', 0, 0.14, 0, [0.28, 0.2, 0.24]), add(g, ball, '#9acb7b', 0.2, 0.1, 0.08, [0.18, 0.14, 0.17]));
  const stone = (g) => add(g, new THREE.IcosahedronGeometry(1, 1), '#c3c6bd', 0, 0.05, 0, [0.2, 0.12, 0.16]);
  const PETALS = ['#f08a5a', '#ffffff', '#e98fa0', '#b89be0', '#f6c851'];
  for (let i = 0; i < 15; i++) put((i % 2 ? 1 : -1) * rand(0.5, 2.9), (i / 15) * ROUND, i % 3 === 0 ? grass : flower(PETALS[i % 5]), rand(0.8, 1.15), true);
  put(-2.1, 1.5, tree('#8cc573', '#a9d488'), 1.05);
  put(2.5, 5.6, tree('#7ab87c', '#97cc86'), 0.9);
  put(-2.9, 9.2, tree('#a6cf72', '#8cc573'), 1.2);
  put(3.3, 13.1, tree('#8cc573', '#b5d98b'), 1.05);
  put(1.5, 3.2, bush);
  put(-1.5, 7.1, bush, 0.9);
  put(1.7, 10.4, stone);
  put(-1.4, 14.6, bush, 1.1);
  const log = new THREE.Group();
  const l = add(log, new THREE.CylinderGeometry(0.13, 0.13, 1.1, 14), '#a97f59', 0, 0.12, 0);
  l.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) add(log, new THREE.CylinderGeometry(0.105, 0.105, 0.02, 14), '#e9cfa4', s * 0.555, 0.12, 0).rotation.z = Math.PI / 2;
  log.userData = { log: true };
  strip.add(log);
  return strip.children;
}
