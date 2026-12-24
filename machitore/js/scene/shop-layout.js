// まちのまわりの、店と特別な建物の置き場所。線路とランドマークの方角を避け、たがいに離して並べる

// 方角の候補の数。まちのまわりを等分する
const DIRECTIONS = 36;
// まちの中心からの距離
const SHOP_DISTANCE = 2.35;
const BUILDING_DISTANCE = 2.5;
const DREAM_DISTANCE = 3.1;
// これより近いランドマークだけを避ける
const NEAR_LANDMARK = 4.6;

/**
 * 建物の置き場所。dir は正面の向き
 * @typedef {import('three').Vector3} Vector3
 * @typedef {{ p: Vector3, up: Vector3, dir: Vector3 }} BuildingFrame
 */

/**
 * shopFrames は店の番号ごとの置き場所で、ゆめのタワーも含む。
 * buildings は店のほかに建てるもの。kind は store（カプセル屋）、mine（じぶんのえき）、dream（ゆめのタワー）
 * @returns {{ shopFrames: BuildingFrame[], buildings: (BuildingFrame & { kind: string })[] }}
 */
export function layoutShops({ board, map, projection, isGlobe, unit }) {
  const shopFrames = [];
  const buildings = [];

  // node のまちから angle（北から東回りのラジアン）の方角へ distance だけ離れた場所
  function frameAround(node, angle, distance) {
    const { p, up, north, east } = map.nodeFrame[node];
    const place = p
      .clone()
      .addScaledVector(east, Math.sin(angle) * distance * unit)
      .addScaledVector(north, Math.cos(angle) * distance * unit);
    if (isGlobe) place.normalize().multiplyScalar(projection.RAD + map.TOP);
    return { p: place, up, dir: north.clone().negate() };
  }

  for (const node of board.nodes) {
    if (node.kind !== 'town') continue;
    const kinds = specialBuildings(board, node);
    const angles = chooseAngles(occupiedAngles(board, map, node), node.shops.length + kinds.length);
    node.shops.forEach((shop, i) => {
      shopFrames[shop] = frameAround(node.i, angles[i], SHOP_DISTANCE);
    });
    kinds.forEach((kind, i) => {
      const distance = kind === 'dream' ? DREAM_DISTANCE : BUILDING_DISTANCE;
      const frame = { kind, ...frameAround(node.i, angles[node.shops.length + i], distance) };
      buildings.push(frame);
      if (kind === 'dream') shopFrames[node.dream] = frame;
    });
  }
  return { shopFrames, buildings };
}

function specialBuildings(board, node) {
  const kinds = [];
  if (node.dream != null) kinds.push('dream');
  if (board.stores.has(node.i)) kinds.push('store');
  if (board.towns[node.town].mine) kinds.push('mine');
  return kinds;
}

// まちから出る線路（これから開通するものも含む）と、近くのランドマークの方角
function occupiedAngles(board, map, node) {
  const frame = map.nodeFrame[node.i];
  const planned = board.plans
    .filter((plan) => plan.a === node.i || plan.b === node.i)
    .map((plan) => (plan.a === node.i ? plan.path[1] : plan.path.at(-2)));
  const neighbors = new Set([...node.to.map((link) => link.n), ...planned]);
  const railAngles = [...neighbors].map((neighbor) => {
    const toward = map.nodeFrame[neighbor].p.clone().sub(frame.p);
    return Math.atan2(toward.dot(frame.east), toward.dot(frame.north));
  });
  const landmarkAngles = map.marks
    .filter((mark) => mark.node === node.i && Math.hypot(...mark.off) < NEAR_LANDMARK)
    .map((mark) => Math.atan2(...mark.off));
  return [...railAngles, ...landmarkAngles];
}

const angleBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// いちばん近い方角との差（ラジアン）。3 で頭打ちにする
const clearance = (angle, others) => Math.min(3, ...others.map((other) => angleBetween(angle, other)));

// ふさがっている方角 occupied を避けて、count 個の方角を順に選ぶ
function chooseAngles(occupied, count) {
  const candidates = Array.from({ length: DIRECTIONS }, (_, i) => {
    const angle = (i / DIRECTIONS) * Math.PI * 2;
    return { angle, clearance: clearance(angle, occupied) };
  });
  const chosen = [];
  while (chosen.length < count) {
    let best = null;
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      // 南（カメラの側）は、まちの名札と重なりやすいので少し下げる
      const southPenalty = Math.abs(candidate.angle - Math.PI) < 0.5 ? 0.25 : 0;
      const score =
        Math.min(candidate.clearance * 1.5, 0.75) +
        Math.min(clearance(candidate.angle, chosen), 1.05) * 1.4 -
        southPenalty;
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    chosen.push(best.angle);
  }
  return chosen;
}
