// 行動の処理。engine.js の apply から、行動の type で呼ばれる。
//
// 行動の一覧（かっこは項目。? は省ける）と、できる場面（state.phase）：
//   start                                    start    対戦を始める
//   roll                                     roll     さいころを振る
//   item（id, target?, value?, shop?, node?） roll     カプセルを使う。target はプレイヤー、value は出す目、
//                                                     shop は店、node は行き先のマス。要る項目は items.js で決まる
//   prep                                     roll     天気に備える
//   give（target, v）                        roll     協力する遊びで、ほかのプレイヤーにお金を渡す
//   move（node）                             move     行き先のマスを選ぶ
//   answer（choice）                         quiz, cup クイズに答える。choice は選択肢の番号
//   janken（a, b?）                          janken   じゃんけんの手。a は手番のプレイヤー、b は相手。なければでたらめ
//   flyto（node?）                           airport  空港から飛ぶ。node がなければ飛ばない
//   buy・grow・sellshop（shop）              shop     店を買う、育てる、売る
//   capsule（id）、sell（index）             shop     カプセル屋で買う、売る。index は持ち物の番号
//   bag                                      shop     大きなバッグを買う
//   leave                                    shop     買い物を終える
//   discard（index）                         discard  持ちすぎたカプセルを捨てる
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { pickOne } from './random.js';
import { NONE } from './state.js';

const { duel: DUEL } = CONFIG.party;
// はじめに配るカプセル
const FIRST_ITEMS = ['dice2', 'dice3', 'pick', 'heli'];
// はじめの場所にするまちの、つながっている路線の最低の数
const START_TOWN_LINKS = 3;

export function createActions(context) {
  const { state, board, emit, isCoop, changeMoney } = context;

  const currentPlayer = () => state.players[state.turn];

  // ---------- 対戦の始まり ----------

  function placePlayers(town, firstMoney) {
    for (const player of state.players) {
      player.at = board.towns[town].node;
      player.money = firstMoney * CONFIG.start.plus[player.plus || 0] + (player.carry?.money || 0);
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
    // 1年だけの対戦は、すぐに遊びが動きだすように、お金もカプセルも2倍で始める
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
    if (!isHere || !isForSale(shopIndex) || player.money < priceOf(player.i, shopIndex)) throw new Error('買えない');
    context.shops.buy(player.i, shopIndex);
  }

  function grow({ shop: shopIndex }) {
    const player = currentPlayer();
    if (!context.shops.canGrow(player.i, shopIndex)) throw new Error('育てられない');
    const cost = context.shops.growthCost(shopIndex);
    const shopState = state.shops[shopIndex];
    shopState.l++;
    state.pend.grown.push(shopIndex);
    emit('grow', { p: player.i, shop: shopIndex, level: shopState.l, price: cost });
    changeMoney(player.i, -cost, 'grow');
  }

  function sellShop({ shop: shopIndex }) {
    const price = context.shops.sellPrice(state.turn, shopIndex);
    if (price == null) throw new Error('売れない お店');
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
      throw new Error('買えない カプセル');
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
    if (!state.pend.stock || !id) throw new Error('売れない');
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
      throw new Error('わけられない');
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
