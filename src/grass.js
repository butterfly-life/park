import * as THREE from 'three';
import { dryAgain } from './daynight.js';
import { grade } from './look.js';
import { WIND_GLSL, windUniforms } from './wind.js';
import { cloudShade } from './clouds.js';

// Grass that sways in the wind and bends away from the character's feet (Kode Clubs / Coastal World style).
//
// Where it grows and its colour come from public/data/grass.bin (export_web.py: the lawn's colour on the
// walk map's grid, baked AO included, so blade roots melt into the ground). Only the blades near the camera
// are drawn: one patch of SIZE x SIZE units kept just ahead of the camera, one blade per SPACING cell.
// Each blade is placed by its world cell, so blades stay put while the patch moves. Everything happens on
// the graphics card (one draw call), the CPU only moves the patch and remembers footprints.

const SPACING = 0.12; // one blade per 0.12 x 0.12 units (about 70 per square unit)
const SIZE = 28; // the patch is 28 x 28 units ...
const AHEAD = 12; // ... centred this far in front of the camera
const FADE = [15, 21]; // blades shrink to nothing between these distances from the camera
const HEIGHT = [0.1, 0.24]; // blade height range (units; 1 unit = 2 m, so 20-48 cm): taller in patches
const WIDTH = 0.05; // blade width at the root
const TRAIL = 24; // footprints remembered
const STEP = 0.28; // a new footprint every 0.28 units walked
const PRESSED = 0.8; // seconds a footprint keeps the grass flat ...
const RECOVER = 5; // ... after which the grass springs back up, fully by this age
const PUSH_R = 0.5; // grass this close to a footprint bends away from it

const PER_ROW = Math.ceil(SIZE / SPACING);

// one blade: 3 rows of 2 vertices and a tip; x = across (-0.5..0.5, already tapered), y = 0 root .. 1 tip
function bladeGeometry() {
  const rows = [
    [0, 1],
    [0.4, 0.82],
    [0.75, 0.5],
  ];
  const pos = [];
  for (const [t, w] of rows) pos.push(-0.5 * w, t, 0, 0.5 * w, t, 0);
  pos.push(0, 1, 0);
  const idx = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6];
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // straight up, like the ground (without a normal attribute three would switch to flat shading)
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  geo.instanceCount = PER_ROW * PER_ROW;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // placed in the shader
  return geo;
}

const VERTEX_HEAD = /* glsl */ `
uniform sampler2D uLawn;    // RGBA8 (sRGB): lawn colour + where grass grows
uniform sampler2D uHeight;  // R32F: floor height per walk-map cell
uniform vec4 uGrid;         // x0, y0 (Blender), cell size, unused
uniform vec2 uGridSize;     // nx, ny
uniform vec2 uPatch;        // world cell index of the patch's first blade
uniform float uSpacing;
uniform int uPerRow;
uniform vec3 uCam;
uniform vec2 uFade;
uniform vec2 uTall;
uniform float uWidth;
uniform vec4 uTrail[${TRAIL}];  // footprints: x, z, strength (0..1)
varying vec3 vGrassColor;
${WIND_GLSL}
float lawnAt(ivec2 p) {
  return texelFetch(uLawn, clamp(p, ivec2(0), ivec2(uGridSize) - 1), 0).a;
}
float floorAt(ivec2 p, float base) {   // like walkmap.js: never blend across a cliff
  p = clamp(p, ivec2(0), ivec2(uGridSize) - 1);
  float v = texelFetch(uHeight, p, 0).r;
  return abs(v - base) < 0.45 ? v : base;
}
`;

const VERTEX_BODY = /* glsl */ `
float side = position.x;                        // across the blade
float t = position.y;                           // 0 root .. 1 tip
vec2 cell = uPatch + vec2(float(gl_InstanceID % uPerRow), float(gl_InstanceID / uPerRow));
vec2 xz = (cell + vec2(hash12(cell), hash12(cell + 19.19))) * uSpacing;

// look up the walk-map cell under the blade (Blender y = -z)
vec2 g = vec2(xz.x - uGrid.x, -xz.y - uGrid.y) / uGrid.z;
ivec2 c = clamp(ivec2(floor(g)), ivec2(0), ivec2(uGridSize) - 1);
vec4 lawn = texelFetch(uLawn, c, 0);
float r1 = hash12(cell + 7.7);
float r2 = hash12(cell + 3.3);

// how thick the grass is here: smooth between cell centres, so the edge of a lawn thins out gradually
// instead of following the cells' staircase
vec2 hg = g - 0.5;
ivec2 h0 = ivec2(floor(hg));
vec2 f = hg - vec2(h0);
float dens = mix(mix(lawnAt(h0), lawnAt(h0 + ivec2(1, 0)), f.x), mix(lawnAt(h0 + ivec2(0, 1)), lawnAt(h0 + ivec2(1, 1)), f.x), f.y);

// size: taller clumps here and there, nothing where no grass grows, shrinking away in the distance
float grow = step(r2 + 0.001, dens) * (1.0 - smoothstep(uFade.x, uFade.y, distance(xz, uCam.xz)));
float tall = mix(uTall.x, uTall.y, 0.35 * r1 + 0.65 * vnoise(xz * 0.45)) * grow * (0.55 + 0.45 * dens);

// root height: smooth between cell centres (blades right in front of the lens, on a steep bank
// in a narrow gorge, shrink away so they never fill the screen)
float base = texelFetch(uHeight, c, 0).r;
float root = mix(mix(floorAt(h0, base), floorAt(h0 + ivec2(1, 0), base), f.x),
                 mix(floorAt(h0 + ivec2(0, 1), base), floorAt(h0 + ivec2(1, 1), base), f.x), f.y) - 0.02;
float lens = smoothstep(0.5, 1.4, distance(vec3(xz.x, root, xz.y), uCam));
tall *= lens;
grow *= lens;

// wind: a steady lean, gusts rolling across the meadow, and a little flutter of each blade
float gust = windGust(xz);
float flutter = sin(uTime * 2.6 + r1 * 6.283 + dot(xz, uWindDir) * 1.3);
vec2 bend = uWindDir * uWindStrength * (0.35 + 1.1 * gust + 0.25 * flutter);

// footprints: blades lean away from where the character walks, then spring back
vec2 push = vec2(0.0);
for (int k = 0; k < ${TRAIL}; k++) {
  vec2 d = xz - uTrail[k].xy;
  float l = length(d) + 1e-4;
  push += d / l * uTrail[k].z * (1.0 - smoothstep(0.1, ${PUSH_R.toFixed(2)}, l));
}
float pressed = min(length(push), 1.0);
bend = mix(bend, push / max(length(push), 1e-4) * 1.35, pressed);

// the blade: each point leans by bend * t, so it curves more toward the tip
float lean = length(bend);
vec2 dir = lean > 1e-4 ? bend / lean : vec2(0.0);
float a = lean * t;
float yaw = r1 * 6.283;
vec2 across = vec2(cos(yaw), sin(yaw)) * side * uWidth * grow;
vec3 transformed = vec3(xz.x + across.x, root, xz.y + across.y)
                 + vec3(dir.x * sin(a), cos(a), dir.y * sin(a)) * tall * t;

// colour: the lawn's own colour at the root, lighter toward the tip; gusts make a light wave run through
vGrassColor = lawn.rgb * mix(0.9, 1.3, t) * (1.0 + 0.22 * gust * t) * mix(0.92, 1.08, r2);
`;

export class Grass {
  /** walk: the WalkMap (grid + heights); lawn: Uint8Array RGBA from grass.bin */
  constructor(walk, lawn) {
    const { nx, ny } = walk;
    // the same colour grading as the ground (look.js), so blades and lawn stay the same green
    const c = new THREE.Color();
    const rgb = { r: 0, g: 0, b: 0 };
    for (let k = 0; k < nx * ny * 4; k += 4) {
      if (!lawn[k] && !lawn[k + 1] && !lawn[k + 2]) continue;
      c.setRGB(lawn[k] / 255, lawn[k + 1] / 255, lawn[k + 2] / 255, THREE.SRGBColorSpace);
      grade(c).getRGB(rgb, THREE.SRGBColorSpace);
      lawn[k] = Math.round(rgb.r * 255);
      lawn[k + 1] = Math.round(rgb.g * 255);
      lawn[k + 2] = Math.round(rgb.b * 255);
    }
    const lawnTex = new THREE.DataTexture(lawn, nx, ny, THREE.RGBAFormat);
    lawnTex.colorSpace = THREE.SRGBColorSpace;
    const heightTex = new THREE.DataTexture(walk.h, nx, ny, THREE.RedFormat, THREE.FloatType);
    for (const tex of [lawnTex, heightTex]) {
      tex.magFilter = tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
    }

    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 0, -1e9)); // x, z, strength, time
    this.next = 1; // slot 0 is always the character itself
    this.last = null;
    this.uniforms = {
      uLawn: { value: lawnTex },
      uHeight: { value: heightTex },
      uGrid: { value: new THREE.Vector4(walk.x0, walk.y0, walk.res, 0) },
      uGridSize: { value: new THREE.Vector2(nx, ny) },
      uPatch: { value: new THREE.Vector2() },
      uSpacing: { value: SPACING },
      uPerRow: { value: PER_ROW },
      uCam: { value: new THREE.Vector3() },
      uFade: { value: new THREE.Vector2(...FADE) },
      uTall: { value: new THREE.Vector2(...HEIGHT) },
      uWidth: { value: WIDTH },
      ...windUniforms(),
      uTrail: { value: this.trail },
    };

    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        // lit like the ground under it (normal straight up), so blades never look darker than the lawn
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrassColor;')
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= vGrassColor;${dryAgain}`)
        // both sides of a blade face up (three would turn the back side's normal down)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;');
      cloudShade.apply(shader); // cloud shadows drift over the meadow
    };
    material.customProgramCacheKey = () => 'grass+cloud';

    this.mesh = new THREE.Mesh(bladeGeometry(), material);
    this.mesh.name = 'Grass';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true; // tree and building shadows fall across the grass
    this.time = 0;
  }

  update(dt, camera, hero) {
    this.time += dt;
    const u = this.uniforms;
    // the patch: just ahead of the camera, snapped to whole cells
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const len = Math.hypot(fwd.x, fwd.z) || 1;
    const cx = camera.position.x + (fwd.x / len) * AHEAD;
    const cz = camera.position.z + (fwd.z / len) * AHEAD;
    u.uPatch.value.set(Math.floor(cx / SPACING) - PER_ROW / 2, Math.floor(cz / SPACING) - PER_ROW / 2);
    u.uCam.value.copy(camera.position);

    // footprints: a new one every STEP walked; each stays pressed, then fades as the grass recovers
    if (!this.last || Math.hypot(hero.x - this.last.x, hero.z - this.last.z) > STEP) {
      this.trail[this.next].set(hero.x, hero.z, 1, this.time);
      this.next = this.next + 1 < TRAIL ? this.next + 1 : 1;
      this.last = { x: hero.x, z: hero.z };
    }
    for (let k = 1; k < TRAIL; k++) {
      const p = this.trail[k];
      const age = this.time - p.w;
      p.z = age < PRESSED ? 1 : 1 - THREE.MathUtils.smoothstep(age, PRESSED, RECOVER);
    }
    this.trail[0].set(hero.x, hero.z, 1, this.time); // right under the feet
  }
}
