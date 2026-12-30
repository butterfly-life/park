import * as THREE from 'three';
import { grade, patchMaterial, seeThrough, gradient } from './look.js';
import { WIND_GLSL, windUniforms } from './wind.js';
import { cloudShade } from './clouds.js';

// Trees and bushes rebuilt from public/data/vegetation.json (export_web.py reads them out of the Blender
// forest meshes): every crown and bush blob is a smooth sphere, every trunk a cylinder, every pine tier a
// cone. Each kind is one InstancedMesh, so ~2500 shapes cost three draw calls.
//
// They sway in the wind (wind.js): the trunk bends, more the higher up; the crown rides on top of it
// and its surface ripples a little (the leaves); a gust running through the grass bends the trees in it
// too. The shadows sway with them.

const BEND = 0.08; // how far a tree bends: lean x BEND x height² (softened for very tall trees)
const ROCK = 0.9; // how much trees rock back and forth on top of the steady lean
const RUSTLE = 0.05; // leaves: the crown surface ripples by this fraction of its radius
const TREE_R = 1.6; // a crown ball or pine tier belongs to the nearest trunk this close (Blender units)

const toThree = (x, y, z) => new THREE.Vector3(x, z, -y);
const phaseAt = (x, y) => (((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) + 1) * 3.1416;
const hash = (x, y, k = 0) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------- tree colours
// Since 2026-12-19 the colours come from the .blend (s4b_nature.py): the flowering and autumn trees of each
// region are M_Accent_* materials, the white birches M_Birch_Bark, and every crown is already a cluster of
// faceted balls there. The page only adds a slight shade per tree to the plain greens and bark, and the
// birch bark's dark dashes.
const hsl = {};

/** shader patch: birch bark, white with short dark dashes round the trunk (instances with aBark = 1) */
const birchBark = {
  key: 'birch',
  apply(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBark;\nvarying float vBark;\nvarying vec3 vBarkPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = aBark;\nvBarkPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBark;\nvarying vec3 vBarkPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vBark > 0.5) {
          float ang = atan(vBarkPos.z, vBarkPos.x);
          vec2 id = floor(vec2(ang * 2.2, vBarkPos.y * 16.0));
          float n = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          float dash = step(0.7, n) * step(abs(fract(vBarkPos.y * 16.0) - 0.5), 0.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.15, 0.14), dash * 0.85);
        }`,
      );
  },
};
/** one ball of a crown cluster: faceted (low-poly, like the kits) */
function ballGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

// per instance: aSway = (phase, ground height): every part of one tree shares its trunk's phase, so the
// tree moves as one piece; parts of different trees rock out of step
const SWAY_HEAD = /* glsl */ `
attribute vec2 aSway;
${WIND_GLSL}
vec2 treeLean(vec2 at, float phase) {   // radians: a steady lean downwind, rocking, a little side sway
  float gust = windGust(at);
  float rock = sin(uTime * 1.7 + phase) * (0.35 + 0.65 * gust);
  float side = sin(uTime * 1.13 + phase * 1.7);
  vec2 perp = vec2(-uWindDir.y, uWindDir.x);
  return uWindStrength * (uWindDir * (0.4 + 1.2 * gust + ${ROCK.toFixed(2)} * rock) + perp * 0.15 * side);
}
`;

/** shader patch: sway. rigid = the whole shape moves as one (crowns); otherwise it bends (trunks, pines) */
function sway({ rigid, rustle = 0 }) {
  const body = /* glsl */ `
  {
    vec2 at = instanceMatrix[3].xz;
    vec3 w = (instanceMatrix * vec4(${rigid ? 'vec3(0.0)' : 'transformed'}, 1.0)).xyz;
    float up = max(w.y - aSway.y, 0.0);
    vec2 lean = treeLean(at, aSway.x);
    vec3 d = vec3(lean.x, 0.0, lean.y) * (${BEND.toFixed(3)} * up * up / (1.0 + 0.12 * up));
    ${
      rustle
        ? `transformed += normal * ${rustle.toFixed(3)} * (0.4 + 0.6 * windGust(at))
                    * sin(uTime * 4.0 + dot(position, vec3(8.2, 6.6, 11.4)) + aSway.x);`
        : ''
    }
    transformed += inverse(mat3(instanceMatrix)) * d;   // world offset back into the shape's own space
  }`;
  return {
    key: `sway${rigid ? 'R' : 'B'}${rustle}`,
    apply(shader) {
      Object.assign(shader.uniforms, windUniforms());
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SWAY_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
    },
  };
}

export async function loadVegetation(url) {
  const data = await fetch(url).then((r) => r.json());
  const colors = data.materials.map((m) => grade(new THREE.Color(m.color)));
  const accent = data.materials.map((m) => m.name.startsWith('M_Accent')); // flowering / autumn: exact colour
  const birchMat = data.materials.map((m) => m.name.includes('Birch'));
  const group = new THREE.Group();
  group.name = 'Vegetation';
  group.userData.trees = [...data.trunk_list, ...data.cone_list.filter((_, i) => i % 3 === 0)].map(([x, y]) => [x, y]); // (soundscape.js: where the woods are)
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();

  // which trunk each crown ball and pine tier belongs to (nearest trunk within TREE_R)
  const trunks = data.trunk_list.map((r) => ({
    x: r[0],
    y: r[1],
    ground: r[2] + 0.08,
    phase: phaseAt(r[0], r[1]),
    birch: birchMat[r[6]],
    tint: hash(r[0], r[1], 7),
  }));
  const tmp = new THREE.Color();
  /** each tree its own shade of its green: a little lighter or darker, a touch warmer or cooler */
  const vary = (base, k) => {
    base.getHSL(hsl);
    return tmp.setHSL(hsl.h + (k - 0.5) * 0.035, hsl.s * (0.92 + 0.16 * k), hsl.l * (0.9 + 0.2 * ((k * 7.3) % 1))).clone();
  };
  const cell = (x, y) => `${Math.floor(x / TREE_R)},${Math.floor(y / TREE_R)}`;
  const grid = new Map();
  for (const t of trunks) {
    const k = cell(t.x, t.y);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(t);
  }
  function trunkNear(x, y) {
    let best = null;
    let bd = TREE_R * TREE_R;
    const ci = Math.floor(x / TREE_R);
    const cj = Math.floor(y / TREE_R);
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (const t of grid.get(`${i},${j}`) ?? []) {
          const d = (t.x - x) ** 2 + (t.y - y) ** 2;
          if (d < bd) (bd = d), (best = t);
        }
      }
    }
    return best;
  }

  function instanced(name, geometry, material, rows, place, swayOpts) {
    const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
    const swayData = new Float32Array(rows.length * 2);
    const barkData = new Float32Array(rows.length);
    rows.forEach((row, i) => {
      const { pos, scale, mat, turn, phase, ground, color, bark } = place(row, i);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn ?? 0);
      mesh.setMatrixAt(i, m4.compose(pos, q, s.copy(scale)));
      mesh.setColorAt(i, color ?? colors[mat]);
      swayData[i * 2] = phase;
      swayData[i * 2 + 1] = ground;
      barkData[i] = bark ?? 0;
    });
    geometry.setAttribute('aSway', new THREE.InstancedBufferAttribute(swayData, 2));
    geometry.setAttribute('aBark', new THREE.InstancedBufferAttribute(barkData, 1));
    // the shadow is drawn with this material: it sways the same way, so shadows move with the trees
    mesh.customDepthMaterial = patchMaterial(new THREE.MeshDepthMaterial(), sway(swayOpts));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  const soft = (opts = {}) => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0, ...opts });

  // crown and bush balls (eight per crown, from the .blend): faceted, a little flattened, darker
  // underneath; each rides on its trunk. r[3] is the mean distance of the ball's vertices from its centre;
  // the balls are flattened to 0.92 in Blender, so 1.03 x r across and 0.945 x r high
  const crownSway = { rigid: true, rustle: RUSTLE };
  instanced(
    'Crowns',
    ballGeometry(),
    patchMaterial(soft({ flatShading: true }), seeThrough, gradient(0.66, 1.14, -0.85, 0.85), sway(crownSway), cloudShade),
    data.ball_list,
    (r) => {
      const t = trunkNear(r[0], r[1]);
      const color = accent[r[4]] ? colors[r[4]] : vary(colors[r[4]], t ? t.tint : hash(r[0], r[1], 7));
      return {
        pos: toThree(r[0], r[1], r[2]),
        scale: new THREE.Vector3(r[3] * 1.03, r[3] * 0.945, r[3] * 1.03),
        mat: r[4],
        color,
        turn: (r[0] * 12.9898 + r[1] * 78.233) % 6.283, // each ball turned differently: no repeated facets
        phase: t ? t.phase : phaseAt(r[0], r[1]),
        ground: r[2] - r[5],
      };
    },
    crownSway,
  );

  // trunks: base at y = 0, narrowing upward, bending in the wind
  const trunkSway = { rigid: false };
  instanced(
    'Trunks',
    new THREE.CylinderGeometry(0.68, 1, 1, 8, 4).translate(0, 0.5, 0), // 4 rings so the trunk can bend
    patchMaterial(soft(), seeThrough, gradient(0.8, 1.05, 0, 1), sway(trunkSway), birchBark, cloudShade),
    data.trunk_list,
    (r, i) => {
      const t = trunks[i];
      return {
        pos: toThree(r[0], r[1], r[2]),
        scale: new THREE.Vector3(r[4], r[3], r[4]),
        mat: r[6],
        color: t.birch ? colors[r[6]] : vary(colors[r[6]], t.tint),
        bark: t.birch ? 1 : 0,
        phase: phaseAt(r[0], r[1]),
        ground: r[2] + 0.08,
      };
    },
    trunkSway,
  );

  // pine tiers: smooth cones, darker at the skirt; the whole pine bends, the top tier most
  const pineSway = { rigid: false };
  instanced(
    'Pine_Tiers',
    new THREE.ConeGeometry(1, 1, 11, 2).translate(0, 0.5, 0),
    patchMaterial(soft(), seeThrough, gradient(0.72, 1.12, 0, 1), sway(pineSway), cloudShade),
    data.cone_list,
    (r) => {
      const t = trunkNear(r[0], r[1]);
      return {
        pos: toThree(r[0], r[1], r[2]),
        scale: new THREE.Vector3(r[4], r[3], r[4]),
        mat: r[5],
        color: vary(colors[r[5]], t ? t.tint : hash(r[0], r[1], 7)),
        turn: (r[0] * 7.13 + r[1] * 3.7) % 6.283,
        phase: t ? t.phase : phaseAt(r[0], r[1]),
        ground: t ? t.ground : r[2] - 0.6,
      };
    },
    pineSway,
  );

  return group;
}
