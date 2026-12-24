// 地図のデータ（data/japan.js、world.js）から、すごろくの盤を作る。
//
// 盤（board）の中身
//   nodes    マス。{ i 番号, kind 種類, lon, lat, to: [{ n 隣のマスの番号, e 線路の番号 }] }
//            駅は kind が 'town'。town（まちの id）、name、shops（店の番号の配列）を持つ
//            線路の上のマスは type（rail、ship、air）を持つ
//            あれば付く物：dream（ゆめのタワーの店の番号）、spot（温泉、空港のもとのまちの id）、plan（開通する線路の番号）
//   edges    線路。{ i, a, b 両端のマスの番号, type, path 通るマスの番号の配列, km }
//   shops    店。並び順は、対戦の状態の state.shops と同じ
//   towns    まちの id から引く表。地図のデータに node（マスの番号）と region を足した物
//   townIds  まちの id の配列
//   stores   カプセル屋がある駅の番号（Set）
//   plans    遊びの途中で開通する線路。あとから open が付く
//   dream    ゆめのタワーの店の番号。なければ -1
//   dist     distancesFrom の結果の置き場（Map）
//
// マスと店の番号は保存データに入る。作る順番を変えると、前のセーブの続きができなくなる
import { CONFIG } from '../config.js';
import { distKm, pointBetween } from './geo.js';
import { selectLinks } from './links.js';
import { addPlannedLines } from './planned-lines.js';
import { placeSpots } from './spots.js';
import { layOutSteps, connectPath, mapLength } from './steps.js';

export { distKm, pointBetween } from './geo.js';
export { distancesFrom, reachableNodes } from './paths.js';
export { openPlannedLine } from './planned-lines.js';

const SHOP = CONFIG.shop;

// regions  盤に入れる地方の id の配列。null なら全部
// custom   じぶんのえき（save/my-towns.js）
// dream    ゆめのタワーの値段（万円）。0 なら置かない
// far      目的地までの道の設定（near、normal、far）
// map      盤の版。1 は、まちを足す前の盤で、前のセーブの続きに使う。新しい対戦は 2
export function buildBoard(mapData, { regions = null, custom = [], dream = 0, far = 'normal', map = 2 } = {}) {
  const sphere = mapData.id === 'world';
  const areas = Object.fromEntries(mapData.areas.map((area) => [area.id, area]));
  const towns = selectTowns(mapData, areas, { regions, custom, version: map });
  const links = selectLinks(mapData, areas, towns, { regions, version: map });
  const spacing = spacingOf(mapData.id, far, regions);
  const { nodes, shops, townNode } = createStations(towns);
  spreadStations(nodes, sphere ? 1.9 : 0.29);
  const edges = createEdges(links, { nodes, townNode, towns, spacing, far, sphere });
  if (map > 1) placeSpots(mapData, nodes, edges, townNode);
  const board = {
    id: mapData.id,
    mapData,
    map,
    sphere,
    regions,
    far,
    stores: selectStores(towns, nodes, townNode),
    plans: [],
    dream: -1,
    nodes,
    edges,
    shops,
    towns: Object.fromEntries(
      towns.map((town) => [town.id, { ...town, node: townNode[town.id], region: areas[town.area].region }]),
    ),
    townIds: towns.map((town) => town.id),
    areas,
    dist: new Map(),
  };
  addPlannedLines(board, towns, townNode, spacing);
  if (dream && mapData.dream) addDreamTower(board, towns, townNode, dream);
  return board;
}

function selectTowns(mapData, areas, { regions, custom, version }) {
  const builtInTowns = mapData.towns.filter((town) => (town.add || 1) <= version);
  const myTowns = (custom || []).filter((town) => town.map === mapData.id && areas[town.area]);
  return [...builtInTowns, ...myTowns].filter((town) => !regions || regions.includes(areas[town.area].region));
}

function spacingOf(mapId, far, regions) {
  const spacings = CONFIG.spacing[mapId] || CONFIG.spacing.japan;
  if (far === 'near') return spacings.near;
  return far === 'far' || regions ? spacings.long : spacings.wide;
}

// ---------- 駅と店 ----------

// 同じ大きさの店でも、まちの中で何番目かによって値段をずらす
const PRICE_RATIOS = [1, 1.2, 0.8, 1.5, 0.9, 1.3];

function createStations(towns) {
  const nodes = [];
  const shops = [];
  const townNode = {}; // まちの id から、マスの番号を引く表
  for (const town of towns) {
    const node = {
      i: nodes.length,
      kind: 'town',
      town: town.id,
      lon: town.lon,
      lat: town.lat,
      to: [],
      name: town.name,
    };
    townNode[town.id] = node.i;
    nodes.push(node);
    node.shops = town.shops.map((shopData, order) => {
      const shop = createShop(shopData, order, { i: shops.length, node: node.i, town: town.id });
      shops.push(shop);
      return shop.i;
    });
  }
  return { nodes, shops, townNode };
}

function createShop([icon, name, cat, tier, season], order, place) {
  const rawPrice = SHOP.price[tier] * (PRICE_RATIOS[order] || 1);
  const price = roundTo(rawPrice, priceUnit(rawPrice));
  // 旬のある店は、旬の月に別の収入があるので、もうけを1割減らす
  const rawIncome = price * SHOP.rate[tier] * (season ? 0.9 : 1);
  const unit = incomeUnit(rawIncome);
  const income = Math.max(unit, roundTo(rawIncome, unit));
  return { ...place, icon, name, cat, tier, season: season || null, price, income };
}

const roundTo = (value, unit) => Math.round(value / unit) * unit;

// 値段ともうけを、きりのよい数にするときの単位（万円）
function priceUnit(price) {
  if (price >= 10000) return 1000;
  return price >= 1000 ? 100 : 10;
}
function incomeUnit(income) {
  if (income >= 1000) return 100;
  return income >= 100 ? 10 : 5;
}

// 京都と大津のように近すぎる駅を、地図の上で少しずつ離す。gap は離したい角度（度）。
// 本当の場所は変えないので、クイズと道のりには影響しない
function spreadStations(nodes, gap) {
  const stations = nodes.slice();
  for (let round = 0; round < 24; round++) {
    for (const a of stations) {
      for (const b of stations) {
        if (b.i > a.i && Math.abs(a.lat - b.lat) <= gap) pushApart(a, b, gap);
      }
    }
  }
}

function pushApart(a, b, gap) {
  const lonScale = Math.cos((a.lat * Math.PI) / 180);
  const dx = (b.lon - a.lon) * lonScale;
  const dy = b.lat - a.lat;
  const distance = Math.hypot(dx, dy) || 0.001;
  if (distance >= gap) return;
  const push = ((gap - distance) / distance) * 0.26;
  a.lon -= (dx * push) / lonScale;
  b.lon += (dx * push) / lonScale;
  a.lat -= dy * push;
  b.lat += dy * push;
}

// ---------- 線路 ----------

function createEdges(links, { nodes, townNode, towns, spacing, far, sphere }) {
  const edges = [];
  const townById = Object.fromEntries(towns.map((town) => [town.id, town]));
  let tileCount = 0;
  for (const [fromId, toId, type = 'rail', via = null] of links) {
    const from = nodes[townNode[fromId]];
    const to = nodes[townNode[toId]];
    const route = createRoute(from, to, via, sphere);
    // 駅は地図の上でずらしてあるので、まっすぐな線路の km は本当の場所から測る
    const km = via ? route.km : distKm(townById[fromId], townById[toId]);
    const { steps, positionOf } = layOutSteps({ km, length: route.length, spacing, far });
    const path = [from.i];
    for (let k = 1; k < steps; k++) {
      const { lon, lat } = route.pointAt(positionOf(k));
      const kind = CONFIG.tiles[tileCount % CONFIG.tiles.length];
      tileCount++;
      const node = { i: nodes.length, kind, lon, lat, to: [], type };
      nodes.push(node);
      path.push(node.i);
    }
    path.push(to.i);
    const edge = { i: edges.length, a: from.i, b: to.i, type, path, km: Math.round(km) };
    edges.push(edge);
    connectPath(nodes, edge);
  }
  return edges;
}

// 線路の通り道。via は途中に通る点 [[経度, 緯度], …] で、船が陸をよけるときなどに使う
function createRoute(from, to, via, sphere) {
  const stops = [from, ...(via || []).map(([lon, lat]) => ({ lon, lat })), to];
  const legKms = stops.slice(1).map((stop, i) => distKm(stops[i], stop));
  const km = legKms.reduce((sum, legKm) => sum + legKm, 0);
  const length = stops.slice(1).reduce((sum, stop, i) => sum + mapLength(stops[i], stop, sphere), 0);
  // 道のりの ratio（0〜1）だけ進んだ位置
  const pointAt = (ratio) => {
    let restKm = ratio * km;
    let leg = 0;
    while (leg < legKms.length - 1 && restKm > legKms[leg]) {
      restKm -= legKms[leg];
      leg++;
    }
    return pointBetween(stops[leg], stops[leg + 1], Math.min(1, restKm / (legKms[leg] || 1)), sphere);
  };
  return { km, length, pointAt };
}

// ---------- 特別な店 ----------

const linkCount = (nodes, townNode, town) => nodes[townNode[town.id]].to.length;

// カプセル屋を置く駅。線路が4本以上集まるまちと、線路が多い順に全体の5分の1（狭い盤でも2つ以上）
function selectStores(towns, nodes, townNode) {
  const least = Math.max(2, Math.ceil(towns.length / 5));
  const stations = towns
    .map((town) => ({ node: townNode[town.id], links: linkCount(nodes, townNode, town) }))
    .sort((a, b) => b.links - a.links);
  return new Set(stations.filter(({ links }, i) => links >= 4 || i < least).map(({ node }) => node));
}

// ゆめのタワー。盤に1つだけの特別な店で、番号は最後。まちの店の数には入れない。
// 決まったまちが盤にないときは、線路がいちばん多いまちに置く
function addDreamTower(board, towns, townNode, price) {
  const { mapData, nodes, shops } = board;
  const hub = towns
    .filter((town) => !town.mine)
    .sort((a, b) => linkCount(nodes, townNode, b) - linkCount(nodes, townNode, a))[0];
  const townId = board.towns[mapData.dream.town] ? mapData.dream.town : hub.id;
  board.dream = shops.length;
  nodes[townNode[townId]].dream = shops.length;
  shops.push({
    i: shops.length,
    node: townNode[townId],
    town: townId,
    icon: mapData.dream.icon,
    name: mapData.dream.name,
    cat: 'dream',
    tier: 7,
    season: null,
    price,
    income: roundTo(price * SHOP.dreamRate, 100),
  });
}
