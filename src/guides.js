import * as THREE from 'three';
import { LooseButterflies } from './butterflies.js';
import { QUESTS, AGAIN, LATER, ALL_DONE } from './quests.js';
import { butterfly } from './pics.js';
import { wrap } from './people.js';
import { perform, ON_THE_SPOT } from './traits.js';
import { SPECIES } from './animals.js';

// The guides of the zones (2026-12-27: every zone's hands-on scene is brought in by a character; since 2026-12-28 one of the animals of animals.js). Walk up, click the button: the
// camera looks over the visitor's shoulder, the guide says what the butterfly needs and gives the mission; the mission is
// the zone's scene (play.js); afterwards one question, a stamp in the 護蝶手冊 and a butterfly that follows the visitor.
// The words are in quests.js.

const NEAR = 7; // units: the button shows this close to a guide
const REACH = 1.5; // how far apart the two stand when they talk
const FLY = 1.1; // seconds for the camera to come round
const TYPE = 32; // characters a second
const smooth = (t) => t * t * (3 - 2 * t);
const V = new THREE.Vector3();

export class Guides {
  /** park: { scene, camera, controls, walk, people, play, travel, labels, sound, interact, stories, post, noLines } */
  constructor(park) {
    Object.assign(this, park);
    this.list = QUESTS.map((q) => {
      const p = this.people.add(q.look);
      const x = q.at[0];
      const z = -q.at[1];
      p.pos.set(x, this.walk.height(x, z), z);
      p.home = p.h = Math.atan2(q.to[0] - x, -q.to[1] - z);
      this.walk.addSolid(x, z, 0.2);
      const label = this.labels.add('guide', new THREE.Vector3(x, p.pos.y + p.tall + 0.12, z), [0, 22]);
      const g = { q, p, label, done: false, tried: false, at: new THREE.Vector3(x, p.pos.y + 1.5, z) };
      this.interact.add({ p: g.at, near: NEAR, first: 0.8, html: () => `<b>說話</b>${q.name}${g.done ? '' : `：${q.title}`}`, act: () => this.start(g) });
      return g;
    });
    this.byKey = Object.fromEntries(this.list.map((g) => [g.q.key, g]));
    this.state = 'off'; // off -> walk (the visitor steps up) -> on -> out -> off; 'play' while the scene runs
    this.now = null;
    this.follow = new LooseButterflies(24);
    this.noLines?.(this.follow.mesh.material);
    this.scene.add(this.follow.mesh);
    this.heroAt = new THREE.Vector3();
    this.from = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.lookNow = new THREE.Vector3();
    this.want = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.down = 0;

    this.el = document.getElementById('talk');
    this.zh = this.el.querySelector('.zh');
    this.en = this.el.querySelector('.en');
    this.row = this.el.querySelector('.row');
    this.el.querySelector('.leave').addEventListener('click', () => this.end());
    this.el.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') this.typed = Infinity; // the whole sentence at once
    });
    window.addEventListener('keydown', (e) => {
      if (this.state !== 'on') return;
      if (e.code === 'Escape') this.end();
    });

    // ---- the 護蝶手冊
    this.book = document.getElementById('book');
    this.bookButton = document.getElementById('book-button');
    this.bookButton.addEventListener('click', () => (this.bookButton.blur(), this.openBook(!this.bookOpen)));
    this.book.querySelector('.close').addEventListener('click', () => this.openBook(false));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.bookOpen) this.openBook(false);
    });
    this.refresh();
  }

  get busy() {
    return this.state !== 'off';
  }

  /** the ground a talk takes up, between the camera and the guide: nobody else walks through it */
  get picture() {
    if (this.state !== 'walk' && this.state !== 'on') return null;
    const n = this.now.p.pos;
    const h = this.heroAt;
    return { x: n.x * 0.35 + h.x * 0.65, z: n.z * 0.35 + h.z * 0.65, r: 2.9, face: false, talk: this.state === 'on' ? this.t : 0 };
  }

  get stamps() {
    return this.list.filter((g) => g.done).length;
  }

  // ---------------------------------------------------------------- the talk
  /** from the mission card: talk to the zone's guide, wherever in the zone the visitor stands */
  talk(key) {
    const g = this.byKey[key];
    if (!g || this.busy) return;
    if (Math.hypot(g.p.pos.x - this.hero.position.x, g.p.pos.z - this.hero.position.z) < NEAR) this.start(g);
    else this.travel.blink(() => (this.beside(g), this.start(g)));
  }

  /** open ground in front of the guide, about far units away: [x, z, heading toward the guide] */
  before(g, far = 3) {
    const { pos, home } = g.p;
    for (const d of [far, far * 0.85, far * 1.2]) {
      for (const a of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
        const x = pos.x + Math.sin(home + a) * d;
        const z = pos.z + Math.cos(home + a) * d;
        if (this.walk.open(x, z) > 0.9 && !this.walk.solidAt(x, z)) return [x, z, home + a + Math.PI];
      }
    }
    return [pos.x, pos.z, home + Math.PI];
  }

  /** put the visitor in front of the guide */
  beside(g) {
    const [x, z, h] = this.before(g, 1.7);
    this.hero.position.set(x, this.walk.height(x, z), z);
    this.setHeading(h);
    this.controls.snap(this.hero.position, h);
  }

  start(g) {
    if (this.busy) return;
    this.now = g;
    this.state = 'walk';
    this.t = 0;
    this.arrived = false;
    this.run(g);
  }

  async run(g) {
    const { q } = g;
    await this.come(g);
    if (g.done) {
      this.say(...AGAIN);
      const pick = await this.ask(['再做一次任務', '再考我一題', '掰掰'], true);
      if (pick === 0) return this.mission(g);
      if (pick === 1) return this.quiz(g);
      return this.end();
    }
    if (!g.tried) {
      for (const line of q.hello) {
        this.say(...line);
        await this.ask(['繼續']);
      }
    }
    this.say(...q.ask);
    if ((await this.ask(['接受任務', '等一下再來'], true)) === 1) {
      this.say(...LATER);
      await this.ask(['好']);
      return this.end();
    }
    this.mission(g);
  }

  /** the camera comes round and the panel opens (again after the scene) */
  come(g) {
    const { q } = g;
    this.el.querySelector('.name').textContent = q.name;
    this.el.querySelector('.who').textContent = `${SPECIES[q.look.kind].zh}・${q.role}`;
    this.el.querySelector('.pic').innerHTML = butterfly(q.wings);
    this.zh.textContent = this.en.textContent = '';
    this.row.innerHTML = '';
    this.labels.only = new Set();
    document.body.classList.add('talking');
    return new Promise((done) => (this.onArrive = done));
  }

  mission(g) {
    g.tried = true;
    this.shut();
    this.state = 'play';
    g.p.shown = false; // not in the picture of the scene
    this.play.doneLabel = `回去找${g.q.name}`;
    this.play.onLeave = (_, finished) => (this.finished = finished);
    this.finished = false;
    this.play.start(g.q.key);
  }

  /** the scene is over and the camera is back */
  back(g) {
    g.p.shown = true;
    if (!this.finished) {
      this.stop();
      this.toast(`任務「${g.q.title}」還沒完成，隨時可以回來找<b>${g.q.name}</b>`, 5);
      return;
    }
    this.beside(g);
    this.state = 'walk';
    this.t = 0;
    this.arrived = false;
    this.come(g).then(async () => {
      this.say(...g.q.thanks);
      await this.ask([g.done ? '再考我一題' : '考我吧']);
      this.quiz(g);
    });
  }

  async quiz(g) {
    const { quiz: z, bye } = g.q;
    const order = z.options.map((_, i) => i).sort(() => Math.random() - 0.5);
    for (;;) {
      this.say(...z.q);
      const pick = order[await this.ask(order.map((i) => z.options[i]), true, true)];
      if (pick === 0) break;
      this.sound?.play('no', { delay: 0.12 });
      this.say(...z.no);
      await this.ask(['再試一次']);
    }
    this.sound?.play('right', { delay: 0.1 });
    g.p.waveTo = 1;
    this.say(...z.yes);
    const first = !g.done;
    if (first) this.stamp(g);
    await this.ask([first ? '蓋章！' : '繼續']);
    if (first) this.sound?.play('stamp');
    g.p.waveTo = 0;
    if (first && this.stamps === this.list.length) {
      this.say(...ALL_DONE);
      if ((await this.ask(['打開護蝶手冊', '繼續逛'], true)) === 0) this.openBook(true);
      return this.end();
    }
    this.say(...bye);
    if ((await this.ask(['繼續逛', '看護蝶手冊'], true)) === 1) this.openBook(true);
    this.end();
  }

  /** the stamp, and the zone's butterfly comes along */
  stamp(g) {
    g.done = true;
    const n = this.stamps;
    const seed = n * 2.4;
    const at = this.heroAt;
    const start = g.p.pos.clone();
    const i = this.follow.add({
      species: g.q.wings,
      span: 0.34,
      path: (t, out) => {
        // up from the guide's hand, then loosely round the visitor's head, each on its own ring
        const k = smooth(Math.min(1, t / 2.5));
        const a = seed + t * (0.55 + 0.07 * (n % 4)) * (n % 2 ? 1 : -1);
        const r = 0.62 + 0.13 * (n % 3) + 0.12 * Math.sin(t * 0.7 + seed);
        out.set(at.x + Math.cos(a) * r, at.y + 0.95 + 0.12 * (n % 4) + 0.12 * Math.sin(t * 1.3 + seed), at.z + Math.sin(a) * r);
        return out.lerp(V.set(start.x, start.y + 0.7, start.z), 1 - k);
      },
    });
    this.follow.go(i);
    this.refresh(g);
    this.toast(`護蝶手冊蓋了第 <b>${n}</b> 個章，${g.q.place}的蝴蝶跟上你了！`, 5);
  }

  /** close the panel */
  shut() {
    this.el.classList.remove('on');
    this.row.innerHTML = '';
    if (this.now) this.now.p.talkTo = 0;
    document.body.classList.remove('talking');
  }

  /** the visitor walks on: the camera glides back behind them */
  end() {
    if (this.state !== 'on' && this.state !== 'walk') return;
    this.shut();
    this.state = 'out';
    this.t = 0;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.lookNow);
    this.now.p.waveTo = 1;
  }

  stop() {
    this.state = 'off';
    this.now.p.waveTo = 0;
    this.now.p.turnTo = 0;
    this.now = null;
    this.labels.only = null;
  }

  say(zh, en) {
    this.text = zh;
    this.typed = 0;
    this.zh.textContent = '';
    this.en.textContent = en;
    this.row.innerHTML = '';
    if (this.now) this.now.p.talkTo = 1;
    this.sound?.voice('talk', this.now?.q.look.kind);
  }

  /** buttons; gives the number of the one pressed. choice: more than one way to go on; tall: one under another */
  ask(labels, choice = false, tall = false) {
    this.row.innerHTML = '';
    this.row.classList.toggle('tall', tall);
    this.plain = !choice;
    return new Promise((done) => {
      labels.forEach((text, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        if (i && !tall) b.className = 'plain';
        b.addEventListener('click', () => {
          b.blur();
          if (this.typed < this.text.length && this.plain) {
            this.typed = Infinity; // the first press shows the whole sentence
            return;
          }
          done(i);
        });
        this.row.appendChild(b);
      });
    });
  }

  // ---------------------------------------------------------------- the book
  openBook(on) {
    if (on && (this.play.busy || this.travel.busy)) return;
    this.bookOpen = on;
    this.book.classList.toggle('on', on);
    if (on) this.sound?.play('page', { delay: 0.05 });
    if (on) this.refresh();
  }

  refresh(fresh = null) {
    const n = this.stamps;
    this.bookButton.textContent = `護蝶手冊 ${n}/${this.list.length}`;
    this.bookButton.title = `護蝶手冊：已經有 ${n} / ${this.list.length} 個章`;
    this.book.querySelector('.count').textContent = n === this.list.length ? ALL_DONE[0] : `完成任務就能蓋章，已經有 ${n} / ${this.list.length} 個`;
    const grid = this.book.querySelector('.grid');
    grid.innerHTML = '';
    for (const g of this.list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `page${g.done ? ' done' : ''}${g === fresh ? ' fresh' : ''}`;
      const shots = this.play.album[g.q.key]; // the zone before and after
      b.innerHTML = `<span class="pic">${butterfly(g.q.wings)}</span><b>${g.q.title}</b><small>${g.q.place}・${g.q.name}</small>${g.done && shots?.after ? `<span class="shots"><img src="${shots.before}" alt="任務前" /><img src="${shots.after}" alt="任務後" /></span>` : ''}<i>${g.done ? '完成' : '帶我去'}</i>`;
      b.addEventListener('click', () => {
        this.openBook(false);
        if (!this.busy) this.goTo(g.q.key);
      });
      grid.appendChild(b);
      g.label.text.innerHTML = `${g.done ? '' : '<i>!</i>'}${g.q.name}`;
      g.label.el.classList.toggle('done', g.done);
    }
  }

  // ---------------------------------------------------------------- every frame
  /** hero: the character; free: nothing else is going on. Call after controls.update() */
  update(dt, hero, free) {
    this.hero = hero;
    this.heroAt.copy(hero.position);
    for (const g of this.list) {
      const { p } = g;
      const d = Math.hypot(p.pos.x - hero.position.x, p.pos.z - hero.position.z);
      const to = Math.atan2(hero.position.x - p.pos.x, hero.position.z - p.pos.z);
      if (g === this.now) p.h += wrap(to - p.h) * Math.min(1, dt * 5);
      else {
        p.h += wrap(p.home - p.h) * Math.min(1, dt * 3);
        // a guide looks at whoever comes near, and waves until spoken to
        const seen = d < 9 && free;
        p.turnTo = seen ? THREE.MathUtils.clamp(wrap(to - p.h), -1.1, 1.1) : 0.35 * Math.sin(p.seed * 9 + performance.now() / 2600);
        p.waveTo = seen && !g.done && d > 2.6 ? 1 : 0;
        // now and then it does what its kind does: a sign that one can see from the road
        g.trick = (g.trick ?? 3 + p.seed * 9) - (free && d < 18 ? dt : 0);
        if (g.trick < 0 && d > 2.2) {
          g.trick = 12 + Math.random() * 12;
          perform(p, ON_THE_SPOT[p.kind]);
        }
      }
    }
    this.follow.update(dt);
    if (this.state === 'play') {
      if (!this.play.busy) this.back(this.now);
      return;
    }
    if (this.state === 'off') return;
    this.t += dt;
    const g = this.now;
    // a sentence appears letter by letter
    if (this.state === 'on' && this.text) {
      this.typed = Math.min(this.text.length, this.typed + dt * TYPE);
      const shown = this.text.slice(0, Math.floor(this.typed));
      if (this.zh.textContent !== shown) {
        this.zh.textContent = shown;
        if (this.typed < this.text.length && Math.floor(this.typed) % 2) this.sound?.voice('letter', g.q.look.kind);
      }
      if (this.typed >= this.text.length) g.p.talkTo = 0;
    }
    if (this.state === 'walk') this.stepUp(dt, g);
    this.shoot(dt, g);
  }

  /** the visitor walks up to the guide (or a step back when they stand toe to toe); gives up after two seconds */
  stepUp(dt, g) {
    const h = this.hero.position;
    const dx = g.p.pos.x - h.x;
    const dz = g.p.pos.z - h.z;
    const d = Math.hypot(dx, dz) || 1;
    const face = Math.atan2(dx, dz);
    this.setHeading(face, Math.min(1, dt * 8));
    this.heroSpeed = 0;
    const off = d - REACH;
    if (Math.abs(off) > 0.25 && this.t < 2.2) {
      const step = Math.sign(off) * Math.min(Math.abs(off), 3 * dt);
      this.heroSpeed = this.walk.move(h, (dx / d) * step, (dz / d) * step, 0) / Math.max(dt, 1e-4);
      return;
    }
    if (this.arrived) return;
    this.arrived = true;
    this.state = 'on';
    this.t = 0;
    this.from.pos.copy(this.camera.position);
    this.from.look.copy(this.controls.look);
    this.side = this.clearSide(g);
    this.text = '';
    this.typed = 0;
    this.el.classList.add('on');
    this.onArrive?.();
  }

  /** over which shoulder the view is free: 1 the right one, -1 the left one */
  clearSide(g) {
    const len = (s) => {
      this.rig(g, s);
      const ray = this.controls.camRay;
      V.set(g.p.pos.x, g.p.pos.y + 0.7, g.p.pos.z);
      const dir = this.want.pos.clone().sub(V);
      const far = dir.length();
      ray.set(V, dir.normalize());
      ray.far = far;
      const hit = ray.intersectObjects(this.controls.blockers, false)[0];
      return Math.min(hit ? hit.distance : far, this.walk.height(this.want.pos.x, this.want.pos.z) + 0.4 < this.want.pos.y ? far : 0.5);
    };
    return len(1) >= len(-1) - 0.05 ? 1 : -1;
  }

  rig(g, side) {
    const h = this.hero.position;
    const n = g.p.pos;
    V.set(n.x - h.x, 0, n.z - h.z).normalize();
    const rx = -V.z * side;
    const rz = V.x * side;
    this.want.pos.set(h.x - V.x * 1.25 + rx * 0.85, h.y + 1.08, h.z - V.z * 1.25 + rz * 0.85);
    this.want.look.set(n.x * 0.8 + h.x * 0.2, n.y * 0.8 + h.y * 0.2 + 0.6, n.z * 0.8 + h.z * 0.2);
  }

  shoot(dt, g) {
    if (this.state === 'walk') return; // still the chase camera
    const cam = this.camera;
    const chase = V.copy(cam.position).clone();
    this.rig(g, this.side);
    const k = smooth(Math.min(1, this.t / FLY));
    if (this.state === 'on') {
      cam.position.lerpVectors(this.from.pos, this.want.pos, k);
      this.lookNow.lerpVectors(this.from.look, this.want.look, k);
      // the panel covers the bottom of the screen: the two are shown above it
      const want = Math.max(0, 1 - this.el.getBoundingClientRect().top / window.innerHeight) * 0.75;
      this.down += (Math.min(0.5, want) - this.down) * Math.min(1, dt * 3);
    } else {
      cam.position.lerpVectors(this.from.pos, chase, k);
      this.lookNow.lerpVectors(this.from.look, this.controls.look, k);
      this.down *= 1 - k;
      if (this.t >= FLY) this.stop();
    }
    cam.lookAt(this.lookNow);
    cam.rotateX(-Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * this.down));
    cam.updateMatrixWorld();
  }
}
