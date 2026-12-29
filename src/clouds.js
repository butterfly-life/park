import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WIND } from './wind.js';

// Clouds (there are none in the Blender file): soft puffy clouds drifting across the sky with the wind,
// and their shadows sliding over the park. (Until layout v5, 2026-12-20, a sea of flatter clouds also lay
// below the floating island; the island stands in the sea now.)
//
// The shadows are not cast by the cloud meshes (the sun's shadow box only covers the area round the
// character); they are a noise field of about the same size, drifting at the same speed, that dims the
// sunlight (not the sky light) on everything that has the cloudShade patch: the island, grass, trees,
// water and the character.

const AREA = 640; // clouds drift in a square this wide round the island and wrap round at its edges (v5: 1.5x map)
const CENTRE = new THREE.Vector2(-4, 1); // the island's middle (Three.js x, z)
const SPEED = 1.2; // units per second downwind, clouds and their shadows alike
const SKY = { count: 96, height: [30, 58], size: [5, 10] };
const HAZE = [160, 450]; // distance at which clouds start / finish melting into the horizon colour

// ---------------------------------------------------------------- shadows on the park
export const CLOUD = {
  off: { value: new THREE.Vector2() }, // how far the field has drifted
  shade: { value: 0.6 }, // how much sunlight a cloud shadow takes away (0 none .. 1 all)
};

const SHADOW_GLSL = /* glsl */ `
uniform vec2 uCloudOff;
uniform float uCloudShade;
varying vec2 vCloudXZ;
float cloudHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float cloudNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x),
             mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// 0 in sunshine .. 1 under a cloud; blobs some 30-40 units across with soft edges, a fifth of the ground
float cloudShadow(vec2 xz) {
  vec2 q = xz + uCloudOff;
  float n = cloudNoise(q * 0.022) * 0.7 + cloudNoise(q * 0.07 + 17.0) * 0.3;
  return smoothstep(0.58, 0.74, n);
}
`;

/** shader patch (for patchMaterial, or call apply() from a material's own onBeforeCompile) */
export const cloudShade = {
  key: 'cloud',
  apply(shader) {
    shader.uniforms.uCloudOff = CLOUD.off;
    shader.uniforms.uCloudShade = CLOUD.shade;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCloudXZ;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 cloudW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cloudW = instanceMatrix * cloudW;
        #endif
        vCloudXZ = (modelMatrix * cloudW).xz;
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SHADOW_GLSL}`).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        float cloudDim = 1.0 - cloudShadow(vCloudXZ) * uCloudShade;
        reflectedLight.directDiffuse *= cloudDim;
        reflectedLight.directSpecular *= cloudDim;
      }`,
    );
  },
};

// ---------------------------------------------------------------- the clouds themselves
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// a cloud: a row of balls, biggest in the middle, with a flattened base; about 4 x 1.6 x 2.4 units
function puff(seed) {
  const r = rng(seed);
  const n = 5 + Math.floor(r() * 4);
  const balls = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : k / (n - 1) - 0.5; // -0.5 .. 0.5 along the cloud
    const rad = (1.05 - Math.abs(t) * 1.1) * (0.75 + r() * 0.45);
    const g = new THREE.IcosahedronGeometry(rad, 2);
    g.translate(t * 3.4 + (r() - 0.5) * 0.4, rad * 0.35 + (r() - 0.5) * 0.2, (r() - 0.5) * 0.9);
    balls.push(g);
  }
  for (let k = 0; k < 3; k++) {
    // a few small ones on the shoulders, so the outline is lumpy
    const g = new THREE.IcosahedronGeometry(0.45 + r() * 0.25, 2);
    g.translate((r() - 0.5) * 2.6, 0.7 + r() * 0.5, (r() - 0.5) * 0.8);
    balls.push(g);
  }
  const geo = mergeGeometries(balls);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.1) p.setY(i, -0.1 + (y + 0.1) * 0.25); // flat underside
  }
  return geo;
}

function cloudMaterial(sunDir, horizon) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir },
      uTop: { value: new THREE.Color('#ffffff') },
      uBottom: { value: new THREE.Color('#cddcec') }, // soft blue-grey underside
      uHorizon: { value: horizon },
      uHaze: { value: new THREE.Vector2(...HAZE) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying float vY;
      varying float vDist;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        vec4 wp = m * vec4(position, 1.0);
        vN = normalize(mat3(m) * normal);
        vY = position.y;
        vDist = distance(wp.xyz, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uHorizon;
      uniform vec2 uHaze;
      varying vec3 vN;
      varying float vY;
      varying float vDist;
      void main() {
        vec3 n = normalize(vN);
        float sun = max(dot(n, uSunDir), 0.0);
        // two soft tones, like a painted cartoon cloud: white where the sun and sky reach, blue-grey below
        float light = clamp(0.5 * smoothstep(-0.2, 1.0, vY) + 0.65 * sun + 0.15 * n.y, 0.0, 1.0);
        vec3 c = mix(uBottom, uTop, smoothstep(0.3, 0.7, light));
        c = mix(c, uHorizon, smoothstep(uHaze.x, uHaze.y, vDist));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    fog: false,
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Clouds {
  /** sunDir: towards the sun (Three.js); horizon: the sky's horizon colour */
  constructor(sunDir, horizon) {
    this.group = new THREE.Group();
    this.group.name = 'Clouds';
    this.time = 0;
    const material = cloudMaterial(sunDir, horizon);
    this.uniforms = material.uniforms; // their colours change with the time of day (daynight.js)
    const shapes = [11, 23, 37, 41, 59, 67].map(puff);
    const r = rng(7);
    this.clouds = []; // { mesh, slot, base: Vector3, yaw, scale: Vector3 }
    const layers = [SKY];
    const perShape = shapes.map(() => []);
    layers.forEach((L) => {
      for (let k = 0; k < L.count; k++) {
        const size = L.size[0] + r() * (L.size[1] - L.size[0]);
        const flat = L.flat ?? 1;
        perShape[k % shapes.length].push({
          base: new THREE.Vector3(CENTRE.x + (r() - 0.5) * AREA, L.height[0] + r() * (L.height[1] - L.height[0]), CENTRE.y + (r() - 0.5) * AREA),
          yaw: r() * Math.PI * 2,
          scale: new THREE.Vector3(size, size * flat * (0.8 + r() * 0.4), size),
        });
      }
    });
    shapes.forEach((geo, s) => {
      const list = perShape[s];
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      list.forEach((c, slot) => this.clouds.push({ ...c, mesh, slot }));
      this.group.add(mesh);
    });
    this.update(0);
  }

  update(dt) {
    this.time += dt;
    const d = WIND.dir.value;
    const run = this.time * SPEED;
    // shadows drift with the clouds: the field is read at (x, z) + offset
    CLOUD.off.value.set(-d.x * run, -d.y * run);
    const half = AREA / 2;
    for (const c of this.clouds) {
      let x = c.base.x + d.x * run - CENTRE.x;
      let z = c.base.z + d.y * run - CENTRE.y;
      x = THREE.MathUtils.euclideanModulo(x + half, AREA) - half;
      z = THREE.MathUtils.euclideanModulo(z + half, AREA) - half;
      // shrink away near the edge of the square, so the wrap round is never seen
      const edge = half - Math.max(Math.abs(x), Math.abs(z));
      const k = THREE.MathUtils.smoothstep(edge, 0, 35);
      _q.setFromAxisAngle(UP, c.yaw);
      _m.compose(_p.set(x + CENTRE.x, c.base.y, z + CENTRE.y), _q, _s.copy(c.scale).multiplyScalar(k));
      c.mesh.setMatrixAt(c.slot, _m);
    }
    for (const m of this.group.children) m.instanceMatrix.needsUpdate = true;
  }
}
