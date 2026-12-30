// The small drawings on the cards of the hands-on scenes (hands.js: tray, crank). The leaves have the shape that tells the
// plants apart; where it comes from is in 02_專案資料/docs/08 (section 13):
//   樟樹        egg-shaped with a drawn-out tip, three main veins from the base
//   台灣檫樹    a lozenge, some with two or three lobes
//   鐵刀木      one leaf of many pairs of leaflets
//   馬兜鈴      a long heart
//   爬森藤      a climber
//   三腳虌      one stalk, three leaflets

const svg = (body, box = '0 0 64 64') => `<svg viewBox="${box}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const LINE = '#2f5744';
const leaf = (d, fill, veins) => `<path d="${d}" fill="${fill}" stroke="${LINE}" stroke-width="1.8"/><path d="${veins}" stroke="#eef6e6" stroke-width="1.6" opacity=".85"/>`;

const pairs = Array.from({ length: 7 }, (_, i) => {
  const y = 50 - i * 6.2;
  const w = 15 - Math.abs(i - 2.4) * 1.2;
  return [-1, 1].map((s) => `<ellipse cx="${32 + s * (w / 2 + 1.6)}" cy="${y - 2}" rx="${w / 2}" ry="2.7" transform="rotate(${-s * 14} ${32 + s * (w / 2 + 1.6)} ${y - 2})" fill="#7fb069" stroke="${LINE}" stroke-width="1.3"/>`).join('');
}).join('');

const flower = (x, y, c, r = 6) => `${[0, 72, 144, 216, 288].map((a) => `<circle cx="${x + Math.sin((a * Math.PI) / 180) * r * 0.72}" cy="${y - Math.cos((a * Math.PI) / 180) * r * 0.72}" r="${r * 0.52}" fill="${c}" stroke="${LINE}" stroke-width="1.1"/>`).join('')}<circle cx="${x}" cy="${y}" r="${r * 0.36}" fill="#fff3c4"/>`;

export const PICS = {
  camphor: svg(leaf('M32 58V52C18 46 14 34 19 23C23 14 28 10 32 5C36 10 41 14 45 23C50 34 46 46 32 52', '#7cb36b', 'M32 52V12M32 50C25 42 23 34 25 24M32 50C39 42 41 34 39 24')),
  sassafras: svg(leaf('M32 59V52C24 47 21 42 22 36C16 35 11 30 10 21C17 21 22 24 25 29C25 19 28 11 32 5C36 11 39 19 39 29C42 24 47 21 54 21C53 30 48 35 42 36C43 42 40 47 32 52', '#8fbf62', 'M32 52V12M32 47C25 40 19 32 14 25M32 47C39 40 45 32 50 25')),
  cassia: svg(`<path d="M32 60V8" stroke="${LINE}" stroke-width="1.8"/>${pairs}`),
  pipevine: svg(`${leaf('M32 55C32 50 29 48 24 51C16 54 12 46 15 37C18 26 27 17 32 5C37 17 46 26 49 37C52 46 48 54 40 51C35 48 32 50 32 55', '#6fae84', 'M32 50V14M32 48C25 42 22 36 23 30M32 48C39 42 42 36 41 30')}<path d="M32 55C32 60 37 62 42 59" stroke="${LINE}" stroke-width="1.8"/>`),
  parsonsia: svg(`<path d="M22 62C14 50 44 46 34 34C26 24 46 18 36 4" stroke="#8a6a43" stroke-width="3"/>${[[20, 48, -38], [44, 41, 42], [21, 29, -30], [47, 21, 36]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="5.4" transform="rotate(${a} ${x} ${y})" fill="#5f9f6b" stroke="${LINE}" stroke-width="1.6"/>`).join('')}`),
  nectar: svg(`<path d="M32 60V34M32 50C26 50 21 46 19 41M32 52C38 52 43 48 45 43" stroke="${LINE}" stroke-width="2"/><ellipse cx="20" cy="43" rx="7" ry="3.6" transform="rotate(38 20 43)" fill="#7fb069"/><ellipse cx="44" cy="45" rx="7" ry="3.6" transform="rotate(-38 44 45)" fill="#7fb069"/>${flower(21, 25, '#f08a5a')}${flower(43, 26, '#f3b23f')}${flower(32, 15, '#e96f7a')}${flower(32, 29, '#f6c851')}`),
  plastic: svg(`<path d="M32 60V30" stroke="#6bbd8f" stroke-width="3"/>${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="32" cy="12" rx="6" ry="9" transform="rotate(${a} 32 23)" fill="#e9a3c9" stroke="#b86f9b" stroke-width="1.6"/>`).join('')}<circle cx="32" cy="23" r="5.4" fill="#ffe27a" stroke="#b89a2f" stroke-width="1.4"/><path d="M41 38L56 44V54L41 50Z" fill="#fff" stroke="#8b8577" stroke-width="1.5"/><path d="M45 44L52 47" stroke="#8b8577" stroke-width="1.5"/>`),
  seedling: svg(`<path d="M20 44H44L41 60H23Z" fill="#c98a5b" stroke="#7a4f30" stroke-width="1.8"/><path d="M32 44V22" stroke="${LINE}" stroke-width="2.2"/><path d="M32 30C22 30 17 24 16 15C26 15 32 20 32 30M32 26C41 26 47 20 48 11C38 11 32 17 32 26" fill="#86bd6d" stroke="${LINE}" stroke-width="1.6"/>`),
  wheel: svg(`<circle cx="32" cy="32" r="26" fill="#fff" stroke="#3e9c8f" stroke-width="5"/><path d="M32 8V56M8 32H56M15 15L49 49M49 15L15 49" stroke="#3e9c8f" stroke-width="2.6"/><circle cx="32" cy="32" r="7" fill="#3e9c8f"/><circle cx="32" cy="8" r="7.5" fill="#f2c14b" stroke="#24211d" stroke-width="1.8"/>`),
  spool: svg(`<circle cx="32" cy="32" r="26" fill="#fff" stroke="#3e9c8f" stroke-width="3"/>${[20, 15, 10].map((r) => `<circle cx="32" cy="32" r="${r}" stroke="#c9d9d2" stroke-width="2.4" stroke-dasharray="${r * 2.2} ${r * 0.5}"/>`).join('')}<circle cx="32" cy="32" r="4.5" fill="#3e9c8f"/><circle cx="32" cy="9" r="6.5" fill="#f2c14b" stroke="#24211d" stroke-width="1.8"/>`),
  can: svg('<path d="M20 26H44V54H20Z" fill="#7fb8c9" stroke="#2f5744" stroke-width="2"/><path d="M20 32L5 22M3 26L9 18M44 32C54 30 56 44 44 48M24 26C24 14 40 14 40 26" stroke="#2f5744" stroke-width="2.6"/>'),
};
