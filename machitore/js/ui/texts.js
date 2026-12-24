// いろいろな画面で使う文。地名、なかまの力、よりみちミッション、天気、カラッポンの呼び名、季節のひとこと
// {漢字|かな} のまま返すので、画面に出す所で ruby() か htmlToElement() を通す
import { CONFIG, SEASON_OF_MONTH, SEASON_NAME, CATEGORY_NAME, CATEGORY_ICON, formatMoney } from '../config.js';
import { withKana } from '../kana.js';
import { MISSIONS } from '../rules/trip.js';

export const PEST_INFO = {
  name: 'カラッポン',
  form: { chibi: 'チビ カラッポン', normal: 'カラッポン', giga: 'ギガ カラッポン' },
};

// 天気の印と名前
export const WEATHER = {
  typhoon: ['🌀', '{台風|たいふう}'],
  rain: ['🌧️', '大雨'],
  snow: ['🌨️', '大雪'],
};

// ご当地の出来事で起きること
export const LOCAL_EFFECT_TEXT = {
  money: '💰 お金が もらえる',
  capsule: '💊 カプセルが もらえる',
  dice: '🎲 {次|つぎ}の さいころが 1こ ふえる',
  sale: '🏷️ {次|つぎ}に 買う お店が はんがく',
  guard: '🧿 おまもりが もらえる',
};

// ---------- 地名 ----------
// まち、県、国の名前
export const placeName = (place) => withKana(place.name, place.kana);
export const regionName = (mapData, regionId) => mapData.regions.find((region) => region.id === regionId)?.name || '';

// 増える割合。0.15 なら「＋15％」
export const plusPercent = (rate) => `＋${Math.round(rate * 100)}％`;

// ---------- まちのなかまの力 ----------
const FRIEND_POWER = {
  dice: `${CONFIG.friend.every}か月に 1回、さいころが 1こ ふえる`,
  guard: 'カラッポンの いたずらを ときどき ふせいで くれる',
  gift: 'けっさんの とき、カプセルを くれる',
  quiz: `クイズの お金が ${1 + CONFIG.friend.quiz}{倍|ばい}`,
  goal: `もくてきちの ごほうびが ${plusPercent(CONFIG.friend.goal)}`,
  weather: '{台風|たいふう}や 大雪から お店を {守|まも}って くれる',
};
// 上の表にない力は店の種類で、その種類の店のもうけが増える
export const friendPowerText = (power) =>
  FRIEND_POWER[power] ||
  `${CATEGORY_ICON[power]} ${CATEGORY_NAME[power]}の もうけが ${plusPercent(CONFIG.friend.shop)}`;

// ---------- よりみちミッション ----------
const DIRECTION = { E: '東', W: '西', N: '北', S: '南' };
// mission は state.players[].ms。k は種類、t は達成に必要な数、n は今の数
export function missionText(mission, board) {
  switch (mission.k) {
    case 'areas':
      return board.id === 'world' ? 'ちがう 国を 3つ 通る' : 'ちがう {県|けん}を 3つ 通る';
    case 'buy':
      return `「${CATEGORY_NAME[mission.cat]}」の お店を 1つ 買う`;
    case 'cheap':
      return `${formatMoney(CONFIG.trip.cheap)}までの お店を 2つ 買う`;
    case 'quiz':
      return 'クイズに 1回 せいかいする';
    case 'town':
      return 'はじめての まち 2つに とまる';
    case 'dir':
      return `${placeName(board.towns[mission.from])}より <b>${DIRECTION[mission.w]}</b>の まちに とまる`;
    case 'plus':
      return '青の マスに 2回 とまる';
    case 'sprint':
      return `1回で ${CONFIG.trip.sprint}マス いじょう すすむ`;
    default:
      throw new Error(`知らないミッション：${mission.k}`);
  }
}
export const missionIcon = (mission) => (mission.k === 'buy' ? CATEGORY_ICON[mission.cat] : MISSIONS[mission.k].icon);
export function missionLine(mission, board) {
  const progress = mission.t > 1 ? `（${mission.n}／${mission.t}）` : '';
  return `${missionIcon(mission)} ${missionText(mission, board)}${progress}`;
}

// ---------- 季節 ----------
const SEASON_NOTE = [
  'お金の マスは ふつう',
  '<b class="okT">青の マス</b>で たくさん もらえる！',
  'しゅうかくの お店が ふえる',
  '<b class="ngT">赤の マス</b>で 出ていく お金が 大きい',
];
export function seasonNote(month) {
  const season = SEASON_OF_MONTH[month - 1];
  return `${SEASON_NAME[season]}：${SEASON_NOTE[season]}`;
}
