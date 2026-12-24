// マスに止まったときの処理。まちなら買い物の場面にし、ほかのマスなら効果を出して手番を終える
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { nextRandom } from './random.js';

// まねきねこの効果がある間の、青のマスのお金の倍率
const LUCKY_CAT_RATE = 3;

export function createLanding(context) {
  const { state, board, emit, amountForYear, changeMoney } = context;

  function stopAtTown(playerIndex, isExact) {
    const player = state.players[playerIndex];
    const node = player.at;
    const town = board.towns[board.nodes[node].town];
    const isFirstVisit = !player.visited[town.id];
    player.visited[town.id] = (player.visited[town.id] || 0) + 1;
    emit('town', { p: playerIndex, town: town.id, first: isFirstVisit });
    context.party.deliverRock(playerIndex, town.id);
    context.trip.countForMission(playerIndex, 'town', { isFirstVisit, node });
    if (node === state.goal) context.goal.arrive(playerIndex, isExact);
    context.townEvents.visit(playerIndex, town, isFirstVisit);
    state.phase = 'shop';
    state.pend = { grown: [], bought: 0 };
    const stock = context.capsules.stockAt(node);
    if (stock) state.pend.stock = stock;
  }

  // 青のマス（お金をもらう）と赤のマス（お金が出ていく）の金額。季節で変わる。variation は 0.7〜1.3 の乱数
  function seasonalAmount(config, variation) {
    return amountForYear(config) * config.month[state.month - 1] * variation;
  }

  function stopAtPlus(playerIndex, variation) {
    const hasCat = !!state.players[playerIndex].fx.cat;
    const catRate = hasCat ? LUCKY_CAT_RATE : 1;
    const dreamRate = context.shops.isDreamTowerBuilt() ? CONFIG.dream.plus : 1;
    const amount = roundToTen(seasonalAmount(CONFIG.plus, variation) * catRate * dreamRate);
    changeMoney(playerIndex, Math.max(10, amount), 'plus', { cat: hasCat });
  }

  function stopAtMinus(playerIndex, variation) {
    if (state.players[playerIndex].fx.nori) {
      emit('noriguard', { p: playerIndex });
      return;
    }
    changeMoney(playerIndex, -Math.max(10, roundToTen(seasonalAmount(CONFIG.minus, variation))), 'minus');
  }

  // まち以外のマスに止まる
  function stopAtTile(playerIndex) {
    const node = board.nodes[state.players[playerIndex].at];
    emit('land', { p: playerIndex, kind: node.kind, node: node.i });
    if (node.kind === 'plus') context.trip.countForMission(playerIndex, 'plus');
    // 使うのは青と赤のマスだけだが、どのマスでも必ず引く。引く回数を変えると、同じ種でも対戦の続きが変わる
    const variation = 0.7 + nextRandom(state) * 0.6;
    switch (node.kind) {
      case 'plus':
        stopAtPlus(playerIndex, variation);
        break;
      case 'minus':
        stopAtMinus(playerIndex, variation);
        break;
      case 'capsule':
        context.capsules.draw(playerIndex, 'tile');
        if (state.news?.id === 'capfes') context.capsules.draw(playerIndex, 'news');
        break;
      case 'quiz':
        context.quizTurn.ask(playerIndex, 'tile');
        return;
      case 'onsen':
        context.spots.enterOnsen(playerIndex);
        break;
      case 'airport':
        if (context.spots.destinations(playerIndex).length) {
          state.phase = 'airport';
          state.pend = null;
          return;
        }
        break;
      case 'happen':
        if (context.happenTile.trigger(playerIndex)) {
          land(playerIndex, false);
          return;
        }
        break;
    }
    context.turn.finish(playerIndex);
  }

  // いまいるマスに止まる。isExact は、ちょうどの歩数で着いたか（目的地の賞金が増える）
  function land(playerIndex, isExact) {
    const isTown = board.nodes[state.players[playerIndex].at].kind === 'town';
    if (isTown) stopAtTown(playerIndex, isExact);
    else stopAtTile(playerIndex);
    context.trip.checkHalfway(playerIndex);
  }

  function flyAndLand(playerIndex, node, how) {
    context.movement.fly(playerIndex, node, how);
    land(playerIndex, false);
  }

  return { land, flyAndLand };
}
