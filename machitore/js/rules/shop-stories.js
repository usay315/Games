// 店の話（画面では「なぜ ここ？」）。その店が、なぜそのまちにあるのかを説明する短い文。
// 文は data/why-*.js にある。店を買ったときなどに見せ、聞いた話からだけクイズを出す。

// 理由の種類：[絵文字, 画面での名前]
export const STORY_KINDS = {
  weather: ['🌤️', '天気'],
  water: ['💧', '水'],
  sea: ['🌊', '海'],
  land: ['⛰️', '山と 土'],
  people: ['💡', '人の ちえ'],
  history: ['📜', 'れきし'],
};

// 地図のデータごとの、「まちの id|店の名前」から話を引く表。最初に使うときに作る
const storyTables = new WeakMap();
function storyTableOf(mapData) {
  if (!storyTables.has(mapData)) {
    const entries = (mapData.whys || []).map(([town, name, kind, text, right, ...wrong]) => [
      `${town}|${name}`,
      { town, name, kind, text, right, wrong },
    ]);
    storyTables.set(mapData, new Map(entries));
  }
  return storyTables.get(mapData);
}

export const storyOf = (mapData, town, name) => storyTableOf(mapData).get(`${town}|${name}`) || null;

// 盤の店の番号から話を引く。key は「まちの id:そのまちで何番目の店か」で、ずかんの記録と同じ形
export function storyOfShop(board, shopIndex) {
  const shop = board.shops[shopIndex];
  const story = shop && storyOf(board.mapData, shop.town, shop.name);
  if (!story) return null;
  const order = board.nodes[shop.node].shops.indexOf(shopIndex);
  return { ...story, i: shopIndex, key: `${shop.town}:${order}` };
}

export function storyByKey(board, key) {
  const [townId, order] = key.split(':');
  const town = board.towns[townId];
  return town ? storyOfShop(board, board.nodes[town.node].shops[Number(order)]) : null;
}

export function storyBody(story) {
  const [icon, kindName] = STORY_KINDS[story.kind];
  return `<div class="whyT"><b>${icon} なぜ ここ？<small>${kindName}</small></b><span>${story.text}</span></div>`;
}
