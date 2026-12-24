// 対戦の途中で開通する線路。まっすぐ行けば近いのに、今の線路では遠回りになるまちどうしを結ぶ（ゲームの中だけの線路）。
// マスは盤を作るときに、番号の最後へ足しておく。開通するまでは、どのマスともつながっていない。
// こうすると、開通してもほかのマスの番号が変わらず、保存データの続きができる
import { distKm, pointBetween } from './geo.js';
import { layOutSteps, connectPath, mapLength } from './steps.js';
import { distancesFrom } from './paths.js';

const PLAN_LIMIT = 10;
const MIN_SAVED_STEPS = 4; // 開通で近くなる歩数の下限

// 地続きの陸の番号。書いていない地方（本州）は 0。離島は島ごとに別の陸とみなす
const LAND_OF_REGION = { hokkaido: 1, shikoku: 2, kyushu: 3 };
const ISLAND_AREAS = new Set(['okinawa']);
const ISLAND_TOWNS = new Set([
  'tanegashima',
  'amami',
  'naha',
  'ishigaki',
  'sado',
  'izuoshima',
  'okinoshima',
  'shodoshima',
  'tsushima',
  'goto',
  'yakushima',
  'miyakojima',
]);

// 開通の候補を選び、マスと線路を盤に足す（board.plans）。近くなる度合いが大きい順に、1つのまちに1本まで
export function addPlannedLines(board, towns, townNode, spacing) {
  const candidates = findShortcuts(board, towns, townNode, spacing);
  candidates.sort((x, y) => y.value - x.value || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  const usedTowns = new Set();
  for (const candidate of candidates) {
    if (board.plans.length >= PLAN_LIMIT) break;
    const { a, b } = candidate;
    if (usedTowns.has(a.id) || usedTowns.has(b.id)) continue;
    usedTowns.add(a.id);
    usedTowns.add(b.id);
    addPlannedLine(board, townNode, candidate);
  }
}

function findShortcuts(board, towns, townNode, spacing) {
  const [minKm, maxKm] = board.sphere ? [1500, 9000] : [70, 420];
  const builtInTowns = towns.filter((town) => !town.mine);
  const candidates = [];
  for (let i = 0; i < builtInTowns.length; i++) {
    for (let j = i + 1; j < builtInTowns.length; j++) {
      const a = builtInTowns[i];
      const b = builtInTowns[j];
      const km = distKm(a, b);
      if (km < minKm || km > maxKm) continue;
      const length = mapLength(board.nodes[townNode[a.id]], board.nodes[townNode[b.id]], board.sphere);
      const layout = layOutSteps({ km, length, spacing, far: board.far, minSteps: 2 });
      const currentSteps = distancesFrom(board, townNode[a.id])[townNode[b.id]];
      const savedSteps = currentSteps - layout.steps;
      if (savedSteps < MIN_SAVED_STEPS) continue;
      candidates.push({ a, b, km, layout, value: currentSteps / layout.steps + savedSteps * 0.12 });
    }
  }
  return candidates;
}

function addPlannedLine(board, townNode, { a, b, km, layout }) {
  const from = board.nodes[townNode[a.id]];
  const to = board.nodes[townNode[b.id]];
  const isSameLand = !board.sphere && landOf(board, a) === landOf(board, b);
  const type = isSameLand ? 'rail' : 'air';
  const plan = board.plans.length;
  const path = [from.i];
  for (let k = 1; k < layout.steps; k++) {
    const { lon, lat } = pointBetween(from, to, layout.positionOf(k), board.sphere);
    const node = { i: board.nodes.length, kind: k % 2 ? 'plus' : 'capsule', lon, lat, to: [], type, plan };
    board.nodes.push(node);
    path.push(node.i);
  }
  path.push(to.i);
  const edge = { i: board.edges.length, a: from.i, b: to.i, type, path, km: Math.round(km), plan };
  board.edges.push(edge);
  board.plans.push(edge);
}

function landOf(board, town) {
  if (ISLAND_TOWNS.has(town.id) || ISLAND_AREAS.has(town.area)) return town.id;
  return LAND_OF_REGION[board.areas[town.area].region] || 0;
}

// plan 番目の線路を開通させる。もう開通しているか、線路がなければ null を返す
export function openPlannedLine(board, plan) {
  const edge = board.plans[plan];
  if (!edge || edge.open) return null;
  edge.open = true;
  board.dist.clear();
  connectPath(board.nodes, edge);
  return edge;
}
