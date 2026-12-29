import * as THREE from 'three';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { cloudShade } from './clouds.js';
import { WATERCOLOR } from './watercolor.js';
import { isWindow, windowLight } from './daynight.js';

// How the island from Blender is dressed for the web (style: Kode Clubs / Coastal World, see README):
// colour grading, which meshes cast shadows, which ones the chase camera must not pass through, and small
// shader patches (see-through fade, colour gradients) shared by the island and the vegetation.

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast; // fast ray tests (three-mesh-bvh) for the camera

// glTF keeps the Blender object names; a mesh with several materials becomes a group of "<name>_1", "_2"...
const GROUND = /^(Island_Grass_Top|Lake_Water|Island_Soil|Island_Rock)/; // (the roads are painted on Island_Grass_Top)
const PLANTS = /(Bushes|Garden_Plants|Orchard|Senna_Grove|Mother_Tree|Camphor|Flower_Beds|Bed_Bushes|Giant_Cypress|Pond_Lotus|Dome_Garden|Hall_1_Garden)/;
const SMALL = /(Butterflies|Mist|_Lamps$|Before_|Firework_|Sky_Lantern_(Ready|Stand|Bulbs)|Benches|Floating_Rock|Vine_Leaves|Ribbon_Line|Street_Planters|Wheel_Rotor|Turbine_Rotor|Z4_Train_|Lake_Boat|Balloon|^Sea_[FSW]|Public_Bike|Speaker_)/; // (or moving: src/motion.js, ships.js, bike.js, music.js)
const FLAT = /^Lake_Water/;
const MOVES = /_Play_|Host_|Eupatorium|Fallen_Leaves/; // the interactive scenes' parts (src/plays.js) and leafy plants

export const nameOf = (o) => (o.parent && o.parent.type === 'Group' && o.parent.name && o.name.startsWith(`${o.parent.name}_`) ? o.parent.name : o.name);

// ---------------------------------------------------------------- colour grading
// The Blender palette is pastel (it was chosen to sit under a watercolour wash); the Kode / Coastal World
// look wants livelier colours, so every colour is pushed a little: more saturated, a touch deeper.
// The watercolour look keeps the Blender colours as they are.
export const GRADE = WATERCOLOR ? { saturation: 1, lightness: 1 } : { saturation: 1.22, lightness: 0.97 };
const hsl = {};
export function grade(color) {
  color.getHSL(hsl);
  return color.setHSL(hsl.h, Math.min(1, hsl.s * GRADE.saturation), hsl.l * GRADE.lightness);
}
function gradeVertexColors(geometry) {
  const a = geometry.attributes.color;
  if (!a || geometry.userData.graded) return;
  geometry.userData.graded = true;
  const c = new THREE.Color();
  for (let i = 0; i < a.count; i++) {
    c.setRGB(a.getX(i), a.getY(i), a.getZ(i));
    // AO-only colours are grey: grading them would do nothing, so only the coloured terrain changes
    grade(c);
    a.setXYZ(i, c.r, c.g, c.b);
  }
  a.needsUpdate = true;
}

// ---------------------------------------------------------------- shader patches
// patchMaterial(material, seeThrough, gradient(...)) chains small edits of three's standard shader.
export function patchMaterial(material, ...patches) {
  const key = patches.map((p) => p.key).join('+');
  material.onBeforeCompile = (shader) => patches.forEach((p) => p.apply(shader));
  material.customProgramCacheKey = () => key;
  return material;
}

// See-through: anything very close to the camera, or inside a tube from the camera to the character, is
// thinned out with a 4x4 ordered dither (cheap, and no sorting trouble like real transparency), so tree
// crowns and props never hide the character. main.js updates FADE.head (the chest, in view space).
// near: nothing thinned beyond it; from: all gone nearer than this share of it.
export const FADE = { near: { value: 2.0 }, from: { value: 0.3 }, head: { value: new THREE.Vector3(0, 0, -5) } };
export const seeThrough = {
  key: 'see',
  apply(shader) {
    shader.uniforms.uFadeNear = FADE.near;
    shader.uniforms.uFadeFrom = FADE.from;
    shader.uniforms.uHeadView = FADE.head;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uFadeNear;\nuniform float uFadeFrom;\nuniform vec3 uHeadView;\nvoid main() {')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          vec3 P = -vViewPosition;                       // this fragment, camera at the origin
          float keep = smoothstep(uFadeNear * uFadeFrom, uFadeNear, length(P));
          float t = clamp(dot(P, uHeadView) / dot(uHeadView, uHeadView), 0.0, 1.0);
          float over = dot(P - uHeadView, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);   // height above the chest
          bool floorBelow = uHeadView.z < 0.0 && over < -0.33;    // paving at the feet cannot hide the character
          if (t < 0.92 && !floorBelow) {                  // in front of the character, not behind it
            float r = mix(1.5, 0.8, t);                   // the tube narrows toward the character
            keep = min(keep, smoothstep(r * 0.55, r, length(P - t * uHeadView)));
          }
          if (keep < 1.0) {
            ivec2 p = ivec2(mod(gl_FragCoord.xy, 4.0));
            float bayer = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.)[p.x + p.y * 4];
            if (keep < (bayer + 0.5) / 16.0) discard;
          }
        }`,
      );
  },
};

// Gradient: darker underneath, lighter on top, along the shape's own (local) y — the soft shading
// Kode Clubs gives its tree crowns. y runs from `from` to `to`; colour is scaled from `lo` to `hi`.
export function gradient(lo, hi, from, to) {
  return {
    key: `grad${lo},${hi},${from},${to}`,
    apply(shader) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vGradY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGradY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGradY;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb *= mix(${lo.toFixed(3)}, ${hi.toFixed(3)}, smoothstep(${from.toFixed(3)}, ${to.toFixed(3)}, vGradY));`,
        );
    },
  };
}

/** dress the loaded island; returns the meshes the camera must not pass through */
export function dressIsland(island) {
  const blockers = [];
  const graded = new Set();
  island.traverse((o) => {
    if (!o.isMesh) return;
    const name = nameOf(o);
    const m = o.material;
    const seeThroughMat = m.transparent || m.opacity < 1 || /Mist|Net|Glass|Water/i.test(name + m.name);
    o.castShadow = !seeThroughMat && !FLAT.test(name) && name !== 'Island_Grass_Top';
    o.receiveShadow = true;
    if (!graded.has(m)) {
      graded.add(m);
      grade(m.color);
      if (m.metalness > 0.3) m.metalness = 0.3; // no sky reflections to show: very metallic parts would go black
      m.roughness = Math.max(m.roughness, 0.75); // soft, matte toy look
      if (m.isMeshStandardMaterial) {
        if (GROUND.test(name)) patchMaterial(m, cloudShade);
        else patchMaterial(m, seeThrough, cloudShade, ...(isWindow(m) ? [windowLight(m)] : []));
      }
    }
    gradeVertexColors(o.geometry);
    // the camera pulls in in front of solid things; plants and small props just fade near it
    if (!seeThroughMat && !FLAT.test(name) && !PLANTS.test(name) && !SMALL.test(name) && !MOVES.test(name)) {
      o.geometry.computeBoundsTree();
      blockers.push(o);
    }
  });
  return blockers;
}
