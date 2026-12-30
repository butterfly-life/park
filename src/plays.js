import * as THREE from 'three';
import { V, pop } from './play.js';
import { nameOfSpecies } from './butterflies.js';
import { TOUCH } from './controls.js';

// What happens in each zone's hands-on scene, one script per zone. The meaning each one must get across is in
// 02_專案資料/docs/08_作品定義與蝴蝶故事.md (section 5.3; the steps and their facts: section 13); facts in the words must stay
// within what docs/08 marks as checked.
//
// Since 2026-12-29 the visitor really does the work, in two to five steps, each with a tool of its own (hands.js) that is
// the thing people do for butterflies, or what the butterfly itself does: count and close a lane, winch up a net, plant,
// water, feed, take photographs. The words say why, before and after. A script reads from top to bottom:
// p.hands.step(which, of how many, name) · p.say(words) · await p.hands.<tool>(…) · await p.tween(seconds, …).
// Every scene begins with the zone as it was found (world.js, the "before" of its table) and ends with it as it stays;
// before() only adds what a scene needs beyond that. p.heal() brings the colours back at the right moment.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((q) => q[1]);

/** round and round a place: out = centre + a ring, never quite the same */
function circle(out, c, r, h, a, seed) {
  return out.set(c.x + Math.cos(a) * r, c.y + h + Math.sin(a * 1.7 + seed) * 0.35, c.z + Math.sin(a) * r);
}

/** says each sentence once, when k gets there: [[from, zh, en], …] */
function told(p, lines) {
  let n = 0;
  return (k) => {
    while (n < lines.length && k >= lines[n][0]) p.say(lines[n][1], lines[n][2]), n++;
  };
}

// whose food is it? The same leaves come back in several zones, so that each wrong one tells of another butterfly
const LEAVES = {
  camphor: { id: 'camphor', zh: '樟樹', pic: 'camphor', eats: ['青帶鳳蝶', 'common bluebottle'] },
  cassia: { id: 'cassia', zh: '鐵刀木', pic: 'cassia', eats: ['淡黃蝶', 'lemon emigrant'] },
  pipevine: { id: 'pipevine', zh: '馬兜鈴', pic: 'pipevine', eats: ['黃裳鳳蝶', 'golden birdwing'] },
  sassafras: { id: 'sassafras', zh: '台灣檫樹', pic: 'sassafras', eats: ['寬尾鳳蝶', 'broad-tailed swallowtail'] },
};
const wrong = (leaf, zh, en) => [`${zh}不吃${leaf.zh}。${leaf.zh}是${leaf.eats[0]}寶寶的食物，再找找看。`, `Not this one: it feeds the caterpillars of the ${leaf.eats[1]}, not of the ${en}. Try another.`];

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

      p.hands.step(1, 2, '帶頭飛');
      p.say('你是一隻黃裳鳳蝶，家在最南邊的墾丁。飛過去碰一碰，把 8 位同伴叫醒，看看牠們住在什麼地方。', 'You are a golden birdwing from Kenting, in the far south. Fly to the other eight, wake them, and see what kind of place each one lives in.');
      const me = V([-24.75, -104.9, homes[0].p.y + 0.85]);
      const trail = [me.clone()];
      const lead = p.loose.add({ species: 'troides', span: 0.95, path: (t, out) => out.copy(me).setY(me.y + 0.1 * Math.sin(t * 3)) });
      p.loose.go(lead);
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
        ready: () => homes.forEach((h) => (h.mark = p.hands.mark('<i>zzz</i>', 'asleep', h.p.clone().setY(h.p.y + 0.55)))),
        goal: () => homes.filter((h) => !h.up).sort((a, b) => a.p.distanceTo(me) - b.p.distanceTo(me))[0].p,
        frame: (dt, dir) => {
          vel.addScaledVector(dir, dt * 10).multiplyScalar(Math.max(0, 1 - dt * 3.6));
          me.addScaledVector(vel, dt);
          _a.subVectors(me, mid).setY(0);
          if (_a.length() > 6.4) me.copy(mid).add(_a.setLength(6.4)).setY(trail[0].y);
          if (me.distanceTo(trail.at(-1)) > 0.06) trail.push(me.clone()), trail.length > 400 && trail.shift();
          for (const h of homes) {
            if (h.up || Math.hypot(h.p.x - me.x, h.p.z - me.z) > 0.62) continue;
            h.up = true;
            n++;
            p.hands.did('card');
            p.hands.drop(h.mark);
            const [kind, zh, en] = HOMES[h.key];
            p.say(`${zh}（${n}／8）`, en);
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
          return n === 8;
        },
      });
      p.heal();
      p.butterflies?.show(/^Z0_Butterflies/, 1);
      await p.wait(2.2);

      p.hands.step(2, 2, '拍翅膀');
      p.say('城市旁、高山、樹林、山谷、海邊，都有蝴蝶的家。一起拍翅膀，把整座島的蝴蝶都叫起來！', 'Beside the city, on high mountains, in woods, valleys and by the sea: butterflies live in all of them. Beat your wings and wake the whole island!');
      p.look([d.cam[0][0] + 1.5, d.cam[0][1] - 5, d.cam[0][2] + 1.5], [d.cam[1][0], d.cam[1][1], 2.6], 3);
      const kinds = [...Object.values(HOMES).map((q) => q[0]), 'tirumala', 'chrysippus', 'polytes', 'troidesF']; // the eight, and four more kinds of the island
      let made = 0;
      await p.hands.press({
        label: '拍翅膀', n: 8,
        fn: (_, c) => {
          p.hands.float(`${c * 50} 種`, mid.clone().setY(mid.y + 2.4));
          for (let j = 0; j < 50; j++) {
            const i = made++;
            const h = homes[(Math.random() * 8) | 0].p;
            const from = new THREE.Vector3(h.x * 0.8 + mid.x * 0.2 + rand(-0.6, 0.6), h.y - 0.6, h.z + rand(-0.9, 0.9));
            const seed = rand(0, TAU);
            const r = rand(0.8, 5.5);
            const top = rand(0.8, 6.5);
            const w = rand(0.35, 0.8) * (i % 2 ? 1 : -1);
            const to = new THREE.Vector3();
            const path = (t, out) => {
              const k = ease(clamp01(t / 4));
              circle(to, mid, r, top, seed + t * w, seed);
              return out.set(THREE.MathUtils.lerp(from.x, to.x, k), THREE.MathUtils.lerp(from.y, to.y, Math.sqrt(k)), THREE.MathUtils.lerp(from.z, to.z, k));
            };
            p.loose.go(p.loose.add({ species: kinds[i % kinds.length], span: rand(0.32, 0.6), path }), rand(0, 0.7));
          }
        },
      });
      await p.wait(3.5);
      p.say('小小的台灣有 400 多種蝴蝶，其中 50 多種只有台灣有。因為這裡有海邊也有高山，每一種環境都住著不同的蝴蝶。', 'Little Taiwan has over 400 species, and more than 50 live nowhere else: from the coast to the high mountains, each kind of place has its own butterflies.');
    },
  },

  // ---------------------------------------------------------------- 紫蝶幽谷：遷徙與越冬
  maolin: {
    title: '啟動國道讓蝶道',
    async script(p) {
      const crossing = () => {
        // the one that is nearest to the middle of the road just now
        let best = null;
        let bd = 5;
        for (const b of p.butterflies?.bugs ?? []) {
          if (b.mode !== 4 || b.down > 0 || Math.hypot(b.p.x + 5.5, b.p.z - 75) > 8) continue;
          for (const q of p.traffic.pts) {
            const e = Math.hypot(q.x - b.p.x, q.z - b.p.z);
            if (e < bd) (bd = e), (best = b);
          }
        }
        return best?.p.clone() ?? p.traffic.middle.clone();
      };
      p.hands.step(1, 3, '數蝴蝶');
      p.say('春天，紫斑蝶低低地飛過國道 3 號往北走，被車子撞落。要不要封車道？先像志工一樣，拿計數器數一數有多少隻。', 'Spring: the purple crows fly low across National Freeway 3 on their way north, and cars knock them down. Should a lane be closed? First count them, as the volunteers do.');
      await p.hands.press({
        label: '數一群', n: 10,
        fn: (_, c) => (p.hands.float(`每分鐘 ${c * 25} 隻`, crossing()), c === 5 && p.say('越來越多了，繼續數！', 'More and more of them: keep counting!')),
      });

      p.hands.step(2, 3, '封閉外側車道');
      p.say('每分鐘超過 250 隻，達到標準了！拉著標誌往前走，用三角錐把外側車道圍起來，讓車子離蝴蝶遠一點。', 'Over 250 a minute: that is the mark! Pull the sign along the road and close the outer lane with cones, to keep the cars away from the butterflies.');
      p.traffic?.setClosed(true);
      p.tween(0.7, (k) => p.grow('Z7_Play_Truck', k), pop);
      const cones = p.pieces('Z7_Play_Cones', { by: /White/, axis: 'y', join: 0.4 }).reverse(); // from the truck southward
      await p.hands.trace({ points: cones.map((q) => q.p.clone().setY(q.p.y + 0.35)), grip: '▲', label: '拉', secs: 4.5, fn: (k) => cones.forEach((q, i) => k * cones.length > i + 0.2 && !q.on && q.show(0.35)) });

      p.hands.step(3, 3, '架起防護網');
      p.say('可是牠們還是飛得很低。轉動絞盤，把路邊的防護網拉起來。要拉多高才安全呢？', 'But they still fly low. Turn the winch and raise the net beside the road. How high must it be?');
      const more = told(p, [
        [0.4, '還不夠高，蝴蝶一越過網子就飛進車流。再往上拉！', 'Not high enough: once over it, they fly straight into the traffic. Higher!'],
        [0.8, '快好了！蝴蝶碰到網子，開始往上飛了。', 'Nearly there! The butterflies meet the net and begin to climb.'],
      ]);
      await p.hands.crank({
        label: '防護網', turns: 5, text: (k) => `${(k * 4).toFixed(1)} 公尺`,
        fn: (k) => {
          p.rise('Z7_Play_Net', k, 2.3);
          if (p.stream) p.stream.lowTo = k > 0.8 ? 0 : 1;
          more(k);
        },
      });
      p.heal();
      p.say('約 4 公尺！看，牠們越過網子，飛得比大車還高。', 'About 4 metres! Look: over the net they go, higher than the tallest trucks.');
      await p.wait(6.5);
      p.say('從 2007 年起，台灣的國道會為蝴蝶讓路。以前每 100 隻大約有 3 隻被車撞死，現在 1,000 隻只剩大約 2 隻。', 'Since 2007, a freeway in Taiwan has made way for butterflies. Cars used to kill about 3 in every 100; now it is about 2 in every 1,000.');
    },
  },

  // ---------------------------------------------------------------- 金獅湖：蓋一座蝴蝶花園
  jinshi: {
    title: '蓋一座蝴蝶花園',
    async script(p) {
      const beds = p.pieces('Z6_Play_Nectar_Beds', { by: /Crate/, join: 0.5, only: /Leaf|Pentas|Lantana|White|Purple/, fresh: true });
      beds.rest.visible = false; // the boxes and their soil
      const vine = p.pieces('Z6_Play_Host_Trellis', { bins: 9, axis: 'z', only: /Vine|Leaf|Eupatorium/, fresh: true });
      const trellis = { p: V([-38.2, -66.25, 1.4]) };
      const animals = /Pupa|Caterpillar|M_Dark/;
      const later = [];
      // the caterpillars and pupae on the vine come last, when the garden is alive
      for (const m of vine.length ? vine.rest.children : []) if (animals.test(m.material.name)) (m.visible = false), later.push(m);
      vine.rest && (vine.rest.visible = false);

      p.hands.step(1, 3, '設計花園');
      p.say('花圃枯了，棚架也空空的，蝴蝶不會來。你來當園丁：把植物放到適合的地方。', 'Withered beds, an empty trellis: no butterflies. Be the gardener, and put each plant where it belongs.');
      const state = { host: false, nectar: 0 };
      let cleared = false;
      await p.hands.tray({
        items: [
          { id: 'host', zh: '爬森藤', note: '毛毛蟲吃的葉子', pic: 'parsonsia' },
          { id: 'nectar', zh: '蜜源花', note: '蝴蝶喝的花蜜', pic: 'nectar', n: beds.length },
          { id: 'plastic', zh: '塑膠花', note: '永遠不會謝', pic: 'plastic' },
        ],
        slots: [{ p: trellis.p, zh: '棚架' }, ...beds.map((b, i) => ({ p: b.p.clone().setY(b.p.y + 0.55), zh: `花圃 ${i + 1}` }))],
        fits: (q, j) => {
          if (q.id === 'plastic') return ['塑膠花很漂亮，可是沒有花蜜，也沒有葉子可以吃。蝴蝶不需要它。', 'Plastic flowers are pretty, but give no nectar and no leaves. Butterflies have no use for them.'];
          if (q.id === 'host' && j > 0) return ['爬森藤是會往上爬的藤，要種在棚架旁邊。', 'This vine climbs: plant it by the trellis.'];
          if (q.id === 'nectar' && j === 0) return ['花要種在花圃的土裡，棚架留給會爬的藤。', 'Flowers want the soil of the beds. Keep the trellis for the climber.'];
          return true;
        },
        put: (q, j) => {
          if (!cleared) p.sink('Z6_Before_Dry_Garden', 1.4, 1.2), (cleared = beds.rest.visible = true);
          if (q.id === 'host') (state.host = true), (vine.rest.visible = true), p.tween(0.8, (k) => p.wave(vine, k * 0.25));
          else state.nectar++, p.tween(0.8, (k) => beds[j - 1].set(0.35 * k), pop);
          if (state.host && !state.nectar) p.say('毛毛蟲有葉子吃了。可是蝴蝶沒有花蜜喝，待不久，再種點花。', 'Leaves for the caterpillars. But with no nectar the butterflies will not stay: plant some flowers.');
          else if (!state.host) p.say('蝴蝶有花蜜喝了。可是毛毛蟲沒有東西吃，牠們喝完就飛走。還少什麼？', 'Nectar for the butterflies. But their caterpillars have nothing to eat, so they drink and leave. What is missing?');
          else p.say('食草和蜜源花都有了，把剩下的地方種滿。', 'Food plant and nectar are both here. Fill the rest.');
          p.butterflies?.show(/^Z6_Demo/, 0.25);
        },
      });

      p.hands.step(2, 3, '澆水');
      p.say('剛種下的植物要喝水。提著水壺，每一塊都澆一澆。', 'New plants need water. Take the can to every one of them.');
      const spots = [trellis.p.clone().setY(0.5), ...beds.map((b) => b.p.clone().setY(b.p.y + 0.4))];
      await p.hands.sweep({
        points: spots, dwell: 1.3, r: 80, cursor: CAN, dot: '<i></i>', tip: WATER,
        fn: (i, k) => {
          p.water(i ? spots[i] : spots[0].clone().setX(spots[0].x + rand(-2, 2)), 0.6);
          if (i) beds[i - 1].set(0.35 + 0.65 * ease(k));
          else p.wave(vine, 0.25 + 0.75 * k);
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
    async script(p, d) {
      const DAM = 'Z5_Play_Dam_Built';
      const WATER_ = 'Z5_Play_Flood';
      const FOREST = 'Z5_Senna_Grove';
      p.hands.step(1, 3, '如果蓋了水庫');
      p.say('1992 年底，美濃人知道這裡要蓋水庫。紅旗的位置，就是大壩。如果真的蓋了，會怎樣？', 'Late in 1992 the people of Meinong learned that a reservoir was planned here. The red flags mark the dam. What if it had been built?');
      p.sink('Z5_Before_Survey', 1.6);
      p.tween(1, (k) => p.grow('Z5_Play_Dam_Outline', 1 - k));
      p.look([-52.5, -51.5, 13.5], [-34.6, -41.4, 1.2], 3);
      await p.tween(3, (k) => p.rise(DAM, k, 7));
      p.say('大壩蓋好了。把水位往上拉，看看山谷會變成什麼樣子。', 'The dam is up. Pull the water higher, and see what becomes of the valley.');
      const drown = told(p, [
        [0.35, '水淹到樹根了……黃蝶開始不見。', 'The water has reached the roots… the butterflies begin to go.'],
        [0.75, '鐵刀木林快要沉下去了。黃蝶寶寶只剩一點葉子可以吃。', 'The cassia forest is going under. Hardly a leaf is left for the caterpillars.'],
      ]);
      await p.hands.trace({
        points: [V([-35.3, -45.2, 0.7]), V([-35.3, -45.2, 3.9])], grip: '↑', label: '往上拉', secs: 5, text: (k) => `水位 ${Math.round(k * 100)}%`,
        fn: (k) => {
          p.rise(WATER_, k, 3.4);
          p.rise(FOREST, 1 - k * 0.999, 4.6);
          p.butterflies?.show(/^Z5_/, 0.12 * (1 - k));
          drown(k);
        },
      });
      p.say('黃蝶寶寶吃的鐵刀木林，沉到水裡。滿谷的黃蝶，也不見了。', 'The cassia forest that feeds the caterpillars is under water. The butterflies of the valley are gone.');
      await p.ask('不能讓這件事發生');
      p.look(...d.cam, 2.4);

      p.hands.step(2, 3, '一起站出來');
      p.say('美濃人站出來了。把黃絲帶一條一條連起來：每一條，代表一位願意守護山谷的人。', 'The people of Meinong stood up. Join the yellow ribbons, one by one: each stands for someone who chose to guard the valley.');
      const posts = p.pieces('Z5_Ribbon_Line', { by: /Wood_Dark/, axis: 'y', join: 0.5, fresh: true }).reverse();
      const years = told(p, [
        [0.36, '1995 年，大家辦了第一屆黃蝶祭，告訴更多人：這座山谷不能淹。', '1995: the first Yellow Butterfly Festival tells everyone that this valley must not be drowned.'],
        [0.99, '2000 年，政府答應不蓋了。前後 8 年，山谷留了下來。', '2000: the government promises not to build. It took eight years, and the valley was saved.'],
      ]);
      await p.hands.trace({
        points: posts.map((q) => q.p.clone().setY(q.p.y + 1.3)), grip: RIBBON_SIGN, label: '連', secs: 7, text: (k) => `${1992 + Math.floor(k * 8.001)} 年`,
        fn: (k) => {
          posts.forEach((q, i) => k * posts.length >= i + 0.3 && !q.on && q.show(0.5));
          p.rise(WATER_, 1 - ease(clamp01(k * 1.3)), 3.4);
          p.rise(FOREST, Math.max(0.02, ease(clamp01(k * 1.2))), 4.6);
          p.rise(DAM, 1 - ease(clamp01((k - 0.45) / 0.55)), 7);
          if (k > 0) years(k);
        },
      });
      p.heal();
      p.grow('Z5_Puddling_Butterflies', 1);
      p.butterflies?.show(/^Z5_/, 1);
      await p.wait(4.5);

      p.hands.step(3, 3, '種鐵刀木');
      p.say('黃蝶祭的時候，大家也來種鐵刀木。種下小苗，淡黃蝶的寶寶才有葉子吃。', 'At the festival people plant cassia trees as well, so that the caterpillars of the lemon emigrant have leaves to eat.');
      await p.look([-50.6, -49.2, 3.2], [-50.2, -41.7, 0.4], 2.4);
      const young = p.pieces('Z5_Senna_Saplings', { by: /Soil/, join: 0.3, fresh: true });
      await p.hands.tray({
        items: [{ id: 'cassia', zh: '鐵刀木苗', note: '淡黃蝶的食草', pic: 'cassia', n: Math.ceil(young.length / 2) }],
        slots: young.filter((_, i) => i % 2 === 0).map((q) => ({ p: q.p.clone().setY(q.p.y + 0.15) })),
        fits: () => true,
        put: (_, j) => (young[j * 2].show(0.8), young[j * 2 + 1]?.show(1.1)),
      });
      await p.look(...d.cam, 2.4);
      p.say('水庫沒有蓋。一群普通人站出來，守住了森林，也守住了黃蝶。黃蝶祭，今天還在辦。', 'The reservoir was never built. Ordinary people stood up and kept the forest, and its butterflies. The festival is still held today.');
    },
  },

  // ---------------------------------------------------------------- 嘉大：蝴蝶的一生
  chiayi: {
    title: '陪牠長大',
    async script(p, d) {
      const near = (i, close = 1) => {
        const [x, y, z] = d.stages[i];
        return [[x + (i === 0 || i === 3 ? 0.9 : -0.9) * close, y - 4.6 * close, z + 0.75 + 1.65 * close], [x, y, z + 0.75]];
      };
      const leaves = () => shuffle([LEAVES.pipevine, LEAVES.camphor, LEAVES.cassia]);
      const vines = p.pieces('Z4_Play_Arbour_Vine', { bins: 10, axis: 'z', fresh: true });

      p.hands.step(1, 5, '種食草');
      p.say('棚架上的植物枯了，黃裳鳳蝶媽媽找不到地方產卵。牠的寶寶只吃一種藤，是哪一種？拖到棚架上。', 'The arbour has withered, and the golden birdwing finds nowhere to lay her eggs. Her young eat only one of these. Which? Carry it to the arbour.');
      await p.hands.tray({
        items: leaves(),
        slots: [{ p: V([-42.6, -19, 1.5]), zh: '棚架' }],
        fits: (q) => q.id === 'pipevine' || wrong(q, '黃裳鳳蝶的寶寶', 'golden birdwing'),
        put: () => p.sink('Z4_Before_Empty', 1.6),
      });
      p.heal();
      await p.tween(2.4, (k) => p.wave(vines, k));

      p.hands.step(2, 5, '卵');
      p.say('馬兜鈴長回來了！媽媽在葉子上產下一顆卵，寶寶快出來了。安靜等一下，不要碰到葉子。', 'The pipevine is back! There is one egg on a leaf, and it is about to hatch. Keep quite still, and do not touch the leaf.');
      await p.look(...near(0), 2.2);
      await p.tween(0.9, (k) => p.grow('Z4_Play_Stage_1', k), pop);
      const egg = p.pieces('Z4_Play_Stage_1', { bins: 1, only: /Egg/ })[0];
      egg.set(1);
      await p.hands.still({
        secs: 4.5, oops: ['葉子晃了一下。手放開，再安靜一點點。', 'The leaf shook. Hands off, just a little longer.'],
        fn: (k) => egg.set(1 + 0.05 * k * Math.sin(k * 90)),
      });

      p.hands.step(3, 5, '毛毛蟲');
      p.say('孵出來了！牠的工作就是一直吃。給牠對的葉子，陪牠長大。', 'It has hatched! Its job is to eat and eat. Give it the right leaves and watch it grow.');
      await p.look(...near(1, 0.75), 1.8);
      await p.tween(0.6, (k) => p.grow('Z4_Play_Stage_2', k), pop);
      const worm = p.pieces('Z4_Play_Stage_2', { bins: 1, only: /Caterpillar|M_Dark/ })[0];
      const SIZES = [0.4, 0.58, 0.78, 1];
      worm.set(SIZES[0]);
      const [cx, cy, cz] = d.stages[1];
      for (let i = 1; i < 4; i++) {
        await p.hands.tray({
          items: leaves(),
          slots: [{ p: V([cx + 0.75, cy - 0.35, cz + 0.55]), zh: '餵牠' }],
          fits: (q) => q.id === 'pipevine' || wrong(q, '牠', 'golden birdwing'),
          put: () => i < 3 && p.say(i === 1 ? '好吃！長大了，舊的皮太緊，牠就脫掉換一件新的。再來一片！' : '又脫一次皮，越來越大。最後一片！', i === 1 ? 'Delicious! It has grown, so it sheds the skin that is too tight. One more!' : 'Another skin shed, and bigger still. The last one!'),
        });
        await p.tween(0.8, (k) => worm.set(SIZES[i - 1] + (SIZES[i] - SIZES[i - 1]) * k), pop);
      }

      p.hands.step(4, 5, '蛹');
      p.say('吃飽了，要變成蛹。牠吐絲把尾端固定好，再用一圈絲線圍住身體，像繫上安全帶。轉動線軸，幫牠繞好。', 'Full at last, it becomes a pupa. It fixes its tail with silk, then lays a girdle of silk round its body, like a seat belt. Turn the spool to help.');
      await p.look(...near(2), 1.8);
      const pupa = p.pieces('Z4_Play_Stage_3', { bins: 8, axis: 'z', only: /White/ });
      const body = pupa.rest;
      await p.hands.crank({
        label: '絲線', turns: 3, pic: 'spool', text: (k) => `${Math.floor(k * 3)} / 3 圈`,
        fn: (k) => {
          p.wave(pupa, k);
          if (k === 0) p.tween(0.9, (q) => p.scaleAbout(body, V(d.stages[2]), q), pop);
        },
      });
      p.say('牠安靜地待在裡面，慢慢變身……', 'Inside, very quietly, it changes…');
      await p.wait(2.2);

      p.hands.step(5, 5, '羽化');
      p.say('羽化了！可是翅膀又皺又軟，要慢慢撐開、晾乾，才能飛。幫牠加油！', 'It is out! But the wings are crumpled and soft. They must unfold and dry before it can fly. Cheer it on!');
      await p.look(...near(3), 1.8);
      const adult = p.pieces('Z4_Play_Stage_4', { bins: 1, only: /Butterfly_Wings/ });
      const [wings] = adult;
      const g = wings.group;
      const spine = V([-45.27, -21.6, 1.75]);
      const open = (k) => {
        g.visible = wings.on = true;
        const s = 0.16 + 0.84 * k;
        g.scale.set(s, 0.55 + 0.45 * k, 0.6 + 0.4 * k);
        g.position.set(spine.x * (1 - g.scale.x), spine.y * (1 - g.scale.y), spine.z * (1 - g.scale.z));
      };
      open(0);
      await p.tween(0.8, (k) => p.scaleAbout(adult.rest, V(d.stages[3]), k), pop);
      let at = 0;
      await p.hands.press({
        label: '撐開翅膀', n: 8,
        fn: (k) => {
          const from = at;
          at = k;
          p.tween(0.35, (q) => open(from + (k - from) * q));
        },
      });
      await p.wait(0.6);
      p.butterflies?.show(/^Z4_Life/, 1);
      p.say('翅膀張開了！黃裳鳳蝶是台灣自己的鳥翼蝶親戚，也是受保護的蝴蝶。', 'The wings are open! The golden birdwing is Taiwan’s own relative of the birdwings, and it is protected.');
      await p.ask('看牠的一生');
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
      p.hands.step(1, 3, '打開箱子');
      p.say('1960 到 1975 年，台灣每年有超過 2,000 萬隻蝴蝶被抓來加工，埔里就是中心。牠們被釘進箱子，賣到國外。把蓋子掀開吧。', 'From 1960 to 1975, over 20 million butterflies a year were caught for trade, with Puli at the centre: pinned in boxes and sold abroad. Lift the lid.');
      await p.look([-7.9, 16.6, 5.4], [-7.9, 21.9, 2], 1.8);
      const [hx, hy, hz] = d.hinge;
      const edge = Array.from({ length: 12 }, (_, i) => {
        const a = rad(d.open) * (i / 11);
        const [y, z] = [-1.83, -0.6];
        return V([hx, hy + y * Math.cos(a) - z * Math.sin(a), hz + y * Math.sin(a) + z * Math.cos(a)]);
      });
      await p.hands.trace({ points: edge, grip: '↑', label: '掀', secs: 2.6, fn: (k) => p.turnX('Z3_Play_Case_Lid', rad(-d.open) * (1 - k)) });

      p.hands.step(2, 3, '放回天空');
      p.say('如果可以重來一次……滑過每一隻蝴蝶，把釘住牠的針拔起來，讓牠飛。', 'If only we could do it over… Pass over each butterfly, pull out the pin, and let it fly.');
      await p.hands.sweep({
        points: d.cells.map(([x, y, z]) => V([x, y, z + 0.05])), r: 44, dot: '<i></i>',
        tip: TOUCH ? '手指滑過每一隻蝴蝶' : '滑鼠滑過每一隻蝴蝶，或一下一下按 <kbd>空白鍵</kbd>',
        fn: (i, _, n) => {
          p.loose.go(p.cells[i]);
          if (n === 12) p.say('飛起來了！還有一半，繼續。', 'They are flying! Half of them are still waiting.');
        },
      });
      await p.wait(1);

      p.hands.step(3, 3, '用相機收藏');
      p.say('箱子空了，等著賣到國外的貨箱也用不到了。這裡改種毛毛蟲的食草，變成大家的教室。', 'The case is empty, and the crates for export are no longer needed. Food plants for caterpillars grow here now, and it is a classroom.');
      await p.look(...d.cam2, 2.6);
      p.heal();
      p.sink('Z3_Before_Export', 1.8, 1.8);
      p.butterflies?.show(/^Z3_Class/, 1);
      const plants = p.pieces('Z3_Play_Class_Plants', { bins: 8, axis: 'x', fresh: true });
      await p.tween(2.4, (k) => p.wave(plants, k));
      await p.wait(1.4);
      p.say('想留住蝴蝶，還有更好的方法：拍下來，牠還能繼續飛。拍 3 張照片吧！', 'There is a better way to keep a butterfly: take its picture, and it goes on flying. Take three!');
      await p.hands.shots({
        n: 3,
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
    async script(p, d) {
      const N = 5;
      p.fresh(['Z8_Camphor_Grove', ...d.trees.map((_, i) => `Z8_Play_Camphor_${i + 1}`)]);
      const START = [0.7, 0.34, 0.26, 0.2, 0.18]; // the five are models of five ages: as seedlings all are small
      p.look([32.5, -9.5, 10], [22.6, 2.6, 0.4], 1.6);
      p.hands.step(1, 3, '種樟樹');
      p.say('約 50 年前，這裡還是一片空地，沒有樹，也沒有青帶鳳蝶。先把 5 棵樟樹苗種下去。', 'About 50 years ago this was bare ground: no trees, no bluebottles. Plant five camphor seedlings.');
      await p.hands.tray({
        items: [{ id: 'camphor', zh: '樟樹苗', note: '青帶鳳蝶的食草', pic: 'seedling', n: N }],
        slots: d.trees.map(([x, y, z]) => ({ p: V([x, y, z + 0.2]) })),
        fits: () => true,
        put: (_, j) => p.tween(0.8, (k) => p.grow(`Z8_Play_Camphor_${j + 1}`, START[j] * k), pop),
      });

      p.hands.step(2, 3, '澆水');
      p.say('小樹苗怕乾。提著水壺，一棵一棵澆水。', 'Seedlings dry out easily. Take the can to each of them.');
      await p.hands.sweep({
        points: d.trees.map(([x, y, z]) => V([x, y, z + 0.1])), dwell: 1, r: 70, cursor: CAN, dot: '<i></i>', tip: WATER,
        fn: (i, k) => {
          const [x, y, z] = d.trees[i];
          p.water(V([x, y, z]), 0.45);
          p.grow(`Z8_Play_Camphor_${i + 1}`, START[i] * (1 + 0.4 * k));
        },
      });

      p.look(...d.cam, 3);
      p.hands.step(3, 3, '等 50 年');
      p.say('森林要時間才會長大。按住不放，讓時間往前走，看看 50 年會發生什麼事。', 'A forest takes time. Keep it pressed, let the years go by, and see what 50 of them can do.');
      const AGES = [6, 14, 24, 36, 50];
      const talk = told(p, [
        [0.14, '小樹長高了，開始有葉子給毛毛蟲吃。', 'The little trees are growing: there are leaves for caterpillars now.'],
        [0.42, '樹越多，來產卵的青帶鳳蝶越多。', 'The more trees, the more bluebottles come to lay their eggs.'],
        [0.78, '樹冠連在一起，變成一片森林了。', 'The crowns have met: this is a forest.'],
      ]);
      let healed = false;
      await p.hands.hold({
        label: '讓時間往前走', secs: 9, text: (k) => `第 ${Math.round(k * 50)} 年`,
        fn: (k) => {
          const v = k * 50;
          p.rise('Z8_Before_Stakes', 1 - clamp01(v / 4), 1.6);
          AGES.forEach((age, i) => {
            const a = START[i] * 1.4;
            p.grow(`Z8_Play_Camphor_${i + 1}`, a + (1 - a) * ease(clamp01(v / age)));
          });
          p.rise('Z8_Camphor_Grove', ease(clamp01((v - 26) / 24)), 5.4); // the big old ones behind
          p.butterflies?.show(/^Z8_/, v < 7 ? 0 : k ** 1.5);
          if (v > 24 && !healed) (healed = true), p.heal();
          if (k > 0) talk(k);
        },
      });
      await p.wait(3);
      p.say('台灣最大的樟樹林，養活了吃樟樹葉的青帶鳳蝶。森林和溪谷裡，調查到 148 種蝴蝶。今天種一棵樹，就是 50 年後的蝴蝶。', 'Taiwan’s largest camphor forest feeds the common bluebottle; 148 butterfly species were found here. A tree planted today is butterflies in 50 years.');
    },
  },

  // ---------------------------------------------------------------- 拉拉山：只靠一種樹活著
  lalashan: {
    title: '把檫樹種回來',
    async script(p, d) {
      const TREE = ['Z2_Play_Sassafras', 'Z2_Host_Branch', 'Z2_Fallen_Leaves'];
      p.fresh(TREE);
      const [x, y, z] = d.tree;
      p.hands.step(1, 3, '找線索');
      p.say('這裡本來有一棵大樹，現在只剩樹洞，寬尾鳳蝶也不見了。牠的毛毛蟲只吃一種樹的葉子，是哪一種？拖到樹洞裡。', 'A tall tree stood here. Now there is only a hole, and the broad-tailed swallowtail is gone too. Its caterpillars eat the leaves of a single kind of tree. Which one? Carry it to the hole.');
      await p.hands.tray({
        items: shuffle([LEAVES.sassafras, LEAVES.camphor, LEAVES.pipevine, LEAVES.cassia]),
        slots: [{ p: V([x, y, z]), zh: '樹洞' }],
        fits: (q) => q.id === 'sassafras' || wrong(q, '寬尾鳳蝶的寶寶', 'broad-tailed swallowtail'),
        put: () => {},
      });

      p.hands.step(2, 3, '種樹');
      p.say('就是台灣檫樹！它喜歡陽光充足的空地，可是自己很難長出小苗，要靠人幫忙。輪流踩下鏟子，把土挖鬆。', 'The Taiwan sassafras! It likes sunny, open ground, but few seedlings come up by themselves, so people help. Dig with one foot, then the other.');
      const pit = p.pieces('Z2_Before_Pit', { bins: 1, only: /Wood|Steel/ }); // the spade stands apart
      const [spade] = pit;
      spade.set(1);
      const spot = p.places('Z2_Before_Pit', /Crack/)[0] ?? V([x, y, z]);
      const earth = p.extra(digging(10));
      earth.position.copy(spot);
      await p.look([x - 3.5, y + 3.7, z + 2.9], [x, y, z - 0.3], 2);
      await p.hands.press({
        label: '鏟土', turns: true, n: 10,
        fn: (k, c) => {
          p.tween(0.28, (s) => (spade.group.position.y = -0.2 * Math.sin(Math.PI * s)));
          p.tween(0.45, (s) => earth.userData.dig(c - 1, s));
        },
      });
      await p.wait(0.5);
      p.tween(0.8, (k) => {
        for (const g of [pit.rest, spade.group, earth]) g.position.y = (g === earth ? spot.y : 0) - 1.4 * k;
      }).then(() => (spade.set(0), (pit.rest.visible = earth.visible = false)));
      await p.tween(0.9, (k) => p.grow(TREE[0], 0.09 * k), pop);

      p.hands.step(3, 3, '陪它長大');
      p.say('小樹種好了！給它水和時間，陪它長成大樹。', 'The little tree is planted. Give it water and time, and see it grow tall.');
      p.look(...d.cam, 4);
      const talk = told(p, [[0.5, '樹長高了，枝葉也多了。再一下下！', 'Taller and taller, with more and more leaves. A little longer!']]);
      await p.hands.hold({
        label: '澆水', secs: 6,
        fn: (k) => {
          p.grow(TREE[0], 0.09 + 0.91 * ease(k));
          if (k > 0 && k < 1) p.water(V([x + rand(-0.6, 0.6), y + rand(-0.6, 0.6), z]), 0.6, 1.4), talk(k);
        },
      });
      p.grow(TREE.slice(1), 1);
      p.heal();
      p.say('樹回來了。安靜等一等，看看誰也回來了……', 'The tree is back. Keep still, and see who else is coming back…');
      await p.hands.still({ secs: 3, oops: ['再安靜一下下……', 'Just a moment more…'], fn: (k) => p.butterflies?.show(/^Z2_(Sassafras|Butterflies_Maraho)/, k) });
      await p.wait(1.5);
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
      p.hands.step(1, 2, '屋頂花園');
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
      const aim = () => marks.forEach((m, i) => (m.p = roofs[i].done || !rows[row].includes(roofs[i]) ? null : roofs[i].p.clone().setY(roofs[i].p.y + 0.4)));
      move(0);
      await p.hands.trigger({
        label: '放下吊籃',
        ready: () => roofs.forEach((r) => marks.push(p.hands.mark('<i></i>', 'dot roof', r.p))),
        frame: (dt) => {
          move(dt);
          aim();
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
          p.hands.did('card');
          const y0 = pot.position.y;
          fall = p.tween(0.45, (k) => (pot.position.y = y0 + (r.p.y + 0.2 - y0) * k), (q) => q * q).then(() => {
            pot.visible = false;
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

      p.hands.step(2, 2, '種行道樹');
      p.say('屋頂都綠了。最後，沿著馬路種一排樹，替蝴蝶鋪一條綠色的路，從山坡一路飛進城市。', 'The roofs are green. Last, plant trees along the street: a green way for butterflies, from the hill into the city.');
      p.sink('Z1_Before_Street', 1.6);
      p.look([61.5, 99.3, 8.5], [48, 99.7, 0.2], 2.4); // from the end of the street
      const trees = p.pieces('Z1_Play_Street_Trees', { by: /Bark/, join: 0.5 }).reverse(); // from the hill's side
      const a = trees[0].p;
      const b = trees.at(-1).p;
      const line = [new THREE.Vector3(a.x + 1, a.y, -99.6), new THREE.Vector3(b.x - 0.8, b.y, -99.6)];
      await p.hands.trace({ points: line, grip: TREE_SIGN, label: '拉', secs: 4, fn: (k) => trees.forEach((q) => !q.on && line[0].x + (line[1].x - line[0].x) * k < q.p.x + 0.3 && k > 0 && q.show(0.8)) });
      await p.wait(1.2);
      p.look(...d.cam, 3);
      await p.wait(3);
      p.say('城市，也可以是蝴蝶的家。旁邊的劍南山，志工從 2002 年起照顧棲地，台北市區就能看到上百種蝴蝶。', 'A city can be a butterfly home too. On Jiannan hill next door, volunteers have cared for the habitat since 2002, and over a hundred species can be seen.');
    },
  },
};

const _a = new THREE.Vector3();
const CAN = '<svg viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 26H44V54H20Z" fill="#7fb8c9" stroke="#2f5744" stroke-width="2.4"/><path d="M20 32L5 22M3 26L9 18M44 32C54 30 56 44 44 48M24 26C24 14 40 14 40 26" stroke="#2f5744" stroke-width="3"/></svg>';
const WATER = TOUCH ? '手指停在植物上，水就會澆下去' : '把水壺移到植物上停一下，或按住 <kbd>空白鍵</kbd>';

const TREE_SIGN = '<svg viewBox="0 0 24 24" width="24" height="24" fill="#fff"><path d="M12 2.5a6.2 6.2 0 0 0-5.6 8.9A4.6 4.6 0 0 0 9 19h2v3h2v-3h2a4.6 4.6 0 0 0 2.6-7.6A6.2 6.2 0 0 0 12 2.5z"/></svg>';
const RIBBON_SIGN = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="M7 21L14.5 8.5C16.5 5 14.5 3 12 3S7.5 5 9.5 8.5L17 21"/></svg>';

/** a hole that gets wider and deeper and clods of earth that fly out of it, one by one: userData.dig(i, 0..1) */
function digging(n) {
  const g = new THREE.Group();
  const soil = new THREE.MeshStandardMaterial({ color: '#a87850', roughness: 0.95 });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4d3626', roughness: 1 }));
  hole.position.y = 0.045;
  hole.scale.setScalar(0.3);
  hole.receiveShadow = true;
  g.add(hole);
  const clods = Array.from({ length: n }, (_, i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.1, 0.16), 0), soil);
    const a = (i * 2.4) % TAU;
    m.userData.to = [Math.cos(a) * rand(0.78, 0.95), Math.sin(a) * rand(0.78, 0.95)];
    m.rotation.set(rand(0, 3), rand(0, 3), 0);
    m.castShadow = true;
    m.visible = false;
    g.add(m);
    return m;
  });
  g.userData.dig = (i, k) => {
    const m = clods[i];
    if (!m) return;
    m.visible = k > 0;
    m.position.set(m.userData.to[0] * k, 0.02 + 0.9 * Math.sin(Math.PI * k), m.userData.to[1] * k);
    hole.scale.setScalar(0.3 + (0.34 * (i + k)) / n);
  };
  return g;
}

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
