import * as THREE from 'three';
import { V, pop } from './play.js';

// What happens in each zone's hands-on scene, one script per zone. The meaning each one must get across is in
// 02_專案資料/docs/08_作品定義與蝴蝶故事.md (section 5.3); facts in the words must stay within what docs/08 marks
// as checked. A script reads from top to bottom: p.say(words) · await p.ask(button) · await p.tween(seconds, …).
// Every scene begins with the zone as it was found (world.js, the "before" of its table) and ends with it as it stays;
// before() only adds what a scene needs beyond that. p.heal() brings the colours back at the right moment.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);
const list = (name, n, from = 1) => Array.from({ length: n }, (_, i) => `${name}${i + from}`);

// a swarm that already wears each kind's colours, so loose butterflies match the ones Blender made
const SWARM = {
  paris: 'Z1_Host_Butterflies',
  maraho: 'Z2_Sassafras_Butterflies',
  troides: 'Z4_Life_Butterflies',
  idea: 'Z6_Demo_Butterflies',
  crow: 'Z7_Stream_Butterflies',
  sarpedon: 'Z8_Camphor_Butterflies',
};
const COLORS = { lemon: ['#e8b92e', '#f7e07a'], monarch: ['#4a3b32', '#ee8f3c'], paris: ['#3b4a4a', '#35b5b0'], maraho: ['#3a3a3a', '#f4f1e8'], troides: ['#4a4038', '#f2b632'], idea: ['#4a4a4a', '#f4f1e8'], crow: ['#3b2f3c', '#5b3fa8'], sarpedon: ['#3a4448', '#5fc3d6'] };
export const colors = (p, kind) => (SWARM[kind] && p.butterflies?.colorsOf(SWARM[kind])) || COLORS[kind].map((c) => new THREE.Color(c));

/** round and round a place: out = centre + a ring, never quite the same */
function circle(out, c, r, h, a, seed) {
  return out.set(c.x + Math.cos(a) * r, c.y + h + Math.sin(a * 1.7 + seed) * 0.35, c.z + Math.sin(a) * r);
}

export const PLAYS = {
  // ---------------------------------------------------------------- 總入口
  entrance: {
    title: '喚醒蝴蝶王國',
    async script(p, d) {
      const names = {
        jiannan: ['paris', '大琉璃紋鳳蝶', '台北・劍南蝶園', 'Paris peacock'],
        lalashan: ['maraho', '寬尾鳳蝶', '桃園・拉拉山', 'Broad-tailed swallowtail'],
        musheng: ['monarch', '樺斑蝶', '南投・木生昆蟲館', 'Plain tiger'],
        chiayi: ['troides', '黃裳鳳蝶', '嘉義・嘉大昆蟲館', 'Golden birdwing'],
        meinong: ['lemon', '淡黃蝶', '高雄・黃蝶翠谷', 'Lemon emigrant'],
        jinshi: ['idea', '大白斑蝶', '高雄・金獅湖蝴蝶園', 'Paper kite'],
        maolin: ['crow', '紫斑蝶', '高雄・紫蝶幽谷', 'Purple crow'],
        fuyuan: ['sarpedon', '青帶鳳蝶', '花蓮・富源', 'Common bluebottle'],
      };
      p.say('地上是一座小台灣，8 隻蝴蝶停在自己的家。點一點，叫醒牠們。', 'Eight butterflies are resting at their homes on this little Taiwan. Tap them to wake them up.');
      const homes = d.homes.map(([x, y, z, key]) => ({ p: V([x, y, z]), key }));
      const mid = V([d.map[0], d.map[1], homes[0].p.y]);
      await p.tap(homes.map((h) => ({ p: h.p.clone().setY(h.p.y + 0.85), text: names[h.key][1] })), (i, n) => {
        const h = homes[i];
        const [kind, zh, where, en] = names[h.key];
        p.say(h.key === 'musheng' ? `${zh}：代表${where}（${n} / 8）` : `${zh}的家：${where}（${n} / 8）`, en);
        p.grow(`Z0_Play_Butterfly_${i + 1}`, 0);
        const seed = rand(0, TAU);
        const j = p.loose.add({ colors: colors(p, kind), span: 0.86, path: (t, out) => circle(out, h.p, Math.min(0.8, t * 0.5), Math.min(1.3, t * 0.7), seed + t * 1.6, seed) });
        p.loose.go(j);
      });
      p.heal();
      p.butterflies?.show(/^Z0_Butterflies/, 1);
      await p.wait(1.2);
      p.say('不只這 8 種。整座台灣的蝴蝶，都醒過來了！', 'And not only these eight: the whole island is waking up!');
      p.look([d.cam[0][0] + 1.5, d.cam[0][1] - 5, d.cam[0][2] + 1.5], [d.cam[1][0], d.cam[1][1], 2.6], 3);
      const kinds = Object.keys(COLORS);
      const hsl = {};
      for (let i = 0; i < 400; i++) {
        const c = colors(p, kinds[i % 8]);
        c[1].getHSL(hsl); // many kinds: every one a little different
        c[1].setHSL((hsl.h + rand(-0.06, 0.06) + 1) % 1, clamp01(hsl.s * rand(0.8, 1.15)), clamp01(hsl.l * rand(0.85, 1.2)));
        const h = homes[(Math.random() * 8) | 0].p;
        const from = new THREE.Vector3(h.x * 0.8 + mid.x * 0.2 + rand(-0.6, 0.6), h.y - 0.6, h.z + rand(-0.9, 0.9));
        const seed = rand(0, TAU);
        const r = rand(0.8, 5.5);
        const top = rand(0.8, 6.5);
        const w = rand(0.35, 0.8) * (i % 2 ? 1 : -1);
        const to = new THREE.Vector3();
        const path = (t, out) => {
          const k = ease(clamp01(t / 5));
          circle(to, mid, r, top, seed + t * w, seed);
          return out.set(THREE.MathUtils.lerp(from.x, to.x, k), THREE.MathUtils.lerp(from.y, to.y, Math.sqrt(k)), THREE.MathUtils.lerp(from.z, to.z, k));
        };
        p.loose.go(p.loose.add({ colors: c, span: rand(0.32, 0.6), path }), rand(0, 3.5));
      }
      await p.wait(5.5);
      p.say('有海邊、有森林、有高山，每一種環境都住著蝴蝶。小小的台灣有 400 多種蝴蝶，其中 50 多種只有台灣有。', 'Coast, forest and high mountains: butterflies live in all of them. Little Taiwan has over 400 species, and more than 50 live nowhere else.');
    },
  },

  // ---------------------------------------------------------------- 紫蝶幽谷：遷徙與越冬
  maolin: {
    title: '啟動國道讓蝶道',
    async script(p) {
      p.say('春天到了，紫斑蝶要往北飛。這裡還沒有防護網，牠們低低地飛過國道 3 號，被又快又大的車子撞落……', 'Spring: the purple crows are heading north. There is no net yet, so they fly low across National Freeway 3, and the cars knock them down…');
      await p.ask('封閉外側車道');
      p.traffic?.setClosed(true);
      p.say('蝴蝶多的時候，外側車道會封閉，車子只走內側，離蝴蝶遠一點。', 'When many butterflies are passing, the outer lane is closed and the cars keep to the inner lanes.');
      await p.wait(1.6);
      p.rise('Z7_Play_Net', 0, 2.3);
      p.rise('Z7_Play_Cones', 0, 0.6);
      await p.tween(0.7, (k) => p.grow('Z7_Play_Truck', k), pop);
      await p.tween(1.2, (k) => p.rise('Z7_Play_Cones', k, 0.6));
      p.say('可是牠們還是飛得很低。要怎麼讓牠們飛高呢？', 'But they still fly low. How can we get them to fly higher?');
      await p.ask('架起防護網');
      p.say('路邊架起約 4 公尺高的黑色防護網，蝴蝶碰到網子就往上飛，飛得比大車還高。', 'A black net about 4 metres high goes up beside the road, so the butterflies fly up, higher than the tallest trucks.');
      if (p.stream) p.stream.lowTo = 0;
      p.heal();
      await p.tween(2.6, (k) => p.rise('Z7_Play_Net', k, 2.3));
      await p.wait(7);
      p.say('從 2007 年起，台灣的國道會為蝴蝶讓路。以前每 100 隻大約有 3 隻被車撞死，現在 1,000 隻只剩大約 2 隻。', 'Since 2007, a freeway in Taiwan has made way for butterflies. Cars used to kill about 3 in every 100; now it is about 2 in every 1,000.');
    },
  },

  // ---------------------------------------------------------------- 金獅湖：蓋一座蝴蝶花園
  jinshi: {
    title: '種一座蝴蝶花園',
    async script(p) {
      let first = true;
      const plant = (name, depth) => {
        if (first) p.sink('Z6_Before_Dry_Garden', 1.4);
        first = false;
        return p.tween(2, (k) => p.rise(name, k, depth));
      };
      const host = () => plant('Z6_Play_Host_Trellis', 2.2);
      const nectar = () => plant('Z6_Play_Nectar_Beds', 1.3);
      p.say('花圃枯了，棚架也空空的，蝴蝶不會來。你想先種什麼？', 'Withered beds, an empty trellis: no butterflies. What will you plant first?');
      if ((await p.ask('種食草', '種蜜源花')) === 0) {
        await host();
        p.butterflies?.show(/^Z6_Demo/, 0.25);
        p.say('爬森藤是大白斑蝶毛毛蟲的食物。可是蝴蝶沒有花蜜喝，待不久。', 'The caterpillars have their vine to eat. But the butterflies find no nectar, and do not stay.');
        await p.wait(3.5);
        p.butterflies?.show(/^Z6_Demo/, 0);
        await p.ask('再種蜜源花');
        await nectar();
      } else {
        await nectar();
        p.butterflies?.show(/^Z6_Demo/, 0.35);
        p.say('蝴蝶來喝花蜜了！可是沒有爬森藤，毛毛蟲沒東西吃，牠們喝完就飛走。', 'Butterflies come for the nectar! But with no vine for their caterpillars to eat, they drink and leave.');
        await p.wait(3.5);
        p.butterflies?.show(/^Z6_Demo/, 0);
        await p.ask('再種食草');
        await host();
      }
      p.heal();
      p.grow('Z6_Drinking_Idea', 1);
      p.butterflies?.show(/^Z6_(Demo|Butterflies_Outdoor)/, 1);
      await p.wait(3);
      p.say('毛毛蟲有葉子吃，蝴蝶有花蜜喝。兩種都種，牠們才會住下來，這就是蝴蝶花園的祕密。', 'Leaves for the caterpillars, nectar for the butterflies. Plant both, and they stay: that is the secret of a butterfly garden.');
    },
  },

  // ---------------------------------------------------------------- 黃蝶翠谷：社區守護森林
  meinong: {
    title: '守住黃蝶翠谷',
    async script(p) {
      const DAM = 'Z5_Play_Dam_Built';
      const WATER = 'Z5_Play_Flood';
      const FOREST = 'Z5_Senna_Grove';
      const ribbons = 'Z5_Ribbon_Line'; // no figures on the island: the villagers' yellow ribbons stand for them
      p.say('1990 年代，有人想在這裡蓋水庫。紅旗和紅白虛線，就是大壩要蓋的地方。', 'In the 1990s a dam was planned here. The red flags and dashes show where it was to stand.');
      await p.ask('如果蓋了…');
      p.say('大壩蓋起來，水慢慢淹上來……', 'The dam goes up, and the water rises…');
      p.sink('Z5_Before_Survey', 1.6);
      p.tween(1, (k) => p.grow('Z5_Play_Dam_Outline', 1 - k));
      await p.tween(3, (k) => p.rise(DAM, k, 7));
      p.butterflies?.show(/^Z5_/, 0);
      await p.tween(4.5, (k) => {
        p.rise(WATER, k, 3.4);
        p.rise(FOREST, 1 - k * 0.999, 4.6);
      });
      p.say('黃蝶寶寶吃的鐵刀木林，沉到水裡。滿谷的黃蝶，也不見了。', 'The cassia forest that feeds the caterpillars is under water. The butterflies of the valley are gone.');
      await p.ask('一起守住');
      p.say('美濃的居民站出來，把黃絲帶一條一條繫起來，連成一條線……', 'The people of Meinong stood up and tied their yellow ribbons, one by one, into a line…');
      p.tween(3.2, (k) => {
        p.rise(WATER, 1 - k, 3.4);
        p.rise(FOREST, Math.max(0.02, k), 4.6);
      });
      await p.tween(3.4, (k) => p.rise(DAM, 1 - k, 7));
      await p.tween(1.6, (k) => p.rise(ribbons, k, 2));
      p.heal();
      p.tween(1.6, (k) => p.rise('Z5_Senna_Saplings', k, 1.4));
      p.grow('Z5_Puddling_Butterflies', 1);
      p.butterflies?.show(/^Z5_/, 1);
      await p.wait(3.5);
      p.say('水庫沒有蓋。1995 年起，大家辦黃蝶祭，守住了森林，也守住了黃蝶。', 'The dam was not built. With the Yellow Butterfly Festival, begun in 1995, they kept the forest, and its butterflies.');
    },
  },

  // ---------------------------------------------------------------- 嘉大：蝴蝶的一生
  chiayi: {
    title: '陪牠長大',
    async script(p, d) {
      const near = (i) => {
        const [x, y, z] = d.stages[i];
        return [[x + (i === 0 || i === 3 ? 0.9 : -0.9), y - 4.6, z + 2.4], [x, y, z + 0.75]];
      };
      const STEPS = [
        ['卵', '黃裳鳳蝶媽媽把卵產在馬兜鈴的葉子上，寶寶一出生就有東西吃。', 'Egg: the golden birdwing lays it on a pipevine leaf, so the baby has food from the first day.', '孵出來'],
        ['毛毛蟲', '毛毛蟲每天吃馬兜鈴的葉子，越長越大。', 'Caterpillar: it eats pipevine leaves and grows bigger every day.', '變成蛹'],
        ['蛹', '牠吐絲把自己固定在枝條上，在裡面慢慢變身。', 'Pupa: fixed to the stem with its own silk, it changes inside.', '羽化'],
        ['蝴蝶', '翅膀張開了！黃裳鳳蝶是台灣自己的鳥翼蝶親戚，也是受保護的蝴蝶。', 'Butterfly: the wings open! The golden birdwing is Taiwan’s own relative of the birdwings, and it is protected.', '看牠的一生'],
      ];
      p.say('這裡的馬兜鈴枯了。黃裳鳳蝶媽媽找不到地方產卵，好久沒有來了。', 'The pipevine here has withered. The golden birdwing finds nowhere to lay her eggs, and has not come for a long time.');
      await p.ask('種回馬兜鈴');
      p.sink('Z4_Before_Empty', 1.6);
      p.heal();
      await p.tween(2.2, (k) => p.grow('Z4_Play_Arbour_Vine', k), pop);
      p.say('馬兜鈴長回來了！你看，葉子上多了一顆小小的卵……', 'The pipevine is back! And look: one tiny egg on a leaf…');
      await p.wait(1.6);
      for (let i = 0; i < 4; i++) {
        const [name, zh, en, next] = STEPS[i];
        await p.look(...near(i), i ? 1.8 : 2.2);
        await p.tween(0.9, (k) => p.grow(`Z4_Play_Stage_${i + 1}`, k), pop);
        p.say(`${i + 1}. ${name}：${zh}`, en);
        await p.ask(next);
      }
      p.butterflies?.show(/^Z4_Life/, 1);
      await p.look(...d.cam, 2.2);
      p.say('卵、毛毛蟲、蛹、蝴蝶，每一步都靠馬兜鈴和安全的家。少了一步，就沒有下一隻蝴蝶。', 'Egg, caterpillar, pupa, butterfly: every step needs the pipevine and a safe home. Miss one, and there is no next butterfly.');
    },
  },

  // ---------------------------------------------------------------- 木生：從捕蝶到護蝶
  musheng: {
    title: '打開標本箱',
    before(p, d) {
      const to = V([...d.to, 0]);
      to.y = V(d.hinge).y;
      p.cells = d.cells.map(([x, y, z, kind]) => {
        const from = V([x, y, z]);
        const seed = rand(0, TAU);
        const r = rand(1.2, 2.6);
        const h = rand(0.6, 1.9);
        const w = rand(0.5, 0.9);
        const goal = new THREE.Vector3();
        const path = (t, out) => {
          const k = ease(clamp01((t - 0.6) / 4.5));
          circle(goal, to, r, h, seed + t * w, seed);
          out.lerpVectors(from, goal, k);
          out.y += Math.min(1, t) * 0.5 * (1 - k) + Math.sin(Math.PI * k) * 1.2;
          return out;
        };
        return p.loose.add({ colors: colors(p, kind), span: 0.38, path, pitch: THREE.MathUtils.degToRad(d.tilt) });
      });
    },
    async script(p, d) {
      p.say('1960 到 1975 年，台灣每年有超過 2,000 萬隻蝴蝶被抓來加工，埔里就是中心。牠們被釘進箱子，賣到國外。', 'From 1960 to 1975, over 20 million butterflies a year were caught for trade, with Puli at the centre: pinned in boxes and sold abroad.');
      await p.ask('打開標本箱');
      await p.tween(2, (k) => p.turnX('Z3_Play_Case_Lid', THREE.MathUtils.degToRad(-d.open) * (1 - k)));
      p.say('如果可以重來一次，讓牠們飛回去……', 'If only we could let them fly again…');
      p.cells.forEach((i, n) => p.loose.go(i, 0.15 * n + rand(0, 0.2)));
      await p.wait(3);
      await p.look(...d.cam2, 3.2);
      p.say('等著賣到國外的貨箱，也用不到了。這裡改種毛毛蟲的食草，變成大家的教室。', 'The crates for export are no longer needed. Food plants for caterpillars grow here now, and it is a classroom.');
      p.heal();
      await p.sink('Z3_Before_Export', 1.8, 1.8);
      p.butterflies?.show(/^Z3_Class/, 1);
      await p.tween(2, (k) => p.rise('Z3_Play_Class_Plants', k, 1.4));
      await p.wait(3.5);
      p.say('木生昆蟲館的一家人從捕蝶起家，後來說：「蝴蝶可以不捕，但小孩的生態教育不可不重視。」', 'The family behind this museum began as butterfly catchers, and came to say: “We can stop catching butterflies, but never stop teaching children about nature.”');
    },
  },

  // ---------------------------------------------------------------- 富源：森林與溪谷就是家
  fuyuan: {
    title: '50 年的樟樹林',
    async script(p) {
      const AGES = [1, 5, 15, 30, 50];
      p.say('約 50 年前，這裡還是一片空地。人們種下樟樹苗。拉動時間，看小苗長成森林。', 'About 50 years ago this was bare ground, and people planted camphor seedlings. Drag the years and watch them grow.');
      let healed = false;
      await p.slide(50, (v) => `第 ${v} 年`, (v) => {
        p.rise('Z8_Before_Stakes', 1 - clamp01(v / 4), 1.6);
        AGES.forEach((age, i) => p.grow(`Z8_Play_Camphor_${i + 1}`, ease(clamp01(i ? (v - AGES[i - 1]) / (age - AGES[i - 1]) : v))));
        p.rise('Z8_Camphor_Grove', ease(clamp01((v - 26) / 24)), 5.4); // the big old ones behind
        p.butterflies?.show(/^Z8_/, v < 8 ? 0 : (v / 50) ** 1.5);
        if (v > 24 && !healed) (healed = true), p.heal();
      });
      p.heal();
      await p.wait(3);
      p.say('台灣最大的樟樹林，養活了吃樟樹葉的青帶鳳蝶。森林和溪谷裡，調查到 148 種蝴蝶。今天種一棵樹，就是 50 年後的蝴蝶。', 'Taiwan’s largest camphor forest feeds the common bluebottle; 148 butterfly species were found here. A tree planted today is butterflies in 50 years.');
    },
  },

  // ---------------------------------------------------------------- 拉拉山：只靠一種樹活著
  lalashan: {
    title: '把檫樹種回來',
    async script(p) {
      const TREE = ['Z2_Play_Sassafras', 'Z2_Host_Branch', 'Z2_Fallen_Leaves'];
      p.say('這裡本來有一棵大樹，現在只剩一個空空的樹洞。住在這裡的寬尾鳳蝶，也跟著不見了。', 'A tall tree used to stand here. Now there is only a hole in the ground, and the broad-tailed swallowtail is gone too.');
      await p.ask('為什麼牠也不見了？');
      p.say('因為寬尾鳳蝶的毛毛蟲，只吃「台灣檫樹」這一種樹。樹不見了，毛毛蟲就沒有東西吃。', 'Because its caterpillars eat nothing but one tree: the Taiwan sassafras. No tree, nothing to eat.');
      await p.ask('種回檫樹');
      p.say('種回一棵小樹，等它慢慢長大。', 'Plant the tree again, and wait for it to grow.');
      p.sink('Z2_Before_Pit', 1.4);
      await p.tween(4.5, (k) => p.grow(TREE[0], k), pop);
      p.grow(TREE.slice(1), 1);
      p.heal();
      p.butterflies?.show(/^Z2_(Sassafras|Butterflies_Maraho)/, 1);
      await p.wait(3.5);
      p.say('一種樹，養活一種蝴蝶。寬尾鳳蝶只住在台灣，保護這棵樹，就是保護牠。', 'One tree keeps one butterfly alive. The broad-tailed swallowtail lives only in Taiwan: protect the tree, protect the butterfly.');
    },
  },

  // ---------------------------------------------------------------- 劍南：城市也能留住蝴蝶
  jiannan: {
    title: '替城市種花',
    async script(p, d) {
      const N = d.roofs.length;
      p.say('熱鬧的台北，屋頂和陽台卻空空的，蝴蝶飛過，找不到地方停。點每一棟樓，替它種花。', 'Busy Taipei, but bare roofs and balconies: nowhere for a butterfly to land. Tap each building to plant it.');
      await p.tap(d.roofs.map((r, i) => ({ p: V([r[0], r[1], r[2] + 0.5]), text: `第 ${i + 1} 棟樓` })), (i, n) => {
        p.tween(0.5, (k) => p.grow(`Z1_Before_Roof_${i + 1}`, 1 - k));
        p.tween(1.4, (k) => p.grow(`Z1_Play_Green_${i + 1}`, k), pop);
        p.butterflies?.show(/^Z1_City/, n / N);
        p.say(n < N ? `種好 ${n} 棟，還有 ${N - n} 棟。蝴蝶開始飛進來了！` : '最後，把路邊的樹也種回來。', n < N ? `${n} planted, ${N - n} to go. The butterflies are coming in!` : 'And last, the trees along the street.');
      });
      p.heal();
      p.sink('Z1_Before_Street', 1.6);
      await p.tween(2, (k) => p.rise('Z1_Play_Street_Trees', k, 3));
      await p.wait(3);
      p.say('城市，也可以是蝴蝶的家。旁邊的劍南山，志工從 2002 年起照顧棲地，台北市區就能看到上百種蝴蝶。', 'A city can be a butterfly home too. On Jiannan hill next door, volunteers have cared for the habitat since 2002, and over a hundred species can be seen.');
    },
  },
};
