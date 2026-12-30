import * as THREE from 'three';
import { WIND } from './wind.js';
import { MOON } from './daynight.js';

// The sky: a pale wash that thins out to bare paper at the horizon, a second colour a hand above it (the pink of the
// evening), stars and the moon at night, and the sun itself (2026-12-29): it comes up in the east, crosses the south and
// sinks into the sea in the west, larger and redder the lower it stands. In the morning and the evening long brushed
// clouds near the horizon burn from below. daynight.js moves all of it (SKY).

export const SKY = {
  top: { value: new THREE.Color('#9fcbe8') },
  band: { value: new THREE.Color('#cfe1e4') },
  horizon: { value: new THREE.Color('#f6f0e1') }, // the fog has this colour too, so far hills melt into the sky
  below: { value: new THREE.Color('#f6f0e1') }, // under the horizon, past the sea's edge
  glow: { value: new THREE.Color('#fff3cf') },
  lit: { value: 0 }, // how much the low clouds burn
  night: { value: 0 }, // 1: stars and moon
  dim: { value: 0 }, // 1: fireworks in the sky, the stars pale
  sun: { value: new THREE.Vector3(0, 1, 0) },
  moon: { value: MOON },
  uT: WIND.time,
};

const FRAGMENT = /* glsl */ `
uniform vec3 top; uniform vec3 band; uniform vec3 horizon; uniform vec3 below; uniform vec3 glow; uniform vec3 sun; uniform vec3 moon;
uniform float lit; uniform float night; uniform float dim; uniform float uT;
varying vec3 vDir;
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// one star in some of the cells of a grid laid over the sky; big enough for the brush filter to leave them
float stars(vec3 d, float n, float share, float size) {
  vec3 a = abs(d);
  vec3 q = a.x > a.y && a.x > a.z ? vec3(d.yz / a.x, sign(d.x)) : a.y > a.z ? vec3(d.xz / a.y, 2.0 * sign(d.y)) : vec3(d.xy / a.z, 3.0 * sign(d.z));
  vec2 g = q.xy * n, i = floor(g);
  float r = h31(vec3(i, q.z * 7.0 + n));
  if (r > share) return 0.0;
  vec2 o = vec2(h31(vec3(i, 3.0 + n)), h31(vec3(i, 9.0 + n))) * 0.6 + 0.2;
  float s = size * (0.6 + 0.8 * h31(vec3(i, 17.0)));
  return smoothstep(s, s * 0.35, length(g - i - o)) * (0.7 + 0.3 * sin(uT * (1.0 + 2.0 * r / share) + r * 900.0));
}
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  // the wash wavers a little, like colour laid on wet paper
  float wet = (n3(dir * vec3(3.0, 9.0, 3.0) + 4.0) - 0.5) * 0.07 * smoothstep(0.0, 0.1, h);
  float u = h + wet;
  vec3 c = h > 0.0 ? mix(mix(horizon, band, smoothstep(0.0, 0.2, u)), top, smoothstep(0.1, 0.62, u)) : mix(horizon, below, smoothstep(0.0, -0.3, h));

  // round the sun: a warm bow over the horizon when it stands low, a small halo when it stands high
  float low = smoothstep(0.55, 0.0, sun.y);
  float r = acos(clamp(dot(dir, sun), -1.0, 1.0));
  float along = 1.0 - acos(clamp(dot(normalize(dir.xz + 1e-5), normalize(sun.xz + 1e-5)), -1.0, 1.0)) / 3.1416; // 1 below the sun, 0 behind one's back
  float day = 1.0 - night;
  float up = smoothstep(-0.32, -0.02, sun.y);
  c = mix(c, glow, exp(-r * mix(5.5, 2.4, low)) * mix(0.35, 0.85, low) * day * up);
  c = mix(c, glow, low * pow(along, 4.0) * exp(-max(h, 0.0) * 9.0) * 0.5 * day * up);

  // long clouds, brushed on flat: lilac above, burning below where the sun can still reach them
  if (lit > 0.01 && h > 0.0 && h < 0.5) {
    vec3 q = vec3(dir.xz / max(length(dir.xz), 1e-3) * 2.3, h * 13.0);
    q.x += uT * 0.006;
    float n = n3(q + 11.0) * 0.6 + n3(q * vec3(2.6, 2.6, 2.1) + 3.0) * 0.4;
    float under = n3(q + vec3(11.0, 11.0, 10.55)) * 0.6 + n3(q * vec3(2.6, 2.6, 2.1) + vec3(3.0, 3.0, 2.3)) * 0.4;
    float body = smoothstep(0.52, 0.66, n) * smoothstep(0.02, 0.07, h) * smoothstep(0.5, 0.22, h);
    float fire = smoothstep(0.02, 0.2, n - under + 0.06) * (0.35 + 0.65 * along);
    vec3 cloud = mix(mix(band, top, 0.45), mix(glow, vec3(1.0, 0.86, 0.62), 0.3), fire);
    c = mix(c, cloud, body * 0.72 * lit);
  }

  // the sun: small and white at noon, a great soft disc at the horizon
  if (sun.y > -0.14 && h > -0.03) {
    float size = mix(0.05, 0.088, low);
    float wob = (n3(dir * 26.0) - 0.5) * 0.006;
    float disc = smoothstep(size + 0.004, size - 0.004, r + wob);
    float face = clamp((dir.y - sun.y) / size * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(1.0, 0.97, 0.86) * 1.06, mix(vec3(1.0, 0.3, 0.13), vec3(1.0, 0.72, 0.3), face), low * low);
    c = mix(c, col, disc * day * smoothstep(-0.02, -0.004, h));
    c += glow * smoothstep(size * 1.9, size, r) * 0.16 * day * (1.0 - disc);
  }

  if (night > 0.01 && h > -0.02) {
    float high = smoothstep(0.02, 0.22, h) * night * night;
    c += vec3(1.0, 0.95, 0.82) * (stars(dir, 19.0, 0.3, 0.085) * 1.9 + stars(dir, 40.0, 0.2, 0.12) * 0.9) * high * (1.0 - 0.75 * dim);
    float m = acos(clamp(dot(dir, moon), -1.0, 1.0));
    float disc = smoothstep(0.062, 0.057, m);
    vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0)));
    vec2 at = vec2(dot(dir - moon, side), dot(dir - moon, cross(side, moon))) / 0.06;
    float mare = smoothstep(0.42, 0.2, length(at - vec2(-0.3, 0.25))) * 0.5 + smoothstep(0.34, 0.16, length(at - vec2(0.25, -0.2))) * 0.4 + smoothstep(0.24, 0.1, length(at - vec2(0.32, 0.42))) * 0.4;
    c = mix(c, vec3(1.0, 0.94, 0.76) * (1.25 - 0.28 * mare), disc * night);
    c += vec3(0.62, 0.66, 0.8) * exp(-m * 9.0) * 0.4 * night;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: SKY,
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}
