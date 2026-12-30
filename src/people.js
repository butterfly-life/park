import * as THREE from 'three';
import { patchMaterial } from './look.js';
import { cloudShade } from './clouds.js';
import { fresh } from './daynight.js';
import { traitFields, actStep } from './traits.js';
import { animalGeometry, KINDS, SPECIES, WEAR, JOINT } from './animals.js';

// Everybody on the island (2026-12-28: the animals of Taiwan, animals.js): the guides of the zones (guides.js), those who
// stroll about (walkers.js) and the visitor (character.js). Each kind is one geometry with all its clothes on, drawn in a
// single call for all animals of that kind: colours, clothes and movements are attributes of the instance, and the vertex
// shader walks, waves, nods, blinks and pedals, and flies, swims and sits (traits.js).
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
attribute vec4 iPose;  // head turn, wave 0..1, talking 0..1, how much it walks 0..1, up to 1.6 when it runs
attribute vec4 iStep;  // phase of the step, on a bicycle 0..1, phase of the pedals, handlebars -1..1
attribute vec4 iTrait; // wings spread 0..1, swimming 0..1, phase of the wing beat or of the fins, sitting 0..1
attribute vec4 iAct;   // stretched + / squashed -, arms -1 back .. 1 up, arms to the front 0..1, upper body bent forward
attribute vec4 iFeel;  // loose ends: blown up + / down -, both legs + forward / - back, knees drawn up 0..1, leaning over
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
void folkBody(inout vec3 p, inout vec3 n) {
  int part = int(aInfo.x + 0.5);
  int slot = int(aInfo.y + 0.5);
  int bit = int(aInfo.z + 0.5);
  vFolk = slot == 0 ? aTint : slot == 1 ? folkCol(iLook.x) : folkCol(iLook.y);
  if (slot == 0 && bit == 0) vFolk *= 0.93 + 0.14 * fract(iLook.w * 7.31);   // no two furs quite alike
  if (bit > 0 && !folkHas(bit)) { p = vec3(0.0, 0.3, 0.0); return; }
  float ride = iStep.y;
  float fly = iTrait.x, swim = iTrait.y, sit = iTrait.w;
  float g = min(iPose.w, 1.0) * (1.0 - ride);              // how much it walks
  float run = clamp((iPose.w - 1.0) / 0.6, 0.0, 1.0) * (1.0 - ride);
  float t = uFolkT + iLook.w * 37.0;
  float st = sin(iStep.x), ct = cos(iStep.x);
  // The walk (2026-12-28), after two drawn walk cycles: the body gives when a foot lands and springs up as the legs pass;
  // running turns that round, it flies while the legs are apart. Arms, head and tail follow a little late.
  float beat = cos(2.0 * iStep.x - 0.45);                   // +1 as the legs pass, -1 just after a foot lands
  float up = mix(beat, -cos(2.0 * iStep.x - 0.2), run);
  float by = g * mix(0.021 * up - 0.004, 0.034 * up + 0.012, run) + sin(t * 1.9) * 0.0035 * (1.0 - g) * (1.0 - ride);
  float sq = 1.0 + g * mix(0.062, 0.085, run) * up + 0.012 * sin(t * 1.9) * (1.0 - g) * (1.0 - ride);   // stretched and squashed
  float sway = g * mix(0.017, 0.008, run) * ct;             // over the foot that carries it
  float twist = g * mix(0.2, 0.26, run) * st;               // the shoulders turn against the hips
  if (aInfo.w > 0.0 && mod(t, 3.1 + iLook.w * 2.0) < 0.12) p.y = mix(p.y, aInfo.w, 0.88);   // a blink
  if (part == 1 || part == 2) {
    float s = part == 1 ? 1.0 : -1.0;
    vec3 hip = vec3(-s * ${f(HX)}, ${f(HY)}, 0.0);
    if (g > 0.001) {
      float u = s * st, c = s * ct;                         // u: how far forward this foot is; c > 0: it swings forward, c < 0: it carries
      float d = clamp((${f(HY)} - p.y) / 0.13, 0.0, 1.0);    // from the hip 0 to the sole 1
      float swing = smoothstep(-0.15, 0.6, c);
      float A = mix(0.74, 1.02, run);
      float a = -u * A;
      // toes up before the heel lands, heel up before the foot leaves
      float toe = mix(-0.42 * smoothstep(0.35, 1.0, u), 0.62 * smoothstep(0.3, 1.0, -u), step(u, 0.0)) + 0.35 * swing;
      folkX(p, n, vec3(hip.x, 0.045, 0.0), g * toe * smoothstep(0.085, 0.045, p.y));
      float len = mix(clamp((${f(HY)} + by) / (${f(HY)} * cos(a)), 0.8, 1.22), 0.92, max(swing, run * (1.0 - smoothstep(0.2, 0.75, -c))));
      p.y = hip.y + (p.y - hip.y) * mix(1.0, len, g * d);
      float knee = g * swing * mix(0.95, 1.5, run) * (0.6 + 0.4 * cos(iStep.x + (s < 0.0 ? 3.1416 : 0.0) + 0.7));
      folkX(p, n, hip, g * a - knee * 0.35 + knee * 1.35 * smoothstep(0.15, 1.0, d));
      p.y += g * swing * mix(0.012, 0.02, run) + by * (1.0 - d * 0.25);
      p.x += sway * (1.0 - d) + s * 0.012 * g * d;          // the feet come in under the body
      p.z += 0.012 * u * g;
      p.y = mix(p.y, max(p.y, 0.002), min(1.0, g * 4.0));    // the sole gives, it does not sink into the road
    }
    float a = 0.62 + 0.42 * s * sin(iStep.z);   // pedalling: the foot goes round with the crank (bike.js), and stays level
    folkX(p, n, vec3(hip.x, 0.03, 0.0), a * 0.8 * ride * smoothstep(0.1, 0.04, p.y));
    folkX(p, n, hip, -a * ride);
    folkZ(p, n, hip, s * 0.3 * sit);
    folkX(p, n, hip, -1.42 * sit + fly * 0.5);              // feet out in front on the ground; drawn up under the tail
    float low = clamp((${f(HY)} - p.y) / 0.13, 0.0, 1.0);
    p.y += 0.055 * iFeel.z * low;                           // drawn up, knees out, heels under the body
    folkZ(p, n, hip, s * (0.34 * iFeel.z + 0.9 * max(0.0, -iAct.x)));
    folkX(p, n, hip, -0.7 * iFeel.y - 0.75 * iFeel.z - 0.12 * iFeel.x * low);
    p.y += 0.05 * fly;
    if (swim > 0.001) {                                      // legs together, the tail end of the fish
      p.x = mix(p.x, p.x * 0.45, swim);
      p.x += swim * 0.085 * sin(iTrait.z - 1.9) * (1.0 + 1.5 * clamp((0.15 - p.y) / 0.15, 0.0, 1.0));
    }
    p.y += (s * cos(iStep.z) * 0.045 - ${f(HY)} * (1.0 - cos(a))) * ride;
    p.x -= s * 0.014 * ride;
    return;
  }
  if (part == 3 || part == 4) {
    float s = part == 3 ? -1.0 : 1.0;
    vec3 o = vec3(s * ${f(SX)}, ${f(SY)}, 0.0);
    bool holds = part == 3 ? folkHas(8) : folkHas(9) || folkHas(10);
    bool cup = part == 4 && folkHas(13), bag = part == 3 && folkHas(14);
    float wave = part == 4 && !cup ? iPose.y : 0.0;
    bool loose = !(holds || cup || bag);
    float d = loose ? clamp((${f(SY)} - p.y) / 0.19, 0.0, 1.0) : 1.0;   // from the shoulder 0 to the hand 1
    float late = -s * sin(iStep.x - 0.5 - 0.75 * d);        // the hand comes after the shoulder, like a rope
    float side = part == 4 && folkHas(10) ? 0.5 : holds || cup ? 0.16 : bag ? 0.3
               : mix(0.3 + g * (0.16 + 0.1 * abs(late)) + 0.02 * sin(t * 1.9), 2.5 + (0.3 + 0.35 * d) * sin(t * 8.0 - 0.9 * d), wave);
    float bend = -g * d * (mix(0.3, 1.15, run) + mix(0.3, 0.25, run) * max(0.0, -late));   // the elbow
    float fwd = holds ? (part == 3 ? -1.05 : -0.65 - 0.5 * wave - 0.05 * sin(t * 3.0)) + g * 0.1 * sin(2.0 * iStep.x - 1.4)
              : cup ? -1.12 - 0.12 * sin(t * 0.7) + g * 0.08 * sin(2.0 * iStep.x - 1.4)
              : bag ? late * 0.3 * g
              : (late * mix(0.92, 1.1, run) * g + bend) * (1.0 - wave) - (part == 4 ? iPose.z * (0.6 + 0.3 * sin(t * 2.6)) : 0.0);
    float along = clamp((${f(SY)} - p.y) / 0.19, 0.0, 1.0);
    side = mix(side, 1.5 + 0.72 * sin(iTrait.z - 0.9 * along), fly);          // wings: out to the side, the tips a little late
    side = mix(side, 0.42 + 0.3 * sin(iTrait.z * 0.5 + s), swim * (1.0 - wave));  // fins
    fwd = mix(mix(fwd, -0.12, fly), 0.35 + 0.3 * cos(iTrait.z * 0.5), swim * (1.0 - wave));
    fwd = mix(fwd, -0.55, sit);
    if (fly > 0.001 && bit == 0) p = mix(p, vec3(p.x, ${f(SY)} + (p.y - ${f(SY)}) * 2.0, p.z * (1.4 + 1.1 * along) - 0.03 * along), fly);   // spread, a wing is longer than an arm at rest
    float free_ = (loose ? 1.0 : 0.3) * (1.0 - fly) * (1.0 - swim) * (1.0 - wave);
    float up_ = clamp(iAct.y, 0.0, 1.3) * free_;                               // thrown up in the air, and bending like a rope
    side = mix(side, 2.3, up_) + iFeel.x * (0.35 + 0.75 * along) * free_;
    fwd = mix(fwd, -0.1, up_) + 0.95 * max(0.0, -iAct.y) * free_ * (0.7 + 0.5 * along);
    fwd = mix(fwd, -1.55 - 0.25 * along, iAct.z * free_);
    side = mix(side, 0.2, iAct.z * free_);
    folkZ(p, n, o, s * mix(side, 0.02, ride));
    folkX(p, n, o, mix(fwd, -1.02 + s * iStep.w * 0.16, ride));
  } else if (part == 5) {
    vec3 o = vec3(0.0, ${f(JOINT.neck)}, 0.0);
    float q = mix(cos(2.0 * iStep.x - 1.25), -cos(2.0 * iStep.x - 1.0), run);          // the head, half a beat late
    float top = smoothstep(0.6, 0.86, p.y);                 // hats and ears later still
    float q2 = mix(cos(2.0 * iStep.x - 2.1), -cos(2.0 * iStep.x - 1.8), run);
    p.y += g * (0.012 * q + 0.014 * top * q2);
    p.z += g * (0.012 * sin(2.0 * iStep.x - 1.1) - 0.018 * top * q2);
    folkZ(p, n, o, g * 0.075 * cos(iStep.x - 0.5) + sin(t * 0.9) * 0.035 * (1.0 - g));
    folkX(p, n, o, g * (0.075 * sin(2.0 * iStep.x - 1.5) - mix(0.07, 0.16, run)) - 0.1 * ride + iPose.z * 0.07 * sin(t * 5.0));
    folkX(p, n, o, -0.82 * fly - 0.5 * swim);               // lying flat it still looks ahead
    folkX(p, n, o, -0.72 * iAct.w - 0.1 * iFeel.x);         // and bent forward too
    folkZ(p, n, o, -0.55 * iFeel.w);
    p.y += iFeel.x * (0.018 + (bit > 0 ? 0.075 : 0.045) * top);   // hat and ears stay behind for a moment
    folkY(p, n, o, iPose.x + twist * 0.75);                 // it goes on looking ahead while the shoulders turn
    p.x += swim * 0.02 * sin(iTrait.z + 1.2);
  } else if (part == 6) {
    float d = clamp((${f(TZ)} - p.z) / 0.2, 0.0, 1.0);
    folkY(p, n, vec3(0.0, ${f(TY)}, ${f(TZ)}), sin(t * 1.6 - d) * 0.14 * (1.0 + d) * (1.0 - g) + g * (0.2 + 0.35 * d) * sin(iStep.x - 0.7 - 1.1 * d));
    folkX(p, n, vec3(0.0, ${f(TY)}, ${f(TZ)}), g * (0.08 + 0.2 * d) * sin(2.0 * iStep.x - 1.2 - 1.0 * d));
    folkX(p, n, vec3(0.0, ${f(TY)}, ${f(TZ)}), -0.95 * fly);  // straight out behind
    folkX(p, n, vec3(0.0, ${f(TY)}, ${f(TZ)}), -(0.35 + 0.7 * d) * iFeel.x - 0.5 * iAct.w);
    p.x += swim * 0.1 * sin(iTrait.z - 2.2 - d);
  } else if (swim > 0.001) p.x += swim * 0.035 * sin(iTrait.z - 0.2 - 3.0 * (0.45 - p.y));
  // the whole upper body
  p.y = ${f(HY)} + (p.y - ${f(HY)}) * sq;
  p.xz *= 1.0 - (sq - 1.0) * 0.75;
  folkY(p, n, vec3(0.0), -twist);
  folkX(p, n, vec3(0.0, 0.12, 0.0), g * mix(0.075, 0.24, run) + 0.13 * ride);
  folkZ(p, n, vec3(0.0, 0.1, 0.0), -0.085 * ct * g * (1.0 - 0.5 * run) + 0.018 * sin(t * 0.8) * (1.0 - g) * (1.0 - ride));
  p.x += sway;
  p.y += by;
  folkX(p, n, vec3(0.0, 0.13, 0.0), iAct.w);
  folkZ(p, n, vec3(0.0, 0.1, 0.0), iFeel.w);
}
void folkPose(inout vec3 p, inout vec3 n) {
  folkBody(p, n);
  float q = iAct.x;                                         // soft as a ball: shorter it gets wider, most round the middle
  p.y *= 1.0 + q;
  p.xz *= 1.0 - q * (0.35 + 0.55 * smoothstep(0.02, 0.28, p.y) * (1.0 - 0.45 * smoothstep(0.45, 0.85, p.y)));
  n = normalize(vec3(n.x * (1.0 + q), n.y * (1.0 - q * 0.8), n.z * (1.0 + q)));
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
  fresh(skin); // the animals keep their colours in a dry place
  skin.defines = { ...skin.defines, DN_FRESH: '' }; // they do not turn pale where a zone is still dry (daynight.js)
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
const _o = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const MIDDLE = 0.42; // the height it tips about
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
    geo.setAttribute('iTrait', (this.trait = buf()));
    geo.setAttribute('iAct', (this.act = buf()));
    geo.setAttribute('iFeel', (this.feel = buf()));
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
    this.trait.setXYZW(i, p.fly ?? 0, p.swim ?? 0, p.flap ?? 0, p.sit ?? 0);
    this.act.setXYZW(i, p.sq ?? 0, p.arms ?? 0, p.reach ?? 0, p.lean ?? 0);
    this.feel.setXYZW(i, p.lag ?? 0, p.legs ?? 0, p.tuck ?? 0, p.sway ?? 0);
  }

  send() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.pose.needsUpdate = true;
    this.step.needsUpdate = true;
    this.trait.needsUpdate = true;
    this.act.needsUpdate = true;
    this.feel.needsUpdate = true;
  }

  /** where animal i stands: at pos, turned to h, size k; off the ground, tipped forward, leaning (traits.js) about its middle */
  stand(i, p, pos, k) {
    const tip = p.pitch || p.roll;
    _q.setFromEuler(_e.set(p.pitch ?? 0, p.h ?? 0, p.roll ?? 0));
    _p.copy(pos);
    _p.y += (p.lift ?? 0) * k;
    if (tip) _p.add(_o.set(0, MIDDLE * k, 0)).sub(_o.applyQuaternion(_q));
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(k)));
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
    const p = { i, herd, look, kind, pos: new THREE.Vector3(), h: 0, size: (look.size ?? 1) * SPECIES[kind].size, scale: 1, speed: 0, gait: 0, phase: Math.random() * 6, turn: 0, turnTo: 0, wave: 0, waveTo: 0, talk: 0, talkTo: 0, seed: Math.random(), shown: true, ...traitFields() };
    p.tall = SPECIES[kind].tall * p.size; // the top of its head
    herd.dress(i, look, p.seed);
    this.list.push(p);
    return p;
  }

  update(dt) {
    TIME.value += dt;
    for (const p of this.list) {
      actStep(p, dt);
      const off = p.fly || p.swim || p.sit || p.leap; // no walking then
      if (off) p.speed = 0;
      p.phase += dt * (p.speed > 0.05 ? 3 + p.speed * 4.6 : p.gait > 0.05 ? 4 : 0); // one round of the legs in about 0.85 s
      p.gait += ((p.speed > 0.05 ? 0.95 : 0) - p.gait) * Math.min(1, dt * 7);
      p.turn += (p.turnTo - p.turn) * Math.min(1, dt * 5);
      p.wave += (p.waveTo - p.wave) * Math.min(1, dt * 6);
      p.talk += (p.talkTo - p.talk) * Math.min(1, dt * 5);
      p.herd.put(p.i, p);
      const k = p.shown ? p.size * p.scale : 0;
      p.herd.stand(p.i, p, p.pos, Math.max(k, 1e-5));
    }
    for (const h of Object.values(this.herds)) h.send();
  }
}
