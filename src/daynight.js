import * as THREE from 'three';
import { WC } from './watercolor.js';

// Day and night (2026-12-28; since 2026-12-29 the sun really travels). The island has an hour of its own, 0 to 24: the sun
// comes up in the east at 6, stands in the south at noon and goes down into the sea in the west at 18. A whole day takes
// about twelve minutes, slower round sunset; the big clock (src/clock.js) sets it. All colours of the sky, the clouds, the
// water, the washes and the pencil are mixed here from one table (LOOKS); the lights themselves hardly change, so nothing
// gets muddy. The picture of the sky, with the sun, is in src/sky.js.
//
// Light at night comes from three places:
//   1. a map of the island's ground with the light of every lamp, lantern and shop window (public/data/lights.json, made
//      by export_web.py from the glowing materials of the .blend), read by the shader of everything that stands near it;
//   2. windows that light up, one here, one there (material names, WINDOWS);
//   3. a soft glow round each lamp, and round what drives, sails and turns (halo()).
//
// The same shader also paints a zone dry and pale until its mission is done (DRY, src/world.js).

// [from this hour on, seconds an hour takes]
const PACE = [[0, 22], [4.2, 34], [6.5, 32], [15.8, 50], [19.2, 22]];
const START = 9; // the hour one arrives
// at these hours the island looks quite like this; in between one runs into the next
const KEYS = [[0, 'night'], [4.4, 'night'], [5.5, 'dawn'], [6.6, 'morning'], [8.6, 'day'], [15.4, 'day'], [16.9, 'golden'], [17.9, 'sunset'], [18.7, 'after'], [19.8, 'night'], [24, 'night']];
const NAMED = { dawn: 5.7, day: 10, dusk: 17.55, night: 20.6 }; // go('night'), ?time=dusk

const lin = (hex) => new THREE.Color(hex);
const mul = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
// ramp: what the washes multiply a colour by in the shade, at rest, in the light (watercolor.js; day = its own values).
// band: the colour of the sky a hand above the horizon; glow: round the sun; lit: how much the low clouds burn
const LOOKS = {
  day: {
    top: lin('#9fcbe8'), band: lin('#cfe1e4'), horizon: lin('#f6f0e1'), below: lin('#f6f0e1'), glow: lin('#fff3cf'), lit: mul(0, 0, 0),
    cloudTop: lin('#ffffff'), cloudBottom: lin('#cddcec'), sea: lin('#86c4ec'), line: lin(WC.line),
    shade: lin(WC.shadow), mid: mul(1, 1, 1), high: lin(WC.highlight),
  },
  morning: {
    top: lin('#a4cdee'), band: lin('#dcdfe6'), horizon: lin('#ffe9cf'), below: lin('#fbe6d2'), glow: lin('#ffe0a0'), lit: mul(0.35, 0, 0),
    cloudTop: lin('#fff8ec'), cloudBottom: lin('#d6d3e2'), sea: lin('#a9cbe6'), line: lin('#6f5650'),
    shade: mul(0.5, 0.45, 0.68), mid: mul(0.96, 0.92, 0.9), high: mul(1.08, 0.99, 0.86),
  },
  golden: {
    top: lin('#8fb6df'), band: lin('#f1d3ae'), horizon: lin('#ffd59a'), below: lin('#f9cf9c'), glow: lin('#ffc85e'), lit: mul(0.6, 0, 0),
    cloudTop: lin('#fff3d8'), cloudBottom: lin('#dbb8b4'), sea: lin('#d9bd9c'), line: lin('#73504a'),
    shade: mul(0.42, 0.33, 0.56), mid: mul(0.98, 0.84, 0.7), high: mul(1.15, 0.94, 0.64),
  },
  sunset: {
    top: lin('#6d79c4'), band: lin('#ee95a0'), horizon: lin('#ffa760'), below: lin('#f2966a'), glow: lin('#ff7a3c'), lit: mul(1, 0, 0),
    cloudTop: lin('#ffc9a4'), cloudBottom: lin('#b775a8'), sea: lin('#e58c78'), line: lin('#693f52'),
    shade: mul(0.3, 0.2, 0.47), mid: mul(0.86, 0.56, 0.52), high: mul(1.12, 0.72, 0.42),
  },
  after: {
    top: lin('#3f4794'), band: lin('#a868a4'), horizon: lin('#f08c7c'), below: lin('#a8688a'), glow: lin('#ff8a62'), lit: mul(0.5, 0, 0),
    cloudTop: lin('#c792b8'), cloudBottom: lin('#6a5596'), sea: lin('#8d6594'), line: lin('#4a3458'),
    shade: mul(0.15, 0.13, 0.35), mid: mul(0.42, 0.34, 0.52), high: mul(0.66, 0.48, 0.58),
  },
  night: {
    top: lin('#1a2150'), band: lin('#2c3a75'), horizon: lin('#42528f'), below: lin('#2c3a72'), glow: lin('#42528f'), lit: mul(0, 0, 0),
    cloudTop: lin('#5b69a6'), cloudBottom: lin('#303c74'), sea: lin('#2f4384'), line: lin('#262449'),
    shade: mul(0.055, 0.075, 0.2), mid: mul(0.13, 0.18, 0.4), high: mul(0.25, 0.34, 0.62),
  },
  dawn: {
    top: lin('#7f9ad6'), band: lin('#e3b7cc'), horizon: lin('#ffc7a6'), below: lin('#f0bfb4'), glow: lin('#ffb27c'), lit: mul(0.8, 0, 0),
    cloudTop: lin('#ffe6d8'), cloudBottom: lin('#bda3cd'), sea: lin('#cfaec4'), line: lin('#6d4c5c'),
    shade: mul(0.33, 0.29, 0.54), mid: mul(0.78, 0.68, 0.74), high: mul(0.98, 0.8, 0.7),
  },
};
const ORDER = Object.keys(LOOKS);
const FIELDS = Object.keys(LOOKS.day);
const LAMP = { night: 1, after: 0.85, dawn: 0.4, sunset: 0.42, golden: 0, morning: 0, day: 0 }; // how much the lamps count
const MOONLIGHT = new THREE.Vector3(13, 21, 11).normalize();
const LOW = Math.sin(THREE.MathUtils.degToRad(11)); // the light never comes in flatter than this, or shadows cover all
const TILT = THREE.MathUtils.degToRad(57); // how high the sun stands at noon
export const MOON = new THREE.Vector3(-0.42, 0.42, -0.8).normalize(); // where the moon stands in the sky: north-west, seen on the way in

/** where the sun is at an hour: x east, y up, z south; below the horizon at night */
export function sunAt(hour, out) {
  const a = ((hour - 6) / 12) * Math.PI;
  return out.set(Math.cos(a), Math.sin(a) * Math.sin(TILT), Math.sin(a) * Math.cos(TILT));
}

// ---------------------------------------------------------------- what every lit material shares
// (three copies the uniforms of every material, vectors, textures and arrays of them included; a typed array and a plain
// object it leaves alone, so these stay one and the same for all)
const slots = (buf) => Array.from({ length: buf.length / 4 }, (_, i) => ({
  set: (x, y, z, w) => buf.set([x, y, z, w], i * 4),
  get: () => buf.subarray(i * 4, i * 4 + 4),
}));
const DAY_BUF = new Float32Array(7 * 4);
const DRY_BUF = new Float32Array(9 * 4);
/** 0 shade + night 0..1, 1 at rest + strength of the lamps, 2 in the light, 3 the lamp map's x0, z0, 1/width, 1/depth,
 *  4 the visitor's own small light, 5 a flash of fireworks (colour, strength), 6 where it is + how far it reaches */
export const DAY = slots(DAY_BUF);
DAY[0].set(...LOOKS.day.shade.toArray(), 0);
DAY[1].set(1, 1, 1, 0);
DAY[2].set(...LOOKS.day.high.toArray(), 0);
DAY[3].set(0, 0, 0, 0);
/** this material never turns dry and pale: animals, cars, flags, balloons up in the air */
export const fresh = (material) => {
  material.defines = { ...material.defines, DN_FRESH: '' };
  material.needsUpdate = true;
};

/** the dry places, one a zone: x, z, how far (0: none), how far the colour has come back (src/world.js) */
export const DRY = slots(DRY_BUF);
const LAMPS = { 0: new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1), length: 1 };
LAMPS[0].needsUpdate = true;
const HIGH = 24; // units: the lamp map stores a lamp's height in 1/255 of this

const COMMON = /* glsl */ `
#ifdef STANDARD
uniform vec4 uDay[7];
uniform vec4 uDry[9];
uniform sampler2D uLampMap[1];
#endif
`;
const HELPERS = /* glsl */ `
#if defined( STANDARD ) && !defined( DN_FN )
#define DN_FN
float dnHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float dnNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( dnHash( i ), dnHash( i + vec2( 1, 0 ) ), f.x ), mix( dnHash( i + vec2( 0, 1 ) ), dnHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
// the light of the lamps at w, whose surface faces n (world)
vec3 dnLamps( vec3 w, vec3 n ) {
  if ( uDay[1].w < 0.004 && uDay[5].w < 0.004 ) return vec3( 0.0 );
  vec4 m = texture2D( uLampMap[0], ( w.xz - uDay[3].xy ) * uDay[3].zw );
  float dy = w.y - m.a * ${HIGH.toFixed(1)};
  vec3 l = m.rgb * m.rgb * 2.2 / ( 1.0 + dy * dy * ( dy > 0.0 ? 0.55 : 0.12 ) );
  vec3 own = uDay[4].xyz - w;
  float near = max( 0.0, 1.0 - length( own ) / 3.4 );
  l += vec3( 1.0, 0.74, 0.46 ) * uDay[4].w * near * near;
  // a wash, not a gradient: the edge of a pool of light runs
  float wob = dnNoise( w.xz * 1.7 + w.y ) * 0.6 + dnNoise( w.xz * 5.1 - w.y * 2.0 ) * 0.4;
  l *= ( 0.72 + 0.56 * wob ) * ( 0.8 + 0.2 * n.y );
  l *= 1.3 / ( 1.0 + 0.95 * max( l.r, max( l.g, l.b ) ) ) * uDay[1].w; // many lamps together do not bleach the colours
  vec3 f = uDay[6].xyz - w;
  float far = clamp( 1.0 - length( f ) / max( uDay[6].w, 0.01 ), 0.0, 1.0 );
  return l + uDay[5].rgb * uDay[5].w * far * ( 0.55 + 0.45 * max( 0.0, dot( n, normalize( f ) ) ) );
}
// 1 where nothing has been done for the butterflies yet
float dnDry( vec3 w ) {
  float k = 0.0;
  for ( int i = 0; i < 9; i++ ) {
    float d = distance( w.xz, uDry[i].xy );
    if ( uDry[i].z < 0.1 || d > uDry[i].z + 1.3 ) continue; // most of the island
    d += ( dnNoise( w.xz * 0.8 ) - 0.5 ) * 2.4;
    k = max( k, ( 1.0 - smoothstep( uDry[i].z * 0.72, uDry[i].z, d ) ) * smoothstep( uDry[i].w - 1.2, uDry[i].w + 1.2, d ) );
  }
  return k;
}
vec3 dnPale( vec3 c, float k ) {
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  return mix( c, vec3( 1.06, 0.93, 0.74 ) * ( l * 0.86 + 0.02 ), k * 0.82 );
}
#endif
`;

const PALE = /* glsl */ `
#if defined( STANDARD ) && !defined( DN_FRESH )
  diffuseColor.rgb = dnPale( diffuseColor.rgb, dnDry( cameraPosition + transpose( mat3( viewMatrix ) ) * ( -vViewPosition ) ) );
#endif
`;
/** for a material that mixes its own colour after the usual ones (grass.js): dry that too */
export const dryAgain = PALE;

let installed = false;
/** teach every MeshStandardMaterial night, lamps and drought; after installWashes(), before anything is drawn */
export function installNight() {
  if (installed) return;
  installed = true;
  for (const lib of [THREE.ShaderLib.physical, THREE.ShaderLib.standard]) {
    lib.uniforms.uDay = { value: DAY_BUF };
    lib.uniforms.uDry = { value: DRY_BUF };
    lib.uniforms.uLampMap = { value: LAMPS };
  }
  THREE.ShaderChunk.common += COMMON + HELPERS;
  const C = THREE.ShaderChunk;
  C.color_fragment += PALE;
  const v3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
  const swap = (a, b) => {
    if (!C.opaque_fragment.includes(a)) throw new Error(`daynight: washes changed: ${a}`);
    C.opaque_fragment = C.opaque_fragment.replace(a, b);
  };
  swap(`mix( ${v3(lin(WC.shadow))}, vec3( 1.0 ), smoothstep( 0.2, 0.4, wcT ) )`, 'mix( uDay[0].rgb, uDay[1].rgb, smoothstep( 0.2, 0.4, wcT ) )');
  swap(`${v3(lin(WC.highlight))}, smoothstep( 0.4, 0.9, wcT ) );`, `uDay[2].rgb, smoothstep( 0.4, 0.9, wcT ) );
  wcRamp += dnLamps( wcW, normalize( transpose( mat3( viewMatrix ) ) * normal ) );`);
  swap('wcCol += totalSpecular * 0.2;', 'wcCol += totalSpecular * mix( 0.2, 0.1, uDay[0].w );');
}

// ---------------------------------------------------------------- windows
const WINDOWS = /(Window(?!_(Glow|Frame))|M_Glass_101|85_Glass|Shop_Glass|LL_(Door_)?Glass|Opera_Glass|Lodge_Glass|Car_Glass|M_Glass_(Dark|Blue|Teal)|Dome_Glass|Greenhouse_Glass|Museum_Glass|Canopy_Glass|Tower_Glass|Skylight)/;
const TOWERS = /M_Glass_101|85_Glass/;
export const isWindow = (m) => m.isMeshStandardMaterial && WINDOWS.test(m.name);
/** a patch (look.js, patchMaterial): this glass is lit from inside at night, some panes brighter, some dark */
export function windowLight(material) {
  if (TOWERS.test(material.name)) return towerLight(material);
  const soft = material.transparent || material.opacity < 1;
  const cell = '1.1, 0.95';
  return {
    key: `win${soft ? 's' : ''}${cell}`,
    apply(shader) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      if ( uDay[1].w > 0.004 ) {
        vec3 pw = cameraPosition + transpose( mat3( viewMatrix ) ) * ( -vViewPosition );
        ${soft
          ? 'totalEmissiveRadiance += vec3( 1.0, 0.72, 0.38 ) * 0.42 * uDay[1].w;'
          : `vec2 pc = floor( vec2( pw.x + pw.z * 1.3, pw.y ) / vec2( ${cell} ) );
        float on = dnHash( pc ), hue = dnHash( pc + 7.7 );
        totalEmissiveRadiance += mix( vec3( 1.0, 0.66, 0.26 ), vec3( 1.0, 0.86, 0.6 ), hue ) * ( on < 0.68 ? 0.5 + 0.45 * hue : 0.05 ) * uDay[1].w;`}
      }`);
    },
  };
}

/** 台北 101 and 高雄 85 大樓: fine rows of small windows, storey over storey, that melt into a soft glow further off; light
 *  that washes up each of 101's eight tiers from its lower edge, and the edges themselves as thin lines. (Until 2026-12-29
 *  big random panes, which looked like a heap of glowing squares.) */
const TIER = { base: 5.157, high: 1.287, top: 15.47 }; // 101's eight flared tiers, units above 0 (zone_jiannan.py: taipei_101)
function towerLight(material) {
  const tall = /101/.test(material.name);
  const dark = /Dark/.test(material.name);
  return {
    key: `tower${tall ? 1 : 0}${dark ? 1 : 0}`,
    apply(shader) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      if ( uDay[1].w > 0.004 ) {
        vec3 pw = cameraPosition + transpose( mat3( viewMatrix ) ) * ( -vViewPosition );
        vec3 nw = normalize( transpose( mat3( viewMatrix ) ) * normal );
        float side = smoothstep( 0.8, 0.5, abs( nw.y ) ); // walls, not roofs
        const vec3 WARM = vec3( 1.0, 0.76, 0.42 );
        const vec3 COOL = vec3( 0.42, 0.86, 0.8 );
        vec3 lit = vec3( 0.0 );
        ${dark
          ? tall
            ? `lit = pw.y > ${TIER.top.toFixed(2)} ? mix( COOL, WARM, 0.35 ) * 0.62 : pw.y > 4.6 ? WARM * 0.85 : WARM * 0.42;`
            : `float wide = ( abs( nw.x ) > abs( nw.z ) ? pw.z : pw.x ) / 0.3; // tall panes behind the bands: lounges, shops
        float fx = fwidth( wide );
        float pane = 1.0 - smoothstep( 0.8 - fx, 0.8 + fx, abs( fract( wide ) - 0.5 ) * 2.0 );
        lit = WARM * mix( pane, 0.75, smoothstep( 0.35, 1.0, fx ) ) * ( 0.3 + 0.18 * dnHash( vec2( floor( wide ), 2.0 ) ) ) * ( 1.0 - 0.45 * fract( pw.y * 1.19 ) );`
          : `float storey = pw.y / 0.161, wide = ( abs( nw.x ) > abs( nw.z ) ? pw.z : pw.x ) / 0.21;
        float fy = fwidth( storey ), fx = fwidth( wide );
        float row = 1.0 - smoothstep( 0.52 - fy, 0.52 + fy, abs( fract( storey ) - 0.5 ) * 2.0 );
        float pane = 1.0 - smoothstep( 0.78 - fx, 0.78 + fx, abs( fract( wide ) - 0.5 ) * 2.0 );
        float some = dnHash( vec2( floor( wide ), floor( storey ) ) );
        float win = row * pane * ( some < 0.5 ? 0.7 + 0.6 * some : 0.1 );
        win = mix( win, 0.22, smoothstep( 0.35, 1.0, max( fy, fx ) ) ); // too far off to tell them apart
        lit = mix( WARM, vec3( 1.0, 0.9, 0.7 ), dnHash( vec2( floor( wide ) + 3.0, floor( storey ) ) ) ) * win * 0.62;
        ${tall
          ? `float t = ( pw.y - ${TIER.base.toFixed(3)} ) / ${TIER.high.toFixed(3)};
        lit += mix( COOL, WARM, 0.25 ) * ( t > 0.0 ? exp( -3.4 * fract( t ) ) * 0.4 : exp( -2.2 * max( 0.0, t + 2.73 ) ) * 0.3 );`
          : 'lit += mix( COOL, WARM, 0.3 ) * ( exp( -0.9 * max( 0.0, pw.y - 1.6 ) ) * 0.25 + smoothstep( 12.6, 14.2, pw.y ) * 0.45 );'}`}
        totalEmissiveRadiance += lit * side * uDay[1].w;
      }`);
    },
  };
}

// ---------------------------------------------------------------- halos
const HALO_VERT = /* glsl */ `
attribute vec3 aCol; attribute float aSize; attribute float aSeed;
uniform float uOn, uPx, uT; varying vec3 vC; varying float vK;
void main() {
  vec4 v = modelViewMatrix * vec4( position, 1.0 );
  float d = max( 0.3, -v.z );
  v.xyz *= 1.0 - min( 0.4, 0.35 / d );                     // a little nearer than the lamp, or it would hide half of it
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp( aSize * uPx / d, 2.5, 420.0 ) * step( 0.01, uOn );
  vK = uOn * ( 0.93 + 0.07 * sin( uT * 2.3 + aSeed * 40.0 ) ) * smoothstep( 210.0, 90.0, d );
  vC = aCol;
}`;
const HALO_FRAG = /* glsl */ `
varying vec3 vC; varying float vK;
void main() {
  float r = length( gl_PointCoord - 0.5 ) * 2.0;
  if ( r > 1.0 ) discard;
  float a = pow( 1.0 - r, 2.4 ) * 0.5 + smoothstep( 0.2, 0.0, r ) * 0.55;
  gl_FragColor = vec4( vC * a * vK, 0.0 );
  #include <colorspace_fragment>
}`;
const HALO = { uOn: { value: 0 }, uPx: { value: 900 }, uT: { value: 0 } };
let haloMat = null;
/** glowing points: list of [x, y, z, size, colour]; a THREE.Points to put into the scene, or on something that moves */
export function halo(list) {
  haloMat ??= new THREE.ShaderMaterial({ uniforms: HALO, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const g = new THREE.BufferGeometry();
  const c = new THREE.Color();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((p) => p.slice(0, 3)), 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(list.map((p) => p[3]), 1));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(list.flatMap((p) => c.set(p[4]).toArray()), 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(list.map((_, i) => (i * 0.618) % 1), 1));
  const o = new THREE.Points(g, haloMat);
  o.frustumCulled = false;
  o.renderOrder = 5;
  o.castShadow = o.receiveShadow = false;
  o.userData.halo = true;
  return o;
}

// ---------------------------------------------------------------- the clock
const S = new THREE.Vector3();
const S2 = new THREE.Vector3();

export class DayNight {
  /** sky: src/sky.js's uniforms; sea: { sky, sun } the sea's own mirrored sky and the sun on it (water.js) */
  constructor({ scene, sun, sunDir, sky, clouds, post, sea, walk, island, lights, uplights = [], beams = [], toast }) {
    Object.assign(this, { scene, sun, sunDir, sky, clouds, post, sea, walk, toast });
    this.hour = START;
    this.rush = null; // running ahead to this hour (may be past 24)
    this.forced = 0; // 1: held in daylight (a hands-on scene, the opening)
    this.w = Object.fromEntries(ORDER.map((k) => [k, k === 'day' ? 1 : 0]));
    this.now = Object.fromEntries(FIELDS.map((k) => [k, LOOKS.day[k].clone()]));
    this.told = false;
    this.bake(lights, uplights);
    this.moving(island);
    this.light(beams);
    const want = new URLSearchParams(location.search).get('time'); // ?time=night or ?time=17.8: for checking
    const h = want === null ? NaN : (NAMED[want] ?? Number(want));
    this.stay = Number.isFinite(h); // and the clock stands still
    if (this.stay) this.hour = h;
  }

  /** draw something as it looks by day, whatever the time on the island is (travel.js) */
  asDay(draw) {
    const now = DAY_BUF.slice();
    const line = this.post?.uniforms.uLine.value.clone();
    DAY[0].set(...LOOKS.day.shade.toArray(), 0);
    DAY[1].set(1, 1, 1, 0);
    DAY[2].set(...LOOKS.day.high.toArray(), 0);
    DAY[5].set(0, 0, 0, 0);
    if (line) this.post.uniforms.uLine.value.copy(LOOKS.day.line);
    draw();
    DAY_BUF.set(now);
    if (line) this.post.uniforms.uLine.value.copy(line);
  }

  /** the light of all lamps on the ground, 0.25 units a cell */
  bake(lights, uplights) {
    const { x0, y0, res, nx, ny } = this.walk;
    const W = nx, H = ny;
    const sum = new Float32Array(W * H * 3);
    const high = new Float32Array(W * H);
    const weight = new Float32Array(W * H);
    const c = new THREE.Color();
    const z0 = -(y0 + ny * res); // three's z of the last row
    const stamp = (x, y, z, r, k, col) => {
      c.set(col);
      const m = Math.max(c.r, c.g, c.b, 1e-3);
      const ci = (x - x0) / res;
      const cj = (z - z0) / res;
      const n = r / res;
      for (let j = Math.max(0, Math.ceil(cj - n)); j <= Math.min(H - 1, cj + n); j++) {
        for (let i = Math.max(0, Math.ceil(ci - n)); i <= Math.min(W - 1, ci + n); i++) {
          const d2 = ((i - ci) ** 2 + (j - cj) ** 2) / (n * n);
          if (d2 >= 1) continue;
          const v = k * (1 - d2) ** 2.6;
          const q = j * W + i;
          sum[q * 3] += (c.r / m) * v;
          sum[q * 3 + 1] += (c.g / m) * v;
          sum[q * 3 + 2] += (c.b / m) * v;
          high[q] += y * v;
          weight[q] += v;
        }
      }
    };
    const glow = [];
    for (const [x, y, z, a, col] of lights) {
      const ground = this.walk.height(x, -y);
      const s = Math.sqrt(a);
      const near = z - ground < 4.5;
      if (near) stamp(x, z, -y, Math.min(4.6, 2.5 + s * 1.1), Math.min(1, 0.55 + s * 0.35), mixWarm(col));
      glow.push([x, z, -y, Math.min(2.6, 0.75 + s * 0.9), mixWarm(col)]);
    }
    for (const [x, y, z, r, k, col] of uplights) stamp(x, z, -y, r, k, col);
    const data = new Uint8Array(W * H * 4);
    for (let q = 0; q < W * H; q++) {
      for (let k = 0; k < 3; k++) data[q * 4 + k] = 255 * Math.sqrt(Math.min(1, sum[q * 3 + k] / 2.2));
      data[q * 4 + 3] = weight[q] ? Math.min(255, Math.max(0, (high[q] / weight[q] / HIGH) * 255)) : 0;
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    LAMPS[0].dispose();
    LAMPS[0] = tex;
    DAY[3].set(x0, z0, 1 / (nx * res), 1 / (ny * res));
    this.group = new THREE.Group();
    this.group.name = 'Night';
    if (glow.length) this.group.add(halo(glow));
    this.scene.add(this.group);
    this.lamps = glow.length;
  }

  /** lights on what moves: headlights, ships, the train, the Ferris wheel, the lighthouse */
  moving(island) {
    const on = (o, list) => {
      if (!o) return;
      const h = halo(list);
      // the points are in the model's own axes (three's: Blender x, z, -y)
      o.add(h);
    };
    const box = (o) => {
      const b = new THREE.Box3();
      o.updateWorldMatrix(true, true);
      const inv = o.matrixWorld.clone().invert();
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.geometry.computeBoundingBox();
        b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      return b;
    };
    const cars = [];
    const names = [];
    island.traverse((o) => {
      if (/^(Z7_Play_Car_\d+|Z7_Play_Truck|Z4_Train_Engine|Sea_(Ferry|Fishing_Boat_\d+|Sailboat_\d+|Whale_Watcher)|Z3_Lake_Boat_\d+|Z1_Miramar_Wheel_Rotor|Z8_Balloon_\d+)$/.test(o.name)) names.push(o);
    });
    for (const o of names) {
      const b = box(o);
      const y = b.min.y + (b.max.y - b.min.y) * 0.42;
      if (/Car|Truck|Engine/.test(o.name)) {
        const w = (b.max.z - b.min.z) * 0.32;
        cars.push(o);
        on(o, [[b.max.x, y, -w, 1.5, '#ffe9b8'], [b.max.x, y, w, 1.5, '#ffe9b8'], [b.min.x, y, -w, 0.8, '#ff5a3c'], [b.min.x, y, w, 0.8, '#ff5a3c']]);
      } else if (/^Sea_/.test(o.name)) {
        const L = b.max.x - b.min.x;
        const n = Math.max(3, Math.round(L / 1.4));
        const list = [[(b.min.x + b.max.x) / 2, b.max.y, 0, 1.6, '#fff0c8']];
        for (let i = 0; i < n; i++) list.push([b.min.x + (L * (i + 0.5)) / n, b.min.y + (b.max.y - b.min.y) * (/Sail/.test(o.name) ? 0.2 : 0.45), 0, 1.3, i % 3 ? '#ffd58a' : '#ffb36b']);
        on(o, list);
      } else if (/Lake_Boat/.test(o.name)) on(o, [[0, b.max.y, 0, 1.3, '#ffc070']]);
      else if (/Balloon/.test(o.name)) on(o, [[0, b.min.y + (b.max.y - b.min.y) * 0.45, 0, (b.max.y - b.min.y) * 1.5, '#ff9a4a'], [0, b.min.y + (b.max.y - b.min.y) * 0.18, 0, 1.4, '#ffd070']]);
      else {
        // the wheel: bulbs of four colours along the rim and the spokes, about its axle
        const R = Math.min(b.max.y, (b.max.x - b.min.x) / 2) * 0.93;
        const thin = b.max.z - b.min.z;
        const list = [];
        const col = ['#ff6f91', '#ffd24a', '#6fd6ff', '#b08cff'];
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          for (const s of [-1, 1]) list.push([Math.cos(a) * R, Math.sin(a) * R, s * thin * 0.3, 1.1, col[(i >> 1) % 4]]);
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          for (const q of [0.3, 0.52, 0.74]) list.push([Math.cos(a) * R * q, Math.sin(a) * R * q, thin * 0.3, 0.8, '#fff1c4'], [Math.cos(a) * R * q, Math.sin(a) * R * q, -thin * 0.3, 0.8, '#fff1c4']);
        }
        on(o, list);
        this.wheel = R;
      }
    }
  }

  /** the lighthouses: a beam that sweeps over the sea. list of [x, y, z] (three's) */
  light(list) {
    this.beams = list.map(([x, y, z], i) => {
      const o = new THREE.Mesh(beamGeometry(), new THREE.ShaderMaterial({
        uniforms: { uOn: HALO.uOn },
        vertexShader: 'attribute float aK; varying float vK; varying vec3 vN; varying vec3 vP; void main() { vK = aK; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vP = p.xyz; gl_Position = projectionMatrix * p; }',
        // soft at the rim: where one looks along the cone's skin there is little light in the way
        fragmentShader: 'uniform float uOn; varying float vK; varying vec3 vN; varying vec3 vP; void main() { float rim = abs( dot( normalize( vN ), normalize( vP ) ) ); gl_FragColor = vec4( vec3( 1.0, 0.9, 0.62 ) * vK * vK * rim * rim * smoothstep( 1.0, 9.0, length( vP ) ) * 0.36 * uOn, 0.0 ); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }));
      o.position.set(x, y, z);
      o.rotation.y = i * 1.3;
      o.frustumCulled = false;
      o.renderOrder = 4;
      this.group.add(o, halo([[x, y, z, 5, '#ffe9b0']]));
      return o;
    });
  }

  get night() {
    return this.w.night;
  }

  /** the darkest hours */
  get deep() {
    return !this.stay && this.rush === null && (this.hour > 23.6 || this.hour < 3);
  }

  /** how many pixels one unit is, at a distance of one */
  get px() {
    return HALO.uPx.value;
  }

  /** run ahead to an hour, or to 'day', 'dusk', 'night', 'dawn': the sun flies across the sky */
  go(to) {
    this.stay = false;
    let h = NAMED[to] ?? to;
    if (h <= this.hour + 0.05) h += 24;
    this.rush = h;
    this.fast = Math.max(2.2, (h - this.hour) / 3.2); // hours a second
  }

  /** right now (the big clock's slider) */
  set(hour) {
    this.stay = false;
    this.rush = null;
    this.hour = ((hour % 24) + 24) % 24;
  }

  /** the shares of the looks at this hour */
  shares(hour) {
    const { w } = this;
    for (const k of ORDER) w[k] = 0;
    const i = KEYS.findIndex(([h], n) => n && hour <= h);
    const [h0, a] = KEYS[i - 1];
    const [h1, b] = KEYS[i];
    const x = THREE.MathUtils.smoothstep(hour, h0, h1);
    w[a] += 1 - x;
    w[b] += x;
    for (const k of ORDER) w[k] *= 1 - this.forced;
    w.day += this.forced;
  }

  /** hero: the visitor's place (its small light); hold: keep daylight */
  update(dt, hero, hold) {
    if (this.rush !== null) {
      this.hour += dt * this.fast;
      if (this.hour >= this.rush) (this.hour = this.rush), (this.rush = null);
    } else if (!this.stay && !hold) this.hour += dt / PACE.findLast(([h]) => this.hour >= h)[1];
    if (this.hour >= 24) {
      this.hour -= 24;
      if (this.rush !== null) this.rush -= 24;
    }
    this.forced += ((hold ? 1 : 0) - this.forced) * Math.min(1, dt * 2.6);
    if (this.forced < 0.002) this.forced = 0;
    this.shares(this.hour);
    const { w } = this;
    // colours
    for (const f of FIELDS) {
      const c = this.now[f];
      let r = 0, g = 0, b = 0;
      for (const q of ORDER) (r += LOOKS[q][f].r * w[q]), (g += LOOKS[q][f].g * w[q]), (b += LOOKS[q][f].b * w[q]);
      c.r = r;
      c.g = g;
      c.b = b;
    }
    const n = this.now;
    sunAt(this.hour, S);
    if (this.forced) S.lerp(sunAt(10.5, S2), this.forced).normalize();
    const { sky, sea } = this;
    sky.top.value.copy(n.top);
    sky.band.value.copy(n.band);
    sky.horizon.value.copy(n.horizon);
    sky.below.value.copy(n.below);
    sky.glow.value.copy(n.glow);
    sky.lit.value = n.lit.r;
    sky.night.value = w.night;
    sky.sun.value.copy(S);
    if (sea) {
      sea.sky.copy(n.sea);
      sea.sun.value.copy(S);
      sea.glow.value.copy(n.glow);
      // the path of light on the water: broad and faint by day, a burning road at sunset, gone at night
      sea.path.value = (0.18 * w.day + 0.6 * w.morning + 0.8 * w.golden + w.sunset + 0.5 * w.after + 0.7 * w.dawn) * THREE.MathUtils.smoothstep(S.y, -0.12, 0.02);
    }
    this.scene.fog.color.copy(n.horizon);
    this.clouds.uTop.value.copy(n.cloudTop);
    this.clouds.uBottom.value.copy(n.cloudBottom);
    if (this.post) this.post.uniforms.uLine.value.copy(n.line);
    const lamps = ORDER.reduce((s, k) => s + LAMP[k] * w[k], 0);
    DAY[0].set(n.shade.r, n.shade.g, n.shade.b, w.night);
    DAY[1].set(n.mid.r, n.mid.g, n.mid.b, lamps);
    DAY[2].set(n.high.r, n.high.g, n.high.b, 0);
    if (hero) DAY[4].set(hero.x, hero.y + 0.75, hero.z, 0.34);
    HALO.uOn.value = lamps * 0.85;
    HALO.uT.value += dt;
    // the sun goes down, the moon comes up: in between there is no light with a direction
    this.sun.intensity = Math.abs(1 - 2 * w.night) * (w.night > 0.5 ? 1.7 : 2.1);
    if (w.night > 0.5) this.sunDir.copy(MOONLIGHT);
    else this.sunDir.copy(S).setY(Math.max(S.y, LOW)).normalize();
    for (const b of this.beams) {
      b.rotation.y += dt * 0.55;
      b.visible = lamps > 0.01;
    }
    if (w.night > 0.6 && !this.told) {
      this.told = true;
      if (!hold) this.toast?.('天黑了，島上亮起燈。去<b>平溪天燈廣場</b>放天燈吧', 6);
    }
  }

  /** once per picture: how many pixels a halo of one unit has at a distance of one */
  size(camera, height) {
    HALO.uPx.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
}

/** a lamp's colour as light: warmer and less yellow-green than the bulb is painted */
function mixWarm(col) {
  const c = new THREE.Color(col);
  const h = {};
  c.getHSL(h);
  if (h.h > 0.08 && h.h < 0.2) c.set('#ffb45c');
  return `#${c.getHexString()}`;
}

function beamGeometry() {
  const pos = [];
  const k = [];
  const nor = [];
  const L = 34;
  for (const s of [1, -1]) {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const P = (q, x, r) => [s * x, Math.sin(q) * r * 0.55 - x * 0.03, Math.cos(q) * r];
      pos.push(...P(a, 0.3, 0.16), ...P(b, 0.3, 0.16), ...P(b, L, 3.2), ...P(a, 0.3, 0.16), ...P(b, L, 3.2), ...P(a, L, 3.2));
      const N = (q) => [0, Math.sin(q) / 0.55, Math.cos(q)];
      nor.push(...N(a), ...N(b), ...N(b), ...N(a), ...N(b), ...N(a));
      k.push(1, 1, 0, 1, 0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1));
  return g;
}
