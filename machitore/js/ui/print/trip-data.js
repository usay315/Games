// 端末に保存した旅の記録（save/profile.js の tripRecord）から、紙に出すものを取りだす関数
import { CHARACTERS } from '../../characters.js';
import { withKana } from '../../rules/quiz.js';
import { storyOf } from '../../rules/shop-stories.js';
import { faceImage } from '../dom.js';

/**
 * 1回の旅の記録
 * @typedef {object} Trip
 * @property {string} d 遊んだ日。2026/12/23 の形
 * @property {'japan'|'world'} map
 * @property {number} years 遊んだ年数
 * @property {string[]|null} part 地方だけで遊んだときの、地方の id
 * @property {boolean} coop みんなで力を合わせる遊びかたか
 * @property {number[]} rank 1位から順の、プレイヤーの番号
 * @property {object[]} custom じぶんの えき
 * @property {TripPlayer[]} p
 */
/**
 * @typedef {object} TripPlayer
 * @property {string} c キャラの id
 * @property {string} n 名前
 * @property {boolean} h 人か（false なら CPU）
 * @property {number} w 総資産
 * @property {Array} t 通ったまちの id の並び
 * @property {string[]} won 一番のりしたもくてきちの、まちの id
 * @property {string[]} a 通った県や国の id
 * @property {number} v 行ったまちの数
 * @property {number} km 旅したきょり
 * @property {number} q クイズに正解した数
 * @property {Array<[string, string]>} s 値段の高い店の [絵, 名前]。12こまで
 * @property {number} sn 持っている店の数
 * @property {string[]} y 「なぜ ここ？」の話を聞いた店。「まちの id:何番目の店」
 */

// 紙に載せるプレイヤー。人が1人もいない旅では、CPU も載せる
export function travelersOf(trip) {
  const humans = trip.p.filter((player) => player.h);
  return humans.length ? humans : trip.p;
}

// 記録のあとでなくなったキャラは、顔を出さない
export const knownFace = (char) => (CHARACTERS[char] ? faceImage(char) : '');

// 聞いた話に、店の絵とまちの名前を付けて返す。記録のあとで店や話がなくなっていれば null
export function heardStory(mapData, shopKey) {
  const [townId, shopIndex] = shopKey.split(':');
  const town = mapData.towns.find(({ id }) => id === townId);
  const shop = town?.shops[Number(shopIndex)];
  const story = shop && storyOf(mapData, townId, shop[1]);
  if (!story) return null;
  return { ...story, icon: shop[0], townName: withKana(town.name, town.kana) };
}
