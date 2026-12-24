// 行動（action）の処理。engine.js の apply から、行動の type で呼ばれる。
//
// 行動の一覧。できる場面（state.phase）ごとに分けて書く。? が付いた項目は省ける。
//
// start
//   { type: 'start' }              対戦を始める
// roll
//   { type: 'roll' }               さいころを振る
//   { type: 'item', id, … }        カプセルを使う。id のほかに、カプセルによって次の項目が必要（items.js で決まる）
//                                  target：プレイヤー、value：出す目、shop：店、node：行き先のマス
//   { type: 'prep' }               天気に備える
//   { type: 'give', target, v }    協力する遊びで、ほかのプレイヤーにお金を渡す
// move
//   { type: 'move', node }         行き先のマスを選ぶ
// quiz、cup
//   { type: 'answer', choice }     クイズに答える。choice は選択肢の番号
// janken
//   { type: 'janken', a, b? }      じゃんけんの手（0 グー、1 チョキ、2 パー）。a は手番のプレイヤー、b は相手。
//                                  なければ無作為に決める
// airport
//   { type: 'flyto', node? }       空港から飛ぶ。node がなければ飛ばない
// shop
//   { type: 'buy', shop }          店を買う
//   { type: 'grow', shop }         店を育てる
//   { type: 'sellshop', shop }     店を売る
//   { type: 'capsule', id }        カプセル屋でカプセルを買う
//   { type: 'sell', index }        カプセル屋でカプセルを売る。index は player.items の番号
//   { type: 'bag' }                カプセル屋で大きなバッグを買う
//   { type: 'leave' }              買い物を終える
// discard
//   { type: 'discard', index }     持ちすぎたカプセルを捨てる。index は player.items の番号
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { pickOne } from './random.js';
import { NONE } from './state.js';

const { duel: DUEL } = CONFIG.party;
// はじめに配るカプセル
const FIRST_ITEMS = ['dice2', 'dice3', 'pick', 'heli'];
// 出発するまちは、つながっている路線がこの数以上のまちから選ぶ
const START_TOWN_LINKS = 3;

export function createActions(context) {
  const { state, board, emit, isCoop, changeMoney } = context;

  const currentPlayer = () => state.players[state.turn];

  // ---------- 対戦の始まり ----------

  function placePlayers(town, firstMoney) {
    for (const player of state.players) {
      player.at = board.towns[town].node;
      player.money = firstMoney * CONFIG.start.handicapRates[player.plus || 0] + (player.carry?.money || 0);
      player.areas[board.towns[town].area] = 1;
      player.visited[town] = 1;
      player.trail = [town];
      player.history = [player.money];
      player.items.push(...(player.carry?.items || []));
    }
  }

  function dealFirstItems(count) {
    for (const player of state.players) {
      for (let i = 0; i < count + (player.plus || 0); i++) player.items.push(pickOne(state, FIRST_ITEMS));
    }
  }

  function start() {
    const startTowns = board.townIds.filter(
      (town) => board.nodes[board.towns[town].node].to.length >= START_TOWN_LINKS,
    );
    const town = pickOne(state, startTowns);
    // 1年だけの対戦は、お金もカプセルも2倍で始める
    const shortGameRate = state.opts.years <= 1 ? 2 : 1;
    const firstMoney = CONFIG.start.money * shortGameRate;
    placePlayers(town, firstMoney);
    emit('start', { town, money: firstMoney, each: state.players.map((player) => player.money) });
    dealFirstItems(state.opts.duel ? DUEL.items : shortGameRate);
    if (state.opts.duel) {
      for (const player of state.players) player.money += DUEL.money - firstMoney;
      context.party.dealDuelShops();
    }
    context.goal.choose(currentPlayer().at);
    emit('month', { month: state.month, year: 1, hints: state.hints, known: context.goal.isKnown() });
    context.turn.begin();
  }

  // ---------- 店 ----------

  function buy({ shop: shopIndex }) {
    const player = currentPlayer();
    const { isForSale, priceOf } = context.shops;
    const isHere = board.shops[shopIndex]?.node === player.at;
    if (!isHere || !isForSale(shopIndex) || player.money < priceOf(player.i, shopIndex)) throw new Error('買えない店');
    context.shops.buy(player.i, shopIndex);
  }

  function grow({ shop: shopIndex }) {
    const player = currentPlayer();
    if (!context.shops.canGrow(player.i, shopIndex)) throw new Error('育てられない店');
    const cost = context.shops.growthCost(shopIndex);
    const shopState = state.shops[shopIndex];
    shopState.l++;
    state.pend.grown.push(shopIndex);
    emit('grow', { p: player.i, shop: shopIndex, level: shopState.l, price: cost });
    changeMoney(player.i, -cost, 'grow');
  }

  function sellShop({ shop: shopIndex }) {
    const price = context.shops.sellPrice(state.turn, shopIndex);
    if (price == null) throw new Error('売れない店');
    state.shops[shopIndex] = { o: NONE, l: 0 };
    state.pend.gone ??= [];
    state.pend.gone.push(shopIndex);
    emit('soldshop', { p: state.turn, shop: shopIndex, price });
    changeMoney(state.turn, price, 'sellshop');
  }

  // ---------- カプセル屋 ----------

  function buyCapsule({ id }) {
    const player = currentPlayer();
    const { stock, bought } = state.pend;
    const index = stock?.indexOf(id) ?? -1;
    const price = context.capsules.priceOf(id);
    const isFull = player.items.length >= context.party.bagOf(player.i);
    if (index < 0 || bought >= CONFIG.store.max || isFull || player.money < price) {
      throw new Error(`買えないカプセル：${id}`);
    }
    stock.splice(index, 1);
    state.pend.bought++;
    player.n.shop++;
    player.items.push(id);
    emit('bought', { p: player.i, item: id, price, left: player.money - price });
    changeMoney(player.i, -price, 'store');
  }

  function sellCapsule({ index }) {
    const player = currentPlayer();
    const id = player.items[index];
    if (!state.pend.stock || !id) throw new Error('売れないカプセル');
    const price = context.capsules.sellPriceOf(id);
    player.items.splice(index, 1);
    emit('sold', { p: player.i, item: id, price });
    changeMoney(player.i, price, 'store');
  }

  // ---------- そのほか ----------

  function giveMoney({ target, v }) {
    const amount = roundToTen(v);
    const player = currentPlayer();
    if (!isCoop || target === player.i || !state.players[target] || amount < 10 || player.money < amount) {
      throw new Error('渡せない相手か金額');
    }
    emit('give', { p: player.i, target, v: amount });
    changeMoney(player.i, -amount, 'give');
    changeMoney(target, amount, 'give');
  }

  function playJanken(action) {
    const { exact: isExact } = state.pend;
    if (!context.party.playJanken(action)) return;
    state.pend = null;
    context.landing.land(state.turn, isExact);
  }

  function answer(action) {
    if (state.phase !== 'cup') context.quizTurn.answer(action);
    else if (context.party.answerCup(action)) context.turn.begin();
  }

  function discard({ index }) {
    const [item] = currentPlayer().items.splice(index, 1);
    emit('discard', { p: state.turn, item });
    context.turn.finish(state.turn);
  }

  // 行動の種類ごとの、できる場面と処理
  return {
    start: { phases: ['start'], run: start },
    roll: { phases: ['roll'], run: (action) => context.movement.roll(action) },
    item: { phases: ['roll'], run: (action) => context.itemEffects.use(action) },
    prep: { phases: ['roll'], run: () => context.weather.prepare(state.turn) },
    give: { phases: ['roll'], run: giveMoney },
    move: { phases: ['move'], run: (action) => context.movement.move(action) },
    answer: { phases: ['quiz', 'cup'], run: answer },
    janken: { phases: ['janken'], run: playJanken },
    flyto: { phases: ['airport'], run: (action) => context.spots.flyTo(action) },
    buy: { phases: ['shop'], run: buy },
    grow: { phases: ['shop'], run: grow },
    sellshop: { phases: ['shop'], run: sellShop },
    capsule: { phases: ['shop'], run: buyCapsule },
    sell: { phases: ['shop'], run: sellCapsule },
    bag: { phases: ['shop'], run: () => context.party.buyBag(state.turn) },
    leave: { phases: ['shop'], run: () => context.turn.finish(state.turn) },
    discard: { phases: ['discard'], run: discard },
  };
}
