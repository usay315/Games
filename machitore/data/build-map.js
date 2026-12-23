// はじめからあるまち（base）と、あとから足したまち（added）を、1つの地図のデータにまとめる

// 線路は向きを区別しない
const linkKey = ([from, to]) => [from, to].sort().join();

/**
 * 足したまちには add: 2 を付け、はじめからの線路を links1 に残す。
 * 足す前に作られたセーブは、この2つを使って元の盤で再開する（js/rules/board.js）。
 */
export function buildMap({ base, added, spots, whys }) {
  const removedLinks = new Set(added.cut.map(linkKey));
  return {
    ...base,
    areas: [...base.areas, ...added.areas],
    towns: [...base.towns, ...added.towns.map((town) => ({ ...town, add: 2 }))],
    spots,
    whys,
    links1: base.links,
    links: [...base.links.filter((link) => !removedLinks.has(linkKey(link))), ...added.links],
  };
}
