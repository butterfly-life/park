import * as THREE from 'three';
import { Herd } from './people.js';
import { SPECIES } from './animals.js';
import { traitFields, perform, actStep, stopAct, dash, TRICK, ON_THE_SPOT } from './traits.js';

// The visitor (2026-12-28): one of the six animals of animals.js, chosen on the opening card (cast.js), with an orange
// scarf and a little backpack that nobody else wears. About 0.8 units tall = 1.6 m (1 unit = 2 m, docs/05). Faces local
// +z; position = the feet on the floor.

const SCARF = '#f0803c';
const PACK = '#f6d27a';

/** the outfit that tells the visitor from the others */
export const heroLook = (kind) => ({ kind, top: PACK, accent: SCARF, wear: ['scarf', 'pack', ...(kind === 'deer' ? ['antlers'] : [])] });

export function createCharacter(kind) {
  const root = new THREE.Group(); // position = the foot on the floor
  const one = {}; // a herd of one per kind, made when first chosen
  let herd = null;

  // soft round shadow so the feet read as standing on the ground even in shade
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(60,40,30,0.45)');
  grd.addColorStop(1, 'rgba(60,40,30,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  root.add(blob);

  /** become another animal */
  root.userData.become = (k) => {
    if (herd) root.remove(herd.mesh);
    herd = one[k];
    if (!herd) {
      herd = one[k] = new Herd(k, 1);
      herd.dress(0, heroLook(k), 0.42);
      herd.mesh.count = 1;
    }
    root.add(herd.mesh);
    root.userData.kind = k;
    root.userData.size = SPECIES[k].size;
  };
  root.userData.become(kind);

  const p = { ...traitFields(), turn: 0, wave: 0, talk: 0, gait: 0, phase: 0, ride: 0, pedal: 0, steer: 0 };
  /** the space bar: everybody jumps; a click on the animal: what only its kind does (traits.js) */
  root.userData.jump = () => p.ride < 0.05 && perform(p, 'jump');
  root.userData.trick = () => {
    if (p.ride > 0.05) return false;
    const { kind: k } = root.userData;
    return perform(p, p.gait > 0.3 ? (k === 'bear' ? 'jump' : TRICK[k]) : ON_THE_SPOT[k]);
  };
  root.userData.body = p; // (for checking in the console)
  /** how fast it gets on by itself just now (a pounce, a bound) */
  root.userData.dash = () => dash(p);
  const HOME = new THREE.Vector3();
  let lookTo = 0;
  let lookTimer = 2;
  /** speed: units per second actually moved this frame; ride: null, or the bicycle's { pedal, steer } */
  root.userData.animate = (dt, speed, ride = null) => {
    if (p.act && (ride || (p.act.name === 'sit' && speed > 0.3))) stopAct(p, true);
    actStep(p, dt);
    if (p.fly || p.swim || p.sit > 0.05 || p.leap) speed = 0;
    // a round of the legs in 0.6 s walking, 0.43 s running (people.js, folkPose)
    p.phase += dt * (speed > 0.05 ? 6.6 + speed * 1.2 : p.gait > 0.05 ? 5 : 0);
    const run = Math.min(1, Math.max(0, (speed - 3.8) / 2.2));
    p.gait += ((Math.min(1, speed / 2.2) + run * 0.6) * (ride ? 0 : 1) - p.gait) * Math.min(1, dt * 9);
    p.ride += ((ride ? 1 : 0) - p.ride) * Math.min(1, dt * 9);
    if (ride) {
      p.pedal = ride.pedal;
      p.steer = ride.steer;
    }
    // it looks round when it stands still, and into the bend on a bicycle
    lookTimer -= dt;
    if (lookTimer < 0) {
      lookTo = speed > 0.6 ? 0 : (Math.random() - 0.5) * 1.1;
      lookTimer = 1.5 + Math.random() * 2.5;
    }
    const to = ride ? -ride.steer * 0.35 : speed > 0.6 ? 0 : lookTo;
    p.turn += (to - p.turn) * Math.min(1, dt * 3);
    blob.visible = !ride;
    blob.material.opacity = 1 / (1 + Math.max(0, p.lift) * 1.6);
    blob.scale.setScalar(1 - 0.1 * Math.min(1, p.gait) * Math.cos(2 * p.phase - 0.45) * (p.gait > 1.1 ? -1.6 : 1)); // wider as the body comes down
    herd.put(0, p);
    herd.stand(0, p, HOME, root.userData.size);
    herd.send();
  };
  return root;
}
