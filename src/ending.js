import { butterflySVG } from './stories.js';

// The ending, "你也可以" (docs/08, section 7 item 4): once every zone card has been seen, the camera rises
// back to the whole island and a card shows the butterflies the visitor met plus three things anyone can
// do. "繼續逛逛" (or Enter) flies back down to the character; "從頭再走一次" reloads with the opening.
// The "all seen" pill at the top opens it again.

export class Ending {
  constructor(intro, stories) {
    this.intro = intro;
    this.stories = stories;
    this.el = document.getElementById('ending');
    const n = stories.stops.length;
    this.el.querySelector('.kicker').innerHTML = `${n} 個蝴蝶的家，你都走過了<span class="en">・You visited all ${n} butterfly homes</span>`;
    this.el.querySelector('.collection').innerHTML = stories.stops
      .map((s) => `<div title="${s.butterfly[1]}">${butterflySVG(s.wings)}<span>${short(s.butterfly[0])}</span></div>`)
      .join('');
    this.el.querySelector('.go').addEventListener('click', () => intro.go());
    this.el.querySelector('.restart').addEventListener('click', () => {
      window.location.href = window.location.pathname; // no ?at= / ?intro=0: the opening plays again
    });
  }

  show() {
    if (this.intro.busy) return;
    const st = this.stories;
    if (st.open) st.closed = st.open; // the card stays shut when the camera comes back down
    st.hide();
    this.intro.start(this.el, { rise: true, done: () => {} });
    this.onShow?.();
  }
}

/** 標本牆上的蝴蝶 -> 標本: the names under the little butterflies must stay short */
const short = (name) => (name.includes('標本') ? '蝴蝶標本' : name);
