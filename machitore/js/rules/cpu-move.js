// CPU の行き先：行けるマスのそれぞれに点を付けて、点の高いマスを選ぶ
import { CONFIG } from '../config.js';
import { distancesFrom } from './paths.js';

// マスの種類ごとの点。まちは別に計算する
const TILE_SCORE = { plus: 1.3, minus: -1.8, capsule: 1.2, quiz: 1.2, happen: 0.4, onsen: 0.8 };
// 同じくらいの点のマスを、いつも同じ順で選ばないためのばらつき
const RANDOM_RANGE = 0.6;

// 目的地と、ふしぎな石を届けるまちへの近さ
function distanceScore({ game, player, hasPest, knowsGoal, goalDistance }, node, rockDistance) {
  let score = 0;
  // カラッポンがくっついている間は、ほかのプレイヤーに移すほうを優先する
  if (knowsGoal) score -= goalDistance[node.i] * (hasPest ? 0.7 : 1);
  if (node.i === game.state.goal) score += 14;
  if (rockDistance) {
    score -= rockDistance[node.i] * 0.45;
    if (node.town === player.rock) score += 6;
  }
  return score;
}

// 途中のマスで得られるもの：落ちているお金、にじいろ列車、カラッポンを移せる相手
function pathScore({ game, player, hasPest }, path) {
  const { players, drops, rb: rainbow, pest } = game.state;
  const canPassPestAt = (nodeIndex) =>
    players.some((other) => {
      const isGuarded = pest.guard > 0 && pest.from === other.i;
      return other.i !== player.i && other.at === nodeIndex && !isGuarded;
    });
  let score = 0;
  if (path.some((nodeIndex) => drops[nodeIndex])) score += 3;
  if (rainbow && path.includes(rainbow.at)) score += 6;
  if (hasPest && path.some(canPassPestAt)) score += 9;
  return score;
}

// まちに止まる価値：買える店、自分の店、ゆめのタワー、三大めぐり、博覧会
function townScore({ game, player, skill, favorite }, node) {
  const { state, board, trioTowns } = game;
  const isForSale = (shopIndex) => state.shops[shopIndex].o < 0;
  const affordable = node.shops.filter(
    (shopIndex) => isForSale(shopIndex) && board.shops[shopIndex].price <= player.money * 0.8,
  );
  let score = Math.min(2.2, affordable.length * 0.7) * skill.buy;
  if (node.shops.some((shopIndex) => state.shops[shopIndex].o === player.i)) score += 0.6;
  if (favorite && affordable.some((shopIndex) => board.shops[shopIndex].cat === favorite)) score += 0.6;
  if (node.dream != null && isForSale(node.dream) && player.money >= board.shops[node.dream].price) {
    score += 8 * skill.buy;
  }
  if (!player.visited[node.town] && trioTowns.has(node.town)) score += 1.4;
  if (state.news?.town === node.town && !state.news.got.includes(player.i)) score += 3;
  return score;
}

// よりみちミッションが進むマスか。距離や方角のミッションは考えに入れない
function helpsMission({ game, player }, node) {
  const { state, board } = game;
  const mission = player.ms;
  if (!mission) return false;
  switch (mission.k) {
    case 'plus':
    case 'quiz':
      return node.kind === mission.k;
    case 'town':
      return node.kind === 'town' && !player.visited[node.town];
    case 'buy':
    case 'cheap':
      return (
        node.kind === 'town' &&
        node.shops.some((shopIndex) => {
          const { price, cat } = board.shops[shopIndex];
          if (state.shops[shopIndex].o >= 0 || price > player.money) return false;
          return mission.k === 'cheap' ? price <= CONFIG.trip.cheap : cat === mission.cat;
        })
      );
    default:
      return false;
  }
}

export function chooseDestination(view) {
  const { game, options, player, skill, rand } = view;
  const { board } = game;
  const rockTown = player.rock && board.towns[player.rock];
  const rockDistance = rockTown ? distancesFrom(board, rockTown.node) : null;
  const rows = [];
  for (const [nodeIndex, path] of options.to) {
    const node = board.nodes[nodeIndex];
    const score =
      rand() * RANDOM_RANGE +
      distanceScore(view, node, rockDistance) +
      pathScore(view, path) +
      (node.kind === 'town' ? townScore(view, node) : TILE_SCORE[node.kind] || 0) +
      (helpsMission(view, node) ? 0.9 : 0);
    rows.push({ node: nodeIndex, score });
  }
  rows.sort((a, b) => b.score - a.score);
  if (rand() < skill.plan || rows.length < 2) return { type: 'move', node: rows[0].node };
  // 2〜4番目の中から選ぶ
  const index = 1 + Math.floor(rand() * Math.min(3, rows.length - 1));
  return { type: 'move', node: rows[index].node };
}
