// 目的地：次の目的地を選ぶ、着いたときの賞金、近くまで来ていたプレイヤーの賞金
import { CONFIG } from '../config.js';
import { distancesFrom } from './board.js';
import { roundToTen } from './context.js';
import { pickOne } from './random.js';

const GOAL = CONFIG.goal;
// 目的地の候補が少ないときに、距離の条件をゆるめる幅と、ゆるめる下限
const RELAX_STEP = 0.2;
const RELAX_LIMIT = 0.2;
// 盤でいちばん遠いまちまでの歩数のうち、目的地の距離に使える割合
const USABLE_SPAN = 0.95;

export function createGoal(context) {
  const { state, board, mapData, emit, amountForYear, changeMoney } = context;
  const range = GOAL.range[state.opts.far] || GOAL.range.normal;

  const trios = mapData.trios || [];
  // 名所、なかま、三大めぐりがあるまち。目的地に選ばれやすくする
  const notableTowns = new Set([
    ...(mapData.landmarks || []).map((landmark) => landmark.town),
    ...(mapData.friends || []).map((friend) => friend.town),
    ...trios.flatMap((trio) => trio.towns),
  ]);

  // 場所が画面に出ているか。なぞなぞの目的地は、ヒントが全部出たあとに分かる
  const isKnown = () => state.goal >= 0 && (!state.opts.riddle || state.hints > CONFIG.riddleHints);
  // 目的地に着いたときの賞金。遠いほど多い
  const prize = () => roundToTen(amountForYear(range) + range.perStep * state.goalFrom);

  // 三大めぐりの途中のプレイヤーがまだ止まっていないまちと、選ばれやすさ。残りが1つなら、もっと選ばれやすい
  function trioWeights() {
    const weights = {};
    for (const trio of trios) {
      if (!trio.towns.every((town) => board.towns[town])) continue;
      for (const player of state.players) {
        const rest = trio.towns.filter((town) => !player.visited[town]);
        if (!rest.length || rest.length === trio.towns.length) continue;
        for (const town of rest) weights[town] = Math.max(weights[town] || 0, CONFIG.trio.wish[rest.length - 1]);
      }
    }
    return weights;
  }

  // towns のうち、from から遠すぎず、どのプレイヤーからも近すぎないマス。
  // 候補が少なければ、距離の下限を少しずつゆるめる。それでもなければ空の配列
  function nodesInRange(towns, from) {
    const distance = distancesFrom(board, from);
    const playerDistances = state.players.map((player) => distancesFrom(board, player.at));
    const nearestPlayer = (node) => Math.min(...playerDistances.map((steps) => steps[node]));
    // 狭い盤では、盤の広さに合わせて距離をちぢめる。最初の目的地は、ルールを覚えられるように近くする
    const span = Math.max(...towns.map((node) => distance[node]));
    const scale = Math.min(1, (span * USABLE_SPAN) / range.to) * (state.round ? 1 : GOAL.first);
    const enough = Math.min(4, towns.length / 3);
    let found = [];
    for (let relax = 1; relax > RELAX_LIMIT && found.length < enough; relax -= RELAX_STEP) {
      found = towns.filter(
        (node) =>
          distance[node] >= range.from * scale * relax &&
          distance[node] <= range.to * scale &&
          nearestPlayer(node) >= range.any * scale * relax,
      );
    }
    return found;
  }

  // 選ばれやすいまちを、その倍率の数だけ重ねて並べる
  function repeatByWeight(nodes) {
    const weights = trioWeights();
    return nodes.flatMap((node) => {
      const { town } = board.nodes[node];
      const weight = weights[town] || (notableTowns.has(town) ? CONFIG.named : 1);
      return Array(weight).fill(node);
    });
  }

  // 次の目的地を決める。from は、いま目的地に着いたプレイヤーのマス
  function choose(from) {
    const towns = board.townIds
      .map((town) => board.towns[town].node)
      .filter((node) => node !== state.goal && node !== from);
    const inRange = nodesInRange(towns, from);
    const candidates = inRange.length ? inRange : towns;
    state.goal = pickOne(state, state.opts.map > 1 ? repeatByWeight(candidates) : candidates);
    state.goalFrom = distancesFrom(board, from)[state.goal];
    state.hints = 1;
    context.trip.resetHalfway();
    emit('goal', { node: state.goal, dist: state.goalFrom, riddle: state.opts.riddle, known: isKnown() });
  }

  // 着いたプレイヤーの賞金と、上乗せの種類（bonus）。isExact はちょうどの歩数で着いたか、
  // hiddenHints はなぞなぞでまだ出ていないヒントの数
  function winnerPrize(playerIndex, isExact, hiddenHints) {
    const bonus = [];
    let amount = prize();
    if (isExact) {
      bonus.push('exact');
      amount *= 1 + GOAL.exact;
    }
    if (hiddenHints) {
      bonus.push('riddle');
      amount *= 1 + GOAL.riddle * hiddenHints;
    }
    const friendCount = context.friends.countWithPower(playerIndex, 'goal');
    if (friendCount) {
      bonus.push('friend');
      amount *= 1 + CONFIG.friend.goal * friendCount;
    }
    return { amount: roundToTen(amount), bonus };
  }

  // おしい！賞。先に着かれたプレイヤーも、近くまで来ていれば賞金の一部をもらう
  function payRunnersUp(winnerIndex) {
    const distance = distancesFrom(board, state.goal);
    const rows = state.players
      .filter((player) => player.i !== winnerIndex)
      .map((player) => {
        const left = distance[player.at];
        return { p: player.i, left, progress: 1 - left / Math.max(1, state.goalFrom) };
      })
      .filter((row) => row.progress >= GOAL.shareFrom)
      .map(({ p, left, progress }) => ({ p, left, d: roundToTen(prize() * GOAL.share * progress) }));
    if (!rows.length) return;
    emit('close', { rows });
    for (const row of rows) changeMoney(row.p, row.d, 'close');
  }

  // 目的地に着いた。賞金を払い、カラッポンを動かして、次の目的地を決める
  function arrive(playerIndex, isExact) {
    const player = state.players[playerIndex];
    const hiddenHints = state.opts.riddle ? Math.max(0, CONFIG.riddleHints + 1 - state.hints) : 0;
    const { amount, bonus } = winnerPrize(playerIndex, isExact, hiddenHints);
    player.arrived++;
    player.won.push(board.nodes[state.goal].town);
    emit('arrive', { p: playerIndex, node: state.goal, exact: isExact, left: hiddenHints, bonus });
    changeMoney(playerIndex, amount, 'goal');
    payRunnersUp(playerIndex);
    context.pest.moveToFarthest(playerIndex);
    choose(player.at);
  }

  return { isKnown, prize, choose, arrive };
}
