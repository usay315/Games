// さいころのもと（同じたねなら同じならび）。ゲームのようすといっしょに保存できるよう、数 1つだけで動く
export function nextRandom(st) {
  // mulberry32
  st.seed = (st.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(st.seed ^ (st.seed >>> 15), 1 | st.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randomInt = (st, a, b) => a + Math.floor(nextRandom(st) * (b - a + 1));
export const pickOne = (st, list) => list[Math.floor(nextRandom(st) * list.length)];
export function shuffle(st, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(st) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function pickWeighted(st, list, w) {
  // w(要素) →重み
  const ws = list.map(w);
  let r = nextRandom(st) * ws.reduce((s, v) => s + v, 0);
  for (let i = 0; i < list.length; i++) {
    r -= ws[i];
    if (r < 0) return list[i];
  }
  return list.at(-1);
}
