// ============================================================================
//  你們可以自己改的設定（只改引號裡面的字，存檔後網頁會自動更新）
//  The things the team fills in: names, links, music. Nothing else needs touching.
// ============================================================================

/** 山丘上發光的 LOGO：點它時出現的卡片 */
export const TEAM = {
  name: '蝶影浮生', // ← 你們的團隊名稱
  intro: '我們用一座台灣形狀的島，說蝴蝶和守護牠們的人的故事。',
  members: [], // ← 可以填組員，例如 ['王小明 模型', '陳小美 網頁']
};

/** LOGO 卡片上的連結。url 填完整網址（要有 https://）；空著的就不會出現 */
export const SOCIAL = {
  instagram: { name: 'Instagram', what: '看我們的作品照片和製作過程', url: '' },
  facebook: { name: 'Facebook', what: '追蹤粉絲專頁的最新消息', url: '' },
  youtube: { name: 'YouTube', what: '看樂園的影片', url: '' },
  threads: { name: 'Threads', what: '和我們聊聊天', url: '' },
  website: { name: '我們的網站', what: '看完整的作品介紹', url: 'https://butterfly-life.github.io/home/' },
};

/** 大喇叭的背景音樂。file 空著：放網頁自己演奏的曲子（沒有版權問題）。
 *  要換成自己的音樂：把 mp3 放進 03_網頁/public/music/，再把檔名填在這裡，例如 'music/park.mp3' */
export const MUSIC = {
  file: '',
  volume: 1, // 0（無聲）到 1.5
};

/** 網站上線後的網址，例如 'https://my-park.pages.dev'。填了之後，把連結貼到 LINE、Facebook 會出現封面圖。
 *  填完要再執行一次 npm run build，重新上傳 */
export const SITE_URL = '';

/** 聲音的大小：1 是原本的大小，0 是沒有，2 是兩倍。改一個數字、存檔，就聽得到差別 */
export const SOUND = {
  volume: 1, // 全部
  buttons: 1, // 按鈕、對話
  missions: 1, // 任務道具、事件、腳步
  island: 1, // 環境音：風、海、鳥、瀑布、車子……
};
