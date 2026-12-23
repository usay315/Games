// さいころの もと（同じ たねなら 同じ ならび）。ゲームの ようすと いっしょに 保存できるよう、数 1つだけで 動く
export function next(st) {
  // mulberry32
  st.seed = (st.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(st.seed ^ (st.seed >>> 15), 1 | st.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const int = (st, a, b) => a + Math.floor(next(st) * (b - a + 1));
export const pick = (st, list) => list[Math.floor(next(st) * list.length)];
export function shuffle(st, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(st) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function weighted(st, list, w) {
  // w(要素) → 重み
  const ws = list.map(w);
  let r = next(st) * ws.reduce((s, v) => s + v, 0);
  for (let i = 0; i < list.length; i++) {
    r -= ws[i];
    if (r < 0) return list[i];
  }
  return list.at(-1);
}
