// 長い旅の途中の楽しみ：よりみちミッション、県・国のスタンプ、半分こえた賞、進んだ距離の記録
import { CONFIG } from '../config.js';
import { distKm, distancesFrom } from './board.js';
import { roundToTen } from './context.js';
import { pickOne } from './random.js';

export { kmText, trailLines } from './trail.js';

const TRIP = CONFIG.trip;

// ミッションの種類。t は目標の数
export const MISSIONS = {
  areas: { icon: '🗾', t: 3 }, // 県・国を通る
  buy: { icon: '🏪', t: 1 }, // 決まった種類の店を買う
  cheap: { icon: '🪙', t: 2 }, // 安い店を買う
  quiz: { icon: '❓', t: 1 }, // クイズに正解する
  town: { icon: '🚉', t: 2 }, // 初めてのまちに止まる
  dir: { icon: '🧭', t: 1 }, // 決まった方角のまちに止まる
  plus: { icon: '🔵', t: 2 }, // 青のマスに止まる
  sprint: { icon: '💨', t: 1 }, // 1回にたくさん進む
};
// ミッションに使えるまちの、いまのマスからの歩数
const NEARBY_STEPS = 14;
// 1回にたくさん進むミッションは、このどれかを持っているときだけ出す
const SPEED_ITEMS = ['dice2', 'dice3', 'dice4', 'dice5', 'tic1', 'tic2', 'tic3', 'lucky', 'pass'];
// 方角のミッションで「東のまち」などと言える差（度）
const FAR_ENOUGH = { japan: { lon: 1.3, lat: 1 }, world: { lon: 18, lat: 12 } };

// 経度の差（-180〜180）。世界の地図では、日付変更線を越える近いほうの向きで計算する
function longitudeGap(from, to, isWorld) {
  const gap = to - from;
  if (isWorld && gap > 180) return gap - 360;
  if (isWorld && gap < -180) return gap + 360;
  return gap;
}

export function createTrip(context) {
  const { state, board, emit, roundedForYear, changeMoney, isFeatureOpen } = context;
  const isWorld = board.id === 'world';
  const far = isWorld ? FAR_ENOUGH.world : FAR_ENOUGH.japan;

  // from から見て、to がその方角にあるか。どちらも lon と lat を持つもの
  const isInDirection = {
    E: (from, to) => longitudeGap(from.lon, to.lon, isWorld) >= far.lon,
    W: (from, to) => longitudeGap(from.lon, to.lon, isWorld) <= -far.lon,
    N: (from, to) => to.lat - from.lat >= far.lat,
    S: (from, to) => from.lat - to.lat >= far.lat,
  };

  // ---------- よりみちミッション ----------
  // 1人に1つ。達成するか期限が切れると、次の手番のはじめに新しいものをもらう

  // いまいるまち。線路の途中なら、いちばん近いまち
  function nearestTown(node, distance) {
    if (node.kind === 'town') return node.town;
    return board.townIds.reduce((best, town) =>
      distance[board.towns[town].node] < distance[board.towns[best].node] ? town : best,
    );
  }

  // いまの場所と持ち物で、無理なくできるミッション
  function missionCandidates(player) {
    const distance = distancesFrom(board, player.at);
    const nearbyTowns = board.townIds
      .map((town) => board.nodes[board.towns[town].node])
      .filter((node) => distance[node.i] > 0 && distance[node.i] <= NEARBY_STEPS);
    const hasShopForSale = (matches) =>
      nearbyTowns.some((node) =>
        node.shops.some((shopIndex) => context.shops.isForSale(shopIndex) && matches(board.shops[shopIndex])),
      );
    const baseTown = nearestTown(board.nodes[player.at], distance);
    const candidates = [];

    const areaCount = new Set(board.townIds.map((town) => board.towns[town].area)).size;
    if (areaCount > 6) candidates.push({ k: 'areas', got: [] });
    for (const category of ['farm', 'fish', 'food', 'make', 'sight', 'tech']) {
      const affordable = Math.max(300, player.money);
      if (hasShopForSale((shop) => shop.cat === category && shop.price <= affordable)) {
        candidates.push({ k: 'buy', cat: category });
      }
    }
    if (hasShopForSale((shop) => shop.price <= TRIP.cheap)) candidates.push({ k: 'cheap' });
    candidates.push({ k: 'quiz' }, { k: 'plus' });
    if (nearbyTowns.filter((node) => !player.visited[node.town]).length > 3) candidates.push({ k: 'town' });
    const base = board.towns[baseTown];
    for (const direction of ['E', 'W', 'N', 'S']) {
      if (nearbyTowns.some((node) => isInDirection[direction](base, node))) {
        candidates.push({ k: 'dir', w: direction, from: baseTown, lon: base.lon, lat: base.lat });
      }
    }
    if (player.items.some((id) => SPEED_ITEMS.includes(id))) candidates.push({ k: 'sprint' });
    return candidates;
  }

  function assignMission(playerIndex) {
    const player = state.players[playerIndex];
    const candidates = missionCandidates(player);
    // 先に種類を選ぶ。候補の多い種類（店の種類や方角）に偏らない
    const kinds = [...new Set(candidates.map((mission) => mission.k))].filter((kind) => kind !== player.msLast);
    const kind = pickOne(state, kinds.length ? kinds : ['quiz']);
    const mission = pickOne(
      state,
      candidates.filter((candidate) => candidate.k === kind),
    );
    player.ms = { ...mission, n: 0, t: MISSIONS[kind].t, since: state.round };
    player.msLast = kind;
    emit('mission', { p: playerIndex, m: { ...player.ms } });
  }

  // 手番のはじめ：ミッションがなければ新しくもらう。初めて遊ぶ対戦の数か月は、出さない
  function renewMission(playerIndex) {
    const player = state.players[playerIndex];
    const isLearning = state.opts.feat === 0 && state.year === 1 && state.round < CONFIG.calm;
    if (!state.round || !isFeatureOpen('mission') || isLearning) return;
    if (player.ms && state.round - player.ms.since >= TRIP.expire) player.ms = null;
    if (!player.ms) assignMission(playerIndex);
  }

  // 起きたこと what が、ミッションの1つ分になるか。detail の中身は countForMission を見る
  function matchesMission(mission, what, detail) {
    switch (mission.k) {
      case 'areas':
        return what === 'area' && !mission.got.includes(detail);
      case 'buy':
        return what === 'buy' && board.shops[detail].cat === mission.cat;
      case 'cheap':
        return what === 'buy' && board.shops[detail].price <= TRIP.cheap;
      case 'town':
        return what === 'town' && detail.isFirstVisit;
      case 'dir':
        return what === 'town' && isInDirection[mission.w](mission, board.nodes[detail.node]);
      case 'sprint':
        return what === 'steps' && detail >= TRIP.sprint;
      default:
        return what === mission.k; // quiz と plus
    }
  }

  // 起きたことをミッションに数え、目標の数になったら賞金を渡す。what と detail は次のとおり。
  // area：通った県・国の id、buy：買った店、town：止まったまち（{ isFirstVisit, node }）、steps：進んだ歩数、
  // quiz：クイズに正解（detail なし）、plus：青のマスに止まった（detail なし）
  function countForMission(playerIndex, what, detail) {
    const player = state.players[playerIndex];
    const mission = player.ms;
    if (!mission || !matchesMission(mission, what, detail)) return;
    if (mission.k === 'areas') mission.got.push(detail);
    mission.n++;
    if (mission.n < mission.t) return;
    const isLast = context.standings.isLast(playerIndex);
    player.ms = null;
    player.n.ms++;
    emit('msdone', { p: playerIndex, m: { ...mission }, last: isLast });
    const prize = roundedForYear(TRIP.missionReward, TRIP.missionRewardPerYear) * (isLast ? TRIP.lastPlaceRate : 1);
    changeMoney(playerIndex, roundToTen(prize), 'mission');
    if (player.n.ms % TRIP.capsuleEvery === 0) context.capsules.draw(playerIndex, 'mission');
  }

  // ---------- 県・国のスタンプ ----------

  // まちのマスを通った（止まったときも含む）。初めての県・国なら1つたまり、決まった数ごとに賞金がもらえる
  function passTown(playerIndex, nodeIndex) {
    const node = board.nodes[nodeIndex];
    if (node.kind !== 'town') return;
    const { area } = board.towns[node.town];
    const player = state.players[playerIndex];
    player.trail.push(player.air ? `~${node.town}` : node.town);
    delete player.air;
    countForMission(playerIndex, 'area', area);
    if (player.areas[area]) return;
    player.areas[area] = 1;
    const count = Object.keys(player.areas).length;
    emit('newarea', { p: playerIndex, area, node: nodeIndex, n: count });
    if (count % TRIP.areaEvery !== 0) return;
    emit('areas', { p: playerIndex, n: count });
    changeMoney(playerIndex, roundedForYear(TRIP.area, TRIP.areaYear), 'areas');
    if (count % (TRIP.areaEvery * 2) === 0) context.capsules.draw(playerIndex, 'areas');
  }

  // ---------- 半分こえた賞 ----------

  // 目的地が決まったときに、それぞれの目的地までの歩数を覚える
  function resetHalfway() {
    const distance = distancesFrom(board, state.goal);
    for (const player of state.players) {
      player.hf = distance[player.at];
      player.half = 0;
    }
  }

  // 覚えた歩数の半分より近くまで来たら、賞金の一部を渡す。初めから近かったプレイヤーにはない
  function checkHalfway(playerIndex) {
    const player = state.players[playerIndex];
    const startSteps = player.hf || 0;
    const left = distancesFrom(board, state.goal)[player.at];
    if (player.half || startSteps < TRIP.halfMin || left <= 0 || left * 2 > startSteps) return;
    player.half = 1;
    emit('half', { p: playerIndex, left, from: startSteps });
    changeMoney(playerIndex, roundToTen(context.goal.prize() * TRIP.half), 'half');
  }

  // ---------- 進んだ距離（km） ----------

  // となりのマスへ歩いた分。路線の長さをマスの数で割る
  function addRailDistance(playerIndex, from, to) {
    const link = board.nodes[from].to.find((candidate) => candidate.n === to);
    const edge = link && board.edges[link.e];
    if (edge) state.players[playerIndex].km += edge.km / (edge.path.length - 1);
  }

  // 飛んだ分。2つのマスの直線の距離
  function addFlight(playerIndex, from, to) {
    const player = state.players[playerIndex];
    player.km += distKm(board.nodes[from], board.nodes[to]);
    player.air = 1;
  }

  return {
    renewMission,
    countForMission,
    passTown,
    resetHalfway,
    checkHalfway,
    addRailDistance,
    addFlight,
  };
}
