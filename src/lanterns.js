import * as THREE from 'three';
import { DAY, halo } from './daynight.js';
import { noLines } from './watercolor.js';

// What the island does at night (2026-12-28):
//   - 平溪天燈廣場 on the north-east cape (zone_lantern.py in the .blend): choose a lantern, write a wish, let it fly;
//     press the red button and fireworks go up over the sea, some of them in the shape of a butterfly;
//   - now and then others' lanterns drift by, and in the middle of the night 台北 101 has its own fireworks;
//   - fireflies over the grass round the visitor.
// The lanterns are made of light and go out in the air: nothing falls into the woods or the sea. That is said in the
// panel too. Facts in the words: docs/08, section 12.

const V = ([x, y, z]) => new THREE.Vector3(x, z, -y);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

/** the papers: what each colour wishes for (one of several customs; docs/08) */
const PAPERS = [
  { key: 'red', zh: '平安健康', color: '#ff6a4d' },
  { key: 'yellow', zh: '好運連連', color: '#ffc840' },
  { key: 'pink', zh: '幸福快樂', color: '#ff8fb0' },
  { key: 'blue', zh: '工作順利', color: '#6fb4ff' },
  { key: 'violet', zh: '學業進步', color: '#b08cff' },
  { key: 'green', zh: '蝴蝶有家', color: '#8fdc7a' },
];
const LIFE = 78; // seconds a lantern flies
const MAX = 44; // lanterns in the air at most
const WIND = new THREE.Vector3(0.82, 0, -0.57); // out to sea, to the north-east

// ---------------------------------------------------------------- fireworks
const SPARKS = 32000;
const SPARK_VERT = /* glsl */ `
attribute vec3 aV; attribute vec3 aC; attribute vec4 aK; attribute vec2 aG;   // aK: start, life, size, twinkle; aG: gravity, drag
uniform float uT, uPx; varying vec3 vC;
void main() {
  float t = uT - aK.x;
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  gl_PointSize = 0.0;
  vC = vec3( 0.0 );
  if ( t < 0.0 || t > aK.y ) return;
  float k = 1.0 - t / aK.y;
  vec3 p = position + aV * ( 1.0 - exp( -aG.y * t ) ) / aG.y;
  p.y -= 0.5 * aG.x * t * t;
  vec4 v = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp( aK.z * uPx / max( 0.5, -v.z ) * ( 0.45 + 0.55 * k ), 2.6, 240.0 );
  float tw = aK.w > 0.0 ? mix( 1.0, step( 0.45, fract( sin( floor( t * 17.0 ) * 12.98 + aK.w * 78.2 ) * 43758.5 ) ) * 1.7, smoothstep( 0.35, 0.6, 1.0 - k ) ) : 1.0;
  vC = mix( aC, vec3( 1.0, 0.95, 0.85 ), smoothstep( 0.16, 0.0, t ) * 0.8 ) * pow( k, 0.6 ) * tw * 1.35;
}`;
const SPARK_FRAG = /* glsl */ `
varying vec3 vC;
void main() {
  float r = length( gl_PointCoord - 0.5 ) * 2.0;
  if ( r > 1.0 ) discard;
  gl_FragColor = vec4( vC * ( pow( 1.0 - r, 2.0 ) * 0.6 + smoothstep( 0.52, 0.22, r ) * 0.9 ), 0.0 );
  #include <colorspace_fragment>
}`;

/** a butterfly drawn with points, about 2 units across: [x, y, which colour (0 edge, 1 inside, 2 body)] */
const BUTTERFLY = (() => {
  const out = [];
  const wing = (cx, cy, a, b, turn, n, fill) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    const put = (u, v, q) => out.push([cx + u * c - v * s, cy + u * s + v * c, q], [-(cx + u * c - v * s), cy + u * s + v * c, q]);
    for (let i = 0; i < n; i++) put(a * Math.cos((i / n) * TAU), b * Math.sin((i / n) * TAU), 0);
    for (const f of fill) for (let i = 0; i < n * f * 0.6; i++) put(a * f * Math.cos((i / (n * f * 0.6)) * TAU), b * f * Math.sin((i / (n * f * 0.6)) * TAU), 1);
  };
  wing(0.6, 0.42, 0.58, 0.36, 0.62, 44, [0.7, 0.36]);
  wing(0.44, -0.42, 0.42, 0.3, -0.7, 34, [0.62]);
  for (let i = 0; i < 12; i++) out.push([0, 0.36 - i * 0.07, 2]);
  for (let i = 1; i < 8; i++) out.push([0.05 + 0.03 * i, 0.4 + 0.065 * i, 2], [-0.05 - 0.03 * i, 0.4 + 0.065 * i, 2]);
  return out;
})();

class Fireworks {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    const at = (n) => {
      const a = new THREE.BufferAttribute(new Float32Array(SPARKS * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    g.setAttribute('position', (this.p = at(3)));
    g.setAttribute('aV', (this.v = at(3)));
    g.setAttribute('aC', (this.c = at(3)));
    g.setAttribute('aK', (this.k = at(4)));
    g.setAttribute('aG', (this.g = at(2)));
    this.k.array.fill(-1);
    this.u = { uT: { value: 0 }, uPx: { value: 900 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    this.mesh.name = 'Fireworks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.next = 0;
    this.until = 0; // nothing burns after this
    this.todo = []; // { t, fn }
    this.flash = { r: 0, g: 0, b: 0, k: 0 };
    this.eye = new THREE.Vector3();
  }

  get t() {
    return this.u.uT.value;
  }

  spark(p, v, c, start, life, size, twinkle, gravity, drag) {
    const i = this.next;
    this.next = (i + 1) % SPARKS;
    this.p.array.set([p.x, p.y, p.z], i * 3);
    this.v.array.set([v.x, v.y, v.z], i * 3);
    this.c.array.set([c.r, c.g, c.b], i * 3);
    this.k.array.set([start, life, size, twinkle], i * 4);
    this.g.array.set([gravity, drag], i * 2);
    this.until = Math.max(this.until, start + life);
  }

  /** a spark of a burst with its tail: a few more behind it, each a little slower and dimmer */
  streak(n, p, v, c, start, life, size, twinkle, gravity, drag) {
    this.spark(p, v, c, start, life, size, twinkle, gravity, drag);
    const w = new THREE.Vector3();
    const q = new THREE.Color();
    for (let i = 1; i <= n; i++) this.spark(p, w.copy(v).multiplyScalar(1 - 0.052 * i), q.copy(c).multiplyScalar(0.72 - (0.5 * i) / n), start + 0.012 * i, life * (0.86 - 0.05 * i), size * (0.8 - 0.07 * i), 0, gravity, drag);
  }

  sent() {
    for (const a of [this.p, this.v, this.c, this.k, this.g]) a.needsUpdate = true;
  }

  /** one shell: up from a to b in secs, then the burst. kind: 'ball' | 'ring' | 'willow' | 'butterfly' | 'palm' */
  shell({ a, b, secs = 1.5, kind, r = 5, colors, wait = 0, quiet = false }) {
    const t0 = this.t + wait;
    const [c0, c1 = c0, c2 = c1] = colors.map((c) => new THREE.Color(c));
    const gold = new THREE.Color('#ffd9a0');
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    if (!quiet) {
      const n = 46;
      for (let i = 0; i < n; i++) {
        const q = i / n;
        const up = 1 - (1 - q) ** 2;
        p.lerpVectors(a, b, up);
        p.x += Math.sin(q * 26) * 0.05;
        v.set(rand(-0.25, 0.25), rand(-0.7, -0.1), rand(-0.25, 0.25));
        this.spark(p, v, gold, t0 + q * secs, rand(0.35, 0.75), 0.42, 0, 0.6, 1);
      }
      this.todo.push({ t: t0, fn: () => this.sound?.firework('up', this.eye.distanceTo(a)) });
    }
    const t1 = t0 + (quiet ? 0 : secs);
    const dir = new THREE.Vector3();
    this.spark(b, dir, new THREE.Color(c0).lerp(gold, 0.5), t1, 0.5, r * 2.6, 0, 0, 1); // the flash in the middle
    if (kind === 'butterfly') {
      // faces the visitor, wings a little open
      const side = new THREE.Vector3(b.x - this.eye.x, 0, b.z - this.eye.z).normalize();
      const right = new THREE.Vector3(-side.z, 0, side.x);
      const tilt = rand(-0.22, 0.22);
      for (const [x, y, q] of BUTTERFLY) {
        const X = x * Math.cos(tilt) - y * Math.sin(tilt);
        const Y = x * Math.sin(tilt) + y * Math.cos(tilt);
        dir.copy(right).multiplyScalar(X).setY(Y).addScaledVector(side, -Math.abs(x) * 0.22);
        v.copy(dir).multiplyScalar(r * 2.4 * rand(0.985, 1.015));
        this.streak(q === 0 ? 2 : 0, b, v, [c0, c1, c2][q], t1, rand(3, 3.5), q === 1 ? 0.95 : 1.15, 0, 0.3, 2.4);
      }
    } else {
      const n = { ball: 260, ring: 120, willow: 190, palm: 20 }[kind];
      const axis = new THREE.Vector3(rand(-0.5, 0.5), 1, rand(-0.5, 0.5)).normalize();
      const e1 = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
      const e2 = axis.clone().cross(e1);
      for (let i = 0; i < n; i++) {
        const y = 1 - (2 * (i + 0.5)) / n;
        const h = Math.sqrt(1 - y * y);
        const f = i * 2.39996;
        dir.set(Math.cos(f) * h, y, Math.sin(f) * h);
        if (kind === 'ring') dir.copy(e1).multiplyScalar(Math.cos((i / n) * TAU)).addScaledVector(e2, Math.sin((i / n) * TAU));
        if (kind === 'willow') {
          v.copy(dir).multiplyScalar(r * 1.5 * rand(0.7, 1));
          this.streak(6, b, v, i % 5 ? c0 : c1, t1, rand(2.8, 4), 0.72, Math.random() + 0.01, 1.7, 1.5);
        } else if (kind === 'palm') {
          // thick arms, each a row of sparks one behind the other
          for (let j = 0; j < 12; j++) {
            v.copy(dir).multiplyScalar(r * 2 * (0.42 + 0.05 * j));
            this.spark(b, v, j > 8 ? c1 : c0, t1, 1.5 + 0.08 * j, 1.1, 0, 2.1, 2);
          }
        } else {
          v.copy(dir).multiplyScalar(r * 2.3 * rand(0.93, 1.03));
          this.streak(kind === 'ball' ? 4 : 2, b, v, kind === 'ball' && i % 3 === 0 ? c1 : c0, t1, rand(1.8, 2.5), r < 2 ? 0.5 : 0.95, i % 3 === 0 ? Math.random() + 0.01 : 0, 0.75, 2.3);
        }
      }
      if (kind === 'ball' || kind === 'ring') {
        for (let i = 0; i < 60; i++) {
          v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(r * 0.9);
          this.spark(b, v, c2, t1, rand(1.2, 1.7), r < 2 ? 0.4 : 0.8, 0, 0.7, 2.3);
        }
      }
    }
    this.todo.push({
      t: t1,
      fn: () => {
        Object.assign(this.flash, { r: c0.r * 0.5 + 0.5, g: c0.g * 0.5 + 0.45, b: c0.b * 0.5 + 0.4, k: Math.min(1, r / 6) });
        this.flash.at = b;
        this.sound?.firework(kind === 'willow' ? 'crackle' : 'boom', this.eye.distanceTo(b), r / 6);
      },
    });
    this.sent();
  }

  update(dt, eye, uPx) {
    this.eye.copy(eye);
    this.u.uT.value += dt;
    this.u.uPx.value = uPx;
    const t = this.t;
    for (const q of [...this.todo]) if (q.t <= t) this.todo.splice(this.todo.indexOf(q), 1), q.fn();
    const f = this.flash;
    f.k *= Math.exp(-dt * 3.2);
    if (f.k < 0.004) f.k = 0;
    DAY[5].set(f.r, f.g, f.b, f.k * 0.85);
    if (f.at) DAY[6].set(f.at.x, f.at.y, f.at.z, 58);
    this.mesh.visible = t < this.until;
    this.lit = (this.lit ?? 0) + ((this.mesh.visible ? 1 : 0) - (this.lit ?? 0)) * Math.min(1, dt * 2); // main.js: the stars pale beside them
    if (!this.mesh.visible && t > 600 && !this.todo.length) this.u.uT.value = this.until = 0, this.k.array.fill(-1), (this.k.needsUpdate = true); // keeps the numbers small
  }
}

// ---------------------------------------------------------------- the square
export class Lanterns {
  /** data: play.json's zones._extras.lantern; tower: 台北 101 (an object of the island) or null */
  constructor({ scene, island, data, walk, interact, daynight, sound, toast, camera, controls, getHero, setHeading, labels }) {
    Object.assign(this, { walk, daynight, sound, toast, camera, controls, getHero, setHeading, labels });
    this.group = new THREE.Group();
    this.group.name = 'Lanterns';
    scene.add(this.group);
    this.fire = new Fireworks(this.group);
    this.fire.sound = sound;
    this.flies = new Fireflies(this.group, walk);
    this.state = 'off'; // off -> panel -> watch -> out -> off
    this.t = 0;
    this.nextOther = 2;
    this.shows = 0;
    this.stand = V(data.stand);
    this.at = V(data.at);
    this.rack = V(data.fire);
    this.push = V(data.button);
    this.look = new THREE.Vector3();
    this.from = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.eye = new THREE.Vector3();
    this.build(island);
    const box = new THREE.Box3();
    const tower = island.getObjectByName('Z1_Taipei_101');
    if (tower) this.tower = box.setFromObject(tower).clone();
    const dark = () => daynight.night > 0.55;
    const wait = () => {
      daynight.go('night');
      toast('天快黑了，等一下就能放<b>天燈</b>和<b>煙火</b>', 5);
    };
    interact.add({ p: this.stand.clone().setY(this.stand.y + 1.15), near: 2.6, html: () => (dark() ? '<b>放天燈</b>寫下願望' : '<b>天燈</b>晚上才能放・等天黑'), act: () => (dark() ? this.openPanel() : wait()) });
    interact.add({ p: this.push.clone().setY(this.push.y + 0.55), near: 2.2, first: 0.8, html: () => (dark() ? '<b>放煙火</b>按下紅色按鈕' : '<b>煙火</b>晚上才能放・等天黑'), act: () => (dark() ? this.startShow() : wait()) });
    this.panel();
  }

  get busy() {
    return this.state === 'panel' || this.state === 'watch';
  }

  /** the ground between the camera and the visitor while they look up: nobody else walks through it */
  get picture() {
    if (this.state !== 'watch') return null;
    return { x: (this.eye.x + this.at.x) / 2, z: (this.eye.z + this.at.z) / 2, r: 3.6, face: false };
  }

  // ---------------------------------------------------------------- the paper lanterns
  build(island) {
    const ready = (this.ready = island.getObjectByName('Sky_Lantern_Ready'));
    ready.updateWorldMatrix(true, true);
    const inv = ready.matrixWorld.clone().invert();
    const size = new THREE.Box3();
    const parts = [];
    ready.traverse((m) => {
      if (!m.isMesh) return;
      const g = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
      for (const n of Object.keys(g.attributes)) if (!/position|normal/.test(n)) g.deleteAttribute(n);
      g.computeBoundingBox();
      size.union(g.boundingBox);
      parts.push([g, m.material.name]);
    });
    this.high = size.max.y;
    this.wide = size.max.x;
    this.parts = parts.map(([g, name]) => {
      const paper = /Paper/.test(name);
      const mat = new THREE.MeshBasicMaterial({ color: paper ? '#ffffff' : /Wire/.test(name) ? '#6a5140' : '#ffe9a0', side: THREE.DoubleSide });
      if (paper) {
        // the flame at the mouth lights the paper from below; soft folds down the sides
        mat.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', `#include <color_fragment>
            { float h = clamp( vAt.y / ${this.high.toFixed(3)}, 0.0, 1.0 );
              float fold = 0.94 + 0.06 * sin( atan( vAt.z, vAt.x ) * 12.0 );
              diffuseColor.rgb = diffuseColor.rgb * mix( 1.12, 0.62, h * h ) * fold + vec3( 1.0, 0.74, 0.36 ) * 0.5 * exp( -h * 4.2 ) * dot( diffuseColor.rgb, vec3( 0.6 ) ); }`);
        };
      }
      noLines(mat);
      const mesh = new THREE.InstancedMesh(g, mat, MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      if (paper) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.paper = mesh;
      }
      this.group.add(mesh);
      return mesh;
    });
    this.halos = halo(Array.from({ length: MAX }, () => [0, -500, 0, 2.9, '#ffb560']));
    this.halos.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.halos);
    this.list = Array.from({ length: MAX }, () => null);
    // the visitor's words, on two sides of their lantern
    this.ink = document.createElement('canvas');
    this.ink.width = 256;
    this.ink.height = 256;
    this.wishTex = new THREE.CanvasTexture(this.ink);
    this.wishTex.colorSpace = THREE.SRGBColorSpace;
    this.wish = new THREE.Group();
    const face = new THREE.PlaneGeometry(this.wide * 1.35, this.wide * 1.35);
    const m = new THREE.MeshBasicMaterial({ map: this.wishTex, transparent: true, depthWrite: false });
    noLines(m);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const q = new THREE.Mesh(face, m);
      q.position.set(Math.sin(a) * (this.wide + 0.015), this.high * 0.58, Math.cos(a) * (this.wide + 0.015));
      q.rotation.y = a;
      q.renderOrder = 3;
      this.wish.add(q);
    }
    this.wish.visible = false;
    this.group.add(this.wish);
    this.put();
  }

  write(text) {
    const g = this.ink.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(70, 34, 24, 0.92)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // like brush writing: from top to bottom, the first line on the right
    const rows = [];
    const per = text.length <= 4 ? 4 : text.length <= 8 ? 4 : 5;
    for (let i = 0; i < text.length; i += per) rows.push([...text].slice(i, i + per));
    const h = Math.min(62, 236 / per);
    g.font = `700 ${h * 0.92}px "DFKai-SB", "BiauKai", "KaiTi", serif`;
    rows.forEach((r, c) => r.forEach((ch, i) => g.fillText(ch, 128 + ((rows.length - 1) / 2 - c) * h * 1.12, 128 + (i - (r.length - 1) / 2) * h)));
    this.wishTex.needsUpdate = true;
  }

  /** a lantern begins to fly at p; mine: with the visitor's words */
  launch(p, color, { size = 1, mine = false, age = 0, still = 0 } = {}) {
    let i = this.list.findIndex((l) => !l);
    if (i < 0) i = this.list.reduce((a, l, k) => (l.mine ? a : l.t > (this.list[a]?.t ?? -1) || this.list[a]?.mine ? k : a), 0);
    const l = { p0: p.clone(), color: new THREE.Color(color), size, mine, t: age - still, seed: rand(0, 100), turn: rand(0, TAU), rise: rand(0.86, 1.08), drift: rand(0.34, 0.52), dir: WIND.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rand(-0.5, 0.5)), now: p.clone() };
    if (mine) (l.turn = this.ready.rotation.y), (l.rise = 1), (l.dir = WIND.clone()), (this.mine = l);
    this.list[i] = l;
    return l;
  }

  place(l, out) {
    const t = Math.max(0, l.t);
    const up = l.rise * (t - 2.4 * (1 - Math.exp(-t / 2.4)));
    const go = l.drift * (t - 7 * (1 - Math.exp(-t / 7)));
    out.copy(l.p0).addScaledVector(l.dir, go);
    out.y += up;
    const sway = Math.min(1, t / 6);
    out.x += Math.sin(t * 0.31 + l.seed) * 0.7 * sway;
    out.z += Math.cos(t * 0.27 + l.seed * 1.7) * 0.7 * sway;
    return out;
  }

  put() {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const pos = this.halos.geometry.attributes.position;
    const night = smooth(clamp01((this.daynight.night - 0.15) / 0.5));
    let mine = false;
    this.list.forEach((l, i) => {
      let k = 0;
      if (l) {
        this.place(l, l.now);
        const end = clamp01((LIFE - l.t) / 7); // the light goes out
        k = l.size * night * smooth(clamp01((l.t + 1.6) / 1.4)) * (0.15 + 0.85 * smooth(clamp01(end * 1.6)));
        if (end <= 0) (k = 0), (this.list[i] = null);
        const flick = 0.95 + 0.05 * Math.sin(l.t * 9 + l.seed * 7) * Math.sin(l.t * 5.3);
        c.copy(l.color).multiplyScalar(flick * (0.12 + 0.88 * end));
        e.set(Math.sin(l.t * 0.7 + l.seed) * 0.06, l.turn + Math.max(0, l.t - 3) * 0.05, Math.cos(l.t * 0.6 + l.seed) * 0.06);
        if (l.t < 0) e.set(0, l.turn, 0);
        q.setFromEuler(e);
        if (l.mine && l === this.mine && k > 0) {
          this.wish.visible = mine = true;
          this.wish.position.copy(l.now);
          this.wish.quaternion.copy(q);
          this.wish.scale.setScalar(k);
        }
        pos.setXYZ(i, l.now.x, k > 0.02 ? l.now.y + this.high * 0.3 * l.size : -500, l.now.z);
        this.halos.geometry.attributes.aSize.array[i] = 2.9 * l.size * night * end;
      } else pos.setXYZ(i, 0, -500, 0);
      m.compose(l ? l.now : s.set(0, -500, 0), q, s.clone().setScalar(Math.max(k, 1e-4)));
      for (const mesh of this.parts) mesh.setMatrixAt(i, m);
      if (l) this.paper.setColorAt(i, c);
    });
    if (!mine) this.wish.visible = false;
    for (const mesh of this.parts) mesh.instanceMatrix.needsUpdate = true;
    this.paper.instanceColor.needsUpdate = true;
    pos.needsUpdate = this.halos.geometry.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the panel
  panel() {
    this.el = document.getElementById('wish');
    this.input = this.el.querySelector('input');
    const row = this.el.querySelector('.papers');
    this.pick = PAPERS[0];
    PAPERS.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.setProperty('--paper-color', p.color);
      b.innerHTML = `<i></i>${p.zh}`;
      b.addEventListener('click', () => this.choose(i));
      row.appendChild(b);
    });
    this.choose(0);
    // while one writes, no key walks, opens the map or changes the hour
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing) return; // Enter that ends a Chinese word
      if (e.code === 'Escape') this.close();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target === this.input) this.release();
    });
    this.el.addEventListener('keyup', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => e.target === this.el && this.close());
    this.el.querySelector('.leave').addEventListener('click', () => this.close());
    this.el.querySelector('.go').addEventListener('click', () => this.release());
    const on = (e) => {
      if (this.state === 'panel' && e.type === 'keydown' && e.code === 'Escape') this.close();
      if (this.state === 'watch' && this.t > 1.4 && !e.repeat) this.leave();
    };
    window.addEventListener('keydown', on);
    window.addEventListener('pointerdown', on);
  }

  choose(i) {
    this.pick = PAPERS[i];
    [...this.el.querySelectorAll('.papers button')].forEach((b, k) => b.classList.toggle('on', k === i));
    this.input.placeholder = this.pick.zh;
  }

  openPanel() {
    this.state = 'panel';
    this.controls.down.clear();
    this.el.classList.add('on');
    this.sound?.chime('card');
    this.input.value = '';
    if (window.matchMedia('(pointer: fine)').matches) setTimeout(() => this.input.focus(), 60);
  }

  close() {
    if (this.state !== 'panel') return;
    this.state = 'off';
    this.el.classList.remove('on');
    this.input.blur();
  }

  release() {
    const text = this.input.value.trim().slice(0, 10) || this.pick.zh;
    this.el.classList.remove('on');
    this.input.blur();
    this.write(text);
    const l = this.launch(this.ready.position, this.pick.color, { mine: true, still: 1.6 });
    this.hidden = 14; // the next one is put on the stand after a while
    this.sound?.play('match');
    this.sound?.play('right', { delay: 1.1, rate: 0.75, loud: 0.7 });
    // the visitor stands before the stand, the camera behind them
    const back = new THREE.Vector3().subVectors(this.at, this.stand).setY(0).normalize();
    this.stepTo(this.stand.clone().addScaledVector(back, 1.25), Math.atan2(-back.x, -back.z));
    const side = new THREE.Vector3(-back.z, 0, back.x);
    this.eye.copy(this.stand).addScaledVector(back, 4.4).addScaledVector(side, 0.8);
    this.eye.y = this.walk.height(this.eye.x, this.eye.z) + 0.95;
    this.watch(11, (out) => out.copy(l.now).setY(l.now.y + this.high * 0.35), () => this.toast('天燈飛上去了！這裡的天燈是光做的，飛完就熄，不會留下垃圾。旁邊的<b>紅色按鈕</b>可以放煙火', 8));
  }

  stepTo(p, h) {
    const q = this.walk.open(p.x, p.z) > 0.5 && !this.walk.solidAt(p.x, p.z) ? p : this.walk.nearestWalkable(p.x, p.z) ?? p;
    const hero = this.getHero();
    hero.position.set(q.x, this.walk.height(q.x, q.z), q.z);
    this.setHeading(h);
    this.controls.snap(hero.position, h);
  }

  // ---------------------------------------------------------------- the show
  startShow() {
    this.shows++;
    const out = WIND.clone();
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const F = this.fire;
    const eye = this.at.clone().addScaledVector(out, -2.2);
    F.eye.copy(eye);
    const spot = (far, x, y) => this.at.clone().addScaledVector(out, far).addScaledVector(side, x).setY(y);
    const S = [
      [0.2, 'ball', 30, 0, 14, 5, ['#ff7a5c', '#ffd27a', '#ffffff']],
      [2.4, 'butterfly', 30, -8, 15, 6.5, ['#9a6bff', '#5b7bff', '#ffe9c0']],
      [4.8, 'ring', 34, 9, 16, 5.5, ['#7fe0ff', '#ffffff', '#ff9ac0']],
      [5.6, 'ball', 32, -1, 12, 4.4, ['#8ff09a', '#e8ffb0', '#ffffff']],
      [7.6, 'butterfly', 29, 6, 15, 6.5, ['#ffb02e', '#ffe06a', '#fff3d0']],
      [10, 'willow', 32, -7, 19, 7, ['#ffcf7a', '#fff0c0']],
      [10.6, 'willow', 33, 8, 18, 6.5, ['#ffcf7a', '#ffd9a0']],
      [13.2, 'butterfly', 28, 0, 16, 7.5, ['#2fd6c8', '#6fa8ff', '#ffffff']],
      [15.6, 'palm', 32, -10, 14, 5.5, ['#ff8a5c', '#ffe08a']],
      [16, 'palm', 32, 10, 14, 5.5, ['#ff7fb0', '#ffe0f0']],
      [16.8, 'ball', 34, -4, 19, 6.4, ['#7f9bff', '#d0a0ff', '#ffffff']],
      [17.3, 'ball', 34, 5, 20, 6.4, ['#ff6f91', '#ffd24a', '#ffffff']],
      [18, 'ring', 32, 0, 15, 7, ['#fff0b0', '#ffffff', '#8fe0ff']],
      [19, 'willow', 33, 0, 22, 9, ['#ffd98a', '#ffffff']],
    ];
    for (const [t, kind, far, x, y, r, colors] of S) F.shell({ a: this.rack.clone().add(new THREE.Vector3(rand(-0.4, 0.4), 0.3, rand(-0.2, 0.2))), b: spot(far, x, y + this.at.y), kind, r, colors, wait: t, secs: 1.35 + y * 0.02 });
    this.sound?.chime('card');
    this.stepTo(this.at.clone().addScaledVector(out, 0.7), Math.atan2(out.x, out.z));
    this.eye.copy(this.at).addScaledVector(out, -3.6).addScaledVector(side, 0.6);
    this.eye.y = this.walk.height(this.eye.x, this.eye.z) + 0.75;
    const mid = spot(30, 0, 11.5 + this.at.y);
    this.watch(24, (q) => q.copy(mid), () => this.toast('用看的就很美。放煙火要在開放的地方，也別嚇到動物；這裡的煙火只有光，不會有煙', 7));
  }

  /** 台北 101's own fireworks: jets out of its storeys, balls over its top */
  towerShow() {
    const b = this.tower;
    if (!b) return;
    const F = this.fire;
    const c = b.getCenter(new THREE.Vector3());
    const H = b.max.y - b.min.y;
    const cols = [['#ffd27a', '#fff2c8'], ['#7fc8ff', '#ffffff'], ['#ff8fb0', '#ffe0ea'], ['#a58cff', '#e8dcff'], ['#8ff0c0', '#ffffff']];
    for (let j = 0; j < 9; j++) {
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * TAU + j * 0.63;
        const y = b.min.y + H * (0.3 + 0.062 * j);
        F.shell({ b: new THREE.Vector3(c.x + Math.cos(a) * 2.4, y, c.z + Math.sin(a) * 2.4), kind: 'ring', r: 1.5, colors: cols[j % 5], wait: 0.4 + j * 0.55 + s * 0.05, quiet: true });
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1;
      F.shell({ a: new THREE.Vector3(c.x, b.max.y - 1, c.z), b: new THREE.Vector3(c.x + Math.cos(a) * 4.5, b.max.y + rand(2, 6), c.z + Math.sin(a) * 4.5), kind: ['ball', 'willow', 'butterfly'][i % 3], r: 4.6, colors: cols[i % 5], wait: 5.6 + i * 1.15, secs: 0.8 });
    }
  }

  // ---------------------------------------------------------------- looking up
  watch(secs, aim, then) {
    this.state = 'watch';
    this.t = 0;
    this.secs = secs;
    this.aim = aim;
    this.then = then;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.controls.look);
    this.look.copy(this.controls.look);
    this.labels.only = new Set();
    document.body.classList.add('watching');
  }

  leave() {
    if (this.state !== 'watch') return;
    this.state = 'out';
    this.t = 0;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.look);
    this.labels.only = null;
    document.body.classList.remove('watching');
    this.then?.();
  }

  /** after controls.update(): hero = the visitor's place; free: nothing else is going on */
  update(dt, hero, free) {
    const dark = this.daynight.night;
    const near = hero.distanceTo(this.at);
    // the one on the stand
    this.hidden = Math.max(0, (this.hidden ?? 0) - dt);
    this.ready.visible = this.hidden === 0;
    // others let theirs go too
    if (dark > 0.5) {
      this.nextOther -= dt;
      if (this.nextOther <= 0 && this.list.filter(Boolean).length < MAX - 6) {
        this.nextOther = near < 60 ? rand(3.5, 7.5) : 12;
        this.other(0);
      }
      if (!this.filled) {
        this.filled = true; // some are on their way already when it gets dark
        for (let i = 0; i < 12; i++) this.other(rand(6, 60));
      }
      const n = this.daynight.deep; // once in a night, when it is darkest
      if (n && !this.towered && this.tower) {
        this.towered = true;
        const c = this.tower.getCenter(new THREE.Vector3());
        const d = Math.hypot(c.x - hero.x, c.z - hero.z);
        if (d < 95 && free) {
          this.towerShow();
          this.toast('半夜了！<b>台北 101</b> 放煙火囉', 6);
        }
      }
    } else if (dark < 0.05) this.filled = this.towered = false;
    if (dark > 0.02 || this.list.some(Boolean)) {
      for (const l of this.list) if (l) l.t += dt;
      this.put();
    }
    this.fire.update(dt, this.camera.position, this.px);
    this.flies.update(dt, hero, dark);
    this.film(dt);
  }

  /** px: how many pixels one unit is at a distance of one (daynight.size) */
  size(px) {
    this.px = px;
  }

  other(age) {
    const a = rand(0, TAU);
    const r = rand(2, 7);
    const p = new THREE.Vector3(this.at.x + Math.cos(a) * r, 0, this.at.z + Math.sin(a) * r);
    p.y = Math.max(0.4, this.walk.height(p.x, p.z) || 0) + 0.7;
    this.launch(p, PAPERS[(Math.random() * PAPERS.length) | 0].color, { size: rand(0.85, 1.15), age, still: age ? 0 : 1.6 });
  }

  film(dt) {
    if (this.state !== 'watch' && this.state !== 'out') return;
    this.t += dt;
    const cam = this.camera;
    if (this.state === 'watch') {
      const k = smooth(clamp01(this.t / 1.5));
      const to = this.aim(new THREE.Vector3());
      this.look.lerpVectors(this.from.look, to, k);
      cam.position.lerpVectors(this.from.pos, this.eye, k);
      if (this.t > this.secs) this.leave();
    } else {
      const k = smooth(clamp01(this.t / 1.3));
      const pos = cam.position.clone();
      this.look.lerpVectors(this.from.look, this.controls.look, k);
      cam.position.lerpVectors(this.from.pos, pos, k);
      if (this.t > 1.3) this.state = 'off';
    }
    cam.lookAt(this.look);
  }
}

// ---------------------------------------------------------------- fireflies
const FLIES = 46;
class Fireflies {
  constructor(group, walk) {
    this.walk = walk;
    this.list = Array.from({ length: FLIES }, () => ({ p: new THREE.Vector3(0, -500, 0), h: 0.5, on: false, seed: rand(0, 100), rate: rand(0.5, 0.95) }));
    this.points = halo(this.list.map(() => [0, -500, 0, 0.5, '#d4f26a']));
    group.add(this.points);
  }

  update(dt, hero, dark) {
    const k = clamp01((dark - 0.5) * 2.2);
    this.points.visible = k > 0;
    if (!k) return;
    const pos = this.points.geometry.attributes.position;
    const size = this.points.geometry.attributes.aSize;
    const now = (this.time = (this.time ?? 0) + dt);
    this.list.forEach((f, i) => {
      if (!f.on || Math.hypot(f.p.x - hero.x, f.p.z - hero.z) > 15) {
        // somewhere on the grass, not on a road or in the water
        const a = rand(0, TAU);
        const r = 15 * Math.sqrt(Math.random());
        const x = hero.x + Math.cos(a) * r;
        const z = hero.z + Math.sin(a) * r;
        const c = this.walk.cell(x, z);
        f.on = c >= 0 && this.walk.f[c] === 1 && this.walk.height(x, z) < 7;
        if (f.on) f.p.set(x, this.walk.height(x, z) + rand(0.35, 1.3), z);
        else return pos.setXYZ(i, 0, -500, 0);
      }
      f.p.x += Math.sin(now * 0.5 + f.seed) * 0.3 * dt;
      f.p.z += Math.cos(now * 0.43 + f.seed * 2) * 0.3 * dt;
      f.p.y += Math.sin(now * 0.9 + f.seed * 3) * 0.12 * dt;
      const b = Math.max(0, Math.sin(now * f.rate * 2.1 + f.seed)) ** 2; // lit up for a second, dark for a second
      pos.setXYZ(i, f.p.x, b > 0.02 ? f.p.y : -500, f.p.z);
      size.array[i] = 0.52 * b * k;
    });
    pos.needsUpdate = size.needsUpdate = true;
  }
}
