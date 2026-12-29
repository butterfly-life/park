// The park's meaning (02_專案資料/docs/08_作品定義與蝴蝶故事.md): Taiwan went from catching butterflies to
// protecting them. Each zone tells ONE verified butterfly story on a card that slides in when the character
// walks near the zone's main facility, and a "next stop" pill leads round the zones in story order.
// Facts here must stay within what docs/08 marks as checked; change the wording there first.

export const TAKEAWAY = { zh: '保護植物，就是保護蝴蝶。', en: 'Protect the plant, protect the butterfly.' };

// wing colours for the little butterfly drawing on each card: fore/hind wing, an accent patch, white dots
const WINGS = {
  crow: { fore: '#3b2f5c', hind: '#3b2f5c', accent: '#7d68c8', on: 'fore', dots: true },
  paperKite: { fore: '#f7f4ea', hind: '#f7f4ea', vein: '#2a2622', dots: 'dark' },
  lemon: { fore: '#f2d43a', hind: '#f6e27a' },
  birdwing: { fore: '#1f1c1a', hind: '#f2c230', vein: '#1f1c1a' },
  specimen: { fore: '#c8742d', hind: '#8a4a1f', accent: '#f0d9a8', on: 'fore' },
  bluebottle: { fore: '#24323a', hind: '#24323a', accent: '#5fc3d6', on: 'both' },
  maraho: { fore: '#1c1c1c', hind: '#1c1c1c', accent: '#f4f1e8', on: 'hind', red: true },
  tiger: { fore: '#ee8f3c', hind: '#f2a850', vein: '#4a3b32', dots: true }, // 樺斑蝶: the entrance
  paris: { fore: '#1f2a24', hind: '#1f2a24', accent: '#2fc0a8', on: 'hind' },
};

// zone key = the "zone" field of labels.json; the card shows when the character is within NEAR units of the
// zone label's anchor (the main facility) and hides again past FAR
export const STORIES = [
  {
    zone: 'Z7_Maolin',
    theme: ['遷徙與越冬', 'Migration'],
    next: '紫斑蝶過國道',
    butterfly: ['紫斑蝶', 'Purple crow butterflies'],
    wings: 'crow',
    home: ['幼蟲吃', '羊角藤（斯氏紫斑蝶）'],
    zh: '每年冬天，成千上萬的紫斑蝶飛到南台灣溫暖的山谷避冬。春天往北飛時要穿越國道 3 號，從 2007 年起，蝶量一多就封閉外側車道，路邊架起約 4 公尺高的防護網，引導牠們飛高、避開大車。',
    en: 'Every winter, huge numbers of purple crows shelter in the warm valleys of southern Taiwan. Since 2007, when they fly north across National Freeway 3 in spring, the outer lane is closed and a net about 4 metres high leads them up over the traffic.',
  },
  {
    zone: 'Z6_Jinshi',
    theme: ['蓋一座蝴蝶花園', 'Making a butterfly garden'],
    next: '蝴蝶花園的祕密',
    butterfly: ['大白斑蝶', 'Paper kite'],
    wings: 'paperKite',
    home: ['幼蟲吃', '爬森藤'],
    zh: '毛毛蟲吃「食草」，蝴蝶喝「花蜜」。兩種植物都種，蝴蝶才會留下來，這就是蝴蝶花園的祕密。大白斑蝶的蛹，閃著金屬般的金色光澤。',
    en: 'Caterpillars eat host plants; butterflies drink nectar. Grow both, and butterflies stay. The paper kite’s pupa shines like metallic gold.',
  },
  {
    zone: 'Z5_Meinong',
    theme: ['社區守護森林', 'A community saves a forest'],
    next: '守住森林的黃蝶祭',
    butterfly: ['淡黃蝶', 'Lemon emigrant'],
    wings: 'lemon',
    home: ['幼蟲吃', '鐵刀木'],
    zh: '日治時期種下的鐵刀木林，是淡黃蝶幼蟲的食物，養出了滿谷黃蝶。1990 年代這裡差點蓋成水庫，居民站出來反對，1995 年辦起黃蝶祭，守住了森林，也守住了黃蝶。',
    en: 'Siamese cassia trees planted in the Japanese era feed the lemon emigrant’s caterpillars. When a dam was planned here in the 1990s, locals opposed it and began the Yellow Butterfly Festival in 1995, saving the forest and its butterflies.',
  },
  {
    zone: 'Z4_Chiayi',
    theme: ['蝴蝶的一生', 'A butterfly’s life'],
    next: '蝴蝶的一生',
    butterfly: ['黃裳鳳蝶', 'Golden birdwing'],
    wings: 'birdwing',
    home: ['幼蟲吃', '馬兜鈴'],
    zh: '卵 → 毛毛蟲 → 蛹 → 蝴蝶。彩蝶柱上的鳥翼蝶來自國外；台灣自己的鳥翼蝶親戚是黃裳鳳蝶，幼蟲吃馬兜鈴，是受保護的保育類蝴蝶。',
    en: 'Egg → caterpillar → pupa → butterfly. The birdwings on the spinning column come from abroad; Taiwan’s own is the golden birdwing, a protected species whose caterpillars eat pipevine.',
  },
  {
    zone: 'Z3_Musheng',
    theme: ['從捕蝶到護蝶', 'From catching to caring'],
    next: '從捕蝶到護蝶',
    butterfly: ['標本牆上的蝴蝶', 'Butterfly specimens'],
    wings: 'specimen',
    home: ['館藏', '約一萬六千多種昆蟲標本'],
    zh: '1960 到 1975 年，埔里是台灣蝴蝶加工的中心，每年超過 2,000 萬隻蝴蝶被送來做成標本和工藝品。木生館的主人一家從捕蝶起家，後來卻說：「蝴蝶可以不捕，但小孩的生態教育不可不重視。」',
    en: 'From 1960 to 1975, over 20 million butterflies a year were sent to Puli to be made into specimens and crafts. The family behind this museum began as butterfly catchers, and came to say: “We can stop catching butterflies, but never stop teaching children about nature.”',
  },
  {
    zone: 'Z8_Fuyuan',
    theme: ['森林與溪谷', 'Forest and valley'],
    next: '樟樹林的蝴蝶谷',
    butterfly: ['青帶鳳蝶', 'Common bluebottle'],
    wings: 'bluebottle',
    home: ['幼蟲吃', '樟樹'],
    zh: '這裡有約 50 年前種下的台灣最大樟樹林，養活了吃樟樹葉的青帶鳳蝶。森林和溪谷裡調查到 148 種蝴蝶，難怪被叫作「蝴蝶谷」。',
    en: 'Taiwan’s largest camphor forest, planted about 50 years ago, feeds the common bluebottle, whose caterpillars eat camphor leaves. A survey here found 148 butterfly species: no wonder it is called Butterfly Valley.',
  },
  {
    zone: 'Z2_Lalashan',
    theme: ['只靠一種樹', 'One tree, one butterfly'],
    next: '只吃一種樹的國寶蝶',
    butterfly: ['寬尾鳳蝶', 'Broad-tailed swallowtail'],
    wings: 'maraho',
    home: ['幼蟲只吃', '台灣檫樹'],
    zh: '寬尾鳳蝶只住在台灣，被叫作「國寶蝶」。牠的幼蟲只吃台灣檫樹：沒有這種樹，就沒有這種蝴蝶。北橫公路沿線，就是牠的家之一。',
    en: 'The broad-tailed swallowtail lives only in Taiwan, a “national treasure butterfly”. Its caterpillars eat nothing but Taiwan sassafras: no tree, no butterfly. The Northern Cross-Island Highway is one of its homes.',
  },
  {
    zone: 'Z1_Jiannan',
    theme: ['城市也能留住蝴蝶', 'A city that keeps its butterflies'],
    next: '城市裡的蝴蝶',
    butterfly: ['大琉璃紋鳳蝶', 'Paris peacock'],
    wings: 'paris',
    home: ['幼蟲吃', '三腳虌'],
    zh: '這裡沒有網室，只是把山坡種回蝴蝶需要的植物。從 2002 年起，志工一直在這裡照顧棲地，台北市區也能看到上百種蝴蝶。城市，也可以是蝴蝶的家。',
    en: 'No nets here: just a hillside replanted with the plants butterflies need. Volunteers have cared for it since 2002, and over a hundred species can be seen, right in Taipei. A city can be a butterfly home too.',
  },
];

const NEAR = 15; // units (1 unit = 2 m)
const FAR = 24;

/** a small flat butterfly in the card's watercolour palette (SVG markup) */
export function butterflySVG(kind) {
  const w = WINGS[kind] ?? WINGS.tiger;
  const fore = 'M50 37 C57 12 85 2 95 13 C100 24 86 38 52 42 Z';
  const hind = 'M51 42 C70 41 88 52 83 66 C77 77 61 72 51 49 Z';
  const vein = w.vein ? ` stroke="${w.vein}" stroke-width="1.6"` : '';
  let extra = '';
  if (w.accent && (w.on === 'fore' || w.on === 'both')) extra += `<ellipse cx="74" cy="23" rx="10" ry="5" transform="rotate(-25 74 23)" fill="${w.accent}" opacity="0.9"/>`;
  if (w.accent && (w.on === 'hind' || w.on === 'both')) extra += `<ellipse cx="69" cy="56" rx="9" ry="6" fill="${w.accent}" opacity="0.9"/>`;
  if (w.red) extra += '<circle cx="76" cy="66" r="2.6" fill="#c8402c"/><circle cx="68" cy="68" r="2.2" fill="#c8402c"/>';
  if (w.dots) {
    const c = w.dots === 'dark' ? '#2a2622' : '#ffffff';
    extra += `<circle cx="88" cy="14" r="2" fill="${c}"/><circle cx="84" cy="22" r="1.8" fill="${c}"/><circle cx="78" cy="62" r="2" fill="${c}"/>`;
  }
  const half = `<path d="${hind}" fill="${w.hind}"${vein}/><path d="${fore}" fill="${w.fore}"${vein}/>${extra}`;
  return `<svg viewBox="0 0 100 80" aria-hidden="true"><g>${half}</g><g transform="translate(100 0) scale(-1 1)">${half}</g>
    <ellipse cx="50" cy="44" rx="2.6" ry="13" fill="#3a2c24"/>
    <path d="M49 32 C46 22 42 18 38 16 M51 32 C54 22 58 18 62 16" stroke="#3a2c24" stroke-width="1.4" fill="none"/></svg>`;
}

/** the story card + the "next stop" pill. zones: Labels.zones ({ zone, zh, x, z, spots }) */
export class StoryGuide {
  constructor(zones) {
    this.stops = [];
    for (const s of STORIES) {
      const z = zones.find((q) => q.zone === s.zone);
      if (z) this.stops.push({ ...s, name: z.zh, x: z.x, z: z.z, spots: z.spots, color: z.color });
    }
    this.seen = new Set();
    this.open = null; // the stop whose card is showing
    this.closed = null; // a stop whose card the visitor closed: stays shut until they walk away
    this.enabled = false;
    this.fast = false; // speeding along on a bicycle: a card would only be in the way
    this.calm = []; // [{ x, z, r }] places with something else to look at: no card opens there

    this.card = document.getElementById('story');
    this.guide = document.getElementById('guide');
    this.card.querySelector('.close').addEventListener('click', () => {
      this.closed = this.open;
      this.hide();
    });
    this.timer = 0;
    // the ending (src/ending.js): onComplete runs once, a moment after the last card closes, and again
    // whenever the visitor clicks the "all seen" pill
    this.onComplete = null;
    this.onShow = null; // a card slid in (src/sound.js rings a chime)
    this.completed = false;
    this.doneWait = 0;
    this.playTitle = () => null; // the zone's hands-on scene (setPlay)
    this.status = () => null; // how the zone is now: { text, done } (src/world.js)
    this.tryIt = this.card.querySelector('.try');
    this.guide.addEventListener('click', () => {
      if (this.guide.classList.contains('done')) this.onComplete?.();
    });
  }

  /** title(zone): the name of its hands-on scene or nothing; start(zone) begins it */
  setPlay(title, start) {
    this.playTitle = title;
    this.tryIt.addEventListener('click', () => {
      const s = this.open;
      if (!s) return;
      this.closed = s; // the card has been read: it stays shut when the camera comes back
      this.hide();
      start(s.zone);
    });
  }

  show(s) {
    this.open = s;
    this.seen.add(s.zone);
    const c = this.card;
    c.style.setProperty('--zone', s.color || '#e17945');
    c.querySelector('.name').textContent = s.name;
    c.querySelector('.theme').textContent = `${s.theme[0]}　${s.theme[1]}`;
    c.querySelector('.pic').innerHTML = butterflySVG(s.wings);
    c.querySelector('.bf').innerHTML = `${s.butterfly[0]}<small>${s.butterfly[1]}</small>`;
    c.querySelector('.home').innerHTML = `<b>${s.home[0]}</b>${s.home[1]}`;
    const now = this.status(s.zone);
    const line = c.querySelector('.now');
    line.textContent = now?.text ?? '';
    line.classList.toggle('done', Boolean(now?.done));
    c.querySelector('.zh').textContent = s.zh;
    c.querySelector('.en').textContent = s.en;
    const title = this.playTitle(s.zone);
    this.tryIt.style.display = title ? '' : 'none';
    this.tryIt.innerHTML = `<b>任務</b>${title}`;
    c.querySelector('.count').textContent = `已認識 ${this.seen.size} / ${this.stops.length} 個蝴蝶的家`;
    c.classList.add('on');
    this.onShow?.(s);
  }

  hide() {
    this.open = null;
    this.card.classList.remove('on');
  }

  /** the first stop in story order not yet visited */
  nextStop() {
    return this.stops.find((s) => !this.seen.has(s.zone)) || null;
  }

  /** pos: the character (three.js coords); yaw: the camera's heading */
  update(dt, pos, yaw) {
    if (!this.enabled) return;
    // nearest stop: open its card, close it again further out
    let near = null;
    let nd = Infinity;
    for (const s of this.stops) {
      const d = Math.min(...s.spots.map((q) => Math.hypot(q[0] - pos.x, q[1] - pos.z)));
      if (d < nd) (nd = d), (near = s);
    }
    if (this.closed && (near !== this.closed || nd > FAR)) this.closed = null;
    if (this.fast || this.calm.some((c) => Math.hypot(c.x - pos.x, c.z - pos.z) < c.r)) nd = Infinity;
    if (this.open && (near !== this.open || nd > FAR)) this.hide();
    if (!this.open && near && nd < NEAR && near !== this.closed) this.show(near);
    if (!this.completed && !this.open && this.seen.size === this.stops.length) {
      this.doneWait += dt;
      if (this.doneWait > 1.2) {
        this.completed = true;
        this.onComplete?.();
      }
    }

    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.1;
    const next = this.nextStop();
    const g = this.guide;
    if (!next) {
      if (!g.classList.contains('done')) {
        g.classList.add('done');
        g.innerHTML = `<span class="label">${this.stops.length} 個蝴蝶的家都認識了！</span><span class="hint">${TAKEAWAY.zh}</span><span class="again">看結尾 ▸</span>`;
      }
      return;
    }
    const dx = next.x - pos.x;
    const dz = next.z - pos.z;
    // arrow: the stop's direction relative to where the camera looks (up = straight ahead)
    const ang = Math.atan2(dx, dz) - yaw;
    const m = Math.round(Math.hypot(dx, dz) * 2);
    const deg = -THREE_DEG * ang;
    g.innerHTML = `<span class="arrow" style="transform:rotate(${deg.toFixed(0)}deg)">↑</span>
      <span class="label">下一站：<b>${next.name}</b></span><span class="hint">${next.next}・${m} 公尺</span>`;
  }
}

const THREE_DEG = 180 / Math.PI;
