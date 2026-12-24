// 店の名前と絵文字から、観光の型を選ぶ
import { withoutKana } from '../../kana.js';

// 名前に含まれる言葉。上から順に調べ、絵文字より先に見る
const TYPE_BY_NAME = [
  [/博物館|美術館|図書館/, 'museum'],
  [/水族館|ダイビング|サーフィン|プール|クラゲ|ホテル/, 'beach'],
  [/船|ボート|カヌー|ゴンドラ|橋|水の 上の/, 'boat'],
  [/寺|大仏|庭園|ぼんさい|茶店|しばざくら/, 'temple'],
  [/城/, 'castle'],
  [/スキー|かまくら|犬ぞり|オーロラ|サンタ|観察/, 'snow'],
  [/どうくつ|登山/, 'mountain'],
  [/すもう|球場|競技場/, 'stadium'],
  [/遊園地/, 'park'],
  [/ピラミッド|神殿/, 'ruins'],
  [/温泉|サウナ/, 'onsen'],
];
const ICONS_BY_TYPE = {
  tower: '🗼🗽🏙⛪',
  castle: '🏯🏰',
  temple: '🌸🌲⛩',
  ruins: '🏛🗿🌞👑🕌🐪',
  museum: '🔬🖼🦴🦕🦖🏺📚',
  stadium: '⚾⚽🏒🏉🎾🏟🏃🐂',
  festival: '🎭🎥🎬🎤🎎🎻🎹🩰🥁🎷🎺🎸🎶💃🐉',
  park: '🎡🎢🎈🎠🌷',
  animal: '🐧🐒🐫🐼🦒🐅🦁🦋🦥🦜🐎🦎🐢🐨🦘🐦',
  beach: '🐋🐬🦭🐠🤿🏄🏝🏖🏨🌺',
  boat: '🛶⛵🛳🌉',
  onsen: '♨👹🧖',
  mountain: '⛰🏔🗻🌋🚡🚞🌃💦🪨🦇',
  snow: '🎿⛷⛄🌌🐕🎅',
};
const EMOJI_VARIATION_SELECTOR = /\uFE0F/g; // 絵文字の後ろに付く、見えない文字

// どちらにも当てはまらなければ other
export function sightType(icon, name) {
  const shopName = withoutKana(name || '');
  const byName = TYPE_BY_NAME.find(([words]) => words.test(shopName));
  if (byName) return byName[1];
  const symbol = String(icon || '').replace(EMOJI_VARIATION_SELECTOR, '');
  return Object.keys(ICONS_BY_TYPE).find((type) => [...ICONS_BY_TYPE[type]].includes(symbol)) ?? 'other';
}
