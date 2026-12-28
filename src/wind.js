import * as THREE from 'three';

// One wind for the whole park: grass, trees, petals and the clouds read it, so everything moves together.
// main.js advances WIND.time every frame.
export const WIND = {
  time: { value: 0 },
  // the direction the wind blows toward, in Three.js (x east, z south): from the south-west, off the
  // Taiwan Strait, toward the north-east — the same side the sun comes from
  dir: { value: new THREE.Vector2(0.8, -0.6).normalize() },
  // how far grass leans in an ordinary breeze (radians); gusts roll across the meadow on top of this
  strength: { value: 0.32 },
};

/** the uniforms WIND_GLSL needs, to add to a shader (shared objects: one update moves everything) */
export const windUniforms = () => ({ uTime: WIND.time, uWindDir: WIND.dir, uWindStrength: WIND.strength });

// the same gust field on the CPU (for petals): 0 calm .. 1 full gust at Three.js (x, z), now
const fract = (v) => v - Math.floor(v);
function hash12(x, y) {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
function vnoise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash12(i, j) + (hash12(i + 1, j) - hash12(i, j)) * u;
  const b = hash12(i, j + 1) + (hash12(i + 1, j + 1) - hash12(i, j + 1)) * u;
  return a + (b - a) * v;
}
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
export function windGustAt(x, z) {
  const t = WIND.time.value * 0.8;
  const d = WIND.dir.value;
  return smooth(0.3, 0.85, vnoise(x * 0.11 - d.x * t, z * 0.11 - d.y * t));
}

// Shader code shared by everything the wind moves. windGust() is the same field everywhere, so a gust
// that runs through the grass also bends the trees standing in it.
export const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;

float hash12(vec2 p) {                 // stable random number per cell (Dave Hoskins)
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {                 // smooth value noise, 0..1
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
// gusts: patches of stronger wind (about 9 units across) drifting downwind; 0 calm .. 1 full gust
float windGust(vec2 xz) {
  return smoothstep(0.3, 0.85, vnoise(xz * 0.11 - uWindDir * uTime * 0.8));
}
`;
