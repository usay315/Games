// お店の「なぜここ？」：この店が、なぜこのまちにあるのか（天気・水・海・土地・人のちえ・れきし）。文は data/why-*.js
// 買ったとき・「なぜ？」をおしたときに話を見せ、聞いた話からだけクイズが出る
export const STORY_KINDS = {
  weather: ['🌤️', '天気'],
  water: ['💧', '水'],
  sea: ['🌊', '海'],
  land: ['⛰️', '山と 土'],
  people: ['💡', '人の ちえ'],
  history: ['📜', 'れきし'],
};
const maps = new WeakMap();
const mapOf = (mapData) => {
  let m = maps.get(mapData);
  if (!m) {
    m = new Map(
      (mapData.whys || []).map(([town, name, kind, text, right, ...wrong]) => [
        `${town}|${name}`,
        { town, name, kind, text, right, wrong },
      ]),
    );
    maps.set(mapData, m);
  }
  return m;
};
export const storyOf = (mapData, town, name) => mapOf(mapData).get(`${town}|${name}`) || null;
// お店の番号→話（key＝「まち:何ばんめ」。ずかんと同じ）
export function storyOfShop(board, i) {
  const b = board.shops[i];
  const w = b && storyOf(board.mapData, b.town, b.name);
  return w ? { ...w, i, key: `${b.town}:${board.nodes[b.node].shops.indexOf(i)}` } : null;
}
export function storyByKey(board, key) {
  const [t, k] = key.split(':');
  const T = board.towns[t];
  return T ? storyOfShop(board, board.nodes[T.node].shops[+k]) : null;
}
export const storyBody = (w) =>
  `<div class="whyT"><b>${STORY_KINDS[w.kind][0]} なぜ ここ？<small>${STORY_KINDS[w.kind][1]}</small></b><span>${w.text}</span></div>`;
