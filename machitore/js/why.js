// お店の「なぜ ここ？」：この 店が、なぜ この まちに あるのか（天気・水・海・土地・人の ちえ・れきし）。文は data/why-*.js
// 買った とき・「なぜ？」を おした ときに 話を 見せ、聞いた 話からだけ クイズが 出る
export const WHY = {
  weather: ['🌤️', '天気'],
  water: ['💧', '水'],
  sea: ['🌊', '海'],
  land: ['⛰️', '山と 土'],
  people: ['💡', '人の ちえ'],
  history: ['📜', 'れきし'],
};
const maps = new WeakMap();
const mapOf = (D) => {
  let m = maps.get(D);
  if (!m) {
    m = new Map(
      (D.whys || []).map(([town, name, kind, text, right, ...wrong]) => [
        `${town}|${name}`,
        { town, name, kind, text, right, wrong },
      ]),
    );
    maps.set(D, m);
  }
  return m;
};
export const whyOf = (D, town, name) => mapOf(D).get(`${town}|${name}`) || null;
// お店の 番号 → 話（key＝「まち:何ばんめ」。ずかんと 同じ）
export function whyShop(B, i) {
  const b = B.shops[i];
  const w = b && whyOf(B.D, b.town, b.name);
  return w ? { ...w, i, key: `${b.town}:${B.nodes[b.node].shops.indexOf(i)}` } : null;
}
export function whyKey(B, key) {
  const [t, k] = key.split(':');
  const T = B.towns[t];
  return T ? whyShop(B, B.nodes[T.node].shops[+k]) : null;
}
export const whyBody = (w) =>
  `<div class="whyT"><b>${WHY[w.kind][0]} なぜ ここ？<small>${WHY[w.kind][1]}</small></b><span>${w.text}</span></div>`;
