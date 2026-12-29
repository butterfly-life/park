import * as THREE from 'three';

// Picture-book watercolour (繪本水彩風), the look of the Blender renders (02_專案資料/taiwan_scripts/
// s5_watercolor.py), redone for the web:
//
//  1. every lit material (three's MeshStandardMaterial) is painted as washes instead of being lit: the
//     light it receives picks a tint from lavender shade -> its own colour -> warm paper highlight, with
//     wobbly wash edges, pigment grain and darker pooling where a form turns away (= NG_Watercolor)
//  2. a full-screen pass flattens the picture into brushed patches (Kuwahara filter, 30% of the detail
//     kept), draws soft brown pencil outlines round shapes (= Freestyle) and lays it on watercolour paper
//
// The page starts in this style; ?style=kode (or the P key) brings back the Kode Clubs / Coastal World look.

export const STYLE = new URLSearchParams(location.search).get('style') === 'kode' ? 'kode' : 'watercolor';
export const WATERCOLOR = STYLE === 'watercolor';

// the same numbers as s5_watercolor.py where there is one
export const WC = {
  shadow: '#C3B4E2',    // lavender wash in the shade, never grey (SHADOW)
  highlight: '#FFF7E8', // warm paper-white on the lit side (HIGHLIGHT)
  paperTint: 0.18,      // how much paper-white shows through every wash (PAPER_TINT)
  line: '#7A5A4A',      // soft brown pencil (LINE)
  lineAlpha: 0.9,
  // light reaching a surface (1 = white ground in full sun) -> wash: at `lo` and below the full lavender
  // shade, at `hi` the warm highlight (Blender maps 0..1.6 of its own sun; these fit the page's lights)
  lightLo: 0.3,
  lightHi: 1.05,
  bleed: 0.35,          // how far the noise pushes the wash edges (Bleed_Amount)
  pooling: 0.25,        // darker pigment where a form turns away (Edge_Pooling)
  kuwahara: 1.5,        // brush patch size, pixels per sample step (3 x 3 samples per quarter)
  keep: 0.3,            // detail brought back after the brush filter (Detail_Keep)
  edge: 0.22,           // an outline where the depth jumps by more than this share of the distance
                        // (lower: also the balls inside a tree crown get outlined, as brown squiggles)
  maxRatio: 1.5,        // pixel ratio cap: the brush filter blurs fine pixels anyway, and it saves time
};

const lin = (hex) => new THREE.Color(hex); // three turns hex (sRGB) into linear colour
const v3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;

// ---------------------------------------------------------------- 1. washes on every lit material
const WASH_COMMON = /* glsl */ `
#if defined( STANDARD ) && !defined( WC_OFF )
#define WC_LUMA vec3( 0.2126, 0.7152, 0.0722 )
float wcHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float wcNoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( wcHash( i ), wcHash( i + vec3( 1, 0, 0 ) ), f.x ),
                   mix( wcHash( i + vec3( 0, 1, 0 ) ), wcHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( wcHash( i + vec3( 0, 0, 1 ) ), wcHash( i + vec3( 1, 0, 1 ) ), f.x ),
                   mix( wcHash( i + vec3( 0, 1, 1 ) ), wcHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float wcFbm( vec3 p ) {
  return wcNoise( p ) * 0.55 + wcNoise( p * 2.03 + 7.1 ) * 0.3 + wcNoise( p * 4.1 + 3.3 ) * 0.15;
}
#endif
`;

function washChunk() {
  return /* glsl */ `
#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif

#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif

#if defined( STANDARD ) && !defined( WC_OFF )
{
  // where this fragment is in the world: the wash noise stays put on the ground while walking
  vec3 wcW = cameraPosition + transpose( mat3( viewMatrix ) ) * ( -vViewPosition );
  // how much light reaches it (sun, sky, cloud and tree shadows), whatever its own colour
  float wcLight = dot( totalDiffuse, WC_LUMA ) / max( dot( diffuseColor.rgb, WC_LUMA ), 1e-4 );
  float wcT = clamp( ( wcLight - ${WC.lightLo.toFixed(3)} ) / ${(WC.lightHi - WC.lightLo).toFixed(3)}, 0.0, 1.0 )
            + ( wcFbm( wcW * 0.9 ) - 0.5 ) * ${WC.bleed.toFixed(3)};
  // two soft washes: lavender shade -> the colour itself -> warm paper highlight
  vec3 wcRamp = mix( mix( ${v3(lin(WC.shadow))}, vec3( 1.0 ), smoothstep( 0.2, 0.4, wcT ) ),
                     ${v3(lin(WC.highlight))}, smoothstep( 0.4, 0.9, wcT ) );
  // diluted pigment: the paper glows through
  vec3 wcCol = mix( diffuseColor.rgb, ${v3(lin(WC.highlight))}, ${WC.paperTint.toFixed(3)} ) * wcRamp;
  wcCol *= mix( 0.95, 1.03, wcNoise( wcW * 14.0 ) );                   // pigment granulation (lighter than Blender:
                                                                       // the walking camera sees walls up close)
  float wcFacing = 1.0 - pow( abs( dot( normalize( normal ), geometryViewDir ) ), 0.7 );
  wcCol = mix( wcCol, wcCol * wcCol, wcFacing * ${WC.pooling.toFixed(3)} ); // pooling at the turning edge
  #ifdef WC_SPEC
    wcCol += totalSpecular * 0.2;                                      // water: a few sun glints left as bare paper
  #endif
  gl_FragColor = vec4( wcCol + totalEmissiveRadiance, diffuseColor.a ); // lamps keep their glow
  #if defined( WC_NOLINE ) && defined( OPAQUE )
    gl_FragColor.a = 0.0;                                              // tells the outline pass: no pencil here
  #endif
}
#else
gl_FragColor = vec4( outgoingLight, diffuseColor.a );
#endif
`;
}

/** paint every MeshStandardMaterial as watercolour washes; call before anything is drawn */
export function installWashes() {
  THREE.ShaderChunk.common += WASH_COMMON;
  THREE.ShaderChunk.opaque_fragment = washChunk();
}

/** no pencil outlines round this material (grass blades, butterflies, petals: they would turn into specks) */
export function noLines(material) {
  material.defines = { ...material.defines, WC_NOLINE: '' };
  material.needsUpdate = true;
}

/** no outlines on the meshes under root whose name passes test */
export const noLinesWhere = (root, test) => ownWhere(root, test, noLines);

/** give the meshes under root whose name passes test copies of their materials, changed by change(material) */
export function ownWhere(root, test, change) {
  const copies = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !test(o)) return;
    if (!copies.has(o.material)) {
      const c = o.material.clone();
      c.onBeforeCompile = o.material.onBeforeCompile; // keep its shader patches
      c.customProgramCacheKey = o.material.customProgramCacheKey;
      change(c);
      copies.set(o.material, c);
    }
    o.material = copies.get(o.material);
  });
  return copies.size;
}

/** keep the sun glints (water) */
export function keepGlints(material) {
  material.defines = { ...material.defines, WC_SPEC: '' };
  material.needsUpdate = true;
}

// ---------------------------------------------------------------- 2. brush, pencil, paper
const POST_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

const POST_FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;          // one pixel in uv
uniform vec2 uClip;           // camera near, far
uniform vec2 uFog;            // outlines fade out with the fog
uniform vec3 uLine;
uniform float uLineAlpha;
uniform float uStep;          // brush sample step, pixels
uniform float uKeep;
uniform float uEdge;
uniform float uScale;         // pixel ratio: paper grain and pencil wobble keep their size on screen
varying vec2 vUv;

float invZ( vec2 uv ) {       // 1 / distance: changes linearly across a flat surface on screen
  float d = texture2D( tDepth, uv ).x;
  return ( uClip.y - d * ( uClip.y - uClip.x ) ) / ( uClip.x * uClip.y );
}
float hash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise2( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash2( i ), hash2( i + vec2( 1, 0 ) ), f.x ), mix( hash2( i + vec2( 0, 1 ) ), hash2( i + vec2( 1, 1 ) ), f.x ), f.y );
}

// Kuwahara: of the four quarters round a pixel, take the average of the calmest one -> flat brushed patches
vec3 brush( vec2 uv ) {
  vec3 best = vec3( 0.0 );
  float bestVar = 1e9;
  for ( int q = 0; q < 4; q++ ) {
    vec2 dir = vec2( q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0 ) * uTexel * uStep * uScale;
    vec3 m = vec3( 0.0 ), s = vec3( 0.0 );
    for ( int j = 0; j < 3; j++ ) {
      for ( int i = 0; i < 3; i++ ) {
        vec3 c = texture2D( tColor, uv + dir * vec2( i, j ) ).rgb;
        m += c;
        s += c * c;
      }
    }
    m /= 9.0;
    vec3 v = s / 9.0 - m * m;
    float var = v.r + v.g + v.b;
    if ( var < bestVar ) { bestVar = var; best = m; }
  }
  return best;
}

void main() {
  vec4 src = texture2D( tColor, vUv );
  vec3 col = mix( brush( vUv ), src.rgb, uKeep );

  // pencil: on the near side of a jump in depth (a silhouette), with a slightly shaky hand
  vec2 fc = gl_FragCoord.xy / uScale;
  vec2 uv = vUv + ( vec2( noise2( fc * 0.07 ), noise2( fc * 0.07 + 19.3 ) ) - 0.5 ) * 1.0 * uTexel * uScale;
  float w0 = invZ( uv );
  float jump = 0.0;
  // in each of four directions, compare with the pixels 1, 2 and 3 steps away on both sides; it only counts
  // when the far side stays far for two steps in a row, so a 1-pixel crack of sky between the balls of a
  // tree crown is not outlined (Blender drops strokes under 12 pixels for the same reason)
  vec2 px = uTexel * uScale;
  vec2 dirs[4] = vec2[4]( vec2( px.x, 0.0 ), vec2( 0.0, px.y ), px, vec2( px.x, -px.y ) );
  for ( int d = 0; d < 4; d++ ) {
    float j1 = 2.0 * w0 - invZ( uv + dirs[d] ) - invZ( uv - dirs[d] );
    float j2 = 2.0 * w0 - invZ( uv + dirs[d] * 2.0 ) - invZ( uv - dirs[d] * 2.0 );
    float j3 = 2.0 * w0 - invZ( uv + dirs[d] * 3.0 ) - invZ( uv - dirs[d] * 3.0 );
    jump = max( jump, max( min( j1, j2 ), min( j2, j3 ) ) );
  }
  float dist = 1.0 / w0;
  float line = smoothstep( uEdge, uEdge * 2.0, jump / w0 )
             * step( 0.5, src.a )                              // grass, butterflies, petals: no outline
             * ( 1.0 - smoothstep( uFog.x, uFog.y, dist ) )
             * ( 0.75 + 0.25 * noise2( fc * 0.15 ) );           // pressure varies along the stroke
  col = mix( col, uLine, line * uLineAlpha );

  // cold-press paper: blotchy low frequencies plus fine tooth, grey 0.86..1, a touch warm
  float p = noise2( fc / 300.0 ) * 0.35 + noise2( fc / 90.0 + 3.1 ) * 0.25 + noise2( fc / 24.0 + 7.7 ) * 0.2
          + noise2( fc / 6.0 + 1.3 ) * 0.12 + noise2( fc / 2.0 + 5.9 ) * 0.08;
  float v = 0.86 + 0.14 * clamp( ( p - 0.2 ) / 0.6, 0.0, 1.0 );
  col = min( col, vec3( 1.0 ) ) * vec3( v, v * 0.995, v * 0.975 );

  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}
`;

export class WatercolorPost {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.target.depthTexture = new THREE.DepthTexture(1, 1);
    this.target.depthTexture.type = THREE.UnsignedIntType;
    this.uniforms = {
      tColor: { value: this.target.texture },
      tDepth: { value: this.target.depthTexture },
      uTexel: { value: new THREE.Vector2() },
      uClip: { value: new THREE.Vector2(0.1, 600) },
      uFog: { value: new THREE.Vector2(40, 140) },
      uLine: { value: lin(WC.line) },
      uLineAlpha: { value: WC.lineAlpha },
      uStep: { value: WC.kuwahara },
      uKeep: { value: WC.keep },
      uEdge: { value: WC.edge },
      uScale: { value: 1 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: POST_VERTEX,
      fragmentShader: POST_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  setSize(width, height) {
    const r = this.renderer.getPixelRatio();
    const w = Math.round(width * r);
    const h = Math.round(height * r);
    this.target.setSize(w, h);
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.uniforms.uScale.value = r;
  }

  render(scene, camera) {
    const u = this.uniforms;
    u.uClip.value.set(camera.near, camera.far);
    if (scene.fog) u.uFog.value.set(scene.fog.near, scene.fog.far);
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }
}
