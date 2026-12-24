// カプセルを使ったときの効果。使える条件は item-targets.js、名前や値段は items.js にある
import { CONFIG } from '../config.js';
import { distancesFrom } from './board.js';
import { roundToTen } from './context.js';
import { ITEMS } from './items.js';
import { nextRandom, pickOne, randomInt } from './random.js';

// もらえるお金の、年ごとのふえ方（1年目の金額に対する割合）
const MONEY_GROWTH = 0.6;
const GIFT_MONEY = 500; // おとしだま。0.8〜1.6 倍の幅がある
const CAKE_MONEY = 150; // なかよしケーキで、ほかのプレイヤーがもらう分。使ったプレイヤーはこの4倍
// 大売り出しののぼり：いちばんもうかる店の、1年のもうけに対する割合と、下限
const FLAG = { rate: 0.5, lowest: 200 };
// 効果が続く長さ。cat と pass は手番の終わりに1へるので、使った手番のほかに3回続く
const DURATION = { cat: 4, pass: 4, snack: 3, snail: 2, deal: 3, seed: 6 };
// きまぐれ気球で飛べるまちの、目的地からの歩数
const JUMP_STEPS = 7;
// 3回きっぷをコピーしたときは、残り1回のきっぷになる
const COPIED_TICKET = 'tic1';

export function createItemEffects(context) {
  const { state, board, emit, yearsPassed, changeMoney } = context;

  const grown = (amount) => amount * (1 + MONEY_GROWTH * yearsPassed());
  const flyAndLand = (player, node, how) => context.landing.flyAndLand(player.i, node, how);

  // いまいるマスと目的地をのぞいた、まちのマス
  const otherTowns = (player) =>
    board.townIds.map((town) => board.towns[town].node).filter((node) => node !== player.at && node !== state.goal);

  // ---------- 移動 ----------

  // ただいまきっぷで帰るまちを選ぶための点数。いま育てられる店の値段の合計が大きいまちほど高い
  function homeScore(player, node) {
    const canGrow = (shopIndex) =>
      state.shops[shopIndex].l < CONFIG.shop.maxLevel && board.shops[shopIndex].price <= player.money;
    return board.nodes[node].shops
      .filter((shopIndex) => context.shops.ownerOf(shopIndex) === player.i)
      .reduce((score, shopIndex) => score + (canGrow(shopIndex) ? board.shops[shopIndex].price : 1), 0);
  }

  function flyHome(player) {
    const hasOwnShop = (node) =>
      board.nodes[node].shops.some((shopIndex) => context.shops.ownerOf(shopIndex) === player.i);
    const [home] = otherTowns(player)
      .filter(hasOwnShop)
      .sort((a, b) => homeScore(player, b) - homeScore(player, a));
    flyAndLand(player, home, 'heli');
  }

  // お買いものバス：買える店が2つ以上あるまちへ飛ぶ。なければ、どこかのまち
  function flyToShopping(player) {
    const { isForSale, priceOf } = context.shops;
    const canBuy = (shopIndex) => isForSale(shopIndex) && priceOf(player.i, shopIndex) <= player.money;
    const towns = otherTowns(player);
    const candidates = towns.filter((node) => board.nodes[node].shops.filter(canBuy).length >= 2);
    flyAndLand(player, pickOne(state, candidates.length ? candidates : towns), 'heli');
  }

  function flyInRegion(player) {
    const region = context.movement.regionOf(player.at);
    const candidates = otherTowns(player).filter((node) => context.movement.regionOf(node) === region);
    const allTowns = board.townIds.map((town) => board.towns[town].node);
    flyAndLand(player, pickOne(state, candidates.length ? candidates : allTowns), 'heli');
  }

  function flyNearGoal(player) {
    const distance = distancesFrom(board, state.goal);
    const candidates = otherTowns(player).filter((node) => distance[node] > 0 && distance[node] <= JUMP_STEPS);
    flyAndLand(player, candidates.length ? pickOne(state, candidates) : state.goal, 'jump');
  }

  function flyToChosenTown(player, { node }) {
    if (!context.itemTargets.airTowns(player.i).includes(node)) throw new Error('えらべない まち');
    flyAndLand(player, node, 'air');
  }

  function swapPlaces(player, { target }) {
    const other = state.players[target];
    [player.at, other.at] = [other.at, player.at];
    player.air = 1;
    other.air = 1;
    emit('swap', { p: player.i, target });
  }

  function callOver(player, { target }) {
    const other = state.players[target];
    const from = other.at;
    other.at = player.at;
    other.air = 1;
    emit('bell', { p: player.i, target, from, to: player.at });
  }

  // ---------- お金と店 ----------

  function shareCake(player) {
    const amount = roundToTen(grown(CAKE_MONEY));
    changeMoney(player.i, amount * 4, 'item');
    for (const { i } of state.players) if (i !== player.i) changeMoney(i, amount, 'cake');
  }

  // 持ち金の半分（10万円の単位で切り捨て）をちょきんばこに入れる
  function saveHalf(player) {
    const amount = Math.floor(player.money / 20) * 10;
    player.bank += amount;
    emit('bank', { p: player.i, v: amount });
    changeMoney(player.i, -amount, 'bank');
  }

  function raiseFlag(player) {
    const { shopsOf, isDreamTower, income } = context.shops;
    const [bestShop] = shopsOf(player.i)
      .filter((shopIndex) => !isDreamTower(shopIndex))
      .sort((a, b) => income(b) - income(a));
    emit('flag', { p: player.i, shop: bestShop });
    changeMoney(player.i, Math.max(FLAG.lowest, roundToTen(income(bestShop) * FLAG.rate)), 'item');
  }

  function buyByPhone(player, { shop }) {
    if (!context.itemTargets.phoneShops(player.i).includes(shop)) throw new Error('注文 できない');
    context.shops.buy(player.i, shop);
  }

  function renovate(player, { shop }) {
    const shopState = state.shops[shop];
    if (shopState?.o !== player.i || shopState.l >= CONFIG.shop.maxLevel || shop === board.dream) {
      throw new Error('育てられない');
    }
    shopState.l++;
    emit('grow', { p: player.i, shop, level: shopState.l, price: 0 });
  }

  // ---------- 持ち物 ----------

  function copyItem(player, { target }) {
    const id = pickOne(state, state.players[target].items);
    context.capsules.give(player.i, ITEMS[id].hide ? COPIED_TICKET : id, 'mirror');
  }

  // カプセルを1つずつ、でたらめに選んで交換する。使ったプレイヤーが持っていなければ、もらうだけ
  function exchangeItems(player, { target }) {
    const other = state.players[target];
    const pickIndex = (items) => randomInt(state, 0, items.length - 1);
    const gotIndex = pickIndex(other.items);
    const giveIndex = player.items.length ? pickIndex(player.items) : -1;
    const [got] = other.items.splice(gotIndex, 1);
    const [give = null] = giveIndex >= 0 ? player.items.splice(giveIndex, 1) : [];
    if (give) other.items.push(give);
    player.items.push(got);
    emit('trade', { p: player.i, target, got, give });
  }

  // ---------- カプセルごとの効果 ----------

  const roll = (options) => context.movement.roll(options);
  const setEffect = (key, value) => (player) => {
    player.fx[key] = value;
  };

  // 引数は、使ったプレイヤーと行動（{ type: 'item', id, … }）
  const EFFECTS = {
    dice2: () => roll({ dice: 2 }),
    dice3: () => roll({ dice: 3 }),
    dice4: () => roll({ dice: 4 }),
    dice5: () => roll({ dice: 5 }),
    tic3: () => roll({ dice: 2 }),
    tic2: () => roll({ dice: 2 }),
    tic1: () => roll({ dice: 2 }),
    lucky: () => roll({ dice: 2, lucky: true }),
    pick: (player, { value }) => roll({ value: Math.max(1, Math.min(6, Math.trunc(value) || 1)) }),
    again: setEffect('again', 1),
    pass: setEffect('pass', DURATION.pass),
    heli: flyInRegion,
    air: flyToChosenTown,
    jump: flyNearGoal,
    home: flyHome,
    hunt: flyToShopping,
    swap: swapPlaces,
    cash: (player) => changeMoney(player.i, roundToTen(grown(GIFT_MONEY) * (0.8 + nextRandom(state) * 0.8)), 'item'),
    cake: shareCake,
    seed: setEffect('seed', DURATION.seed),
    bank: saveHalf,
    sale: setEffect('sale', 1),
    deal: setEffect('deal', DURATION.deal),
    phone: buyByPhone,
    build: renovate,
    flag: raiseFlag,
    cat: setEffect('cat', DURATION.cat),
    study: setEffect('study', 1),
    mirror: copyItem,
    snack: (player) => {
      state.pest.sleep = DURATION.snack;
      emit('sleep', { p: player.i });
    },
    soap: (player) => context.pest.wash(player.i),
    bye: (player, { target }) => context.pest.sendTo(player.i, target),
    goal: (player) => context.goal.choose(player.at),
    // ふしぎな石は、使うと手放す
    rock: (player) => {
      player.rock = null;
    },
    snail: (player, { target }) => {
      state.players[target].fx.slow = DURATION.snail;
      emit('snail', { p: player.i, target });
    },
    peek: exchangeItems,
    bell: callOver,
  };

  // 手番のプレイヤーがカプセルを使う。持っているものを1つへらしてから、効果を出す
  function use(action) {
    const { id, target, value, shop } = action;
    const player = state.players[state.turn];
    const index = player.items.indexOf(id);
    if (index < 0) throw new Error('持っていない');
    if (!context.itemTargets.canUse(id)) throw new Error('いまは 使えない');
    // 3回きっぷは、使うと残りの回数が少ないきっぷに変わる
    const { next } = ITEMS[id];
    if (next) player.items[index] = next;
    else player.items.splice(index, 1);
    emit('item', { p: player.i, item: id, target, value, shop });
    EFFECTS[id](player, action);
  }

  return { use };
}
