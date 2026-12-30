import * as THREE from 'three';
import { patchMaterial, seeThrough } from './look.js';
import { cloudShade } from './clouds.js';
import { WIND_GLSL, windUniforms } from './wind.js';
import { keepGlints } from './watercolor.js';

// Water in the Kode Clubs / Coastal World style: light turquoise shallows and deeper blue away from the
// banks, a web of bright ripple lines wobbling on the surface, white foam right along the shore (and round
// rocks standing in creeks) with foam ripples running in toward it, creeks and the Liwu River flowing
// downhill, waterfalls rushing down in white streaks, sun glints.
//
// Depth, distance from the shore and flow direction come from public/data/water.bin (export_web.py, on
// the walk map's grid). Each water material keeps its own colour from Blender (lake blue, Liwu jade,
// paddy, sea); only the way it is drawn changes.

// flat water: material name -> how much shore foam (paddies are full of seedlings: no foam rings there)
const WATER = { M_Water: 1, M_Liwu_River: 1, M_Sea: 1, M_Ocean: 1, M_Milky_Sea: 0.6, M_Paddy_Water: 0 }; // M_Ocean: the sea round the island (layout v5)
// the sea round the island (M_Ocean) and Yilan's bit of sea (M_Sea) get their own blue instead of the Blender
// colour: seen from the low walking camera the sky mirrored at grazing angles and the land haze washed it
// almost white, so the sea mirrors a bluer sky, less of it, and its haze starts much further out
const SEA_MATS = new Set(['M_Ocean', 'M_Sea']);
const SEA = {
  shallow: '#4fd0d2', // turquoise over the sand
  deep: '#1c7ccc',    // open sea
  sky: '#86c4ec',     // sky colour mirrored at low angles (lakes mirror the pale horizon)
  mirror: 0.3,        // how much is mirrored (lakes 0.55)
  fog: [90, 430],     // haze on the sea starts / is full, in units (the land: 40 / 140)
};
// changes with the time of day (daynight.js): the sky the sea mirrors, where the sun stands, its light, how strong its path
export const SEA_SKY = { sky: new THREE.Color(SEA.sky), sun: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color('#fff3cf') }, path: { value: 0 } };
const FALLS = 'M_Waterfall';
const FOAM = 'M_Foam'; // foam patches modelled in Blender (round rocks, under falls): they shimmer

const COMMON = /* glsl */ `
uniform sampler2D uWaterMap;
uniform vec4 uGrid;        // x0, y0 (Blender), cell size, unused
uniform vec2 uGridSize;
uniform vec3 uSky;         // horizon colour, mirrored at low angles
varying vec3 vWaterW;      // world position
varying vec3 vWaterN;      // world normal
${WIND_GLSL}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
// a web of thin bright lines (cell borders of wobbling Voronoi cells), 1 on a line
float ripples(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  float f1 = 8.0, f2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 h = hash22(i + o);
      vec2 d = o + 0.5 + 0.38 * sin(uTime * 0.9 + 6.2831 * h) - f;
      float l = dot(d, d);
      if (l < f1) { f2 = f1; f1 = l; } else if (l < f2) { f2 = l; }
    }
  }
  return 1.0 - smoothstep(0.0, 0.09, sqrt(f2) - sqrt(f1));
}
float waves(vec2 p) {                  // gentle surface height, for glints
  return vnoise(p * 1.7 + uWindDir * uTime * 0.6) * 0.6 + vnoise(p * 3.9 - uWindDir.yx * uTime * 0.9) * 0.4;
}
`;

const VERTEX = /* glsl */ `
#include <worldpos_vertex>
vWaterW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWaterN = normalize(mat3(modelMatrix) * objectNormal);
`;

// flat water: colour, ripples, foam, flow
const WATER_FRAGMENT = /* glsl */ `
{
  vec2 p = vWaterW.xz;
  vec2 g = vec2(p.x - uGrid.x, -p.y - uGrid.y) / uGrid.z;
  vec2 gu = g / uGridSize;
  vec4 wm = texture2D(uWaterMap, gu);
  // beyond the water map (the open sea round the island, layout v5): deep, far from any shore, still
  float inMap = smoothstep(0.0, 0.02, min(min(gu.x, gu.y), min(1.0 - gu.x, 1.0 - gu.y)));
  float depth = mix(2.0, wm.r * 2.5 - 0.5, inMap);
  float shore = mix(8.0, wm.g * 8.0, inMap);
  vec2 flow = (wm.ba * 2.0 - 1.0) * inMap;
  float speed = length(flow);
  float far = smoothstep(20.0, 55.0, distance(vWaterW, cameraPosition));   // calmer far away: no shimmer

  // ripple lines; flowing water carries them downstream (two layers cross-fading, a "flow map")
  vec2 q = p * 0.85 + uWindDir * uTime * 0.04;
  float lines;
  if (speed < 0.05) {
    lines = ripples(q);
  } else {
    float ph0 = fract(uTime * 0.5);
    float ph1 = fract(uTime * 0.5 + 0.5);
    vec2 v = flow * 2.6;                         // units per second at full speed
    float a = ripples(q - v * ph0 * 2.0);
    float b = ripples(q - v * ph1 * 2.0 + vec2(0.37, 0.71));
    lines = mix(a, b, abs(ph0 * 2.0 - 1.0));
  }
  lines *= 1.0 - far;

  // colour: light in the shallows, deeper away from the banks
  float deep = smoothstep(0.05, 1.1, depth) * smoothstep(0.0, 2.5, shore);
  vec3 col = mix(uShallow, uDeep, deep);
  col += (vec3(1.0) - col) * lines * mix(0.55, 0.3, deep);

  // foam: a solid line right at the shore and round rocks, broken ripples running in toward it,
  // and white water where a creek runs fast
  float n = vnoise(p * 2.7 + vec2(uTime * 0.35, -uTime * 0.2));
  float edge = 1.0 - smoothstep(0.03, 0.11 + 0.05 * n, depth + (shore - 0.12) * 0.25);
  float run = fract(shore * 1.5 + uTime * 0.28);
  float ring = (1.0 - smoothstep(0.035, 0.09, abs(run - 0.5) - 0.38)) * (1.0 - smoothstep(0.25, 1.2, shore))
             * smoothstep(0.42, 0.62, vnoise(p * 1.6 - uTime * 0.15));
  float white = smoothstep(0.45, 1.0, speed) * smoothstep(0.35, 0.8, vnoise((p - flow * uTime * 1.5) * 2.2));
  float foam = clamp(max(max(edge, ring * 0.85), white * 0.8) * uFoam, 0.0, 1.0) * (1.0 - far * 0.5);

  // sky mirrored at low angles (cheap fresnel), from a gently waving surface
  float e = 0.08;
  float h0 = waves(p);
  vec3 nw = normalize(vec3(-(waves(p + vec2(e, 0.0)) - h0) / e * 0.12, 1.0, -(waves(p + vec2(0.0, e)) - h0) / e * 0.12));
  vec3 view = normalize(cameraPosition - vWaterW);
  float fres = pow(1.0 - clamp(dot(nw, view), 0.0, 1.0), 4.0);
  col = mix(col, uSky, fres * uMirror * (1.0 - foam));
#ifdef WC_SEA
  // the sun's road over the water: dashes of light under it, long and dense far out, broken near by; written in the
  // measures of the picture (angle to the side, logarithm of the distance), so they stay strokes everywhere
  {
    vec2 to = vWaterW.xz - cameraPosition.xz;
    float dist = length(to);
    vec2 sd = normalize(uSun.xz + 1e-4), dir = to / max(dist, 0.01);
    float side = dir.x * sd.y - dir.y * sd.x, ahead = dot(dir, sd);
    float wide = 0.05 + 0.16 * smoothstep(0.6, 0.0, abs(uSun.y)) + 0.12 * smoothstep(60.0, 4.0, dist);
    float road = smoothstep(wide, wide * 0.15, abs(side)) * step(0.0, ahead);
    float strokes = vnoise(vec2(side * 34.0 + uTime * 0.2, log(max(dist, 0.5)) * 21.0 + uTime * 0.7)) * 0.65
                  + vnoise(vec2(side * 85.0 - uTime * 0.3, log(max(dist, 0.5)) * 48.0 - uTime * 0.9)) * 0.35;
    float light = smoothstep(0.62 - 0.34 * road, 0.72 - 0.3 * road, strokes) * road * uPath * (1.0 - foam);
    float warm = smoothstep(0.75, 0.0, abs(side)) * step(0.0, ahead) * smoothstep(6.0, 120.0, dist) * uPath;
    col = mix(col, uGlow, warm * 0.42);
    col = mix(col, mix(uGlow, vec3(1.0, 0.95, 0.78), 0.55), light * 0.92);
    vSunRoad = light;
  }
#endif

  diffuseColor.rgb = mix(col, vec3(1.0), foam);
  vWaterBend = mix(nw, vec3(0.0, 1.0, 0.0), foam);
}
`;

// waterfalls: white streaks rushing down the slope of the surface
const FALLS_FRAGMENT = /* glsl */ `
{
  vec3 n = normalize(vWaterN);
  vec3 dn = vec3(0.0, -1.0, 0.0) - n * -n.y;      // straight down, laid onto the surface
  float dl = length(dn);
  dn = dl > 1e-3 ? dn / dl : vec3(0.0, 0.0, 1.0);
  vec3 across = normalize(cross(n, dn));
  float u = dot(vWaterW, across);
  float v = dot(vWaterW, dn) - uTime * 2.4;
  float streak = vnoise(vec2(u * 4.5, v * 0.9)) * 0.65 + vnoise(vec2(u * 9.0, v * 2.1 + 3.1)) * 0.35;
  float white = smoothstep(0.42, 0.72, streak);
  diffuseColor.rgb = mix(uShallow, vec3(1.0), white * 0.85 + 0.1);
  vWaterBend = n;
}
`;

function makeWater(color, foamAmount, maps, kind, sea = false) {
  const uniforms = {
    ...maps,
    ...windUniforms(),
    uShallow: { value: sea ? new THREE.Color(SEA.shallow) : color.clone().lerp(new THREE.Color(0.72, 0.97, 1.0), 0.42) },
    uDeep: { value: sea ? new THREE.Color(SEA.deep) : color.clone().multiplyScalar(0.72) },
    uFoam: { value: foamAmount },
    uMirror: { value: sea ? SEA.mirror : 0.55 },
    uSeaFog: { value: new THREE.Vector2(...SEA.fog) },
  };
  if (sea) Object.assign(uniforms, { uSky: { value: SEA_SKY.sky }, uSun: SEA_SKY.sun, uGlow: SEA_SKY.glow, uPath: SEA_SKY.path });
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: kind === 'falls' ? 0.6 : 0.28, metalness: 0 });
  material.envMapIntensity = 0.5;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterW;\nvarying vec3 vWaterN;')
      .replace('#include <worldpos_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${COMMON}\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nuniform float uFoam;\nuniform float uMirror;\nuniform vec2 uSeaFog;\nvec3 vWaterBend = vec3(0.0, 1.0, 0.0);\nfloat vSunRoad = 0.0;${sea ? '\n#define WC_SEA\nuniform vec3 uSun;\nuniform vec3 uGlow;\nuniform float uPath;' : ''}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'falls' ? FALLS_FRAGMENT : WATER_FRAGMENT}`)
      // light the gently waving surface (world normal -> view space)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(vWaterBend, 0.0)).xyz);');
    // the sea: its own thinner haze, so it stays blue out to near the horizon and only melts into it there
    if (sea) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(max(uSeaFog.x, fogNear), max(uSeaFog.y, fogFar), vFogDepth) * (1.0 - 0.6 * vSunRoad));\n// by the lamps of the evening the road still burns: it is light, not a painted colour\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uGlow * 1.08, vSunRoad * 0.55 * uPath);\n#endif',
      );
    }
    cloudShade.apply(shader); // the sparkle goes dull under a passing cloud
  };
  material.customProgramCacheKey = () => `water-${kind}${sea ? '-sea' : ''}+cloud`;
  if (kind !== 'falls') keepGlints(material); // sun glints stay as bare paper
  return material;
}

// foam modelled in Blender: a slow shimmer so it does not look painted on
const shimmer = {
  key: 'shimmer',
  apply(shader) {
    Object.assign(shader.uniforms, windUniforms());
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFoamW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFoamW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFoamW;\n${WIND_GLSL}`)
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= 0.86 + 0.2 * vnoise(vFoamW.xz * 5.0 + vec2(uTime * 0.7, -uTime * 0.5));',
      );
  },
};

/** swap the island's water materials for animated ones; buf = water.bin, walk = the WalkMap (grid) */
export function dressWater(island, walk, buf, sky) {
  const tex = new THREE.DataTexture(new Uint8Array(buf), walk.nx, walk.ny, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; // smooth shorelines between cells
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const maps = {
    uWaterMap: { value: tex },
    uGrid: { value: new THREE.Vector4(walk.x0, walk.y0, walk.res, 0) },
    uGridSize: { value: new THREE.Vector2(walk.nx, walk.ny) },
    uSky: { value: sky },
  };
  const made = new Map();
  const counts = { water: 0, falls: 0, foam: 0, surfaces: [] };
  island.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name;
    if (name in WATER || name === FALLS) {
      const kind = name === FALLS ? 'falls' : 'water';
      if (!made.has(name)) made.set(name, makeWater(o.material.color, WATER[name] ?? 0, maps, kind, SEA_MATS.has(name)));
      o.material = made.get(name);
      o.castShadow = false;
      o.receiveShadow = true;
      counts[kind]++;
      if (kind === 'water') counts.surfaces.push(o);
    } else if (name === FOAM && !made.has(o.material)) {
      made.set(o.material, true);
      patchMaterial(o.material, seeThrough, shimmer, cloudShade);
      counts.foam++;
    }
  });
  return counts;
}
