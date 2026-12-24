// タイトルのロゴ（SVG）。線路の上に、太い字の「まちトレ！」と汽車を置く
import { CONFIG } from '../../config.js';

const INK = '#14213a';

const DEFS = [
  '<defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1">',
  '<stop offset="0" stop-color="#fff27a"/><stop offset=".55" stop-color="#ffc21f"/><stop offset="1" stop-color="#ff8a1f"/>',
  '</linearGradient><path id="lgA" d="M30 236 Q380 190 730 236"/></defs>',
].join('');

// 線路。2本のレールは同じ曲線で、まくら木もその曲線に沿って並べる
const SLEEPERS = Array.from({ length: 17 }, (_, i) => {
  const x = 40 + i * 42.5;
  const y = 256 - 26 * (1 - ((x - 380) / 360) ** 2);
  return `<path d="M${x} ${y - 5}v34" stroke="#a9794c"/>`;
}).join('');
const RAILS = [
  `<g stroke="${INK}" stroke-width="9" stroke-linecap="round">`,
  '<path d="M20 262 Q380 210 740 262" fill="none" stroke-width="12"/>',
  '<path d="M20 284 Q380 232 740 284" fill="none" stroke-width="12"/>',
  `${SLEEPERS}</g>`,
].join('');

// 文字ごとの位置（x、y）、傾き（度）、塗り
const GOLD = 'url(#lg1)';
const RED = '#ff4d5a';
const LETTERS = [
  ['ま', 100, 172, -7, GOLD],
  ['ち', 246, 154, -3, GOLD],
  ['ト', 386, 150, 2, RED],
  ['レ', 520, 154, 5, RED],
  ['！', 650, 172, 10, GOLD],
];
// 紺のふち、白のふち、塗りの順に、同じ字を3枚重ねる
const letter = ([char, x, y, angle, fill]) =>
  [
    `<g transform="translate(${x} ${y}) rotate(${angle})">`,
    `<text stroke="${INK}" stroke-width="40" fill="${INK}" y="7">${char}</text>`,
    `<text stroke="#fff" stroke-width="20" fill="#fff">${char}</text>`,
    `<text fill="${fill}">${char}</text></g>`,
  ].join('');
const LETTER_STYLE = `font-family="'MT Display','MT Head',sans-serif" font-size="172" text-anchor="middle" paint-order="stroke" stroke-linejoin="round"`;
const NAME = `<g ${LETTER_STYLE}>${LETTERS.map(letter).join('')}</g>`;

const TRAIN = [
  '<g transform="translate(612 196)">',
  `<rect x="-6" y="-2" width="70" height="38" rx="9" fill="#2f8cff" stroke="${INK}" stroke-width="7"/>`,
  `<rect x="38" y="-30" width="34" height="66" rx="7" fill="#ff4d5a" stroke="${INK}" stroke-width="7"/>`,
  '<rect x="46" y="-20" width="18" height="17" rx="3" fill="#d5f3ff"/>',
  `<path d="M8-2v-20h16v20" fill="#ffd23f" stroke="${INK}" stroke-width="7"/>`,
  `<circle cx="12" cy="40" r="12" fill="#fff" stroke="${INK}" stroke-width="7"/>`,
  `<circle cx="50" cy="40" r="12" fill="#fff" stroke="${INK}" stroke-width="7"/></g>`,
].join('');

const SUBTITLE_STYLE = `font-family="'MT Head',sans-serif" font-size="35" text-anchor="middle" x="330" y="246" fill="#fff" stroke="${INK}" stroke-width="13" paint-order="stroke" stroke-linejoin="round"`;
const SUBTITLE = `<text ${SUBTITLE_STYLE}>${CONFIG.sub}</text>`;

export const LOGO = [
  `<svg class="logo" viewBox="0 0 760 300" role="img" aria-label="${CONFIG.title} ${CONFIG.sub}">${DEFS}`,
  RAILS,
  NAME,
  TRAIN,
  `${SUBTITLE}</svg>`,
].join('\n');
