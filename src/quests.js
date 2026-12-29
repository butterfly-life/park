// The guides of the nine zones and their butterfly missions (2026-12-27). Each guide greets the visitor, tells what a
// butterfly there needs and asks for help; the hands-on scene (plays.js) is the help; then one question and a stamp in the
// 護蝶手冊. The characters (animals of Taiwan since 2026-12-28) are made up. What they say must stay within what
// 02_專案資料/docs/08_作品定義與蝴蝶故事.md marks as checked (section 8 there is this file's table, section 9 the animals).
//
//   at      where the guide stands, Blender coordinates; to: the road point the guide faces
//   look    animals.js: which animal, what it wears, the colours of its clothes
//   follow  colours of the butterfly that joins the visitor afterwards (edge, inside)
//   lines   [Chinese, English]; options: the first is the right one (the page shuffles them)

export const QUESTS = [
  {
    key: 'entrance', zone: 'Z0_Entrance', place: '總入口', wings: 'tiger', follow: ['#4a3b32', '#ee8f3c'],
    at: [-21.25, -99.6], to: [-19.38, -99.84],
    name: '蝶蝶', role: '樂園導覽員', color: '#e17945',
    look: { kind: 'deer', top: '#8c6bb8', accent: '#ee8f3c', wear: ['wings', 'flag'] },
    title: '叫醒小台灣的蝴蝶',
    hello: [
      ['歡迎來到台灣蝴蝶樂園！我是導覽員蝶蝶，一隻台灣梅花鹿。', 'Welcome to the Butterfly Park! I am Diedie, your guide, and a Formosan sika deer.'],
      ['我們梅花鹿曾經在野外消失，是大家在墾丁一步一步把我們帶回來的。所以我知道，有人願意守護，真的很重要。', 'We sika deer were once gone from the wild, until people brought us back, step by step, in Kenting. So I know how much it matters when somebody cares.'],
      ['這本「護蝶手冊」送給你。島上有 9 位夥伴需要幫忙，每完成一個蝴蝶任務，就能蓋一個章，還會有一隻蝴蝶跟著你走。', 'Here is your Butterfly Keeper\'s book. Nine friends on the island need help: each mission earns a stamp, and a butterfly that follows you.'],
    ],
    ask: ['第一個任務就在旁邊！地上的小台灣，有 8 隻蝴蝶睡著了。幫我叫醒牠們，順便看看牠們的家在哪裡，好嗎？', 'Your first mission is right here: eight butterflies are asleep on the little Taiwan. Will you wake them and see where they live?'],
    thanks: ['整座島都醒過來了，謝謝你！離開之前，考你一題。', 'The whole island is awake. Thank you! One question before you go.'],
    quiz: {
      q: ['小小的台灣，有多少種蝴蝶？', 'How many kinds of butterflies live in little Taiwan?'],
      options: ['400 多種', '40 多種', '4,000 多種'],
      yes: ['答對了！400 多種，其中 50 多種只有台灣有。', 'Right! Over 400, and more than 50 of them live nowhere else.'],
      no: ['再想想，比一百多一些，又沒有上千。', 'Not quite: more than a hundred, but not thousands.'],
    },
    bye: ['往北走就是紫蝶幽谷，小紫在那裡等你。走累了，旁邊可以借腳踏車喔！', 'Purple Butterfly Valley is to the north, where Xiaozi is waiting. Tired of walking? Borrow a bicycle nearby!'],
  },
  {
    key: 'maolin', zone: 'Z7_Maolin', place: '紫蝶幽谷', wings: 'crow', follow: ['#3b2f3c', '#5b3fa8'],
    at: [-13.38, -70.03], to: [-11.71, -71.4],
    name: '小紫', role: '紫斑蝶觀察員', color: '#6b52a8',
    look: { kind: 'bear', top: '#f0b93c', accent: '#7d68c8', wear: ['cap', 'vest', 'flag'] },
    title: '護送紫斑蝶過國道',
    hello: [['你好，我是台灣黑熊小紫。看到我胸前的 V 字了嗎？那就是我的名牌。', 'Hello, I am Xiaozi, a Formosan black bear. See the V on my chest? That is my name tag.'], ['你看馬路那邊！紫斑蝶在山谷裡躲過冬天，現在要往北飛，可是牠們飛得好低，一過國道就被車子撞落。', 'Look over at the road! The purple crows spent the winter in this valley. Now they are heading north, but they fly so low that the cars knock them down.']],
    ask: ['這裡還沒有防護網，我一隻熊忙不過來。你願意幫牠們開一條安全的路嗎？', 'There is no net here yet, and I cannot do it alone. Will you help me make them a safe way across?'],
    thanks: ['你看，牠們飛得好高，全部平安過去了！以後這裡都會是這樣。那我問你……', 'Look how high they fly: they all make it! From now on it will stay this way. Now tell me…'],
    quiz: {
      q: ['路邊的防護網，為什麼要架到約 4 公尺高？', 'Why does the net beside the road stand about 4 metres high?'],
      options: ['讓蝴蝶飛高，避開大車', '把蝴蝶抓起來數一數', '幫車子擋風'],
      yes: ['沒錯！網子不是要抓牠們，是帶牠們飛高，越過車流。', 'Right! It is not for catching them: it leads them up, over the traffic.'],
      no: ['想想看，大車有多高？蝴蝶要飛得比它更高才安全。', 'Think how tall a truck is: the butterflies must fly higher than that.'],
    },
    bye: ['下次在國道上看到黑色的網子，記得，那是為蝴蝶架的。', 'Next time you see a black net by the freeway, remember: it is there for the butterflies.'],
  },
  {
    key: 'jinshi', zone: 'Z6_Jinshi', place: '金獅湖蝴蝶園', wings: 'paperKite', follow: ['#4a4a4a', '#f4f1e8'],
    at: [-42.3, -66], to: [-43.09, -67.37],
    name: '阿藤', role: '蝴蝶園園丁', color: '#5a9a6a',
    look: { kind: 'macaque', top: '#c8453c', accent: '#5a9a6a', wear: ['straw', 'can', 'vest'], size: 1.05 },
    title: '幫花園留住蝴蝶',
    hello: [['你好，我是台灣獼猴阿藤，在這裡照顧花園。看到我的猴子朋友，請不要餵食，我們會自己找吃的。', 'Hello, I am Ateng, a Formosan macaque, and I look after this garden. If you meet my friends, please do not feed them: we find our own food.']],
    ask: ['後面那塊花圃枯掉了，大白斑蝶總是停一下就飛走。你幫我想想，花園裡到底少種了什麼？', 'The beds behind me have withered, and the paper kites never stay. Will you help me find out what the garden is missing?'],
    thanks: ['你看，牠們住下來了！', 'Look, they are staying!'],
    quiz: {
      q: ['想讓蝴蝶長住，花園裡要種什麼？', 'What must a garden grow if butterflies are to stay?'],
      options: ['食草和蜜源花，兩種都種', '只種漂亮的花', '只種毛毛蟲吃的食草'],
      yes: ['對！毛毛蟲吃葉子，蝴蝶喝花蜜，少一種都不行。', 'Yes! Leaves for the caterpillars, nectar for the butterflies: they need both.'],
      no: ['毛毛蟲和蝴蝶，吃的東西不一樣喔。', 'Caterpillars and butterflies do not eat the same thing.'],
    },
    bye: ['回家以後，陽台也可以種。記得選原生的植物。', 'You can do this on a balcony too. Choose native plants.'],
  },
  {
    key: 'meinong', zone: 'Z5_Meinong', place: '黃蝶翠谷', wings: 'lemon', follow: ['#e8b92e', '#f7e07a'],
    at: [-45.1, -42.2], to: [-46.4, -41.4],
    name: '黃婆婆', role: '美濃居民', color: '#d9a520',
    look: { kind: 'magpie', top: '#c8453c', accent: '#c8453c', wear: ['straw', 'apron'] },
    title: '一起守住黃蝶的家',
    hello: [['來，坐一下。我是台灣藍鵲黃婆婆。我們藍鵲一家人會一起顧巢，就像美濃人一起顧這座山谷。', 'Come, sit down. I am Granny Huang, a Taiwan blue magpie. We magpies guard the nest as a family, the way the people of Meinong guard this valley.']],
    ask: ['你看那排紅旗，那是要蓋大壩的地方。1990 年代，美濃真的遇過這件事。如果沒有人站出來，這裡會變成什麼樣子？跟我一起守住它好嗎？', 'See the red flags? A dam is to stand there. In the 1990s this really happened to Meinong. What would become of the valley if nobody stood up? Will you help me guard it?'],
    thanks: ['紅旗拆掉了，換成我們的黃絲帶。森林還在，黃蝶也回來了，謝謝你！', 'The red flags are gone, and our yellow ribbons are up. The forest is still here, and the butterflies are back. Thank you!'],
    quiz: {
      q: ['淡黃蝶的毛毛蟲，吃什麼樹的葉子？', 'Which tree feeds the lemon emigrant\'s caterpillars?'],
      options: ['鐵刀木', '樟樹', '台灣檫樹'],
      yes: ['對，就是鐵刀木。樹在，黃蝶就在。', 'Yes, the Siamese cassia. As long as the trees stand, the butterflies stay.'],
      no: ['是滿山谷都種著的那種樹，名字裡有「鐵」。', 'It is the tree that fills this whole valley. Its Chinese name begins with “iron”.'],
    },
    bye: ['1995 年起，美濃人辦黃蝶祭。有機會來美濃，看真正的黃蝶。', 'Meinong has held its Yellow Butterfly Festival since 1995. Come to Meinong and see the real ones.'],
  },
  {
    key: 'chiayi', zone: 'Z4_Chiayi', place: '嘉大昆蟲館', wings: 'birdwing', follow: ['#4a4038', '#f2b632'],
    at: [-43.85, -14.7], to: [-42.59, -13.85],
    name: '馬博士', role: '昆蟲館解說員', color: '#c98a1e',
    look: { kind: 'deer', top: '#dfe6ea', accent: '#5f86a8', wear: ['antlers', 'glasses', 'vest', 'book'], size: 1.03 },
    title: '陪黃裳鳳蝶長大',
    hello: [['歡迎！我是昆蟲館的梅花鹿馬博士，頭上這對角是我的招牌。你知道蝴蝶小時候長什麼樣子嗎？', 'Welcome! I am Dr Ma of the insect museum, the sika deer with the fine antlers. Do you know what a butterfly looks like as a baby?']],
    ask: ['我們的馬兜鈴枯了，黃裳鳳蝶好久沒來產卵。牠是台灣自己的鳥翼蝶親戚，也是保育類。你願意把馬兜鈴種回來，陪牠長大嗎？', 'Our pipevine has withered, and the golden birdwing has not laid an egg here for a long time. It is Taiwan\'s own relative of the birdwings, and protected. Will you bring the vine back and help one grow up?'],
    thanks: ['牠張開翅膀了！你是個很有耐心的保母。', 'Its wings are open! You are a patient babysitter.'],
    quiz: {
      q: ['蝴蝶的一生，順序是哪一個？', 'Which is the right order of a butterfly\'s life?'],
      options: ['卵 → 毛毛蟲 → 蛹 → 蝴蝶', '卵 → 蛹 → 毛毛蟲 → 蝴蝶', '毛毛蟲 → 卵 → 蛹 → 蝴蝶'],
      yes: ['完全正確！每一步都需要安全的家，和牠要吃的馬兜鈴。', 'Exactly! Every step needs a safe home, and the pipevine it feeds on.'],
      no: ['想想剛剛那四座模型，牠先從葉子上的什麼開始？', 'Think of the four models: what was on the leaf at the start?'],
    },
    bye: ['下次看到毛毛蟲，別嚇到牠，牠是還沒長大的蝴蝶。', 'When you meet a caterpillar, be gentle: it is a butterfly that has not grown up yet.'],
  },
  {
    key: 'musheng', zone: 'Z3_Musheng', place: '木生昆蟲館', wings: 'specimen', follow: ['#6b4636', '#d9853f'],
    at: [-10.85, 20.4], to: [-11.86, 21.33],
    name: '小木', role: '昆蟲館館員', color: '#a8622c',
    look: { kind: 'cat', top: '#f0d9a8', accent: '#4f7f6a', wear: ['vest', 'pack'] },
    title: '把標本箱裡的蝴蝶放回天空',
    hello: [['你好，我是石虎小木。我們石虎在野外估計剩不到 500 隻，所以一種動物變少的時候，我特別懂。', 'Hello, I am Xiaomu, a leopard cat. Fewer than 500 of us are left in the wild, so I know what it means when a kind grows rare.'], ['這個箱子，是埔里的一段往事。', 'This case holds a piece of Puli\'s past.']],
    ask: ['以前，好多好多蝴蝶被抓來這裡做成標本，賣到國外。如果可以重來一次，你願意幫我打開它嗎？', 'Long ago, a great many butterflies were brought here, pinned and sold abroad. If we could do it over, would you help me open it?'],
    thanks: ['你看，牠們飛起來了。貨箱也搬走了，那裡現在是大家的食草教室。', 'Look at them fly. The crates are gone too: that place is our plant classroom now.'],
    quiz: {
      q: ['1960 到 1975 年，每年大約有多少隻蝴蝶被送來加工？', 'From 1960 to 1975, about how many butterflies were sent here every year?'],
      options: ['超過 2,000 萬隻', '大約 2 萬隻', '大約 20 萬隻'],
      yes: ['超過 2,000 萬隻。所以今天，我們改用眼睛和相機收藏蝴蝶。', 'Over 20 million. That is why today we collect butterflies with our eyes and cameras.'],
      no: ['比你想的還要多很多很多。', 'Far, far more than that.'],
    },
    bye: ['這裡的人從捕蝶走到教小朋友認識自然。改變，永遠來得及。', 'People here went from catching butterflies to teaching children about nature. It is never too late to change.'],
  },
  {
    key: 'fuyuan', zone: 'Z8_Fuyuan', place: '富源', wings: 'bluebottle', follow: ['#3a4448', '#5fc3d6'],
    at: [26.1, 3.3], to: [25.29, 2.15],
    name: '樟伯', role: '森林巡護員', color: '#3f7d6a',
    look: { kind: 'bear', top: '#e8cf9a', accent: '#4f8f6a', wear: ['straw', 'pack', 'scarf'], size: 1.04 },
    title: '種出一片樟樹林',
    hello: [['慢慢走，聞聞看，這就是樟樹的味道。我是黑熊樟伯，台灣唯一的原生熊。', 'Take your time and breathe in: this is the smell of camphor. I am Uncle Zhang, a black bear, Taiwan\'s only native kind.']],
    ask: ['約 50 年前，我旁邊這片空地還沒有樹，也沒有青帶鳳蝶。你願意陪我種下小樟樹，把這 50 年走一遍嗎？', 'About 50 years ago this ground beside me was bare: no trees, no bluebottles. Will you plant the little camphors with me and walk through those 50 years?'],
    thanks: ['從小苗到森林，你都看見了。', 'From seedling to forest: you have seen it all.'],
    quiz: {
      q: ['青帶鳳蝶的毛毛蟲，靠哪一種樹長大？', 'Which tree feeds the common bluebottle\'s caterpillars?'],
      options: ['樟樹', '鐵刀木', '台灣檫樹'],
      yes: ['就是樟樹！種下一棵樹，很多年後，會有蝴蝶來謝謝你。', 'Camphor! Plant a tree, and years later butterflies will come to thank you.'],
      no: ['就是你剛剛種下的那種樹喔。', 'The very tree you have just planted.'],
    },
    bye: ['這片森林和溪谷，調查到 148 種蝴蝶。慢慢找，不急。', 'A survey found 148 kinds of butterflies in this forest and valley. Look for them slowly.'],
  },
  {
    key: 'lalashan', zone: 'Z2_Lalashan', place: '拉拉山', wings: 'maraho', follow: ['#3a3a3a', '#f4f1e8'],
    at: [7.6, 81.8], to: [9.05, 81.71],
    name: '阿檫', role: '山林巡守員', color: '#a84a34',
    look: { kind: 'salmon', top: '#a84a34', accent: '#a84a34', wear: ['straw', 'pack', 'bag'], size: 1.04 },
    title: '把檫樹種回來',
    hello: [['辛苦你爬上來了！我是櫻花鉤吻鮭阿檫，特地穿雨鞋上岸，想找一棵樹。', 'You made it up here! I am Acha, a landlocked salmon. I put on my rain boots and came ashore to look for a tree.'], ['我們曾經只剩 253 尾，有人守護，才慢慢多起來。所以不見的東西，是可以找回來的。', 'There were once only 253 of us. We came back because people cared. So what is lost can be brought back.']],
    ask: ['你看，那棵台灣檫樹不見了，國寶蝶「寬尾鳳蝶」也不見了。這兩件事有關係嗎？跟我一起去看看，把樹種回來。', 'Look: the Taiwan sassafras is gone, and so is our national treasure, the broad-tailed swallowtail. Are the two connected? Come and see, and let us plant it again.'],
    thanks: ['樹回來了，牠也回來了。', 'The tree is back, and so is the butterfly.'],
    quiz: {
      q: ['沒有台灣檫樹，寬尾鳳蝶的寶寶可以改吃別的樹嗎？', 'Without Taiwan sassafras, could its caterpillars eat another tree?'],
      options: ['不行，牠只吃台灣檫樹', '可以，什麼樹都吃', '可以，改喝花蜜就好'],
      yes: ['對，只有這一種。所以保護這棵樹，就是保護牠。', 'Right, only this one. So protecting the tree is protecting the butterfly.'],
      no: ['剛剛樹種回來以前，這裡有蝴蝶嗎？', 'Were there any butterflies here before the tree came back?'],
    },
    bye: ['在山裡看到牠，靜靜看就好，那是很難得的緣分。', 'If you ever meet one in the mountains, just watch quietly. It is a rare gift.'],
  },
  {
    key: 'jiannan', zone: 'Z1_Jiannan', place: '劍南蝶園', wings: 'paris', follow: ['#3b4a4a', '#35b5b0'],
    at: [53.9, 100.6], to: [55.6, 99.7],
    name: '小琉', role: '蝶園志工', color: '#2f9a88',
    look: { kind: 'magpie', top: '#f6e6c0', accent: '#f0a03c', wear: ['cap', 'can'] },
    title: '替城市種花',
    hello: [['嗨！我是志工小琉，一隻住在城市裡的台灣藍鵲。誰說大城市就不能有蝴蝶？', 'Hi! I am Xiaoliu, a volunteer and a blue magpie who lives in the city. Who says a big city cannot have butterflies?']],
    ask: ['可是這條街的屋頂和陽台都空空的，蝴蝶找不到地方停。你願意跟我一起，替每棟樓種花嗎？', 'But the roofs and balconies on this street are bare, with nowhere to land. Will you help me plant every building?'],
    thanks: ['整條街都活過來了！', 'The whole street has come alive!'],
    quiz: {
      q: ['劍南山的志工，是怎麼讓蝴蝶回來的？', 'How did the volunteers on Jiannan hill bring the butterflies back?'],
      options: ['種回蝴蝶需要的植物', '蓋一座大網室關住牠們', '從別的地方抓蝴蝶來放'],
      yes: ['沒錯！沒有網室，只是把對的植物種回來。從 2002 年一直做到今天。', 'Right! No nets, just the right plants, cared for since 2002.'],
      no: ['我們沒有關住牠們，牠們是自己飛來的。', 'We never locked them in: they came by themselves.'],
    },
    bye: ['你家附近，說不定也缺一盆蝴蝶喜歡的花。', 'Maybe your own street is missing one pot of flowers for a butterfly.'],
  },
];

/** what every guide says once the mission is done */
export const AGAIN = ['又見面了！想再做一次任務，還是再考你一題？', 'We meet again! Another go at the mission, or the question once more?'];
/** at night they talk about the night */
export const NIGHT_TALK = [
  '路燈都亮了，晚上的島好漂亮。', '去東北角的廣場放一盞天燈吧！', '你看草地上，有螢火蟲！', '蝴蝶都睡了，我們小聲一點。', '101 的燈亮了，好像一節一節的竹子。', '聽，蟋蟀在唱歌。', '摩天輪晚上最美，去看過了嗎？', '按 T，天就會亮喔。',
];
export const LATER = ['沒關係，準備好了再來找我。', 'No problem. Come back when you are ready.'];
export const ALL_DONE = ['9 個章都蓋滿了！從今天起，你也是守護蝴蝶的人。', 'All nine stamps! From today, you too are a keeper of butterflies.'];

/** what the strolling people say as the visitor passes: small talk and tips, no facts */
export const SMALL_TALK = [
  '你也來看蝴蝶嗎？', '用看的就好，不要抓喔！', '我拍到一隻好漂亮的蝴蝶！', '小聲一點，牠在休息。', '今天的風好舒服。',
  '找到導覽員，就可以接蝴蝶任務喔！', '按 M 打開地圖，點一下就能過去。', '那個大喇叭放的音樂，是不是很好聽？', '借一台腳踏車逛，輕鬆多了！', '呷飽未？今天要多走幾步喔！', '珍珠奶茶配蝴蝶，最享受了。',
  '海上的船，會一直繞著島走。', '你的蝴蝶好可愛！', '走累了，就停下來看看花。', '團隊小山丘上有好多雕像，去看了嗎？', '我的護蝶手冊還差兩個章。',
];

/** …and what an animal says of its own kind: tips, and only what animals.js / docs/08 section 9 has checked */
export const KIND_TALK = {
  bear: ['在山上遇到真正的黑熊，要安靜慢慢離開喔。', '看到我的 V 字了嗎？', '我們是台灣唯一的原生熊。'],
  macaque: ['請不要餵猴子，我們會自己找吃的。', '我們是只住在台灣的猴子喔！', '尾巴長長的，走路才穩。'],
  salmon: ['穿雨鞋，上岸也不怕。', '溪水要冰冰涼涼的，我們才住得下去。', '請幫我們把溪水顧乾淨。'],
  deer: ['身上的白點，是我的花紋。', '我們在墾丁又回到山野了！', '有人願意守護，真的很重要。'],
  cat: ['開車請慢一點，我們常常要過馬路。', '看到耳朵後面的白點，就知道是石虎。', '我不是家裡的貓，請讓我住在山裡。'],
  magpie: ['我們一家人會一起顧巢。', '尾巴長長的，飛起來最好看。', '育雛的時候，請不要靠近我們的巢。'],
};
