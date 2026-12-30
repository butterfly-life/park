import * as THREE from 'three';
import { V, pop } from './play.js';
import { nameOfSpecies } from './butterflies.js';
import { TOUCH } from './controls.js';
import { higher } from './sound.js';

// What happens in each zone's hands-on scene, one script per zone. The meaning each one must get across is in
// 02_專案資料/docs/08_作品定義與蝴蝶故事.md (section 5.3 and 13); facts in the words must stay within what docs/08 marks
// as checked. A script reads from top to bottom: p.say(words) · await p.ask(button) · await p.tween(seconds, …) ·
// await p.hands.<tool>(…).
//
// 2026-12-30, the user: the scenes of the day before had become too complicated. Buttons and a picture that moves are the
// rule again; hands on (hands.js) only where it was fun: steering a butterfly at the entrance, watering and the magnifying
// glass at 金獅湖, freeing the butterflies and one photograph at 木生, the basket over the roofs of 台北.
// Every scene begins with the zone as it was found (world.js, the "before" of its table) and ends with it as it stays;
// before() only adds what a scene needs beyond that. p.heal() brings the colours back at the right moment.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);

/** round and round a place: out = centre + a ring, never quite the same */
function circle(out, c, r, h, a, seed) {
  return out.set(c.x + Math.cos(a) * r, c.y + h + Math.sin(a * 1.7 + seed) * 0.35, c.z + Math.sin(a) * r);
}

export const PLAYS = {
  // ---------------------------------------------------------------- 總入口：每一種地方都住著蝴蝶
  entrance: {
    title: '喚醒蝴蝶王國',
    async script(p, d) {
      const HOMES = {
        jiannan: ['paris', '大琉璃紋鳳蝶醒了！牠住在城市旁邊的山坡上：台北・劍南蝶園。', 'Paris peacock: on a hillside beside the city, Jiannan in Taipei.'],
        lalashan: ['maraho', '寬尾鳳蝶醒了！牠住在高高的山上，只有台灣有：桃園・拉拉山。', 'Broad-tailed swallowtail: high in the mountains, and only in Taiwan. Lalashan, Taoyuan.'],
        musheng: ['neptis', '埔里三線蝶醒了！牠喜歡樹林旁邊開闊的地方，也只有台灣有：南投・埔里。', 'Taiwan sailer: open places beside the woods, and only in Taiwan. Puli, Nantou.'],
        chiayi: ['troides', '是同伴！這隻黃裳鳳蝶在嘉義的昆蟲館，等一下可以陪牠長大。', 'One of your own kind! This golden birdwing is at the insect museum in Chiayi: you can help it grow up later.'],
        meinong: ['lemon', '淡黃蝶醒了！牠住在種滿鐵刀木的山谷：高雄・黃蝶翠谷。', 'Lemon emigrant: a valley full of cassia trees, Meinong in Kaohsiung.'],
        jinshi: ['idea', '大白斑蝶醒了！牠喜歡海邊的樹林，在高雄・金獅湖蝴蝶園也看得到。', 'Paper kite: woods beside the sea. You can also meet it in the garden at Golden Lion Lake, Kaohsiung.'],
        maolin: ['crow', '斯氏紫斑蝶醒了！牠在溫暖的山谷裡過冬：高雄・紫蝶幽谷。', 'Double-branded crow: it spends the winter in a warm valley, Maolin in Kaohsiung.'],
        fuyuan: ['sarpedon', '青帶鳳蝶醒了！牠住在樟樹林和溪谷：花蓮・富源。', 'Common bluebottle: camphor woods and streams, Fuyuan in Hualien.'],
      };
      const homes = d.homes.map(([x, y, z, key]) => ({ p: V([x, y, z]), key, up: false }));
      const mid = V([d.map[0], d.map[1], homes[0].p.y]);

      const me = V([-24.1, -107.3, homes[0].p.y + 0.85]); // over the sea, south of all the sleepers
      const trail = [me.clone()];
      const small = innerWidth < 700;
      let size = 0;
      const lead = p.loose.add({ species: 'troides', span: 1.15, path: (t, out) => out.copy(me).setY(me.y + 0.1 * Math.sin(t * 3)) });
      p.loose.list[lead].size = 0;
      p.loose.go(lead);

      // first: which one am I, what is to be done, and how. The camera stands close, the sleepers can be seen behind
      p.say('任務：飛過去碰一碰，叫醒 8 隻睡著的蝴蝶。', 'Your mission: fly over and touch the eight sleeping butterflies to wake them.');
      const you = p.badge('<b>這隻是你！</b><i></i>', 'you', () => _b.copy(me).setY(me.y + 0.1));
      const sleepers = homes.map((h) => p.badge('<i>zzz</i>', 'asleep', () => (h.up ? null : _b.copy(h.p).setY(h.p.y + 0.55))));
      p.guide([[GUIDE.you, '你是這隻<b>黃裳鳳蝶</b>'], [GUIDE.sleep, '飛去碰有 <b>zzz</b> 的蝴蝶'], TOUCH ? [GUIDE.finger, '<b>手指按住</b>哪裡，就飛去哪裡'] : [GUIDE.mouse, '<b>滑鼠移到</b>哪裡，就飛去哪裡<br />（方向鍵也可以）']]);
      p.look([-24.3, -112.6, 4.7], [-24.1, -106.3, homes[0].p.y + 0.5], 1.4);
      p.sound?.play('flit', { loud: 2.2 });
      await p.tween(0.9, (k) => (p.loose.list[lead].size = size = k), pop);
      await p.ask('我準備好了，出發！');
      p.guide(null);
      you.el.classList.add('far');
      you.el.firstChild.textContent = '你';
      p.look(...d.cam, 1.8);
      p.say('你是圈圈裡的黃裳鳳蝶。跟著箭頭，飛去叫醒第一隻！', 'You are the golden birdwing in the ring. Follow the arrow and wake the first one!');
      const way = p.badge('<svg viewBox="0 0 40 40"><path d="M20 4L34 30L20 23L6 30Z"/></svg>', 'way', () => null);
      const vel = new THREE.Vector3();
      const behind = (far, out) => {
        // so far back on the way the leader came
        let left = far;
        for (let i = trail.length - 1; i > 0; i--) {
          const s = trail[i].distanceTo(trail[i - 1]);
          if (s >= left) return out.lerpVectors(trail[i], trail[i - 1], left / s);
          left -= s;
        }
        return out.copy(trail[0]);
      };
      let n = 0;
      await p.hands.fly({
        at: me,
        goal: () => homes.filter((h) => !h.up).sort((a, b) => a.p.distanceTo(me) - b.p.distanceTo(me))[0].p,
        frame: (dt, dir) => {
          vel.addScaledVector(dir, dt * 10).multiplyScalar(Math.max(0, 1 - dt * 3.6));
          me.addScaledVector(vel, dt);
          const fast = Math.min(1, vel.length() / 2.6);
          p.sound?.keep('wings', { loud: 0.35 + 0.65 * fast, rate: 0.72 + 0.42 * fast });
          _a.subVectors(me, mid).setY(0);
          if (_a.length() > 6.4) me.copy(mid).add(_a.setLength(6.4)).setY(trail[0].y);
          if (me.distanceTo(trail.at(-1)) > 0.06) trail.push(me.clone()), trail.length > 400 && trail.shift();
          for (const h of homes) {
            if (h.up || Math.hypot(h.p.x - me.x, h.p.z - me.z) > 0.62) continue;
            h.up = true;
            n++;
            p.hands.did('wake', { rate: higher(n - 1) });
            const [kind, zh, en] = HOMES[h.key];
            p.say(`${zh}（${n} / 8）`, en);
            p.grow(`Z0_Play_Butterfly_${homes.indexOf(h) + 1}`, 0);
            const place = 0.75 * n;
            const seed = rand(0, TAU);
            p.loose.go(p.loose.add({
              species: kind, span: 0.72,
              path: (t, out) => {
                behind(place, out);
                out.y += 0.12 * Math.sin(t * 2.6 + seed);
                return out.lerp(h.p, 1 - ease(clamp01(t / 0.9)));
              },
            }));
          }
          // an arrow beside the butterfly points at the nearest that still sleeps
          const next = homes.filter((h) => !h.up).sort((a, b) => a.p.distanceTo(me) - b.p.distanceTo(me))[0];
          const a = p.hands.screen(me);
          const b = next && p.hands.screen(next.p);
          const turn = next ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
          way.at = () => (next && Math.hypot(b.x - a.x, b.y - a.y) > (small ? 48 : 90) ? _b.copy(me) : null);
          way.el.firstChild.style.transform = `rotate(${turn + Math.PI / 2}rad) translateY(-${small ? 52 : 78}px)`;
          sleepers.forEach((m, i) => m.el.classList.toggle('next', homes[i] === next));
          return n === 8;
        },
      });
      for (const m of [you, way, ...sleepers]) m.drop();
      p.heal();
      p.butterflies?.show(/^Z0_Butterflies/, 1);
      await p.wait(1.6);

      p.sound?.play('flock');
      p.say('不只這 8 種。整座台灣的蝴蝶，都醒過來了！', 'And not only these eight: the whole island is waking up!');
      p.look([d.cam[0][0] + 1.5, d.cam[0][1] - 5, d.cam[0][2] + 1.5], [d.cam[1][0], d.cam[1][1], 2.6], 3);
      const kinds = [...Object.values(HOMES).map((q) => q[0]), 'tirumala', 'chrysippus', 'polytes', 'troidesF']; // the eight, and four more kinds of the island
      for (let i = 0; i < 400; i++) {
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
        p.loose.go(p.loose.add({ species: kinds[i % kinds.length], span: rand(0.32, 0.6), path }), rand(0, 3.5));
      }
      await p.wait(5.5);
      p.say('小小的台灣有 400 多種蝴蝶，其中 50 多種只有台灣有。因為這裡有海邊也有高山，每一種環境都住著不同的蝴蝶。', 'Little Taiwan has over 400 species, and more than 50 live nowhere else: from the coast to the high mountains, each kind of place has its own butterflies.');
    },
  },

  // ---------------------------------------------------------------- 紫蝶幽谷：遷徙與越冬
  maolin: {
    title: '啟動國道讓蝶道',
    async script(p) {
      p.say('春天到了，紫斑蝶要往北飛。這裡還沒有防護網，牠們低低地飛過國道 3 號，被又快又大的車子撞落……', 'Spring: the purple crows are heading north. There is no net yet, so they fly low across National Freeway 3, and the cars knock them down…');
      await p.ask('封閉外側車道');
      p.traffic?.setClosed(true);
      p.sound?.play('truck');
      p.say('蝴蝶多的時候，外側車道會封閉，車子只走內側，離蝴蝶遠一點。', 'When many butterflies are passing, the outer lane is closed and the cars keep to the inner lanes.');
      await p.wait(1.6);
      p.sound?.play('cone');
      p.rise('Z7_Play_Net', 0, 2.3);
      p.rise('Z7_Play_Cones', 0, 0.6);
      await p.tween(0.7, (k) => p.grow('Z7_Play_Truck', k), pop);
      await p.tween(1.2, (k) => p.rise('Z7_Play_Cones', k, 0.6));
      p.say('可是牠們還是飛得很低。要怎麼讓牠們飛高呢？', 'But they still fly low. How can we get them to fly higher?');
      await p.ask('架起防護網');
      p.say('路邊架起約 4 公尺高的黑色防護網，蝴蝶碰到網子就往上飛，飛得比大車還高。', 'A black net about 4 metres high goes up beside the road, so the butterflies fly up, higher than the tallest trucks.');
      p.sound?.play('net');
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
      const beds = p.pieces('Z6_Play_Nectar_Beds', { by: /Crate/, join: 0.5, only: /Leaf|Pentas|Lantana|White|Purple/, fresh: true });
      beds.rest.visible = false; // the boxes and their soil
      const vine = p.pieces('Z6_Play_Host_Trellis', { bins: 9, axis: 'z', only: /Vine|Leaf|Eupatorium/, fresh: true });
      vine.rest.visible = false;
      // the caterpillars and pupae on the vine come last, when the garden is alive
      const later = vine.rest.children.filter((m) => /Pupa|Caterpillar|M_Dark/.test(m.material.name));
      for (const m of later) m.visible = false;
      const trellis = V([-38.2, -66.25, 0.5]);
      const YOUNG = 0.5; // newly planted; the water makes them grow
      let first = true;
      const clear = () => first && ((first = false), p.sink('Z6_Before_Dry_Garden', 1.4));
      const host = () => (clear(), p.sound?.play('plant'), p.sound?.play('vine', { delay: 0.5 }), (vine.rest.visible = true), p.tween(1.8, (k) => p.wave(vine, k * YOUNG)));
      const nectar = () => (clear(), p.sound?.play('plant'), [0.35, 0.6, 0.82, 1.1].forEach((delay, i) => p.sound?.play('sprout', { delay, rate: higher(i) * 0.9 })), (beds.rest.visible = true), p.tween(1.6, (k) => beds.forEach((b) => b.set(k * YOUNG)), pop));

      p.hands.step(1, 3, '種植物');
      p.say('花圃枯了，棚架也空空的，蝴蝶不會來。你想先種什麼？', 'Withered beds, an empty trellis: no butterflies. What will you plant first?');
      if ((await p.ask('種食草', '種蜜源花')) === 0) {
        await host();
        p.butterflies?.show(/^Z6_Demo/, 0.25);
        p.say('爬森藤是大白斑蝶毛毛蟲的食物。可是蝴蝶沒有花蜜喝，待不久。', 'The caterpillars have their vine to eat. But the butterflies find no nectar, and do not stay.');
        await p.wait(3);
        p.butterflies?.show(/^Z6_Demo/, 0);
        await p.ask('再種蜜源花');
        await nectar();
      } else {
        await nectar();
        p.butterflies?.show(/^Z6_Demo/, 0.35);
        p.say('蝴蝶來喝花蜜了！可是沒有爬森藤，毛毛蟲沒東西吃，牠們喝完就飛走。', 'Butterflies come for the nectar! But with no vine for their caterpillars to eat, they drink and leave.');
        await p.wait(3);
        p.butterflies?.show(/^Z6_Demo/, 0);
        await p.ask('再種食草');
        await host();
      }

      p.hands.step(2, 3, '澆水');
      p.say('剛種下的植物要喝水。提著水壺，每一塊都澆一澆。', 'New plants need water. Take the can to every one of them.');
      p.sound?.play('can');
      const spots = [trellis, ...beds.map((b) => b.p.clone().setY(b.p.y + 0.4))];
      await p.hands.sweep({
        points: spots, dwell: 1.3, r: 80, cursor: CAN, dot: '<i></i>', tip: WATER, sound: 'soak', during: 'pour',
        fn: (i, k) => {
          p.water(i ? spots[i] : spots[0].clone().setX(spots[0].x + rand(-2, 2)), 0.6);
          if (i) beds[i - 1].set(YOUNG + (1 - YOUNG) * ease(k));
          else p.wave(vine, YOUNG + (1 - YOUNG) * k);
        },
      });
      p.heal();
      later.forEach((m) => (m.visible = true));
      p.grow('Z6_Drinking_Idea', 1);
      p.butterflies?.show(/^Z6_(Demo|Butterflies_Outdoor)/, 1);
      await p.wait(1.6);

      p.hands.step(3, 3, '找蛹');
      p.say('大白斑蝶住下來了，還把卵產在爬森藤上。毛毛蟲長大後變成蛹，會閃著金屬般的金色光澤。用放大鏡找找看！', 'The paper kites have moved in and laid their eggs on the vine. The grown caterpillars turn into pupae that shine like gold. Find one with the glass!');
      await p.look([-38.3, -70.4, 2.1], [-38.3, -66.4, 1.35], 2.2);
      const gold = p.places('Z6_Play_Host_Trellis', /Pupa_Gold/, 0.3);
      const i = await p.hands.lens({ find: gold });
      const g = gold[Math.max(0, i)];
      p.say('找到了，金色的蛹！再過一陣子，就會有一隻新的大白斑蝶飛出來。', 'There it is, the golden pupa! Before long, a new paper kite will fly out of it.');
      await p.look([g.x + 0.25, -g.z - 1.5, g.y + 0.2], [g.x, -g.z, g.y], 1.4);
      await p.wait(2.4);
      await p.look(...p.now.data.cam, 2);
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
      p.sound?.play('dam');
      await p.tween(3, (k) => p.rise(DAM, k, 7));
      p.butterflies?.show(/^Z5_/, 0);
      p.sound?.play('flood');
      await p.tween(4.5, (k) => {
        p.rise(WATER, k, 3.4);
        p.rise(FOREST, 1 - k * 0.999, 4.6);
      });
      p.say('黃蝶寶寶吃的鐵刀木林，沉到水裡。滿谷的黃蝶，也不見了。', 'The cassia forest that feeds the caterpillars is under water. The butterflies of the valley are gone.');
      await p.ask('一起守住');
      // (the ribbons are our own sign for the people who stood up, not something that was reported: docs/08, section 13)
      p.say('美濃的居民站出來了。這裡的每一條黃絲帶，都代表一位願意守護山谷的人……', 'The people of Meinong stood up. Each yellow ribbon here stands for someone who chose to guard the valley…');
      p.sound?.play('recede');
      p.tween(3.2, (k) => {
        p.rise(WATER, 1 - k, 3.4);
        p.rise(FOREST, Math.max(0.02, k), 4.6);
      });
      await p.tween(3.4, (k) => p.rise(DAM, 1 - k, 7));
      p.sound?.play('ribbons');
      await p.tween(1.6, (k) => p.rise(ribbons, k, 2));
      p.heal();
      [0.1, 0.5, 0.85, 1.2].forEach((delay, i) => p.sound?.play('sprout', { delay, rate: 0.85 + 0.08 * i }));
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
    setup: living,
    async script(p, d) {
      const near = (i) => {
        const [x, y, z] = d.stages[i];
        return [[x + (i === 0 || i === 3 ? 0.7 : -0.7), y - 3.7, z + 2], [x, y, z + 0.75]];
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
      p.sound?.play('plant');
      p.sound?.play('vine', { delay: 0.4 });
      p.heal();
      await p.tween(2.2, (k) => p.grow('Z4_Play_Arbour_Vine', k), pop);
      p.say('馬兜鈴長回來了！你看，葉子上多了一顆小小的卵……', 'The pipevine is back! And look: one tiny egg on a leaf…');
      await p.wait(1.6);
      // what each of them does, one hears as well, in time with how it moves (living)
      const quick = () => [0, 0.37, 0.74, 1.11, 1.48].forEach((delay) => p.sound?.play('beat', { delay, rate: 1.25 }));
      const alive = [
        () => [p.again(2.1, () => p.sound?.play('knock'))],
        () => [p.again(2.6, () => p.sound?.play('munch', { loud: 0.7 }))],
        () => [p.again(3.1, () => p.sound?.play('silk', { loud: 0.8 }), 1.2)],
        () => [p.again(2.99, () => p.sound?.play('beat')), p.again(5.2, quick)],
      ];
      let hush = [];
      for (let i = 0; i < 4; i++) {
        const [name, zh, en, next] = STEPS[i];
        await p.look(...near(i), i ? 1.8 : 2.2);
        hush.forEach((stop) => stop());
        p.sound?.play(['egg', 'munch', 'silk', 'emerge'][i]);
        await p.tween(0.9, (k) => p.grow(`Z4_Play_Stage_${i + 1}`, k), pop);
        p.say(`${i + 1}. ${name}：${zh}`, en);
        hush = alive[i]();
        await p.ask(next);
      }
      hush.forEach((stop) => stop());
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
        const r = rand(0.7, 1.9);
        const h = rand(-0.2, 1.1);
        const w = rand(0.5, 0.9);
        const goal = new THREE.Vector3();
        const path = (t, out) => {
          const k = ease(clamp01((t - 0.3) / 4));
          circle(goal, to, r, h, seed + t * w, seed);
          out.lerpVectors(from, goal, k);
          out.y += Math.min(1, t) * 0.5 * (1 - k) + Math.sin(Math.PI * k) * 1.2;
          return out;
        };
        return p.loose.add({ species: kind, span: 0.38, path, pitch: THREE.MathUtils.degToRad(d.tilt) });
      });
    },
    async script(p, d) {
      const rad = THREE.MathUtils.degToRad;
      p.say('1960 到 1975 年，台灣每年有超過 2,000 萬隻蝴蝶被抓來加工，埔里就是中心。牠們被釘進箱子，賣到國外。', 'From 1960 to 1975, over 20 million butterflies a year were caught for trade, with Puli at the centre: pinned in boxes and sold abroad.');
      await p.ask('打開標本箱');
      p.look([-7.9, 16.6, 5.4], [-7.9, 21.9, 2], 1.8);
      p.sound?.play('lid');
      await p.tween(2, (k) => p.turnX('Z3_Play_Case_Lid', rad(-d.open) * (1 - k)));

      p.hands.step(1, 2, '放回天空');
      p.say('如果可以重來一次……滑過每一隻蝴蝶，把釘住牠的針拔起來，讓牠飛。', 'If only we could do it over… Pass over each butterfly, pull out the pin, and let it fly.');
      await p.hands.sweep({
        points: d.cells.map(([x, y, z]) => V([x, y, z + 0.05])), r: 44, dot: '<i></i>', sound: 'pin',
        tip: TOUCH ? '手指滑過每一隻蝴蝶' : '滑鼠滑過每一隻蝴蝶，或一下一下按 <kbd>空白鍵</kbd>',
        fn: (i, _, n) => {
          p.loose.go(p.cells[i]);
          if (n === 12) p.say('飛起來了！還有一半，繼續。', 'They are flying! Half of them are still waiting.');
        },
      });
      await p.wait(1);

      p.hands.step(2, 2, '用相機收藏');
      p.say('箱子空了，等著賣到國外的貨箱也用不到了。這裡改種毛毛蟲的食草，變成大家的教室。', 'The case is empty, and the crates for export are no longer needed. Food plants for caterpillars grow here now, and it is a classroom.');
      await p.look(...d.cam2, 2.6);
      p.heal();
      p.sink('Z3_Before_Export', 1.8, 1.8);
      p.sound?.play('crates');
      p.sound?.play('plant', { delay: 1.1 });
      [1.6, 1.95, 2.25].forEach((delay, i) => p.sound?.play('sprout', { delay, rate: higher(i) * 0.9 }));
      p.butterflies?.show(/^Z3_Class/, 1);
      await p.tween(2, (k) => p.rise('Z3_Play_Class_Plants', k, 1.4));
      await p.wait(1.4);
      p.say('想留住蝴蝶，還有更好的方法：拍下來，牠還能繼續飛。拍一張照片吧！', 'There is a better way to keep a butterfly: take its picture, and it goes on flying. Take one!');
      await p.hands.shots({
        n: 1,
        who: () => p.cells.map((i, j) => ({ p: p.loose.list[i]?.p, id: i, zh: nameOfSpecies(d.cells[j][3])[0] })).filter((q) => q.p && p.loose.list[q.id].t > 0),
        shot: (q) => {
          const cam = (p.lensEye ??= new THREE.PerspectiveCamera(32, 300 / 220, 0.05, 400));
          cam.position.copy(p.camera.position).sub(q.p).setLength(1.5).add(q.p);
          cam.lookAt(q.p);
          cam.updateMatrixWorld();
          return p.photo(cam, 300, 220);
        },
      });
      p.say('木生昆蟲館的一家人從捕蝶起家，後來說：「蝴蝶可以不捕，但小孩的生態教育不可不重視。」今天，我們用眼睛和相機收藏蝴蝶。', 'The family behind this museum began as butterfly catchers, and came to say: “We can stop catching butterflies, but never stop teaching children about nature.” Today we collect with our eyes and cameras.');
    },
  },

  // ---------------------------------------------------------------- 富源：森林與溪谷就是家
  fuyuan: {
    title: '50 年的樟樹林',
    async script(p) {
      const AGES = [1, 5, 15, 30, 50];
      p.fresh(['Z8_Camphor_Grove', ...AGES.map((_, i) => `Z8_Play_Camphor_${i + 1}`)]);
      p.say('約 50 年前，這裡還是一片空地。人們種下樟樹苗。拉動時間，看小苗長成森林。', 'About 50 years ago this was bare ground, and people planted camphor seedlings. Drag the years and watch them grow.');
      let healed = false;
      let grown = 0; // how many of the five have been heard
      await p.slide(50, (v) => `第 ${v} 年`, (v) => {
        p.rise('Z8_Before_Stakes', 1 - clamp01(v / 4), 1.6);
        const now = AGES.filter((age) => v >= age * 0.7).length;
        if (now > grown) p.sound?.play('tree', { rate: 1.3 - 0.12 * now });
        grown = Math.max(grown, now);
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
      p.fresh(TREE);
      p.say('這裡本來有一棵大樹，現在只剩一個空空的樹洞。住在這裡的寬尾鳳蝶，也跟著不見了。', 'A tall tree used to stand here. Now there is only a hole in the ground, and the broad-tailed swallowtail is gone too.');
      await p.ask('為什麼牠也不見了？');
      p.say('因為寬尾鳳蝶的毛毛蟲，只吃「台灣檫樹」這一種樹。樹不見了，毛毛蟲就沒有東西吃。', 'Because its caterpillars eat nothing but one tree: the Taiwan sassafras. No tree, nothing to eat.');
      await p.ask('種回檫樹');
      p.say('種回一棵小樹，等它慢慢長大。', 'Plant the tree again, and wait for it to grow.');
      p.sink('Z2_Before_Pit', 1.4);
      p.sound?.play('dig');
      p.sound?.play('grow', { delay: 0.6 });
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
      const roofs = d.roofs.map((r, i) => ({ p: V(r), done: false, name: i + 1 }));
      const rows = [roofs.slice(0, 3), roofs.slice(3)];
      p.look([66.5, 84, 20], [48.6, 100, 7.2], 1.6);
      p.say('熱鬧的台北，屋頂卻空空的，蝴蝶飛過，找不到地方停。吊籃裡是三腳虌和蜜源花：飛到屋頂正上方，就放下去！', 'Busy Taipei, but bare roofs: nowhere for a butterfly to land. In the basket are its food plant and nectar flowers. Let go when it is right over a roof!');
      const pot = p.extra(basket());
      p.fresh(d.roofs.map((_, i) => `Z1_Play_Green_${i + 1}`));
      let row = 0;
      let t = 0;
      let fall = null;
      let n = 0;
      const span = rows.map((q) => [Math.min(...q.map((r) => r.p.x)) - 1.6, Math.max(...q.map((r) => r.p.x)) + 1.6]);
      const under = () => rows[row].find((r) => !r.done && Math.abs(r.p.x - pot.position.x) < 1.25);
      const move = (dt) => {
        if (fall) return;
        t += dt * (0.85 + 0.08 * n);
        const [a, b] = span[row];
        pot.position.set((a + b) / 2 + ((b - a) / 2) * Math.sin(t), Math.max(...rows[row].map((r) => r.p.y)) + 1.5, rows[row][0].p.z);
        pot.rotation.z = -0.16 * Math.cos(t);
      };
      const marks = [];
      let over = null; // the roof it hangs over
      let way = 1;
      const aim = () => marks.forEach((m, i) => (m.p = roofs[i].done || !rows[row].includes(roofs[i]) ? null : roofs[i].p.clone().setY(roofs[i].p.y + 0.4)));
      move(0);
      await p.hands.trigger({
        label: '放下吊籃',
        ready: () => roofs.forEach((r) => marks.push(p.hands.mark('<i></i>', 'dot roof', r.p))),
        frame: (dt) => {
          move(dt);
          aim();
          const u = fall ? null : under();
          if (u && u !== over) p.sound?.play('aim');
          over = u;
          // the rope groans where the basket turns back
          const to = Math.sign(Math.cos(t));
          if (to !== way && !fall) p.sound?.play('creak');
          way = to;
          marks.forEach((m, i) => m.el.classList.toggle('on', roofs[i] === under()));
          return false;
        },
        ripe: () => !fall && !!under(),
        fire: () => {
          if (fall) return n === N;
          const r = under();
          if (!r) {
            p.hands.did('no');
            p.say('差一點！等吊籃晃到屋頂的正上方，圓圈亮起來再放。', 'Nearly! Wait until the basket is right over a roof and the ring lights up.');
            return false;
          }
          r.done = true;
          n++;
          p.sound?.play('release');
          const y0 = pot.position.y;
          fall = p.tween(0.45, (k) => (pot.position.y = y0 + (r.p.y + 0.2 - y0) * k), (q) => q * q).then(() => {
            pot.visible = false;
            p.sound?.play('land');
            p.sound?.play('sprout', { delay: 0.32, rate: higher(n - 1) * 0.9 });
            p.tween(0.5, (k) => p.grow(`Z1_Before_Roof_${r.name}`, 1 - k));
            p.tween(1.2, (k) => p.grow(`Z1_Play_Green_${r.name}`, k), pop);
            p.butterflies?.show(/^Z1_City/, n / N);
            if (n < N) p.say(`種好 ${n} 棟，還有 ${N - n} 棟。蝴蝶開始飛進來了！`, `${n} planted, ${N - n} to go. The butterflies are coming in!`);
            if (rows[row].every((q) => q.done) && row === 0) row = 1;
            return p.wait(0.7);
          }).then(() => ((fall = null), (pot.visible = n < N), aim()));
          return n === N;
        },
      });
      await p.wait(1.6);
      p.heal();

      p.say('最後，把路邊的樹也種回來。', 'And last, the trees along the street.');
      p.look(...d.cam, 2.6);
      p.sink('Z1_Before_Street', 1.6);
      [0, 0.4, 0.8, 1.2, 1.6].forEach((delay) => p.sound?.play('tree', { delay, rate: rand(0.95, 1.3) }));
      await p.tween(2.2, (k) => p.rise('Z1_Play_Street_Trees', k, 3));
      await p.wait(3);
      p.say('城市，也可以是蝴蝶的家。旁邊的劍南山，志工從 2002 年起照顧棲地，台北市區就能看到上百種蝴蝶。', 'A city can be a butterfly home too. On Jiannan hill next door, volunteers have cared for the habitat since 2002, and over a hundred species can be seen.');
    },
  },
};

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const CAN = '<svg viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 26H44V54H20Z" fill="#7fb8c9" stroke="#2f5744" stroke-width="2.4"/><path d="M20 32L5 22M3 26L9 18M44 32C54 30 56 44 44 48M24 26C24 14 40 14 40 26" stroke="#2f5744" stroke-width="3"/></svg>';
const WATER = TOUCH ? '手指停在植物上，水就會澆下去' : '把水壺移到植物上停一下，或按住 <kbd>空白鍵</kbd>';

/** the basket with plants that hangs over the city */
function basket() {
  const g = new THREE.Group();
  const add = (geo, color, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  add(new THREE.CylinderGeometry(0.62, 0.48, 0.42, 14), '#b9814f', 0, 0, 0);
  for (let i = 0; i < 7; i++) add(new THREE.IcosahedronGeometry(0.24, 1), i % 2 ? '#7fb069' : '#5f9f6b', Math.cos(i * 0.9) * 0.36, 0.34 + 0.07 * (i % 3), Math.sin(i * 0.9) * 0.36);
  for (let i = 0; i < 8; i++) add(new THREE.IcosahedronGeometry(0.09, 0), ['#f08a5a', '#f6c851', '#e96f7a', '#ffffff'][i % 4], Math.cos(i * 0.8 + 0.3) * 0.46, 0.55 + 0.06 * (i % 2), Math.sin(i * 0.8 + 0.3) * 0.46);
  for (const s of [-1, 1]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5), new THREE.MeshLambertMaterial({ color: '#8a6a43' }));
    rope.position.set(s * 0.28, 0.95, 0);
    rope.rotation.z = s * 0.4;
    g.add(rope);
  }
  add(new THREE.CylinderGeometry(0.03, 0.03, 40, 5), '#8a6a43', 0, 21.6, 0); // (its other end is out of the picture)
  return g;
}

// the three small pictures of the entrance's instructions
const G = (body) => `<svg viewBox="0 0 48 48" fill="none" stroke="#1f5f55" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const GUIDE = {
  you: G('<path d="M24 14V36M24 20C18 6 4 8 6 18C7 25 16 26 24 24C32 26 41 25 42 18C44 8 30 6 24 20ZM24 26C16 26 10 32 14 38C18 42 23 36 24 30C25 36 30 42 34 38C38 32 32 26 24 26Z" fill="#f2c230"/>'),
  sleep: G('<path d="M8 32H18L8 42H18M21 20H31L21 30H31M34 8H42L34 16H42"/>'),
  mouse: G('<rect x="13" y="6" width="22" height="36" rx="11" fill="#fff"/><path d="M24 12V19"/>'),
  finger: G('<path d="M19 40L11 29C9 26 12 23 15 25L19 28V11C19 7 25 7 25 11V22L35 24C38 25 39 27 38 31L36 40Z" fill="#fff"/><path d="M12 11A11 11 0 0 1 32 11"/>'),
};

/** 嘉大: the four big models move like the real animals (local axes: x east, y up, z south, from the middle of the plinth).
 *  They go on doing so after the scene */
function living(p) {
  const burst = (t, every, long) => {
    const k = (t % every) / long;
    return k < 1 ? Math.sin(Math.PI * k) : 0;
  };
  // the egg: the baby inside knocks now and then
  p.alive('Z4_Play_Stage_1', /Egg/, (v, t) => {
    const k = burst(t, 2.1, 0.75);
    const a = 0.3 * k * Math.sin(t * 27);
    const y = v.y - 0.54;
    const x = v.x - 0.08;
    const s = 1 + 0.05 * k * Math.sin(t * 18);
    v.x = 0.08 + (x * Math.cos(a) - y * Math.sin(a)) / Math.sqrt(s);
    v.y = 0.54 + (x * Math.sin(a) + y * Math.cos(a)) * s + 0.11 * Math.abs(k * Math.sin(t * 13.5));
  });
  // the caterpillar: a wave runs through its rings from the tail to the head, the head looks about and nibbles
  p.alive('Z4_Play_Stage_2', /Caterpillar|M_Dark/i, (v, t) => {
    const w = Math.max(0, Math.sin(v.x * 4.6 - t * 3.4));
    const head = Math.max(0, v.x - 0.3) / 0.55;
    v.y += 0.1 * w * w * (1 - 0.6 * head) + head * 0.05 * Math.sin(t * 6.4);
    v.x += 0.035 * Math.cos(v.x * 4.6 - t * 3.4);
    v.z += head * head * 0.13 * Math.sin(t * 1.5) + 0.018 * Math.sin(v.x * 5 - t * 1.7);
  });
  // the pupa: held at its tail, it swings, and now and then gives a jerk
  p.alive('Z4_Play_Stage_3', /Pupa|White/, (v, t) => {
    const up = Math.max(0, v.y - 0.33);
    const a = 0.045 * Math.sin(t * 1.9) + 0.13 * burst(t + 1.2, 3.1, 1.1) * Math.sin(t * 13);
    v.x += up * Math.sin(a);
    v.z += up * 0.03 * Math.sin(t * 1.3);
    v.y -= up * (1 - Math.cos(a));
  });
  // the butterfly: it opens and closes its wings, slowly at first, then a few quick beats
  const S = Math.sin(0.663);
  const C = Math.cos(0.663);
  p.alive('Z4_Play_Stage_4', /Butterfly_Wings/, (v, t) => {
    const quick = burst(t, 5.2, 1.9);
    const a = 0.3 + 0.42 * Math.sin(t * 2.1) + 0.45 * quick * Math.sin(t * 17);
    const side = Math.sign(v.x);
    const y = v.y - 1.02;
    const z = v.z - 0.05;
    const along = y * S - z * C;
    const high = y * C + z * S;
    const out = Math.abs(v.x);
    const x = out * Math.cos(a) - high * Math.sin(a);
    const h = out * Math.sin(a) + high * Math.cos(a);
    v.x = side * x;
    v.y = 1.02 + along * S + h * C;
    v.z = 0.05 - along * C + h * S;
  });
}
