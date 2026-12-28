import * as THREE from 'three';
import { KINDS, SPECIES } from './animals.js';
import { People } from './people.js';
import { heroLook } from './character.js';

// Who the visitor is (2026-12-28): a row of the six animals on the opening card, and the same row in a panel that the
// 角色 button (or C) opens while walking. Choosing one shows its name and one checked fact (animals.js).

export class Cast {
  /** shoot(scene, camera, size): draws a picture of size × size and gives it as a data URL (main.js has the renderer);
   *  onPick(kind) */
  constructor({ kind, shoot, onPick, sound }) {
    this.kind = kind;
    this.onPick = onPick;
    this.sound = sound;
    this.pics = portraits(shoot);
    this.panel = document.getElementById('cast');
    this.button = document.getElementById('cast-button');
    this.rows = [...document.querySelectorAll('.cast')];
    for (const el of this.rows) {
      el.innerHTML = `<div class="faces">${KINDS.map((k) => `<button type="button" data-kind="${k}" style="--who:${SPECIES[k].color}" aria-label="${SPECIES[k].zh}"><img alt="" src="${this.pics[k]}" /><b>${SPECIES[k].zh}</b></button>`).join('')}</div><p class="fact" aria-live="polite"></p>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        b.blur();
        this.pick(b.dataset.kind);
      });
    }
    this.button.addEventListener('click', () => (this.button.blur(), this.show(!this.open)));
    this.panel.addEventListener('click', (e) => (e.target === this.panel || e.target.closest('.leave')) && this.show(false));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && !document.body.classList.contains('intro')) this.show(!this.open);
      if (this.open && (e.code === 'Escape' || e.code === 'Enter')) this.show(false);
    });
    this.mark();
  }

  pick(kind) {
    if (kind === this.kind) return;
    this.kind = kind;
    this.mark();
    this.sound?.()?.chime('card');
    this.onPick(kind);
  }

  mark() {
    const s = SPECIES[this.kind];
    for (const el of this.rows) {
      for (const b of el.querySelectorAll('button')) b.classList.toggle('on', b.dataset.kind === this.kind);
      el.querySelector('.fact').innerHTML = `<b>${s.zh}</b>${s.fact[0]}<small>${s.en}: ${s.fact[1]}</small>`;
    }
    this.button.innerHTML = `<img alt="" src="${this.pics[this.kind]}" />換角色`;
  }

  /** can(): may the panel open now? (main.js) */
  show(on) {
    if (on && this.can && !this.can()) return;
    this.open = on;
    this.panel.classList.toggle('on', on);
  }
}

/** a head-and-shoulders picture of each animal in the visitor's outfit */
function portraits(shoot) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f3ead6');
  scene.add(new THREE.HemisphereLight('#e4f2ff', '#c9b78f', 1.5));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.1);
  sun.position.set(-3, 5, 7);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(18, 1, 0.5, 20);
  const pics = {};
  for (const k of KINDS) {
    const people = new People(1);
    const p = people.add({ ...heroLook(k), size: 1 / SPECIES[k].size });
    p.seed = 0.42;
    p.h = k === 'salmon' || k === 'magpie' ? 0.75 : 0.3; // these two are best known from the side
    people.update(0);
    scene.add(people.group);
    const y = k === 'deer' ? 0.7 : 0.62;
    camera.position.set(0, y + 0.12, k === 'deer' ? 2.75 : 2.15);
    camera.lookAt(0, y, 0);
    pics[k] = shoot(scene, camera, 176);
    scene.remove(people.group);
  }
  return pics;
}
