// The park's meaning (02_專案資料/docs/08_作品定義與蝴蝶故事.md): Taiwan went from catching butterflies to
// protecting them. The mission card shows this zone's butterfly mission, or the next one; near a zone it opens and tells
// that zone's ONE verified butterfly story. A click on it opens and closes it. The way to the next stop: src/hud.js.
// Facts here must stay within what docs/08 marks as checked; change the wording there first.

import { butterfly } from './pics.js';

export const TAKEAWAY = { zh: '保護植物，就是保護蝴蝶。', en: 'Protect the plant, protect the butterfly.' };

// zone key = the "zone" field of labels.json; the card shows when the character is within NEAR units of the
// zone label's anchor (the main facility) and hides again past FAR
export const STORIES = [
  {
    zone: 'Z7_Maolin',
    theme: ['遷徙與越冬', 'Migration'],
    next: '紫斑蝶過國道',
    butterfly: ['斯氏紫斑蝶', 'Double-branded crow'],
    wings: 'crow',
    home: ['幼蟲吃', '羊角藤'],
    zh: '每年冬天，成千上萬的紫斑蝶飛到南台灣溫暖的山谷避冬。春天往北飛時要穿越國道 3 號，從 2007 年起，蝶量一多就封閉外側車道，路邊架起約 4 公尺高的防護網，引導牠們飛高、避開大車。',
    en: 'Every winter, huge numbers of purple crows shelter in the warm valleys of southern Taiwan. Since 2007, when they fly north across National Freeway 3 in spring, the outer lane is closed and a net about 4 metres high leads them up over the traffic.',
  },
  {
    zone: 'Z6_Jinshi',
    theme: ['蓋一座蝴蝶花園', 'Making a butterfly garden'],
    next: '蝴蝶花園的祕密',
    butterfly: ['大白斑蝶', 'Paper kite'],
    wings: 'idea',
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
    wings: 'troides',
    home: ['幼蟲吃', '馬兜鈴'],
    zh: '卵 → 毛毛蟲 → 蛹 → 蝴蝶。彩蝶柱上的鳥翼蝶來自國外；台灣自己的鳥翼蝶親戚是黃裳鳳蝶，幼蟲吃馬兜鈴，是受保護的保育類蝴蝶。',
    en: 'Egg → caterpillar → pupa → butterfly. The birdwings on the spinning column come from abroad; Taiwan’s own is the golden birdwing, a protected species whose caterpillars eat pipevine.',
  },
  {
    zone: 'Z3_Musheng',
    theme: ['從捕蝶到護蝶', 'From catching to caring'],
    next: '從捕蝶到護蝶',
    butterfly: ['埔里三線蝶', 'Taiwan sailer'],
    wings: 'neptis',
    home: ['幼蟲吃', '樟樹等樟科植物'],
    zh: '1960 到 1975 年，埔里是台灣蝴蝶加工的中心，每年超過 2,000 萬隻蝴蝶被送來做成標本和工藝品。木生館的主人一家從捕蝶起家，後來卻說：「蝴蝶可以不捕，但小孩的生態教育不可不重視。」',
    en: 'From 1960 to 1975, over 20 million butterflies a year were sent to Puli to be made into specimens and crafts. The family behind this museum began as butterfly catchers, and came to say: “We can stop catching butterflies, but never stop teaching children about nature.”',
  },
  {
    zone: 'Z8_Fuyuan',
    theme: ['森林與溪谷', 'Forest and valley'],
    next: '樟樹林的蝴蝶谷',
    butterfly: ['青帶鳳蝶', 'Common bluebottle'],
    wings: 'sarpedon',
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

/** the entrance: 墾丁, the home of the golden birdwing (docs/08, docs/09) */
const ENTRANCE = {
  zone: 'Z0_Entrance',
  butterfly: ['黃裳鳳蝶', 'Golden birdwing'],
  wings: 'troides',
  home: ['幼蟲吃', '港口馬兜鈴'],
  zh: '台灣最南端的墾丁，是黃裳鳳蝶和牠的食草「港口馬兜鈴」主要的天然家園。1989 年起牠受到保護，國家公園也幫牠把棲地種回來。',
  en: 'Kenting, at the southern tip of Taiwan, is the main natural home of the golden birdwing and of the pipevine its caterpillars eat. Protected since 1989, it has had its habitat replanted by the national park.',
};

const NEAR = 15; // units (1 unit = 2 m)
const FAR = 24;
const SMALL = window.matchMedia('(max-width: 700px)');
const DEG = 180 / Math.PI;

export class StoryGuide {
  /** zones: Labels.zones ({ zone, zh, x, z, spots }) */
  constructor(zones) {
    const at = (s) => {
      const z = zones.find((q) => q.zone === s.zone);
      return z && { ...s, name: z.zh, x: z.x, z: z.z, spots: z.spots, color: z.color };
    };
    this.stops = STORIES.map(at).filter(Boolean);
    this.homes = [at(ENTRANCE), ...this.stops].filter(Boolean); // with the entrance, which is no stop of the round
    this.seen = new Set();
    this.open = null; // the story that is open
    this.closed = null; // closed by the visitor: stays shut until they walk away
    this.here = null; // the zone one is in
    this.enabled = false;
    this.fast = false; // speeding along on a bicycle: a card would only be in the way
    this.calm = []; // [{ x, z, r }] places with something else to look at: nothing opens by itself there
    this.missions = []; // guides.js: [{ key, zone, title, place, name, done, x, z }] in their order (setMissions)

    this.card = document.getElementById('task');
    const $ = (q) => this.card.querySelector(q);
    this.bar = $('.bar');
    this.bar.addEventListener('click', () => {
      this.bar.blur();
      if (this.finale) return this.onComplete?.();
      if (this.open) this.shut();
      else if (this.target) this.show(this.homes.find((s) => s.zone === this.target.zone));
    });
    $('.close').addEventListener('click', () => this.shut());
    $('.lang').addEventListener('click', (e) => {
      e.currentTarget.blur();
      e.currentTarget.textContent = this.card.classList.toggle('english') ? '中' : 'EN';
    });
    this.tryIt = $('.try');
    this.tryIt.addEventListener('click', () => {
      const s = this.open;
      if (!s) return;
      this.tryIt.blur();
      this.shut();
      this.start?.(s.zone, s === this.here);
    });
    this.timer = 0;
    // the ending (src/ending.js): onComplete runs once, a moment after the last story closes, and again whenever the
    // visitor clicks the card when all is done
    this.onComplete = null;
    this.onShow = null; // the card opened (src/sound.js rings a chime)
    this.completed = false;
    this.doneWait = 0;
    this.status = () => null; // how the zone is now: { text, done } (src/world.js)
  }

  /** missions: see above; start(zone, here): talk to its guide, or go there first */
  setMissions(missions, start) {
    this.missions = missions;
    this.start = start;
  }

  begin() {
    this.enabled = true;
    this.card.classList.add('on');
  }

  show(s) {
    if (!s) return;
    this.open = s;
    const c = this.card;
    const $ = (q) => c.querySelector(q);
    $('.bf').innerHTML = `${s.butterfly[0]}<small>${s.butterfly[1]}</small>`;
    $('.home').innerHTML = `<b>${s.home[0]}</b>${s.home[1]}`;
    const now = this.status(s.zone);
    $('.now').textContent = now?.text ?? '';
    $('.now').classList.toggle('done', Boolean(now?.done));
    $('.more .zh').textContent = s.zh;
    $('.more .en').textContent = s.en;
    c.classList.add('open');
    this.bar.setAttribute('aria-expanded', 'true');
    this.write();
    this.onShow?.(s);
  }

  /** closed by the visitor */
  shut() {
    this.closed = this.open;
    this.hide();
  }

  hide() {
    this.open = null;
    this.card.classList.remove('open');
    this.bar.setAttribute('aria-expanded', 'false');
    this.write();
  }

  /** the first stop in story order not yet visited */
  nextStop() {
    return this.stops.find((s) => !this.seen.has(s.zone)) || null;
  }

  /** the mission the card is about: this zone's while there is something to do or to read here, else the next one */
  get target() {
    const next = this.next ?? this.missions.find((m) => !m.done); // (hud.js: the next stop of the round)
    const here = this.here && this.missions.find((m) => m.zone === this.here.zone);
    if (this.open) return this.missions.find((m) => m.zone === this.open.zone) ?? next;
    return here && !here.done ? here : next ?? here;
  }

  /** the words of the card's upper part */
  write(pos = this.pos, yaw = this.yaw) {
    if (!pos) return;
    const m = this.target;
    if (!m) return;
    this.finale = !this.open && this.missions.every((q) => q.done);
    const s = this.homes.find((q) => q.zone === m.zone);
    const here = this.here?.zone === m.zone;
    const kick = this.finale ? '九個章都蓋滿了' : m.done ? '完成了' : here ? '這裡的任務' : '下一個任務';
    const title = this.finale ? '你也是守護蝴蝶的人' : m.title;
    let where = '';
    if (this.finale) where = '看結尾';
    else if (here ? !m.done : SMALL.matches) {
      const dx = m.x - pos.x;
      const dz = m.z - pos.z;
      const d = Math.hypot(dx, dz) * 2;
      // the arrow: which way the guide is from where the camera looks (up = straight ahead); on a phone also the next stop
      where = `<i class="arrow" style="transform:rotate(${(-DEG * (Math.atan2(dx, dz) - yaw)).toFixed(0)}deg)">↑</i>${here ? `去找${m.name}` : (s?.name ?? m.place)}・${Math.round(d)} 公尺`;
    } else where = s?.name ?? m.place;
    const key = `${m.key}${kick}${title}`;
    if (key !== this.key) {
      this.key = key;
      this.card.querySelector('.pic').innerHTML = butterfly(s?.wings ?? 'troides');
      const k = this.card.querySelector('.kick');
      k.textContent = kick;
      k.classList.toggle('calm', Boolean(m.done));
      this.card.querySelector('.title').textContent = title;
    }
    if (where !== this.whereHtml) this.card.querySelector('.where').innerHTML = this.whereHtml = where;
    if (this.open) {
      const words = here ? (m.done ? `再找${m.name}聊聊` : `找${m.name}接任務`) : '帶我去';
      if (words !== this.tryIt.textContent) this.tryIt.textContent = words;
    }
  }

  /** pos: the character (three.js coords); yaw: the camera's heading */
  update(dt, pos, yaw) {
    if (!this.enabled) return;
    this.pos = pos;
    this.yaw = yaw;
    // the nearest zone: its story opens by itself the first time
    let near = null;
    let nd = Infinity;
    for (const s of this.homes) {
      const d = Math.min(...s.spots.map((q) => Math.hypot(q[0] - pos.x, q[1] - pos.z)));
      if (d < nd) (nd = d), (near = s);
    }
    const was = this.here;
    this.here = nd < NEAR || (near === was && nd < FAR) ? near : null;
    if (this.closed && this.closed !== this.here) this.closed = null;
    if (this.open && was && was !== this.here && this.open === was) this.hide();
    const quiet = this.fast || this.calm.some((c) => Math.hypot(c.x - pos.x, c.z - pos.z) < c.r);
    if (this.here && !this.open && !quiet && nd < NEAR && !this.seen.has(this.here.zone)) {
      this.seen.add(this.here.zone);
      if (this.here !== this.closed && !SMALL.matches && this.here.zone !== ENTRANCE.zone) this.show(this.here);
    }
    if (!this.completed && !this.open && (this.stops.every((s) => this.seen.has(s.zone)) || (this.missions.length && this.missions.every((q) => q.done)))) {
      this.doneWait += dt;
      if (this.doneWait > 1.2) {
        this.completed = true;
        this.onComplete?.();
      }
    }
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.1;
    this.write(pos, yaw);
  }
}
