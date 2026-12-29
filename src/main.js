import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WalkMap } from './walkmap.js';
import { createCharacter } from './character.js';
import { Cast } from './cast.js';
import { KINDS } from './animals.js';
import { Controls, TOUCH } from './controls.js';
import { Labels } from './labels.js';
import { dressIsland, FADE, nameOf } from './look.js';
import { WATERCOLOR, WC, installWashes, WatercolorPost, noLines, noLinesWhere, ownWhere } from './watercolor.js';
import { loadVegetation } from './vegetation.js';
import { Grass } from './grass.js';
import { dressWater, SEA_SKY } from './water.js';
import { DayNight, installNight, MOON, fresh } from './daynight.js';
import { Butterflies } from './butterflies.js';
import { Clouds } from './clouds.js';
import { Petals } from './petals.js';
import { loadNature } from './scatter.js';
import { WIND } from './wind.js';
import { Intro } from './intro.js';
import { StoryGuide } from './stories.js';
import { Ending } from './ending.js';
import { Minimap } from './minimap.js';
import { Sound } from './sound.js';
import { Play } from './play.js';
import { Motion } from './motion.js';
import { People } from './people.js';
import { Interact } from './interact.js';
import { Guides } from './guides.js';
import { QUESTS } from './quests.js';
import { Walkers } from './walkers.js';
import { Ships } from './ships.js';
import { Music } from './music.js';
import { Bikes } from './bike.js';
import { Social } from './social.js';
import { Travel } from './travel.js';
import { Lanterns } from './lanterns.js';
import { World } from './world.js';
import './style.css';

// the look: picture-book watercolour like the Blender renders (default), or ?style=kode for the earlier
// Kode Clubs / Coastal World look; the P key switches (src/watercolor.js)
if (WATERCOLOR) installWashes();
installNight(); // evening, night, lamps and windows (src/daynight.js)

// Taiwan Butterfly Park, web test version: the whole island from Blender (public/models/taiwan_park.glb,
// made by 02_專案資料/taiwan_scripts/export_web.py) and a character to walk round it.

// sky: Kode Clubs / Coastal World style, a clear blue overhead fading to a soft pale haze at the horizon;
// the fog is the horizon colour, so far hills melt into the sky
// (watercolour: a pale cerulean wash overhead that thins out to bare paper at the horizon)
const SKY_TOP = new THREE.Color(WATERCOLOR ? '#9fcbe8' : '#6fb8ea');
const SKY_HORIZON = new THREE.Color(WATERCOLOR ? '#f6f0e1' : '#dff1f4');
const SKY_BELOW = new THREE.Color(WATERCOLOR ? '#f6f0e1' : '#eaf6f3'); // below the horizon, past the sea's edge
const SKY_NIGHT = { value: 0 }; // 1: stars and moon
const SKY_DIM = { value: 0 }; // 1: fireworks in the sky, the stars pale
const WALK_SPEED = 3.2; // units per second (1 unit = 2 m): game pace, not real walking pace
const RUN_SPEED = 6.5;
const BASE = import.meta.env.BASE_URL;

// ---------------------------------------------------------------- renderer, scene, lights
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, WATERCOLOR ? WC.maxRatio : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = WATERCOLOR ? THREE.NoToneMapping : THREE.NeutralToneMapping; // Blender's "Standard" view
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const post = WATERCOLOR ? new WatercolorPost(renderer) : null; // brush patches, pencil outlines, paper

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(SKY_HORIZON, 40, 140);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

// near plane 0.12 (was 0.05): far more depth precision, so flat roads and paving on the grass stop flickering
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 600);

function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON }, below: { value: SKY_BELOW }, night: SKY_NIGHT, dim: SKY_DIM, moon: { value: MOON }, uT: WIND.time },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 below; uniform float night; uniform float dim; uniform vec3 moon; uniform float uT; varying vec3 vDir;
      float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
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
        vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.55, h), 0.8)) : mix(horizon, below, smoothstep(0.0, -0.3, h));
        if (night > 0.01 && h > -0.02) {
          float up = smoothstep(0.02, 0.22, h) * night * night;
          c += vec3(1.0, 0.95, 0.82) * (stars(dir, 19.0, 0.3, 0.085) * 1.9 + stars(dir, 40.0, 0.2, 0.12) * 0.9) * up * (1.0 - 0.75 * dim);
          float m = dot(dir, moon), r = acos(clamp(m, -1.0, 1.0));
          float disc = smoothstep(0.062, 0.057, r);
          vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0)));
          vec2 at = vec2(dot(dir - moon, side), dot(dir - moon, cross(side, moon))) / 0.06;
          float mare = smoothstep(0.42, 0.2, length(at - vec2(-0.3, 0.25))) * 0.5 + smoothstep(0.34, 0.16, length(at - vec2(0.25, -0.2))) * 0.4 + smoothstep(0.24, 0.1, length(at - vec2(0.32, 0.42))) * 0.4;
          c = mix(c, vec3(1.0, 0.94, 0.76) * (1.25 - 0.28 * mare), disc * night);
          c += vec3(0.62, 0.66, 0.8) * exp(-r * 9.0) * 0.4 * night;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}
const sky = makeSky();
scene.add(sky);

// bright sky light from above, green bounce from below, one warm sun: the soft daylight of the references
scene.add(new THREE.HemisphereLight('#e4f2ff', '#7fa35c', 1.35));
// the sun comes from the south-west and above, like WC_Sun in the Blender watercolour stage
const SUN_DIR = new THREE.Vector3(-11, 22, 15).normalize();
const sun = new THREE.DirectionalLight('#fff0d8', 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 3;
sun.shadow.camera.left = sun.shadow.camera.bottom = -28;
sun.shadow.camera.right = sun.shadow.camera.top = 28;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// puffy clouds drifting with the wind, a sea of clouds under the island, and their shadows on the park
const clouds = new Clouds(SUN_DIR, SKY_HORIZON);
scene.add(clouds.group);

const labels = new Labels(scene, document.body);
const controls = new Controls(camera, renderer.domElement);

// the park's meaning (docs/08): a story card per zone and a "next stop" guide, after an opening that shows
// the whole island. ?intro=0, or ?at=… (the P key, checking a spot) skips the opening
let stories = null;
let ending = null; // "你也可以" once every zone card has been seen (src/ending.js)
let minimap = null; // the whole island in a corner, M for a big map (src/minimap.js)
let sound = null; // wind, sea, running water, birds, footsteps and chimes, all synthesised (src/sound.js)
let motion = null; // the Ferris wheel, the wind turbines, the 阿里山 train, boats and balloons (src/motion.js)
let play = null; // the hands-on scene of each zone, the guide's mission (src/play.js, src/plays.js)
let cast = null; // which of the six animals the visitor is (src/cast.js, src/animals.js)
let people = null; // everybody on the island but the visitor (src/people.js)
let guides = null; // the nine who give the butterfly missions (src/guides.js, src/quests.js)
let walkers = null; // those who stroll along the roads (src/walkers.js)
let ships = null; // round and round the island (src/ships.js)
let music = null; // the big loudspeaker (src/music.js)
let bikes = null; // the public bicycles (src/bike.js)
let social = null; // 團隊小山丘 and its statues (src/social.js, src/settings.js)
let travel = null; // jumping from place to place on the big map (src/travel.js)
let daynight = null; // morning, evening, night and the lamps (src/daynight.js)
let world = null; // every zone before and after its mission (src/world.js)
let lanterns = null; // sky lanterns, fireworks and fireflies at night (src/lanterns.js)
let interact = null; // the button at whatever is near, and the E key (src/interact.js)
let waterBuf = null;
const toast = document.getElementById('toast');
function showToast(html, secs) {
  toast.innerHTML = html;
  toast.classList.add('on');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('on'), secs * 1000);
}
const intro = new Intro(camera, scene, labels, controls, () => {
  stories.enabled = true;
  document.getElementById('guide').classList.add('on');
  showToast(TOUCH ? '前面的<b>蝶蝶</b>在等你：按住畫面走過去，再點牠上面的「說話」' : '前面的<b>蝶蝶</b>在等你：走過去按 <b>E</b> 說話，接第一個蝴蝶任務', 8);
  if (TOUCH) setTimeout(() => document.getElementById('help').classList.add('hidden'), 14000); // a small screen: out of the way again
});

// ---------------------------------------------------------------- loading
const loadingEl = document.getElementById('loading');
const fill = loadingEl.querySelector('.fill');
const msg = loadingEl.querySelector('.msg');

function loadIsland() {
  const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  return new Promise((resolve, reject) => {
    loader.load(
      `${BASE}models/taiwan_park.glb`,
      (gltf) => resolve(gltf.scene),
      (e) => {
        if (e.total) fill.style.width = `${Math.round((e.loaded / e.total) * 90)}%`;
      },
      reject,
    );
  });
}

const params = new URLSearchParams(location.search);
let walk;
let hero;
let grass = null;
let butterflies = null;
let petals = null;
let scatter = null;
let heading = Math.PI; // the character's facing, radians (local +z turned by this round y)
let ready = false;
const whereEl = document.querySelector('#hud .where');
const posEl = document.querySelector('#help .pos');
posEl.hidden = !import.meta.env.DEV; // where one is in Blender: for us, not for the visitors of the published page

async function start() {
  const bin = (name) => fetch(`${BASE}data/${name}`).then((r) => r.arrayBuffer());
  const json = (name) => fetch(`${BASE}data/${name}`).then((r) => r.json());
  const [island, wm, plants, lawn, water, flock, blooms, kit, scenes, ways, lights, gates] = await Promise.all([
    loadIsland(),
    WalkMap.load(`${BASE}data/`),
    loadVegetation(`${BASE}data/vegetation.json`),
    bin('grass.bin'),
    bin('water.bin'),
    json('butterflies.json'),
    json('flowers.json'),
    params.get('scatter') !== '0' ? loadNature(`${BASE}data/nature.json`) : null,
    json('play.json'),
    json('ways.json'),
    json('lights.json'),
    json('gates.json'),
    labels.load(`${BASE}data/labels.json`),
  ]);
  msg.textContent = '準備場景…';
  await new Promise((r) => setTimeout(r, 30)); // let the message show before the heavy step
  controls.blockers = dressIsland(island);
  dressWater(island, wm, water, SKY_HORIZON);
  waterBuf = water;
  scene.add(island, plants);
  // pencil outlines would turn tiny things into brown specks (Blender leaves them out the same way)
  if (WATERCOLOR) noLinesWhere(island, (o) => /Butterflies/.test(nameOf(o)));
  ownWhere(island, (o) => /Balloon|Z5_Before_Survey|Z5_Play_Dam_Outline|Z7_Play_(Car|Cones|Truck)|Butterflies/.test(nameOf(o)), fresh);
  const lawnBytes = new Uint8Array(lawn);
  if (kit) {
    // rocks, mushrooms, stumps, logs, wildflowers, palms from the .blend (03b_Nature_Kit; ?scatter=0 leaves
    // them out). The walk map and grass.bin already allow for them
    scatter = kit;
    scene.add(kit.group);
    if (WATERCOLOR) noLinesWhere(kit.group, (o) => /Wildflower/.test(o.name));
  }
  if (params.get('grass') !== '0') {
    // ?grass=0 turns the grass off (to compare speed)
    grass = new Grass(wm, lawnBytes);
    scene.add(grass.mesh);
    if (WATERCOLOR) noLines(grass.mesh.material);
  }
  if (params.get('bfly') !== '0') {
    // ?bfly=0 leaves the butterflies out (to compare speed)
    butterflies = new Butterflies(wm, flock);
    scene.add(butterflies.mesh);
    if (WATERCOLOR) noLines(butterflies.mesh.material);
  }
  if (params.get('petals') !== '0') {
    // ?petals=0 leaves the petals out
    petals = new Petals(wm, blooms);
    scene.add(petals.mesh);
    if (WATERCOLOR) noLines(petals.mesh.material);
  }
  walk = wm;

  const me = [params.get('me'), localStorage.getItem('park-me'), 'bear'].find((k) => KINDS.includes(k)); // ?me=cat: begin as another animal; else the one chosen last time
  hero = createCharacter(me);
  cast = new Cast({ kind: me, shoot, sound: () => sound, onPick: (kind) => (hero.userData.become(kind), localStorage.setItem('park-me', kind)) });
  cast.can = () => !(intro.busy || play.busy || guides.busy || guides.bookOpen || travel.busy || social.open || lanterns.busy);
  // start at the entrance, or at ?at=x,y,deg (Blender coordinates; deg is a compass bearing, 0 = north,
  // 90 = east), e.g. ?at=-17,30,0 — handy for comparing the same view before and after a change
  let [sx, sy] = wm.spawn;
  let bearing = 0;
  const at = params.get('at');
  if (at) {
    const [ax, ay, ad] = at.split(',').map(Number);
    const p = wm.nearestWalkable(ax, -ay);
    if (p) (sx = p.x), (sy = -p.z);
    if (Number.isFinite(ad)) bearing = ad;
  }
  heading = Math.PI - THREE.MathUtils.degToRad(bearing);
  hero.position.set(sx, wm.height(sx, -sy), -sy);
  hero.rotation.y = heading;
  scene.add(hero);
  controls.groundAt = (x, z) => wm.height(x, z);
  controls.snap(hero.position, heading);

  stories = new StoryGuide(labels.zones);
  ending = new Ending(intro, stories);
  stories.onComplete = () => ending.show();
  sound = new Sound(wm, waterBuf);
  stories.onShow = () => sound.chime('card');
  play = new Play({ scene, island, data: scenes, camera, controls, labels, butterflies, walk: wm, sound, fade: FADE });
  if (WATERCOLOR) noLines(play.loose.mesh.material);
  world = play.world = new World({ play, labels, butterflies, walk: wm, gates, scene, noLines: WATERCOLOR ? noLines : null });
  play.photo = (eye, w, h) => shoot(scene, eye, w, h);
  stories.status = (zone) => world.status(zone);
  motion = new Motion(island, scenes.zones._moving);

  // lit from below at night: the buildings and landmarks (their labels' places)
  const uplights = labels.items.filter((l) => /main|landmark/.test(l.kind) && !/瀑布|女王頭|三仙台|花田|神木|斷橋/.test(l.el.textContent)).map(({ obj: { position: p } }) => [p.x, -p.z, wm.height(p.x, p.z) + 0.6, 4.4, 0.5, '#ffb566']);
  daynight = new DayNight({ scene, sun, sunDir: SUN_DIR, sky: { top: SKY_TOP, horizon: SKY_HORIZON, below: SKY_BELOW, night: SKY_NIGHT }, clouds: clouds.uniforms, post, sea: SEA_SKY, walk: wm, island, lights, uplights, toast: showToast });
  daynight.can = () => !(intro.busy || play.busy || guides.busy || guides.bookOpen || travel.busy || social.open || cast.open || lanterns.busy);

  // ---- people, ships, music, bicycles, links and the map (2026-12-27)
  const extras = scenes.zones._extras ?? {};
  const setHeading = (h, k = 1) => (heading += Math.atan2(Math.sin(h - heading), Math.cos(h - heading)) * k);
  interact = new Interact(camera);
  travel = new Travel({ controls });
  people = new People();
  scene.add(people.group);
  guides = new Guides({ scene, camera, controls, walk: wm, people, play, travel, labels, sound, interact, toast: showToast, noLines: WATERCOLOR ? noLines : null, setHeading, goTo: (key) => goTo(places.find((p) => p.key === key)) });
  guides.hero = hero;
  walkers = new Walkers({ people, walk: wm, ways, camera });
  walkers.dark = () => daynight.night > 0.6;
  if (scenes.zones._moving?.ships) {
    ships = new Ships(island, scenes.zones._moving.ships);
    scene.add(ships.group);
  }
  music = new Music({ island, scene, sound, data: extras.speaker, interact, toast: showToast });
  bikes = new Bikes({ island, walk: wm, controls, interact, toast: showToast, data: extras, getHero: () => hero, setHeading, sound, lawn: lawnBytes });
  social = new Social({ data: extras, interact, sound });
  lanterns = new Lanterns({ scene, island, data: extras.lantern, walk: wm, interact, daynight, sound, toast: showToast, camera, controls, getHero: () => hero, setHeading, labels });
  const places = makePlaces(ways, extras, wm);
  minimap = new Minimap(stories, places, goTo);
  stories.calm = places.filter((p) => p.kind === 'team').map((p) => ({ x: p.x, z: p.z, r: 7 }));
  // the story card's button leads to the zone's guide, who gives the mission
  const guideOf = (zone) => guides.list.find((g) => g.q.zone === zone);
  stories.setPlay((zone) => guideOf(zone) && `找${guideOf(zone).q.name}接任務：${guideOf(zone).q.title}`, (zone) => (bikes.off(true), guides.talk(guideOf(zone).q.key)));
  ending.onShow = () => sound.chime('ending');
  fill.style.width = '100%';
  ready = true;
  loadingEl.classList.add('done');
  if (params.get('intro') !== '0' && !at && params.get('ending') !== '1') intro.start();
  else {
    stories.enabled = true;
    document.getElementById('guide').classList.add('on');
    if (params.get('ending') === '1') {
      // ?ending=1: check the ending without walking all eight zones
      for (const s of stories.stops) stories.seen.add(s.zone);
      stories.completed = true;
      ending.show();
    }
  }
}

// ---------------------------------------------------------------- places on the big map
/** where one can jump to: the butterfly homes, the other named places, 團隊小山丘 and the bicycle stations. arrive: [x, z,
 *  heading] where the visitor comes down */
function makePlaces(ways, extras, wm) {
  const out = [];
  const spots = ways.ways.flatMap((w) => w.pts.map(([x, y]) => ({ x, z: -y }))).filter((p) => wm.open(p.x, p.z) > 0.95 && !wm.solidAt(p.x, p.z));
  /** a place on a road from which (x, z) is seen, best about far units away */
  const view = (x, z, far) => {
    let best = null;
    let bs = Infinity;
    for (const p of spots) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > 30) continue;
      let hill = 0; // the ground in between must not hide it
      const y = wm.height(p.x, p.z);
      for (let k = 0.15; k < 0.8; k += 0.13) hill = Math.max(hill, wm.height(p.x + (x - p.x) * k, p.z + (z - p.z) * k) - y - 0.7);
      const s = Math.abs(d - far) + hill * 6;
      if (s < bs) (bs = s), (best = p);
    }
    return best && [best.x, best.z, Math.atan2(x - best.x, z - best.z)];
  };
  for (const z of labels.zones) {
    const g = guides.list.find((q) => q.q.zone === z.zone);
    const stop = stories.stops.find((s) => s.zone === z.zone);
    out.push({
      key: g?.q.key ?? z.zone, name: stop?.name ?? z.zh, zone: z.zone, x: z.x, z: z.z, kind: stop ? 'stop' : 'zone', color: z.color || '#e17945', wings: g?.q.wings,
      line: stop ? `${stop.butterfly[0]}的家・${stop.next}` : g ? `${g.q.name}在這裡等你` : '看看風景，歇歇腳',
      done: g && (() => g.done),
      arrive: g ? () => guides.before(g) : () => (z.zone === 'S1_Yilan' ? [53.9, -80.3, Math.atan2(z.x - 53.9, z.z + 80.3)] : view(z.x, z.z, 7)), // 宜蘭: the museum from the coast road
    });
  }
  // north to south would jump about: the entrance first, then the stops in story order, then the two views
  const order = (p) => (p.key === 'entrance' ? -1 : p.kind === 'stop' ? stories.stops.findIndex((s) => s.zone === p.zone) : 50);
  out.sort((a, b) => order(a) - order(b));
  if (extras.team) {
    const [x, y] = extras.team.at;
    out.push({ key: 'team', name: '團隊小山丘', x, z: -y, kind: 'team', color: '#7d68c8', wings: 'crow', line: '五座雕像，認識我們', arrive: () => view(x, -y, 4.6) });
  }
  if (extras.lantern) {
    const [x, y] = extras.lantern.at;
    out.push({ key: 'lantern', name: '平溪天燈廣場', x, z: -y, kind: 'night', color: '#e8813a', wings: 'tiger', line: '晚上可以放天燈和煙火', arrive: () => view(x, -y, 4.2) });
  }
  const where = { entrance: '入口', sunmoon: '日月潭', taipei: '台北', fuyuan: '花東' };
  for (const s of extras.stations ?? []) {
    const [x, y] = s.at;
    out.push({ key: `bike_${s.key}`, name: `單車站・${where[s.key] ?? s.key}`, x: s.desk[0], z: -s.desk[1], kind: 'bike', color: '#3f9a8a', wings: 'tiger', line: '借一台蝴蝶單車，免費', arrive: () => [x + 1.2 * Math.cos(s.face), -(y + 1.2 * Math.sin(s.face)), Math.PI / 2 + s.face + Math.PI] });
  }
  return out;
}

/** off to a place of the map, under a wash of paper and butterflies */
function goTo(place) {
  if (!place || travel.busy || intro.busy || play.busy || guides.busy || lanterns.busy) return;
  travel.go(place, () => {
    bikes.off(true);
    const [x, z, h] = place.arrive() ?? [place.x, place.z, heading];
    const p = walk.walkable(x, z) && !walk.solidAt(x, z) ? { x, z } : walk.nearestWalkable(x, z);
    if (!p) return;
    hero.position.set(p.x, walk.height(p.x, p.z), p.z);
    heading = h;
    controls.snap(hero.position, heading);
    if (stories.open) stories.hide();
  });
}

start().catch((err) => {
  console.error(err);
  msg.textContent = `載入失敗：${err.message ?? err}`;
});

// ---------------------------------------------------------------- per frame
const clock = new THREE.Clock();

function step(dt) {
  const riding = bikes.driving;
  const free = !(intro.busy || play.busy || guides.busy || guides.bookOpen || travel.busy || social.open || cast.open || lanterns.busy); // the visitor may move and do things
  const dir = free && !riding ? controls.direction(hero.position) : { x: 0, z: 0 };
  const running = controls.is('run') || dir.far;
  let speed = 0;
  if (dir.x || dir.z) {
    const want = Math.atan2(dir.x, dir.z);
    let diff = want - heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    heading += diff * Math.min(1, dt * 12);
    const dist = (running ? RUN_SPEED : WALK_SPEED) * dt;
    speed = walk.move(hero.position, dir.x * dist, dir.z * dist, dt) / Math.max(dt, 1e-4);
  }
  if (riding) {
    bikes.update(dt, free); // the bicycle carries the visitor along
    heading = riding.h;
    speed = Math.abs(riding.v);
    hero.userData.animate(dt, 0, bikes.rider);
  } else {
    bikes.update(dt, free);
    if (guides.state === 'walk') speed = guides.heroSpeed ?? 0; // stepping up to a guide
    hero.rotation.set(0, heading, 0);
    const floor = walk.height(hero.position.x, hero.position.z);
    hero.position.y += (floor - hero.position.y) * Math.min(1, dt * 18);
    hero.userData.animate(dt, speed);
  }
  hero.visible = !play.busy; // not in the picture (or in the traffic) of a hands-on scene

  controls.update(dt, hero.position, heading, speed > 0.3);
  intro.update(dt); // the opening's aerial view and fly-down override the chase camera
  play.update(dt); // and so does a hands-on scene
  world.update(dt, camera.position);
  guides.update(dt, hero, free && stories.enabled); // and a talk
  lanterns.size(daynight.px);
  SKY_DIM.value = lanterns.fire.lit ?? 0;
  lanterns.update(dt, hero.position, free && stories.enabled); // and looking up at a lantern
  walkers.update(dt, guides.picture ?? lanterns.picture ?? { x: hero.position.x, z: hero.position.z, r: bikes.room, face: free && !riding && stories.enabled });
  people.update(dt);
  travel.update(dt);
  camera.updateMatrixWorld();
  interact.update(hero.position, free && !riding && stories.enabled);
  // (in a hands-on scene the character is not what the camera looks at: no tube cleared toward it)
  if (play.busy) FADE.head.value.set(0, 0, 1);
  else FADE.head.value.set(hero.position.x, hero.position.y + 0.45, hero.position.z).applyMatrix4(camera.matrixWorldInverse);
  // the shadow box follows the character (centred a little ahead, where the camera looks)
  if (play.busy) sun.target.position.copy(play.focus);
  else sun.target.position.set(hero.position.x + Math.sin(heading) * 12, hero.position.y, hero.position.z + Math.cos(heading) * 12);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 60);
  daynight.update(dt, hero.visible ? hero.position : null, play.busy || intro.busy);
  daynight.size(camera, renderer.domElement.height);
  sky.position.copy(camera.position);
  WIND.time.value += dt;
  clouds.update(dt);
  motion.update(dt, camera);
  ships?.update(dt);
  if (grass) grass.update(dt, camera, hero.position);
  if (butterflies) butterflies.update(dt, camera, hero.position);
  if (petals) petals.update(dt, hero.position);
  stories.fast = Boolean(riding) && Math.abs(riding.v) > 3;
  if (free) stories.update(dt, hero.position, controls.yaw); // not while the camera is up in the air
  minimap.update(dt, hero.position, controls.yaw);
  sound.night = daynight.night;
  if (butterflies) butterflies.awake = 1 - 0.72 * daynight.night; // most of them sleep at night
  sound.update(dt, intro.busy ? camera.position : hero.position, riding ? 0 : speed, controls.yaw, intro.busy);
  music.update(dt, hero.position, controls.yaw, play.busy || guides.busy);
}

/** a small picture of a scene, in the same style, as a data URL */
function shoot(what, eye, wide, high = wide) {
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(wide, high, false);
  post?.setSize(wide, high);
  if (post) post.render(what, eye);
  else renderer.render(what, eye);
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = high;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0, wide, high);
  renderer.setPixelRatio(ratio);
  resize();
  return c.toDataURL('image/webp', 0.9);
}

let hudTimer = 0;
function hud(dt) {
  hudTimer -= dt;
  if (hudTimer > 0) return;
  hudTimer = 0.25;
  const hill = minimap?.places.find((p) => (p.kind === 'team' || p.kind === 'night') && Math.hypot(p.x - hero.position.x, p.z - hero.position.z) < 7);
  const zone = hill?.name ?? stories?.open?.name ?? labels.zoneAt(hero.position.x, hero.position.z); // the same name as on the open card
  whereEl.textContent = zone ? `目前位置：${zone}` : '目前位置：主路上';
  posEl.textContent = `Blender 座標 x ${hero.position.x.toFixed(1)}, y ${(-hero.position.z).toFixed(1)}`;
}

function draw() {
  if (post) post.render(scene, camera);
  else renderer.render(scene, camera);
  labels.render(camera, intro.busy ? Infinity : 40); // chase view: only names within 40 units, or the horizon fills with labels
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (ready) {
    step(dt);
    hud(dt);
  }
  draw();
});

/** let secs of park time pass at once, then draw (checking a scene from the console; also works in a hidden tab) */
async function skip(secs, dt = 1 / 30) {
  for (let t = 0; t < secs; t += dt) {
    step(dt);
    await null; // the scenes' scripts go on between frames
  }
  draw();
}

// ---------------------------------------------------------------- window and keys
function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (post) post.setSize(window.innerWidth, window.innerHeight);
  labels.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyL') labels.toggle();
  if (e.code === 'KeyH') document.getElementById('help').classList.toggle('hidden');
  if (e.code === 'KeyP' && hero) {
    // switch watercolour <-> Kode look: reload the page in the other style, standing on the same spot
    const q = new URLSearchParams(location.search);
    if (WATERCOLOR) q.set('style', 'kode');
    else q.delete('style');
    const bearing = (THREE.MathUtils.radToDeg(Math.PI - heading) % 360 + 360) % 360;
    q.set('me', hero.userData.kind);
    q.set('at', `${hero.position.x.toFixed(1)},${(-hero.position.z).toFixed(1)},${Math.round(bearing)}`);
    location.search = q.toString();
  }
});

// for checking in the browser console
window.park = { skip, get ready() { return ready; }, scene, camera, controls, renderer, clouds, post, intro, get stories() { return stories; }, get ending() { return ending; }, get minimap() { return minimap; }, get sound() { return sound; }, get play() { return play; }, get motion() { return motion; }, get people() { return people; }, get cast() { return cast; }, get guides() { return guides; }, get walkers() { return walkers; }, get ships() { return ships; }, get music() { return music; }, get bikes() { return bikes; }, get social() { return social; }, get travel() { return travel; }, get interact() { return interact; }, get daynight() { return daynight; }, get world() { return world; }, get lanterns() { return lanterns; }, goTo, get hero() { return hero; }, get walk() { return walk; }, get grass() { return grass; }, get butterflies() { return butterflies; }, get petals() { return petals; }, get scatter() { return scatter; } };
