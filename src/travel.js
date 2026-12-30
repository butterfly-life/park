import { butterfly, picture } from './pics.js';

// Getting about by the map: click a place on the big map and the page opens like a ripple from the middle, in the colour
// of the loading page (both as on the team's website), butterflies cross it, the name of the place and its own butterfly
// come up, and the ripple opens again onto the new place while the visitor comes down there from the air.
// Travel.update() moves it on, so nothing depends on timers.

const COVER = 0.7; // seconds until the page covers everything
const HOLD = 1.45; // …stays (the name can be read, the park gets ready behind it)
const CLEAR = 0.9; // …and opens
const BLINK = 0.26; // the short one, for a step to the side
const KINDS = ['paris', 'maraho', 'neptis', 'sarpedon', 'troides', 'lemon', 'crow', 'idea'];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (t) => Math.min(1, Math.max(0, t));
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export class Travel {
  constructor({ controls }) {
    this.controls = controls;
    this.el = document.getElementById('travel');
    this.page = this.el.querySelector('.page');
    this.card = this.el.querySelector('.card');
    this.flockEl = this.el.querySelector('.flock');
    this.state = 'off'; // off, cover, hold, clear
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const k of KINDS) new Image().src = picture(k); // there when they are wanted
  }

  get busy() {
    return this.state !== 'off';
  }

  /** place: { name, wings, line }; move(): puts the visitor there while nothing can be seen */
  go(place, move) {
    if (this.busy) return;
    this.short = false;
    this.move = move;
    this.card.innerHTML = `<div class="pic">${butterfly(place.wings ?? 'troides')}</div><h2></h2><p></p>`;
    this.card.querySelector('h2').textContent = place.name;
    this.card.querySelector('p').textContent = place.line ?? '';
    this.begin(place.wings);
  }

  /** a short wink, no name */
  blink(move) {
    if (this.busy) return move();
    this.short = true;
    this.move = move;
    this.card.innerHTML = '';
    this.begin();
  }

  begin(wings) {
    this.state = 'cover';
    this.t = 0;
    this.all = 0;
    this.flockEl.innerHTML = '';
    this.flock = this.short || this.calm ? [] : Array.from({ length: 14 }, (_, i) => {
      const el = document.createElement('span');
      const s = rand(38, 92);
      el.innerHTML = butterfly(i % 3 ? KINDS[i % KINDS.length] : wings ?? 'troides');
      el.firstChild.style.cssText = `width:${s}px;height:${s * 0.82}px;animation-delay:${-rand(0, 1)}s;animation-duration:${rand(0.3, 0.5)}s`;
      this.flockEl.appendChild(el);
      return { el, from: rand(-0.5, -0.05), y: rand(0.04, 0.96), v: rand(0.42, 0.72), w: rand(1.2, 2.2), a: rand(0, 6), tilt: rand(6, 26) };
    });
    this.draw(0, 0);
    this.el.classList.add('on');
    document.body.classList.add('travelling');
  }

  update(dt) {
    if (this.state === 'off') return;
    this.t += dt;
    this.all += dt;
    const long = this.short ? [BLINK, 0.06, BLINK] : [COVER, HOLD, CLEAR];
    if (this.state === 'cover' && this.t >= long[0]) {
      this.state = 'hold';
      this.t = 0;
      this.move?.();
      this.move = null;
      if (!this.short && !this.calm) this.controls.lift = 1;
    } else if (this.state === 'hold') {
      if (!this.short) this.controls.lift = this.calm ? 0 : 1; // wait up there until the page opens
      if (this.t >= long[1]) (this.state = 'clear'), (this.t = 0);
    } else if (this.state === 'clear' && this.t >= long[2]) {
      this.state = 'off';
      this.el.classList.remove('on');
      this.flockEl.innerHTML = '';
      document.body.classList.remove('travelling');
      return;
    }
    this.draw(this.state === 'cover' ? clamp(this.t / long[0]) : 1, this.state === 'clear' ? clamp(this.t / long[2]) : 0);
    this.card.classList.toggle('on', !this.short && ((this.state === 'cover' && this.t > long[0] * 0.55) || (this.state === 'hold' && this.t < long[1] - 0.12)));
  }

  /** inn: how far the page has opened (0..1); out: the hole in it (0..1) */
  draw(inn, out) {
    const st = this.page.style;
    if (this.calm) st.opacity = inn * (1 - out);
    st.setProperty('--in', this.calm ? 1 : inOut(inn).toFixed(4));
    st.setProperty('--out', this.calm ? 0 : inOut(out).toFixed(4));
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const b of this.flock) {
      const x = (b.from + this.all * b.v) * w;
      const y = (b.y - this.all * 0.06 + 0.035 * Math.sin(this.all * b.w * 2 + b.a)) * h;
      b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(b.tilt + 9 * Math.sin(this.all * b.w + b.a)).toFixed(1)}deg)`;
    }
  }
}
