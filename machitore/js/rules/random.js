// 種（seed）で決まる乱数。同じ種なら、いつも同じ並びになる。
// 状態は holder.seed の整数1つだけなので、対戦の状態といっしょに保存できる。
// 引く順番と回数を変えると、同じ種でも別の対戦になる。

// 0以上1未満の乱数を返し、種を進める（mulberry32）
export function nextRandom(holder) {
  holder.seed = (holder.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(holder.seed ^ (holder.seed >>> 15), 1 | holder.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// min 以上 max 以下の整数
export const randomInt = (holder, min, max) => min + Math.floor(nextRandom(holder) * (max - min + 1));

export const pickOne = (holder, list) => list[Math.floor(nextRandom(holder) * list.length)];

// 元の配列は変えず、並べかえた写しを返す
export function shuffle(holder, list) {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(holder) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// weightOf(要素) が返す重みに比例して1つ選ぶ
export function pickWeighted(holder, list, weightOf) {
  const weights = list.map(weightOf);
  let rest = nextRandom(holder) * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < list.length; i++) {
    rest -= weights[i];
    if (rest < 0) return list[i];
  }
  return list.at(-1);
}
