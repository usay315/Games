// 合体ワザ（② ミラクルカウンターの 2だんめ・docs/next-ideas.md）
// ・あいての ひっさつを ジャストで かえす（ミラクルカウンター）と、あいての ひっさつと 自分の ひっさつが 合体する
// ・2人の くみあわせ：12人から 2人で 66とおり。同じ キャラ どうしは なし（ふつうの ミラクルカウンター）
//   どっちが 打っても 同じ ワザ（キャラの じゅん（characters.js）で 前・うしろ を きめる）
// ・名前：前の キャラの「前の ことば」＋ うしろの キャラの「うしろの ことば」（ユウ＋ドラゴン → サンダートルネード）
// ・飛び方は ミラクルカウンターの 球の まま。見た目（2色の 帯と 光の つぶ）と 音（2人の ひっさつの 音）が まざる（js/main.js の miracleCounter）
// ・はっけんした ワザは record.combos（ペアの かぎ の 列。この 端末に 保存）。ずかんの「がったいワザ」と トロフィーで 数える
import { CHARACTERS } from './characters.js';

// キャラごとの ことば：[前, うしろ]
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

// 2人（キャラの かぎ）→ { key（'yu+dragon'）, a, b（前・うしろ）, name } か null（同じ キャラ・ことばの ない キャラ）
export function comboOf(x, y) {
  const i = ORDER.indexOf(x);
  const j = ORDER.indexOf(y);
  if (i < 0 || j < 0 || i === j) return null;
  const [a, b] = i < j ? [x, y] : [y, x];
  return { key: `${a}+${b}`, a, b, name: COMBO_WORDS[a][0] + COMBO_WORDS[b][1] };
}

// k の キャラと くむ 11人（キャラの じゅん）の ワザ
export const combosWith = (k) => ORDER.filter((o) => o !== k).map((o) => ({ partner: o, ...comboOf(k, o) }));

// はっけんした かず（record.combos から。いまの 表に ない かぎは 数えない）
export const comboCount = (list = []) =>
  new Set(
    list.filter((key) => {
      const [a, b] = String(key).split('+');
      return comboOf(a, b)?.key === key;
    }),
  ).size;
