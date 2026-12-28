import * as THREE from 'three';
import { patchMaterial } from './look.js';
import { cloudShade } from './clouds.js';
import { animalGeometry, KINDS, SPECIES, WEAR, JOINT } from './animals.js';

// Everybody on the island (2026-12-28: the animals of Taiwan, animals.js): the guides of the zones (guides.js), those who
// stroll about (walkers.js) and the visitor (character.js). Each kind is one geometry with all its clothes on, drawn in a
// single call for all animals of that kind: colours, clothes and movements are attributes of the instance, and the vertex
// shader walks, waves, nods, blinks and pedals.
// They live only on the web page; the .blend has no figures.

const TIME = { value: 0 };
const f = (v) => v.toFixed(4);
const [HX, HY] = JOINT.hip;
const [SX, SY] = JOINT.shoulder;
const [TY, TZ] = JOINT.tail;
const POSE = /* glsl */ `
attribute vec3 aTint;  // its own colour here
attribute vec4 aInfo;  // limb, colour slot (0 its own, 1 top, 2 accent), clothes bit, height of the eye (0: no eye)
attribute vec4 iLook;  // top, accent (sRGB packed in one number each), clothes mask, seed
attribute vec4 iPose;  // head turn, wave 0..1, talking 0..1, how much it walks 0..1
attribute vec4 iStep;  // phase of the step, on a bicycle 0..1, phase of the pedals, handlebars -1..1
uniform float uFolkT;
varying vec3 vFolk;
vec3 folkCol(float v) {
  vec3 c = vec3(mod(floor(v / 65536.0), 256.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0;
  return pow(c, vec3(2.2));
}
bool folkHas(int bit) { return ((int(iLook.z + 0.5) >> bit) & 1) == 1; }
void folkX(inout vec3 p, inout vec3 n, vec3 o, float a) {
  float c = cos(a), s = sin(a); p -= o;
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c) + o; n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
void folkY(inout vec3 p, inout vec3 n, vec3 o, float a) {
  float c = cos(a), s = sin(a); p -= o;
  p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + o; n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
}
void folkZ(inout vec3 p, inout vec3 n, vec3 o, float a) {
  float c = cos(a), s = sin(a); p -= o;
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z) + o; n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
}
void folkPose(inout vec3 p, inout vec3 n) {
  int part = int(aInfo.x + 0.5);
  int slot = int(aInfo.y + 0.5);
  int bit = int(aInfo.z + 0.5);
  vFolk = slot == 0 ? aTint : slot == 1 ? folkCol(iLook.x) : folkCol(iLook.y);
  if (slot == 0 && bit == 0) vFolk *= 0.93 + 0.14 * fract(iLook.w * 7.31);   // no two furs quite alike
  if (bit > 0 && !folkHas(bit)) { p = vec3(0.0, 0.3, 0.0); return; }
  float ride = iStep.y;
  float g = iPose.w * (1.0 - ride), st = sin(iStep.x);
  float t = uFolkT + iLook.w * 37.0;
  if (aInfo.w > 0.0 && mod(t, 3.1 + iLook.w * 2.0) < 0.12) p.y = mix(p.y, aInfo.w, 0.88);   // a blink
  if (part == 1 || part == 2) {
    float s = part == 1 ? 1.0 : -1.0;
    float a = 0.62 + 0.42 * s * sin(iStep.z);   // pedalling: the foot goes round with the crank (bike.js), and stays level
    folkX(p, n, vec3(-s * ${f(HX)}, 0.03, 0.0), a * 0.8 * ride * smoothstep(0.1, 0.04, p.y));
    folkX(p, n, vec3(-s * ${f(HX)}, ${f(HY)}, 0.0), mix(-s * st * 0.5 * g, -a, ride));
    p.y += max(0.0, s * st) * 0.032 * g + (s * cos(iStep.z) * 0.045 - ${f(HY)} * (1.0 - cos(a))) * ride;
    p.x -= s * 0.014 * ride;
  } else if (part == 3 || part == 4) {
    float s = part == 3 ? -1.0 : 1.0;
    vec3 o = vec3(s * ${f(SX)}, ${f(SY)}, 0.0);
    bool holds = part == 3 ? folkHas(8) : folkHas(9) || folkHas(10);
    bool cup = part == 4 && folkHas(13), bag = part == 3 && folkHas(14);
    float wave = part == 4 && !cup ? iPose.y : 0.0;
    float side = part == 4 && folkHas(10) ? 0.5 : holds || cup ? 0.16 : bag ? 0.3 : mix(0.3 + 0.05 * g, 2.5 + 0.28 * sin(t * 8.0), wave);
    float fwd = holds ? (part == 3 ? -1.05 : -0.65 - 0.5 * wave - 0.05 * sin(t * 3.0))
              : cup ? -1.12 - 0.12 * sin(t * 0.7)
              : bag ? -s * st * 0.14 * g
              : -s * st * 0.62 * g * (1.0 - wave) - (part == 4 ? iPose.z * (0.6 + 0.3 * sin(t * 2.6)) : 0.0);
    folkZ(p, n, o, s * mix(side, 0.02, ride));
    folkX(p, n, o, mix(fwd, -1.02 + s * iStep.w * 0.16, ride));
  } else if (part == 5) {
    vec3 o = vec3(0.0, ${f(JOINT.neck)}, 0.0);
    folkZ(p, n, o, -st * 0.05 * g + sin(t * 0.9) * 0.028 * (1.0 - g));
    folkX(p, n, o, -0.05 * g - 0.1 * ride + iPose.z * 0.07 * sin(t * 5.0));
    folkY(p, n, o, iPose.x);
  } else if (part == 6) {
    folkY(p, n, vec3(0.0, ${f(TY)}, ${f(TZ)}), sin(t * 1.6) * 0.12 + st * 0.2 * g);
  }
  folkZ(p, n, vec3(0.0), st * 0.065 * g);
  if (part != 1 && part != 2) folkX(p, n, vec3(0.0, 0.12, 0.0), 0.07 * g + 0.13 * ride);
  p.y += abs(st) * 0.02 * g + sin(t * 1.7) * 0.003 * (1.0 - g);
}
`;
const folkPatch = {
  key: 'folk',
  apply(shader) {
    shader.uniforms.uFolkT = TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 folkP = position;\nfolkPose(folkP, objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = folkP;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFolk;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vFolk;');
  },
};

let skin = null;
let shade = null;
function materials() {
  if (skin) return;
  skin = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.88 }), folkPatch, cloudShade);
  shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shade.onBeforeCompile = (shader) => {
    shader.uniforms.uFolkT = TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSE}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 folkN = vec3(0.0, 1.0, 0.0);\nfolkPose(transformed, folkN);');
  };
}

const pack = (hex) => parseInt(hex.slice(1), 16);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** every animal of one kind */
export class Herd {
  constructor(kind, max) {
    materials();
    const own = animalGeometry(kind);
    const geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'aTint', 'aInfo']) geo.setAttribute(k, own.attributes[k]);
    geo.setIndex(own.index);
    const buf = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iLook', (this.look = buf()));
    geo.setAttribute('iPose', (this.pose = buf()));
    geo.setAttribute('iStep', (this.step = buf()));
    this.mesh = new THREE.InstancedMesh(geo, skin, max);
    this.mesh.name = `Animals_${kind}`;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.customDepthMaterial = shade;
    this.mesh.count = 0;
  }

  dress(i, look, seed) {
    this.look.setXYZW(i, pack(look.top), pack(look.accent ?? look.top), (look.wear ?? []).reduce((m, w) => m | (1 << WEAR[w]), 0), seed);
    this.look.needsUpdate = true;
  }

  put(i, p) {
    this.pose.setXYZW(i, p.turn, p.wave, p.talk, p.gait);
    this.step.setXYZW(i, p.phase, p.ride ?? 0, p.pedal ?? 0, p.steer ?? 0);
  }

  send() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.pose.needsUpdate = true;
    this.step.needsUpdate = true;
  }
}

export class People {
  constructor(max = 24) {
    this.max = max;
    this.group = new THREE.Group();
    this.group.name = 'People';
    this.herds = {};
    this.list = [];
  }

  /** look: { kind (animals.js), top, accent (hex), wear: ['cap', …], size }. Move the animal by writing its fields */
  add(look) {
    const kind = KINDS.includes(look.kind) ? look.kind : KINDS[0];
    let herd = this.herds[kind];
    if (!herd) {
      herd = this.herds[kind] = new Herd(kind, this.max);
      this.group.add(herd.mesh);
    }
    const i = herd.mesh.count++;
    const p = { i, herd, look, kind, pos: new THREE.Vector3(), h: 0, size: (look.size ?? 1) * SPECIES[kind].size, scale: 1, speed: 0, gait: 0, phase: Math.random() * 6, turn: 0, turnTo: 0, wave: 0, waveTo: 0, talk: 0, talkTo: 0, seed: Math.random(), shown: true };
    p.tall = SPECIES[kind].tall * p.size; // the top of its head
    herd.dress(i, look, p.seed);
    this.list.push(p);
    return p;
  }

  update(dt) {
    TIME.value += dt;
    for (const p of this.list) {
      p.phase += dt * (p.speed > 0.05 ? 4.6 + p.speed * 3 : 0);
      p.gait += ((p.speed > 0.05 ? 0.8 : 0) - p.gait) * Math.min(1, dt * 7);
      p.turn += (p.turnTo - p.turn) * Math.min(1, dt * 5);
      p.wave += (p.waveTo - p.wave) * Math.min(1, dt * 6);
      p.talk += (p.talkTo - p.talk) * Math.min(1, dt * 5);
      p.herd.put(p.i, p);
      const k = p.shown ? p.size * p.scale : 0;
      _m.compose(_p.copy(p.pos), _q.setFromAxisAngle(UP, p.h), _s.setScalar(Math.max(k, 1e-5)));
      p.herd.mesh.setMatrixAt(p.i, _m);
    }
    for (const h of Object.values(this.herds)) h.send();
  }
}
