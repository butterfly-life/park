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
import { WC, installWashes, WatercolorPost, noLines, noLinesWhere, ownWhere } from './watercolor.js';
import { loadVegetation } from './vegetation.js';
import { Grass } from './grass.js';
import { dressWater, SEA_SKY } from './water.js';
import { DayNight, installNight, fresh } from './daynight.js';
import { makeSky, SKY } from './sky.js';
import { Butterflies, useWings } from './butterflies.js';
import { Clouds } from './clouds.js';
import { Petals } from './petals.js';
import { loadNature } from './scatter.js';
import { WIND } from './wind.js';
import { Intro } from './intro.js';
import { StoryGuide } from './stories.js';
import { Ending } from './ending.js';
import { Minimap } from './minimap.js';
import { Sound } from './sound.js';
import { Soundscape } from './soundscape.js';
import { Play } from './play.js';
import { Motion } from './motion.js';
import { People } from './people.js';
import { Interact } from './interact.js';
import { Guides } from './guides.js';
import { QUESTS } from './quests.js';
import { Walkers } from './walkers.js';
import { Pools } from './traits.js';
import { Ships } from './ships.js';
import { Music } from './music.js';
import { Hud } from './hud.js';
import { Bikes } from './bike.js';
import { Social } from './social.js';
import { Travel } from './travel.js';
import { Lanterns } from './lanterns.js';
import { World } from './world.js';
import { BigClock } from './clock.js';
import { Rides } from './rides.js';
import './style.css';

installWashes(); // the look: picture-book watercolour like the Blender renders (src/watercolor.js)
installNight(); // evening, night, lamps and windows (src/daynight.js)

// Taiwan Butterfly Park, web test version: the whole island from Blender (public/models/taiwan_park.glb,
// made by 02_專案資料/taiwan_scripts/export_web.py) and a character to walk round it.

const WALK_SPEED = 3.2; // units per second (1 unit = 2 m): game pace, not real walking pace
const RUN_SPEED = 6.5;
const BASE = import.meta.env.BASE_URL;

// ---------------------------------------------------------------- renderer, scene, lights
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, WC.maxRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // Blender's "Standard" view
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const post = new WatercolorPost(renderer); // brush patches, pencil outlines, paper

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(SKY.horizon.value.clone(), 40, 140);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

// near plane 0.12 (was 0.05): far more depth precision, so flat roads and paving on the grass stop flickering
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 600);

const sky = makeSky();
scene.add(sky);

// bright sky light from above, green bounce from below, one warm sun: the soft daylight of the references
scene.add(new THREE.HemisphereLight('#e4f2ff', '#7fa35c', 1.35));
// where its light comes from: the sun travels, at night it is the moon (daynight.js)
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
const clouds = new Clouds(SUN_DIR, SKY.horizon.value);
scene.add(clouds.group);

const labels = new Labels(scene, document.body);
const controls = new Controls(camera, renderer.domElement);

// the park's meaning (docs/08): the mission card with a story per zone, after an opening that shows the whole island.
// ?intro=0, or ?at=x,y,deg (checking a spot) skips the opening
let stories = null;
let ending = null; // "你也可以" once every zone card has been seen (src/ending.js)
let minimap = null; // the whole island in a corner, a click for the big map (src/minimap.js)
let soundscape = null; // what makes them, and where it stands (src/soundscape.js)
let sound = null; // wind, sea, running water, birds, footsteps and chimes, all synthesised (src/sound.js)
let motion = null; // the Ferris wheel, the wind turbines, the 阿里山 train, boats and balloons (src/motion.js)
let play = null; // the hands-on scene of each zone, the guide's mission (src/play.js, src/plays.js)
let cast = null; // which of the six animals the visitor is (src/cast.js, src/animals.js)
let people = null; // everybody on the island but the visitor (src/people.js)
let guides = null; // the nine who give the butterfly missions (src/guides.js, src/quests.js)
let pools = null; // where the salmon swim, rings and drops (src/traits.js)
let walkers = null; // those who stroll along the roads (src/walkers.js)
let ships = null; // round and round the island (src/ships.js)
let music = null; // the big loudspeaker (src/music.js)
let bikes = null; // the public bicycles (src/bike.js)
let social = null; // 團隊小山丘 and our glowing logo (src/social.js, src/settings.js)
let travel = null; // jumping from place to place on the big map (src/travel.js)
let daynight = null; // morning, evening, night and the lamps (src/daynight.js)
let world = null; // every zone before and after its mission (src/world.js)
let lanterns = null; // sky lanterns, fireworks and fireflies at night (src/lanterns.js)
let interact = null; // the button at whatever is near (src/interact.js)
let bigClock = null; // sets the time of day (src/clock.js)
let hud = null; // where one is, the small switches, the way to the next stop (src/hud.js)
let rides = null; // the ferry, the lake boat, the balloon, the Ferris wheel (src/rides.js)
let waterBuf = null;
const toast = document.getElementById('toast');
function showToast(html, secs) {
  toast.innerHTML = html;
  toast.classList.add('on');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('on'), secs * 1000);
}
const intro = new Intro(camera, scene, labels, controls, () => {
  stories.begin();
  showToast(TOUCH ? '按住畫面往前走，去找<b>蝶蝶</b>說話' : '按住滑鼠往前走，去找<b>蝶蝶</b>說話', 6);
});

// ---------------------------------------------------------------- loading
const loadingEl = document.getElementById('loading');
const msg = loadingEl.querySelector('.msg');
const ring = loadingEl.querySelector('.ring circle:last-child');
/** k: 0..1 of the island has arrived */
const loaded = (k) => (ring.style.strokeDashoffset = 1 - Math.max(0.04, k));

const ISLAND_BYTES = 11e6; // about, for a server that does not say
function loadIsland() {
  const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  return new Promise((resolve, reject) => {
    loader.load(
      `${BASE}models/taiwan_park.glb`,
      (gltf) => resolve(gltf.scene),
      (e) => {
        loaded(0.92 * Math.min(1, e.loaded / (e.total || ISLAND_BYTES)));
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
async function start() {
  const bin = (name) => fetch(`${BASE}data/${name}`).then((r) => r.arrayBuffer());
  const json = (name) => fetch(`${BASE}data/${name}`).then((r) => r.json());
  const [island, wm, plants, lawn, water, flock, blooms, kit, scenes, ways, lights, gates, wings] = await Promise.all([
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
    json('wings.json'),
    labels.load(`${BASE}data/labels.json`),
  ]);
  loaded(0.96);
  await new Promise((r) => setTimeout(r, 30)); // let the message show before the heavy step
  controls.blockers = dressIsland(island);
  const { surfaces } = dressWater(island, wm, water, SKY.horizon.value);
  // the wings painted after reference photos (02_專案資料/butterfly_art), one picture for all butterflies
  island.traverse((o) => o.isMesh && o.material.name === 'M_Butterfly_Wings' && o.material.map && useWings(wings, o.material.map));
  waterBuf = water;
  scene.add(island, plants);
  // pencil outlines would turn tiny things into brown specks (Blender leaves them out the same way)
  noLinesWhere(island, (o) => /Butterflies/.test(nameOf(o)));
  ownWhere(island, (o) => /Balloon|Z5_Before_Survey|Z5_Play_Dam_Outline|Z7_Play_(Car|Cones|Truck)|Butterflies/.test(nameOf(o)), fresh);
  const lawnBytes = new Uint8Array(lawn);
  if (kit) {
    // rocks, mushrooms, stumps, logs, wildflowers, palms from the .blend (03b_Nature_Kit; ?scatter=0 leaves
    // them out). The walk map and grass.bin already allow for them
    scatter = kit;
    scene.add(kit.group);
    noLinesWhere(kit.group, (o) => /Wildflower/.test(o.name));
  }
  if (params.get('grass') !== '0') {
    // ?grass=0 turns the grass off (to compare speed)
    grass = new Grass(wm, lawnBytes);
    scene.add(grass.mesh);
    noLines(grass.mesh.material);
  }
  if (params.get('bfly') !== '0') {
    // ?bfly=0 leaves the butterflies out (to compare speed)
    butterflies = new Butterflies(wm, flock);
    scene.add(butterflies.mesh);
    noLines(butterflies.mesh.material);
  }
  if (params.get('petals') !== '0') {
    // ?petals=0 leaves the petals out
    petals = new Petals(wm, blooms);
    scene.add(petals.mesh);
    noLines(petals.mesh.material);
  }
  walk = wm;

  const me = [params.get('me'), localStorage.getItem('park-me'), 'bear'].find((k) => KINDS.includes(k)); // ?me=cat: begin as another animal; else the one chosen last time
  hero = createCharacter(me);
  cast = new Cast({ kind: me, shoot, sound: () => sound, onPick: (kind) => (hero.userData.become(kind), localStorage.setItem('park-me', kind)) });
  cast.can = () => free();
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
  sound.lawn = lawnBytes; // grass or earth under the feet
  stories.onShow = () => sound.chime('card');
  play = new Play({ scene, island, data: scenes, camera, controls, labels, butterflies, walk: wm, sound, fade: FADE });
  noLines(play.loose.mesh.material);
  world = play.world = new World({ play, labels, butterflies, walk: wm, gates, scene, noLines });
  play.photo = (eye, w, h) => shoot(scene, eye, w, h);
  stories.status = (zone) => world.status(zone);
  motion = new Motion(island, scenes.zones._moving);

  // lit from below at night: the buildings and landmarks (their labels' places)
  const uplights = labels.items.filter((l) => /main|landmark/.test(l.kind) && !/瀑布|三仙台|花田|神木|斷橋|LOGO/.test(l.el.textContent)).map(({ obj: { position: p } }) => [p.x, -p.z, wm.height(p.x, p.z) + 0.6, 4.4, 0.5, '#ffb566']);
  const extras = scenes.zones._extras ?? {};
  const tower = island.getObjectByName('Z0_Eluanbi_Lighthouse');
  const beams = extras.cape ? [[extras.cape.light[0], extras.cape.light[2], -extras.cape.light[1]]] : []; // 富貴角
  if (tower) {
    const b = new THREE.Box3().setFromObject(tower); // 鵝鑾鼻
    beams.push([(b.min.x + b.max.x) / 2, b.max.y - 0.95, (b.min.z + b.max.z) / 2]);
  }
  daynight = new DayNight({ scene, sun, sunDir: SUN_DIR, sky: SKY, clouds: clouds.uniforms, post, sea: SEA_SKY, walk: wm, island, lights, uplights, beams, toast: showToast });

  // ---- people, ships, music, bicycles, links and the map (2026-12-27)
  const setHeading = (h, k = 1) => (heading += Math.atan2(Math.sin(h - heading), Math.cos(h - heading)) * k);
  interact = new Interact(camera);
  travel = new Travel({ controls, sound: () => sound });
  people = new People();
  scene.add(people.group);
  guides = new Guides({ scene, camera, controls, walk: wm, people, play, travel, labels, sound, interact, toast: showToast, noLines, setHeading, goTo: (key) => goTo(places.find((p) => p.key === key)) });
  guides.hero = hero;
  pools = new Pools({ walk: wm, water, sea: sound.seaCells, meshes: surfaces, scene, noLines });
  play.pools = pools;
  pools.onSplash = (at, k) => sound.play('splash', { at, reach: 26, loud: 0.8 * k, rate: 1.25 - 0.2 * k, group: 'air' });
  walkers = new Walkers({ people, walk: wm, ways, camera, pools });
  walkers.dark = () => daynight.night > 0.6;
  if (scenes.zones._moving?.ships) {
    ships = new Ships(island, scenes.zones._moving.ships);
    scene.add(ships.group);
  }
  music = new Music({ island, scene, sound, data: extras.speaker, interact, toast: showToast });
  bikes = new Bikes({ island, walk: wm, controls, interact, toast: showToast, data: extras, getHero: () => hero, setHeading, sound, lawn: lawnBytes });
  social = new Social({ data: extras, island, scene, interact, sound, noLines });
  rides = new Rides({ island, data: extras, motion, ships, interact, travel, controls, camera, scene, labels, sound, walk: wm, getHero: () => hero, setHeading, toast: showToast });
  const lakeBoat = rides.list.find((r) => r.key === 'lake')?.obj;
  if (lakeBoat) pools.boats.push([lakeBoat, 1.9]);
  lanterns = new Lanterns({ scene, island, data: extras.lantern, walk: wm, interact, daynight, sound, toast: showToast, camera, controls, getHero: () => hero, setHeading, labels });
  bigClock = new BigClock({ island, data: extras.clock, daynight, interact, camera, sound, toSunset: () => goTo(SUNSET) });
  soundscape = new Soundscape({ sound, trees: plants.userData.trees, flock, motion, ships, traffic: play.traffic, bigClock, daynight, world, island });
  const places = makePlaces(ways, extras, wm);
  minimap = new Minimap(stories, places, goTo);
  minimap.onOpen = () => sound.play('map');
  hud = new Hud({ stories, music, sound, daynight, minimap, labels, free });
  stories.calm = places.filter((p) => p.kind !== 'stop' && p.kind !== 'bike').map((p) => ({ x: p.x, z: p.z, r: p.kind === 'sight' ? 12 : 7 }));
  // the mission card leads to the zone's guide, who gives the mission
  stories.setMissions(guides.list.map((g) => ({ key: g.q.key, zone: g.q.zone, title: g.q.title, place: g.q.place, name: g.q.name, get done() { return g.done; }, get x() { return g.p.pos.x; }, get z() { return g.p.pos.z; } })), (zone, here) => {
    const g = guides.list.find((q) => q.q.zone === zone);
    if (!here) return goTo(places.find((p) => p.key === g.q.key));
    bikes.off(true);
    guides.talk(g.q.key);
  });
  labels.avoid = [...document.querySelectorAll('#play-marks > .chip, #play-marks > .bubble'), document.getElementById('task'), document.getElementById('hud'), document.getElementById('next'), document.getElementById('minimap'), document.getElementById('toast')];
  ending.onShow = () => sound.chime('ending');
  loaded(1);
  ready = true;
  loadingEl.classList.add('done');
  if (params.get('intro') !== '0' && !at && params.get('ending') !== '1') intro.start();
  else {
    stories.begin();
    if (params.get('ending') === '1') {
      // ?ending=1: check the ending without walking all eight zones
      for (const s of stories.stops) stories.seen.add(s.zone);
      stories.completed = true;
      ending.show();
    }
  }
}

// ---------------------------------------------------------------- places on the big map
/** where one can jump to: the nine homes with a mission, then what there is to do and to see, and the bicycle stations
 *  (宜蘭 and 太魯閣 are only scenery, no stop of their own). arrive: [x, z, heading] where the visitor comes down */
const SUNSET = { name: '西海岸', line: '太陽從這片海落下', wings: 'lemon', arrive: () => [-57.6, -30, -Math.PI / 2] };
const ENGLISH = { clock: 'The Big Clock', ferry: 'Island Ferry', lake: 'Sun Moon Lake Boat', balloon: 'Hot-air Balloon', wheel: 'Ferris Wheel', lantern: 'Sky Lanterns', cape: 'Cape Fugui' };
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
    if (!g) continue;
    const s = stories.homes.find((q) => q.zone === z.zone);
    out.push({ key: g.q.key, name: s?.name ?? z.zh, en: z.en, zone: z.zone, x: z.x, z: z.z, kind: 'stop', wings: g.q.wings, line: s ? `${s.butterfly[0]}的家` : '', done: () => g.done, arrive: () => guides.before(g) });
  }
  // the entrance first, then in the order of the missions
  const order = (p) => guides.list.findIndex((g) => g.q.key === p.key);
  out.sort((a, b) => order(a) - order(b));
  const spot = (key, name, kind, at, line, wings, arrive) => at && out.push({ key, name, en: ENGLISH[key], kind, x: at[0], z: -at[1], line, wings, arrive: arrive ?? (() => view(at[0], -at[1], 4.4)) });
  const ride = (key, name, kind, line, wings) => {
    const r = rides.list.find((q) => q.key === key);
    if (r) spot(key, name, kind, [r.spot[0], -r.spot[2]], line, wings, () => rides.arrive(key));
  };
  spot('clock', '大時鐘', 'clock', extras.clock?.at, '撥一撥指針，看日出和夕陽', 'troides', () => {
    const { at, stand } = extras.clock; // a little behind the place where the camera stands to read it: open path
    const [dx, dy] = [stand[0] - at[0], stand[1] - at[1]];
    return [at[0] + dx * 1.5, -(at[1] + dy * 1.5), Math.atan2(-dx, dy)];
  });
  ride('ferry', '環島渡輪', 'boat', '搭船繞台灣一圈', 'tirumala');
  ride('lake', '日月潭的船', 'boat', '在湖上慢慢繞一圈', 'neptis');
  ride('balloon', '熱氣球', 'balloon', '從天上看台灣', 'sarpedon');
  ride('wheel', '摩天輪', 'wheel', '轉到最高點看台北', 'paris');
  spot('lantern', '放天燈', 'night', extras.lantern?.at, '晚上可以放天燈和煙火', 'chrysippus', () => {
    const { at, stand } = extras.lantern; // on the square, in front of the stall with the lanterns
    const [dx, dy] = [at[0] - stand[0], at[1] - stand[1]];
    const k = 1.8 / Math.hypot(dx, dy);
    return [stand[0] + dx * k, -(stand[1] + dy * k), Math.atan2(-dx, dy)];
  });
  spot('cape', '富貴角', 'sight', extras.cape?.at, '台灣本島最北邊的燈塔', 'polytes', () => view(extras.cape.at[0], -extras.cape.at[1], 5.5));
  spot('team', '蝶影浮生', 'team', extras.team?.at, '這座島的作者', 'crow', () => {
    const { at: [x, y], look } = extras.team; // in front of the logo, on the hill's top
    return [x + 3.1 * Math.sin(look), -y + 3.1 * Math.cos(look), Math.atan2(-Math.sin(look), -Math.cos(look))];
  });
  const where = { entrance: '入口', sunmoon: '日月潭', taipei: '台北', fuyuan: '花東' };
  for (const s of extras.stations ?? []) {
    const [x, y] = s.at;
    out.push({ key: `bike_${s.key}`, name: `單車站・${where[s.key] ?? s.key}`, en: 'Bike Station', x: s.desk[0], z: -s.desk[1], kind: 'bike', wings: 'lemon', line: '借一台蝴蝶單車，免費', arrive: () => [x + 1.2 * Math.cos(s.face), -(y + 1.2 * Math.sin(s.face)), Math.PI / 2 + s.face + Math.PI] });
  }
  return out;
}

/** off to a place of the map: the visitor's animal runs there (src/travel.js) */
function goTo(place) {
  if (!place || travel.busy || intro.busy || play.busy || guides.busy || lanterns.busy || rides.busy) return;
  travel.go(place, () => {
    bikes.off(true);
    const [x, z, h] = place.arrive() ?? [place.x, place.z, heading];
    const p = walk.walkable(x, z) && !walk.solidAt(x, z) ? { x, z } : walk.nearestWalkable(x, z);
    if (!p) return;
    hero.position.set(p.x, walk.height(p.x, p.z), p.z);
    heading = h;
    controls.snap(hero.position, heading);
    if (stories.open) stories.shut();
  }, hero.userData.kind);
}

start().catch((err) => {
  console.error(err);
  msg.textContent = `載入失敗：${err.message ?? err}`;
});

// ---------------------------------------------------------------- per frame
const clock = new THREE.Clock();

/** the visitor may move and do things */
const _head = new THREE.Vector3();
/** the space bar: a jump; a click on the visitor's own animal: what only its kind does (src/traits.js). Without a sound */
function act(what) {
  if (!ready || !free() || bikes.driving || !stories.enabled) return;
  hero.userData[what]();
}
window.addEventListener('keydown', (e) => e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'INPUT' && act('jump'));
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!ready || e.button !== 0) return;
  _head.copy(hero.position).add({ x: 0, y: 0.42, z: 0 }).project(camera);
  const px = Math.hypot((_head.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - _head.y * 0.5) * innerHeight - e.clientY);
  if (px < innerHeight * 0.075) act('trick');
});
const free = () => !(intro.busy || play.busy || guides.busy || guides.bookOpen || travel.busy || social.open || cast.open || lanterns.busy || bigClock.open || rides.busy);

function step(dt) {
  const riding = bikes.driving;
  const loose = free();
  const dir = loose && !riding ? controls.direction(hero.position) : { x: 0, z: 0 };
  const running = controls.is('run') || dir.far;
  let speed = 0;
  if (dir.x || dir.z) {
    const want = Math.atan2(dir.x, dir.z);
    let diff = want - heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    heading += diff * Math.min(1, dt * 12);
    const dist = (running ? RUN_SPEED : WALK_SPEED) * dt;
    speed = walk.move(hero.position, dir.x * dist, dir.z * dist, dt) / Math.max(dt, 1e-4);
  } else if (loose && !riding && hero.userData.dash()) {
    const dist = hero.userData.dash() * dt; // a pounce carries it forward
    walk.move(hero.position, Math.sin(heading) * dist, Math.cos(heading) * dist, dt);
  }
  if (riding) {
    bikes.update(dt, loose); // the bicycle carries the visitor along
    heading = riding.h;
    speed = Math.abs(riding.v);
    hero.userData.animate(dt, 0, bikes.rider);
  } else if (rides.busy) {
    bikes.update(dt, false); // on board: rides.js puts the visitor in the seat
  } else {
    bikes.update(dt, loose);
    if (guides.state === 'walk') speed = guides.heroSpeed ?? 0; // stepping up to a guide
    hero.rotation.set(0, heading, 0);
    const floor = walk.height(hero.position.x, hero.position.z);
    hero.position.y += (floor - hero.position.y) * Math.min(1, dt * 18);
    hero.userData.animate(dt, speed);
  }
  hero.visible = !play.busy; // not in the picture (or in the traffic) of a hands-on scene

  controls.update(dt, hero.position, heading, speed > 0.3, Boolean(riding) && (Boolean(riding.out) || !controls.holding));
  intro.update(dt); // the opening's aerial view and fly-down override the chase camera
  play.update(dt); // and so does a hands-on scene
  WIND.time.value += dt;
  rides.update(dt);
  motion.update(dt, camera);
  ships?.update(dt);
  rides.look(dt); // on board the camera goes along
  bigClock.update(dt); // or stands in front of the big clock
  world.update(dt, camera.position);
  guides.update(dt, hero, loose && stories.enabled); // and a talk
  lanterns.size(daynight.px);
  SKY.dim.value = lanterns.fire.lit ?? 0;
  lanterns.update(dt, hero.position, loose && stories.enabled); // and looking up at a lantern
  walkers.update(dt, guides.picture ?? lanterns.picture ?? { x: hero.position.x, z: hero.position.z, r: bikes.room, face: loose && !riding && stories.enabled });
  people.update(dt);
  pools.update(dt, daynight.night);
  travel.update(dt);
  camera.updateMatrixWorld();
  interact.update(hero.position, loose && !riding && stories.enabled);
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
  clouds.update(dt);
  social.update(dt, daynight.night, camera);
  labels.hush = !intro.busy && !rides.busy && social.near(hero.position);
  if (grass) grass.update(dt, camera, hero.position);
  if (butterflies) butterflies.update(dt, camera, hero.position);
  if (petals) petals.update(dt, hero.position);
  stories.fast = Boolean(riding) && Math.abs(riding.v) > 3;
  if (loose) stories.update(dt, hero.position, controls.yaw); // not while the camera is up in the air
  minimap.update(dt, hero.position, controls.yaw);
  hud.update(dt, hero.position, controls.yaw);
  sound.night = daynight.night;
  sound.hushed = guides.busy;
  sound.who = hero.userData.kind;
  if (butterflies) butterflies.awake = 1 - 0.72 * daynight.night; // most of them sleep at night
  const ear = intro.busy ? camera.position : play.busy ? play.focus : hero.position;
  soundscape.update(dt, ear);
  sound.update(dt, ear, riding ? 0 : speed, controls.yaw, intro.busy);
  music.update(dt, hero.position, controls.yaw, play.busy || guides.busy);
}

/** a small picture of a scene, in the same style, as a data URL */
function shoot(what, eye, wide, high = wide) {
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(wide, high, false);
  post.setSize(wide, high);
  post.render(what, eye);
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = high;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0, wide, high);
  renderer.setPixelRatio(ratio);
  resize();
  return c.toDataURL('image/webp', 0.9);
}

function draw() {
  if (travel?.showing) return void daynight.asDay(() => post.render(travel.stage.scene, travel.stage.camera)); // on the way to another place
  post.render(scene, camera);
  labels.render(camera);
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (ready) step(dt);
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

// ---------------------------------------------------------------- window
function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
  labels.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// for checking in the browser console
window.park = { skip, get rides() { return rides; }, get hud() { return hud; }, get bigClock() { return bigClock; }, goTo, get ready() { return ready; }, scene, camera, controls, renderer, clouds, post, intro, get stories() { return stories; }, get ending() { return ending; }, get minimap() { return minimap; }, get sound() { return sound; }, get soundscape() { return soundscape; }, get play() { return play; }, get motion() { return motion; }, get people() { return people; }, get cast() { return cast; }, get guides() { return guides; }, get walkers() { return walkers; }, get pools() { return pools; }, get ships() { return ships; }, get music() { return music; }, get bikes() { return bikes; }, get social() { return social; }, get travel() { return travel; }, get interact() { return interact; }, get daynight() { return daynight; }, get world() { return world; }, get lanterns() { return lanterns; }, goTo, get hero() { return hero; }, get walk() { return walk; }, get grass() { return grass; }, get butterflies() { return butterflies; }, get petals() { return petals; }, get scatter() { return scatter; } };
