// どのまちとどのまちを線路でつなぐかを決める。
// 線路は [まちの id, まちの id, 種類（rail、ship、air。省くと rail）, 通り道（省ける）] の配列で、地図のデータの links と同じ形
import { distKm } from './geo.js';

// 盤に入れるまちどうしの線路の一覧。
// version 1 は、まちを足す前の盤。前の保存データの続きのために残している
export function selectLinks(mapData, areas, towns, { regions, version }) {
  const allLinks = (version < 2 && mapData.links1) || mapData.links;
  const townIds = new Set(towns.map((town) => town.id));
  let links = allLinks.filter(([a, b]) => townIds.has(a) && townIds.has(b));
  if (regions) links = connectGroups(links, allLinks, areas, towns);
  return connectMyTowns(links, towns, mapData.id);
}

// 地方だけの盤では、線路が途切れることがある。全部のまちがつながるまで、いちばん近いまちどうしをつなぐ
function connectGroups(links, allLinks, areas, towns) {
  const connected = [...links];
  for (;;) {
    const groupOf = groupTowns(towns, connected);
    if (new Set(groupOf.values()).size <= 1) return connected;
    const { a, b, km } = nearestPair(towns, groupOf);
    const isPair = ([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id);
    const needsShip = areas[a.area].region !== areas[b.area].region || km > 250;
    connected.push(allLinks.find(isPair) || [a.id, b.id, needsShip ? 'ship' : 'rail']);
  }
}

// 線路でつながっているまちどうしに、同じ番号を付ける
function groupTowns(towns, links) {
  const groupOf = new Map();
  let groupCount = 0;
  for (const town of towns) {
    if (groupOf.has(town.id)) continue;
    const rest = [town.id];
    while (rest.length) {
      const id = rest.pop();
      if (groupOf.has(id)) continue;
      groupOf.set(id, groupCount);
      for (const [a, b] of links) {
        if (a === id) rest.push(b);
        if (b === id) rest.push(a);
      }
    }
    groupCount++;
  }
  return groupOf;
}

// まだつながっていないまちどうしで、いちばん近い組
function nearestPair(towns, groupOf) {
  let nearest = null;
  for (const a of towns) {
    for (const b of towns) {
      if (groupOf.get(a.id) === groupOf.get(b.id)) continue;
      const km = distKm(a, b);
      if (!nearest || km < nearest.km) nearest = { a, b, km };
    }
  }
  return nearest;
}

// じぶんのえきを、いちばん近いまちにつなぐ。2番目に近いまちも十分に近ければ、そこにもつなぐ
function connectMyTowns(links, towns, mapId) {
  const isWorld = mapId === 'world';
  const shipKm = isWorld ? 2500 : 220; // これより遠ければ船
  const nearKm = isWorld ? 900 : 90; // 2番目のまちは、これより近ければ必ずつなぐ
  const connected = [...links];
  const builtInTowns = towns.filter((town) => !town.mine);
  for (const myTown of towns.filter((town) => town.mine)) {
    const [first, second] = builtInTowns
      .map((town) => ({ town, km: distKm(myTown, town) }))
      .sort((a, b) => a.km - b.km);
    connected.push([myTown.id, first.town.id, first.km > shipKm ? 'ship' : 'rail']);
    if (second && second.km < Math.max(first.km * 2.2, nearKm)) {
      connected.push([myTown.id, second.town.id, second.km > shipKm ? 'ship' : 'rail']);
    }
  }
  return connected;
}
