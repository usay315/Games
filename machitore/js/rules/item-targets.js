// カプセルが使えるかどうかと、使うときに選べる店やまち
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';
import { distancesFrom } from './paths.js';
import { randomInt } from './random.js';

// ちょきんばこを使うのに必要な持ち金
const PIGGY_BANK_MINIMUM = 100;
// ひこうきチケットで選べるまちの数
const AIR_TOWN_COUNT = 3;

export function createItemTargets(context) {
  const { state, board } = context;

  // でんわで買える店：同じ地方のほかのまちで売っていて、持ち金で買えるもの
  function phoneShops(playerIndex) {
    const { at, money } = state.players[playerIndex];
    const { isForSale, isDreamTower, priceOf } = context.shops;
    const region = context.movement.regionOf(at);
    return board.shops
      .filter(({ i, node, town }) => {
        if (isDreamTower(i) || !isForSale(i) || node === at) return false;
        return board.towns[town].region === region && priceOf(playerIndex, i) <= money;
      })
      .map((shop) => shop.i);
  }

  // ひこうきチケットの行き先：目的地の近く、自分の店があるまち、カプセル屋があるまちから1つずつ。
  // 画面で見せるときと選んだあとの確認で同じ結果になるように、対戦の乱数は使わず、
  // 月とプレイヤーとマスで決まる種で選ぶ
  function airTowns(playerIndex) {
    const { at } = state.players[playerIndex];
    const distance = distancesFrom(board, state.goal >= 0 ? state.goal : at);
    const random = { seed: (state.round * 9973 + playerIndex * 131 + at * 7) | 0 };
    const towns = board.townIds
      .map((town) => board.towns[town].node)
      .filter((node) => node !== at && node !== state.goal);
    const canGrowShop = (node) =>
      board.nodes[node].shops.some((shopIndex) => {
        const { o: owner, l: level } = state.shops[shopIndex];
        return owner === playerIndex && level < CONFIG.shop.maxLevel;
      });
    const chosen = [];
    const addOne = (nodes) => {
      const candidates = nodes.filter((node) => !chosen.includes(node));
      if (candidates.length) chosen.push(candidates[randomInt(random, 0, candidates.length - 1)]);
    };
    addOne(towns.filter((node) => distance[node] >= 2 && distance[node] <= 8));
    addOne(towns.filter(canGrowShop));
    addOne(towns.filter((node) => board.stores.has(node)));
    while (chosen.length < Math.min(AIR_TOWN_COUNT, towns.length)) addOne(towns);
    return chosen;
  }

  // ---------- 使える条件 ----------

  const othersOf = (player) => state.players.filter((other) => other.i !== player.i);
  const ownShopsOf = (player) =>
    context.shops.shopsOf(player.i).filter((shopIndex) => !context.shops.isDreamTower(shopIndex));
  const hasPest = (player) => state.pest.on === player.i;
  const someoneHasItems = (player) => othersOf(player).some((other) => other.items.length);

  // カプセルごとの、使える条件。同じ効果がまだ残っているときや、使っても何も起きないときは使えない
  const CONDITIONS = {
    snack: hasPest,
    bye: hasPest,
    soap: (player) => hasPest(player) && state.pest.age > 0,
    home: (player) =>
      ownShopsOf(player).some((shopIndex) => {
        const { node } = board.shops[shopIndex];
        return node !== player.at && node !== state.goal;
      }),
    flag: (player) => ownShopsOf(player).length > 0,
    build: (player) => ownShopsOf(player).some((shopIndex) => state.shops[shopIndex].l < CONFIG.shop.maxLevel),
    phone: (player) => phoneShops(player.i).length > 0,
    bank: (player) => player.money >= PIGGY_BANK_MINIMUM,
    seed: (player) => !player.fx.seed,
    deal: (player) => !player.fx.deal,
    study: (player) => !player.fx.study,
    again: (player) => !player.fx.again,
    sale: (player) => !player.fx.sale,
    cat: (player) => !player.fx.cat,
    pass: (player) => !player.fx.pass,
    mirror: someoneHasItems,
    peek: someoneHasItems,
    bell: (player) => othersOf(player).some((other) => other.at !== player.at),
  };

  // 手番のプレイヤーが、いま使えるか。使えるのは、さいころを振る前だけ
  function canUse(id) {
    const player = state.players[state.turn];
    if (state.phase !== 'roll' || !player.items.includes(id) || ITEMS[id].auto) return false;
    if (CONDITIONS[id]) return CONDITIONS[id](player);
    return !ITEMS[id].target || state.players.length > 1;
  }

  return { phoneShops, airTowns, canUse };
}
