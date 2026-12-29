import * as THREE from 'three';
import { WATERCOLOR, WC } from './watercolor.js';

// Day and night (2026-12-28). A day on the island takes about ten minutes: daylight, a red evening, a blue night, dawn.
// The button at the top (or T) goes on to the next one. All colours of the sky, the clouds, the water, the washes and the
// pencil are mixed here from one table (LOOKS); the lights themselves hardly change, so nothing gets muddy.
//
// Light at night comes from three places:
//   1. a map of the island's ground with the light of every lamp, lantern and shop window (public/data/lights.json, made
//      by export_web.py from the glowing materials of the .blend), read by the shader of everything that stands near it;
//   2. windows that light up, one here, one there (material names, WINDOWS);
//   3. a soft glow round each lamp, and round what drives, sails and turns (halo()).
//
// The same shader also paints a zone dry and pale until its mission is done (DRY, src/world.js).

const LEN = { day: 300, dusk: 55, night: 230, dawn: 45 }; // seconds
const ORDER = ['day', 'dusk', 'night', 'dawn'];
const NAMES = { day: '白天', dusk: '黃昏', night: '夜晚', dawn: '清晨' };
const TOTAL = ORDER.reduce((s, k) => s + LEN[k], 0);
const START = { day: 0, dusk: LEN.day, night: LEN.day + LEN.dusk, dawn: LEN.day + LEN.dusk + LEN.night };
const TURN = 16; // seconds in which one runs into the next

const lin = (hex) => new THREE.Color(hex);
const mul = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
// ramp: what the washes multiply a colour by in the shade, at rest, in the light (watercolor.js; day = its own values)
const LOOKS = {
  day: {
    top: lin(WATERCOLOR ? '#9fcbe8' : '#6fb8ea'), horizon: lin(WATERCOLOR ? '#f6f0e1' : '#dff1f4'), below: lin(WATERCOLOR ? '#f6f0e1' : '#eaf6f3'),
    cloudTop: lin('#ffffff'), cloudBottom: lin('#cddcec'), sea: lin('#86c4ec'), line: lin(WC.line),
    shade: WATERCOLOR ? lin(WC.shadow) : mul(1, 1, 1), mid: mul(1, 1, 1), high: WATERCOLOR ? lin(WC.highlight) : mul(1, 1, 1),
  },
  dusk: {
    top: lin('#7f8ccb'), horizon: lin('#ffbd8c'), below: lin('#f3a98d'),
    cloudTop: lin('#ffe3c4'), cloudBottom: lin('#c78fb4'), sea: lin('#eba58f'), line: lin('#6b4650'),
    shade: mul(0.36, 0.27, 0.52), mid: mul(0.9, 0.66, 0.6), high: mul(1.05, 0.8, 0.56),
  },
  night: {
    top: lin('#1a2150'), horizon: lin('#42528f'), below: lin('#2c3a72'),
    cloudTop: lin('#5b69a6'), cloudBottom: lin('#303c74'), sea: lin('#2f4384'), line: lin('#262449'),
    shade: mul(0.055, 0.075, 0.2), mid: mul(0.13, 0.18, 0.4), high: mul(0.25, 0.34, 0.62),
  },
  dawn: {
    top: lin('#9fb9e6'), horizon: lin('#ffd8c2'), below: lin('#f6d3c6'),
    cloudTop: lin('#fff1e6'), cloudBottom: lin('#d3bbd6'), sea: lin('#d9bfd0'), line: lin('#75545a'),
    shade: mul(0.42, 0.38, 0.62), mid: mul(0.88, 0.8, 0.82), high: mul(1.02, 0.88, 0.78),
  },
};
const FIELDS = Object.keys(LOOKS.day);
const SUN = { day: [-11, 22, 15], dusk: [-24, 8.5, 9], dawn: [23, 9, 8], moon: [13, 21, 11] };
export const MOON = new THREE.Vector3(-0.42, 0.42, -0.8).normalize(); // where the moon stands in the sky: north-west, seen on the way in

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
  if (WATERCOLOR) {
    const v3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
    const swap = (a, b) => {
      if (!C.opaque_fragment.includes(a)) throw new Error(`daynight: washes changed: ${a}`);
      C.opaque_fragment = C.opaque_fragment.replace(a, b);
    };
    swap(`mix( ${v3(lin(WC.shadow))}, vec3( 1.0 ), smoothstep( 0.2, 0.4, wcT ) )`, 'mix( uDay[0].rgb, uDay[1].rgb, smoothstep( 0.2, 0.4, wcT ) )');
    swap(`${v3(lin(WC.highlight))}, smoothstep( 0.4, 0.9, wcT ) );`, `uDay[2].rgb, smoothstep( 0.4, 0.9, wcT ) );
  wcRamp += dnLamps( wcW, normalize( transpose( mat3( viewMatrix ) ) * normal ) );`);
    swap('wcCol += totalSpecular * 0.2;', 'wcCol += totalSpecular * mix( 0.2, 0.1, uDay[0].w );');
  } else {
    C.opaque_fragment = C.opaque_fragment.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', /* glsl */ `
#ifdef STANDARD
  {
    vec3 dnW = cameraPosition + transpose( mat3( viewMatrix ) ) * ( -vViewPosition );
    vec3 dnC = outgoingLight - totalEmissiveRadiance;
    dnC = dnC * mix( vec3( 1.0 ), uDay[1].rgb, 1.0 ) + diffuseColor.rgb * dnLamps( dnW, normalize( transpose( mat3( viewMatrix ) ) * normal ) ) * 0.8;
    outgoingLight = dnC + totalEmissiveRadiance;
  }
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
  }
}

// ---------------------------------------------------------------- windows
const WINDOWS = /(Window(?!_(Glow|Frame))|M_Glass_101|85_Glass|Shop_Glass|LL_(Door_)?Glass|Opera_Glass|Lodge_Glass|Car_Glass|M_Glass_(Dark|Blue|Teal)|Dome_Glass|Greenhouse_Glass|Museum_Glass|Canopy_Glass|Tower_Glass|Skylight)/;
const TOWERS = /101|85_/;
export const isWindow = (m) => m.isMeshStandardMaterial && WINDOWS.test(m.name);
/** a patch (look.js, patchMaterial): this glass is lit from inside at night, some panes brighter, some dark */
export function windowLight(material) {
  const soft = material.transparent || material.opacity < 1;
  const cell = TOWERS.test(material.name) ? '0.62, 0.5' : '1.1, 0.95';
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
export class DayNight {
  constructor({ scene, sun, sunDir, sky, clouds, post, sea, walk, island, lights, uplights = [], toast }) {
    Object.assign(this, { scene, sun, sunDir, sky, clouds, post, walk, toast });
    this.sea = sea; // the sea's own mirrored sky (water.js)
    this.t = 0;
    this.rush = null; // running ahead to this moment
    this.forced = 0; // 1: held in daylight (a hands-on scene, the opening)
    this.hold = false;
    this.w = { day: 1, dusk: 0, night: 0, dawn: 0 };
    this.now = Object.fromEntries(FIELDS.map((k) => [k, LOOKS.day[k].clone()]));
    this.onChange = null;
    this.told = false;
    this.bake(lights, uplights);
    this.moving(island);
    this.button = document.getElementById('time');
    this.button?.addEventListener('click', () => {
      this.next();
      this.button.blur();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyT' && !e.repeat && this.can()) this.next();
    });
    const want = new URLSearchParams(location.search).get('time'); // ?time=night: for checking
    if (want in START) this.t = START[want] + TURN * 0.5 + (want === 'day' ? 60 : 1);
    this.stay = want in START; // and the clock stands still
    this.label();
  }

  can() {
    return true; // main.js says when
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
    // the lighthouse's beam sweeps over the sea
    const tower = island.getObjectByName('Z0_Eluanbi_Lighthouse');
    if (tower) {
      const b = new THREE.Box3().setFromObject(tower);
      const top = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y - 0.95, (b.min.z + b.max.z) / 2);
      this.beam = new THREE.Mesh(beamGeometry(), new THREE.ShaderMaterial({
        uniforms: { uOn: HALO.uOn },
        vertexShader: 'attribute float aK; varying float vK; void main() { vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'uniform float uOn; varying float vK; void main() { gl_FragColor = vec4( vec3( 1.0, 0.9, 0.62 ) * vK * vK * 0.3 * uOn, 0.0 ); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }));
      this.beam.position.copy(top);
      this.beam.frustumCulled = false;
      this.beam.renderOrder = 4;
      this.group.add(this.beam, halo([[top.x, top.y, top.z, 5, '#ffe9b0']]));
    }
  }

  get night() {
    return this.w.night;
  }

  /** the darkest hour: the second half of the night */
  get deep() {
    return this.w.night > 0.9 && !this.stay && this.rush === null && this.t % TOTAL > START.night + LEN.night * 0.45;
  }

  /** how many pixels one unit is, at a distance of one */
  get px() {
    return HALO.uPx.value;
  }

  /** which one it is: the one with the greatest share */
  get phase() {
    return ORDER.reduce((a, k) => (this.w[k] > this.w[a] ? k : a), 'day');
  }

  /** on to the next: day -> evening -> night -> day (over dawn) */
  next() {
    const at = this.clock(this.rush ?? this.t);
    const to = at === 'day' ? 'dusk' : at === 'dusk' ? 'night' : 'day';
    this.go(to);
  }

  go(to) {
    if (this.stay) this.stay = false;
    let goal = START[to] + TURN * 0.5 + 0.5;
    const base = Math.floor((this.rush ?? this.t) / TOTAL) * TOTAL;
    goal += base;
    if (goal <= this.t) goal += TOTAL;
    // begin just before the change
    const from = to === 'day' ? START.dawn - TURN * 0.5 : START[to] - TURN * 0.5;
    if ((this.t % TOTAL) < from) this.t = base + from;
    this.rush = goal;
    this.label(to);
  }

  clock(t) {
    const s = t % TOTAL;
    return ORDER.reduce((a, k) => (s >= START[k] - TURN * 0.5 ? k : a), s >= TOTAL - TURN * 0.5 ? 'day' : 'day');
  }

  label(to) {
    if (!this.button) return;
    const k = to ?? this.clock(this.t);
    if (this.shown === k) return;
    this.shown = k;
    this.button.textContent = NAMES[k];
    this.button.dataset.time = k;
  }

  /** hero: the visitor's place (its small light); hold: keep daylight */
  update(dt, hero, hold) {
    if (this.rush !== null) {
      this.t = Math.min(this.rush, this.t + dt * 6.5);
      if (this.t >= this.rush) this.rush = null;
    } else if (!this.stay && !hold) this.t += dt;
    if (this.t > TOTAL * 4) this.t -= TOTAL * 4;
    this.forced += ((hold ? 1 : 0) - this.forced) * Math.min(1, dt * 2.6);
    if (this.forced < 0.002) this.forced = 0;
    // shares
    const s = this.t % TOTAL;
    const w = { day: 0, dusk: 0, night: 0, dawn: 0 };
    let k = 'dawn';
    let since = 0;
    for (const q of ORDER) if (s >= START[q] - TURN * 0.5) (k = q), (since = s - START[q] + TURN * 0.5);
    if (s >= TOTAL - TURN * 0.5) (k = 'day'), (since = s - TOTAL + TURN * 0.5);
    else if (k === 'day') since = s + TURN * 0.5;
    const x = THREE.MathUtils.smootherstep(Math.min(1, since / TURN), 0, 1);
    w[k] = x;
    w[ORDER[(ORDER.indexOf(k) + 3) % 4]] += 1 - x;
    for (const q of ORDER) w[q] *= 1 - this.forced;
    w.day += this.forced;
    this.w = w;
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
    this.sky.top.copy(n.top);
    this.sky.horizon.copy(n.horizon);
    this.sky.below.copy(n.below);
    this.sky.night.value = w.night;
    this.scene.fog.color.copy(n.horizon);
    this.clouds.uTop.value.copy(n.cloudTop);
    this.clouds.uBottom.value.copy(n.cloudBottom);
    this.sea?.copy(n.sea);
    if (this.post) this.post.uniforms.uLine.value.copy(n.line);
    const lamps = Math.min(1, w.night + w.dusk * 0.62 + w.dawn * 0.25);
    DAY[0].set(n.shade.r, n.shade.g, n.shade.b, w.night);
    DAY[1].set(n.mid.r, n.mid.g, n.mid.b, lamps);
    DAY[2].set(n.high.r, n.high.g, n.high.b, 0);
    if (hero) DAY[4].set(hero.x, hero.y + 0.75, hero.z, 0.34);
    HALO.uOn.value = lamps * 0.85;
    HALO.uT.value += dt;
    // the sun goes down, the moon comes up: in between there is no light with a direction
    const m = Math.abs(1 - 2 * w.night);
    this.sun.intensity = m * (w.night > 0.5 ? 1.7 : 2.1);
    const d = [0, 0, 0];
    if (w.night > 0.5) SUN.moon.forEach((v, i) => (d[i] = v));
    else {
      const all = w.day + w.dusk + w.dawn;
      for (const q of ['day', 'dusk', 'dawn']) SUN[q].forEach((v, i) => (d[i] += (v * w[q]) / all));
      const late = w.night * 2; // it goes on sinking
      const low = w.dusk >= w.dawn ? SUN.dusk : SUN.dawn;
      low.forEach((v, i) => (d[i] += (v - d[i]) * late));
    }
    this.sunDir.set(...d).normalize();
    if (this.beam) {
      this.beam.rotation.y += dt * 0.55;
      this.beam.visible = lamps > 0.01;
    }
    this.label(this.rush !== null ? this.clock(this.rush) : undefined);
    const p = this.phase;
    if (p !== this.was) {
      if (p === 'night' && !this.told && this.was) {
        this.told = true;
        this.toast?.('天黑了，城市亮起燈。到東北角的<b>平溪天燈廣場</b>，可以放天燈和煙火', 9);
      }
      this.was = p;
      this.onChange?.(p);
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
  const L = 34;
  for (const s of [1, -1]) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const P = (q, x, r) => [s * x, Math.sin(q) * r * 0.55 - x * 0.03, Math.cos(q) * r];
      pos.push(...P(a, 0.3, 0.16), ...P(b, 0.3, 0.16), ...P(b, L, 3.2), ...P(a, 0.3, 0.16), ...P(b, L, 3.2), ...P(a, L, 3.2));
      k.push(1, 1, 0, 1, 0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1));
  return g;
}
