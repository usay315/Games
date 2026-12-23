// 合体ワザの一覧と名前
//
// 相手の必殺ショットをジャストで返すとミラクルカウンターになり、2人のキャラがちがえば合体ワザになる。
// 12人から2人を選ぶ66通りで、どちらが打っても同じワザ。同じキャラどうしなら、ふつうのミラクルカウンターのまま。
// ワザの名前には、キャラの一覧で先にいる人の前の言葉と、あとの人の後ろの言葉をつないで使う（サンダー＋トルネード）。
// 球の飛び方はミラクルカウンターと同じで、光の帯と音だけが2人分になる（js/game/shot.js の miracleCounter）。
// 見つけたワザは record.combos にキーの一覧で保存し、ずかんとトロフィーで数える。
import { CHARACTERS } from './characters.js';

// キャラごとの言葉。[前, 後ろ]
export const COMBO_WORDS = {
  yu: ['サンダー', 'ボルト'],
  gaku: ['ファイア', 'ボム'],
  haru: ['ソニック', 'ドライブ'],
  rin: ['フェザー', 'ドロップ'],
  kage: ['分身', 'シャドウ'],
  rex: ['メテオ', 'インパクト'],
  rui: ['マジック', 'まきゅう'],
  robo: ['レーザー', 'ビーム'],
  mio: ['ズバリ', 'アロー'],
  king: ['ジャイアント', 'スマッシュ'],
  dragon: ['ドラゴン', 'トルネード'],
  ghost: ['ゴースト', 'ファントム'],
};

const ORDER = Object.keys(CHARACTERS).filter((k) => COMBO_WORDS[k]);
export const COMBO_TOTAL = (ORDER.length * (ORDER.length - 1)) / 2;

// 2人のキャラのキーから合体ワザを引く。戻り値は { key: 'yu+dragon', a, b, name } で、a が名前の前、b が後ろの人。
// 同じキャラどうしか、言葉のないキャラなら null。
export function comboOf(x, y) {
  const i = ORDER.indexOf(x);
  const j = ORDER.indexOf(y);
  if (i < 0 || j < 0 || i === j) return null;
  const [a, b] = i < j ? [x, y] : [y, x];
  return { key: `${a}+${b}`, a, b, name: COMBO_WORDS[a][0] + COMBO_WORDS[b][1] };
}

// キャラ k とほかの全員との合体ワザ
export const combosWith = (k) => ORDER.filter((o) => o !== k).map((o) => ({ partner: o, ...comboOf(k, o) }));

// 見つけた合体ワザの数。今の一覧にないキーは数えない
export const comboCount = (list = []) =>
  new Set(
    list.filter((key) => {
      const [a, b] = String(key).split('+');
      return comboOf(a, b)?.key === key;
    }),
  ).size;
