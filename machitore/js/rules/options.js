// いまできる行動（options）を、場面（state.phase）ごとにまとめる。画面のボタンと CPU が使う
import { CONFIG } from '../config.js';
import { distancesFrom, reachableNodes } from './paths.js';

// 協力する遊びで、ほかのプレイヤーにお金を渡せる持ち金の下限
const LOWEST_MONEY_TO_GIVE = 100;

export function createOptions(context) {
  const { state, board, isCoop } = context;

  const currentPlayer = () => state.players[state.turn];

  // prep：備えられるときの費用と予報。give：お金を渡せるか
  function rollOptions() {
    const player = currentPlayer();
    const cost = context.weather.prepareCost(player.i);
    return {
      roll: true,
      items: [...new Set(player.items)].filter(context.itemTargets.canUse),
      prep: cost == null ? null : { cost, can: player.money >= cost, ...state.fc },
      give: isCoop && state.players.length > 1 && player.money >= LOWEST_MONEY_TO_GIVE,
    };
  }

  // to：行けるマス → 道のり（通るマスの並び）
  function moveOptions() {
    const { n: steps } = state.pend;
    return { n: steps, to: reachableNodes(board, currentPlayer().at, steps) };
  }

  // left と now は、行き先といまのマスから目的地までの歩数。目的地がなぞなぞで分からないうちは null
  function airportOptions() {
    const { i: playerIndex, at, money } = currentPlayer();
    const distance = context.goal.isKnown() ? distancesFrom(board, state.goal) : null;
    return {
      ports: context.spots.destinations(playerIndex).map((destination) => ({
        ...destination,
        can: money >= destination.price,
        left: distance ? distance[destination.node] : null,
      })),
      now: distance ? distance[at] : null,
    };
  }

  // カプセル屋。店が開いていなければ null
  function storeOptions() {
    const { stock, bought } = state.pend;
    if (!stock) return null;
    const { priceOf, sellPriceOf } = context.capsules;
    const { i: playerIndex, items, money } = currentPlayer();
    const isBagFull = items.length >= context.party.bagOf(playerIndex);
    const canBuy = (id) => !isBagFull && bought < CONFIG.store.max && money >= priceOf(id);
    return {
      list: stock.map((id) => ({ id, price: priceOf(id), can: canBuy(id) })),
      left: CONFIG.store.max - bought,
      full: isBagFull,
      bag: context.party.nextBag(playerIndex),
      sell: items.map((id, index) => ({ id, index, price: sellPriceOf(id) })),
    };
  }

  // 店の1行。price は、売っていれば買う値段、売れていれば育てる費用。can は、いまできること
  function shopOption(shopIndex) {
    const { isForSale, priceOf, growthCost, canGrow, income, sellPrice } = context.shops;
    const { i: playerIndex, money } = currentPlayer();
    const { o: owner, l: level } = state.shops[shopIndex];
    const price = isForSale(shopIndex) ? priceOf(playerIndex, shopIndex) : growthCost(shopIndex);
    let can = null;
    if (isForSale(shopIndex) && money >= price) can = 'buy';
    if (canGrow(playerIndex, shopIndex)) can = 'grow';
    return {
      i: shopIndex,
      owner,
      level,
      price,
      income: income(shopIndex),
      sell: sellPrice(playerIndex, shopIndex),
      can,
    };
  }

  function shopOptions() {
    const { shops, dream } = board.nodes[currentPlayer().at];
    const shopIndexes = dream == null ? shops : [...shops, dream];
    return { store: storeOptions(), shops: shopIndexes.map(shopOption) };
  }

  const OPTIONS = {
    roll: rollOptions,
    move: moveOptions,
    shop: shopOptions,
    airport: airportOptions,
    quiz: () => ({ q: state.pend.q, why: state.pend.why }),
    cup: () => ({ q: state.pend.q, who: state.pend.who, why: 'cup' }),
    // q は相手のプレイヤー、n はこれまでに出した回数
    janken: () => ({ q: state.pend.q, n: state.pend.n || 0 }),
    discard: () => ({ items: [...currentPlayer().items] }),
  };

  // 選ぶことがない場面（start と over）では、空のオブジェクトを返す
  return () => OPTIONS[state.phase]?.() ?? {};
}
