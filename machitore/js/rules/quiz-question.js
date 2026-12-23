// クイズの1問を組み立てる、どの種類でも使う部品
import { shuffle } from './random.js';

// 名前に、読みがなの印を付ける（{大阪|おおさか}）。かなと英字だけの名前はそのまま返す
export const withKana = (name, kana) => (/^[ァ-ヶー・ぁ-んA-Za-z. ]+$/.test(name) ? name : `{${name}|${kana}}`);

// 印の付いた文から、漢字のほうだけを取りだす
export const withoutKana = (text) => String(text).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');

// 選択肢の数。むずかしさは 1（2年生くらい）、2（4年生くらい）、3（大人）
export const choiceCount = (level) => (level >= 3 ? 4 : 3);

// 1問を作る。不正解の候補が足りなければ null を返す。
// key は問題を区別する文字列で、出した問題と間違えた問題の記録（保存データ）に使う。
// 返す値の answer は、choices の中で正解が何番目か。why は答えの説明
export function createQuestion(state, level, { kind, key, text, right, wrongs, why, ...media }) {
  const picked = [];
  for (const wrong of shuffle(state, wrongs)) {
    if (wrong !== right && !picked.includes(wrong)) picked.push(wrong);
  }
  const wrongCount = choiceCount(level) - 1;
  if (picked.length < wrongCount) return null;
  const choices = shuffle(state, [right, ...picked.slice(0, wrongCount)]);
  return { key, kind, text, choices, answer: choices.indexOf(right), why, ...media };
}
