import * as THREE from 'three';
import { SOCIAL, TEAM } from './settings.js';

// 團隊小山丘 (2026-12-27): the team's own hill by the crossroads north of the entrance, with a statue for each social
// medium round a butterfly monument (zone_extras.py in the .blend). E or a click at a statue opens a card that says where
// the link goes; the page itself only opens in a new tab after the visitor says so. The links are in settings.js.

export class Social {
  /** data: play.json's zones._extras */
  constructor({ data, interact, sound, isBusy }) {
    this.el = document.getElementById('link');
    this.title = this.el.querySelector('.name');
    this.what = this.el.querySelector('.what');
    this.addr = this.el.querySelector('.addr');
    this.row = this.el.querySelector('.row');
    this.el.querySelector('.leave').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => e.target === this.el && this.close());
    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.code === 'Escape') this.close();
      if (e.code === 'KeyE' && !e.repeat && !this.fresh) this.close();
    });
    window.addEventListener('keyup', () => (this.fresh = false));
    this.sound = sound;
    this.isBusy = isBusy;
    const at = ([x, y, z], up) => new THREE.Vector3(x, z + up, -y);
    for (const { key, at: p } of data.social ?? []) {
      const s = SOCIAL[key];
      if (!s) continue;
      interact.add({ p: at(p, 1.75), near: 2.1, html: () => `<b>${s.name}</b>看看我們<kbd>E</kbd>`, act: () => this.show(key) });
    }
    if (data.team) interact.add({ p: at(data.team.at, 2.6), near: 5, first: 2.4, html: () => '<b>團隊小山丘</b>認識我們<kbd>E</kbd>', act: () => this.show(null) });
  }

  /** a link that may be opened: only real web addresses */
  static ok(url) {
    return /^https?:\/\/\S+\.\S+/.test(url ?? '');
  }

  button(text, act, plain) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (plain) b.className = 'plain';
    b.addEventListener('click', act);
    this.row.appendChild(b);
    return b;
  }

  /** key: a medium of SOCIAL, or null for the team's own stone */
  show(key) {
    this.open = true;
    this.fresh = true; // the E that opened it must not close it
    this.row.innerHTML = '';
    if (key) {
      const s = SOCIAL[key];
      const ok = Social.ok(s.url);
      this.title.textContent = s.name;
      this.what.textContent = ok ? s.what : `${s.what}。連結準備中，敬請期待！`;
      this.addr.textContent = ok ? s.url : '';
      if (ok) this.button('開啟（新分頁）↗', () => (window.open(s.url, '_blank', 'noopener'), this.close()));
    } else {
      this.title.textContent = TEAM.name;
      this.what.textContent = TEAM.intro;
      this.addr.textContent = TEAM.members.join('、');
      for (const [k, s] of Object.entries(SOCIAL)) this.button(s.name, () => this.show(k), true);
    }
    this.button('留在島上', () => this.close(), Boolean(key));
    this.el.classList.add('on');
    this.sound?.chime('card');
  }

  close() {
    this.open = false;
    this.el.classList.remove('on');
  }
}
