// さいころと移動：さいころを振る、選んだマスまで歩く、飛んで移る
import { distancesFrom, reachableNodes } from './board.js';
import { roundToTen } from './context.js';
import { randomInt } from './random.js';
import { countDown } from './state.js';

export function createMovement(context) {
  const { state, board, emit, yearsPassed, changeMoney } = context;

  // さいころの個数。とっきゅうパスで2個以上になり、追い風などの1回だけの効果で、さらにふえる
  function takeDiceCount(effects, count) {
    const total = (effects.pass ? Math.max(count, 2) : count) + (effects.dice || 0);
    delete effects.dice;
    return total;
  }

  // さいころを振る。カプセルを使ったときは、個数 dice か、決まった目 value を渡す。
  // isLucky（ラッキーさいころ）なら、2個が同じ目のときにお金がもらえる
  function roll({ dice: count = 1, value, lucky: isLucky } = {}) {
    const playerIndex = state.turn;
    const effects = state.players[playerIndex].fx;
    const diceCount = takeDiceCount(effects, count);
    const dice = value ? [value] : Array.from({ length: diceCount }, () => randomInt(state, 1, 6));
    let steps = dice.reduce((sum, face) => sum + face, 0);
    const isSlow = !!effects.slow;
    if (isSlow) steps = Math.max(1, Math.ceil(steps / 2));
    countDown(effects, 'slow');
    // ノリノリとふしぎな石による増減。目を選んだときは足さない
    const bonus = value ? 0 : context.party.diceBonus(playerIndex);
    if (bonus) steps = Math.max(1, steps + bonus);
    const twin = isLucky && dice[0] === dice[1];
    emit('roll', { p: playerIndex, dice, n: steps, slow: isSlow, twin, plus: bonus });
    if (twin) changeMoney(playerIndex, roundToTen(dice[0] * 100 * (1 + 0.5 * yearsPassed())), 'lucky');
    state.pend = { n: steps };
    state.phase = 'move';
  }

  // 同じマスにいるほかのプレイヤーの1人に、カラッポンがうつるかを調べる
  function touchOthers(playerIndex, node) {
    return state.players.some(
      (other) => other.i !== playerIndex && other.at === node && context.pest.touch(playerIndex, other.i),
    );
  }

  // 道のり path の順に1マスずつ進む。通ったマスごとに、お金を拾う、にじいろ列車に追いつくなどを調べる
  function walk(playerIndex, path) {
    const player = state.players[playerIndex];
    const { trip, drops, rainbow } = context;
    emit('move', { p: playerIndex, from: player.at, path });
    let hasTouched = false; // カラッポンがうつるのは、1回の移動で1度だけ
    for (const node of path) {
      trip.addRailDistance(playerIndex, player.at, node);
      player.at = node;
      trip.passTown(playerIndex, node);
      drops.pickUp(playerIndex, node);
      rainbow.catchAt(playerIndex, node);
      if (!hasTouched && state.pest.on === playerIndex) hasTouched = touchOthers(playerIndex, node);
    }
  }

  // 選んだマスまで進んで止まる。ほかのプレイヤーがいれば、止まる処理の前にじゃんけんをする
  function move({ node }) {
    const playerIndex = state.turn;
    const { n: steps } = state.pend;
    const path = reachableNodes(board, state.players[playerIndex].at, steps).get(node);
    if (!path) throw new Error(`行けない マス ${node}`);
    const isExact = path.length === steps;
    state.pend = null;
    walk(playerIndex, path);
    context.trip.countForMission(playerIndex, 'steps', path.length);
    const opponent = context.party.findJankenOpponent(playerIndex);
    if (opponent >= 0) {
      state.phase = 'janken';
      state.pend = { q: opponent, exact: isExact };
      return;
    }
    context.landing.land(playerIndex, isExact);
  }

  // 線路を通らずに移る。how は手段で、画面の動きに使う
  function fly(playerIndex, node, how) {
    const player = state.players[playerIndex];
    const from = player.at;
    player.at = node;
    context.trip.addFlight(playerIndex, from, node);
    emit('fly', { p: playerIndex, from, to: node, how });
    context.trip.passTown(playerIndex, node);
  }

  // マスがある地方。線路の途中なら、いちばん近いまちの地方
  function regionOf(node) {
    const { kind, town } = board.nodes[node];
    if (kind === 'town') return board.towns[town].region;
    const distance = distancesFrom(board, node);
    const [nearest] = board.townIds.map((id) => board.towns[id]).sort((a, b) => distance[a.node] - distance[b.node]);
    return nearest.region;
  }

  return { roll, move, fly, regionOf };
}
