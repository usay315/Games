// 巡回（tour.mjs）で撮りたい場面の、つづきのデータを作る
// まちトレ！のページの中で動く。ゲームと同じルールの計算で対戦を進め、保存の枠（0〜2）に入れる
import { createPlayLog } from '../../../machitore/js/save/play-log.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { storyOfShop } from '../../../machitore/js/rules/shop-stories.js';
import { myTowns } from '../../../machitore/js/save/my-towns.js';
import { saveGame } from '../../../machitore/js/save/saves.js';
import { store } from '../../../machitore/js/save/storage.js';
import { addTrip } from '../../../machitore/js/save/trips.js';
import { addToZukan } from '../../../machitore/js/save/zukan.js';
import { MAPS } from './maps.mjs';

const YU = { char: 'yu', name: 'ユウ', human: true, quizLv: 1 };
const GAKU = { char: 'gaku', name: 'ガク' };
const RIN = { char: 'rin', name: 'リン' };
const KING = { char: 'king', name: 'キング' };

function createFamilyGame(mapId, options) {
  return createGame(MAPS[mapId], {
    seed: 5,
    years: 3,
    feat: 'all',
    custom: myTowns().filter((town) => town.map === mapId),
    players: [
      { ...YU, skin: 'sakura' },
      { ...GAKU, level: 'easy' },
      { ...RIN, human: true },
      { ...KING, level: 'hard' },
    ],
    ...options,
  });
}

function advanceUntil(game, isReached) {
  while (!isReached(game.state)) {
    if (game.state.phase === 'over') throw new Error('撮りたい場面の前に対戦が終わった');
    game.apply(chooseAction(game));
  }
}

// 指定した月の、最初のプレイヤーがさいころを振る前まで進める
const advanceToMonth = (game, month) =>
  advanceUntil(game, (state) => state.month === month && state.turn === 0 && state.phase === 'roll');

const findNode = (game, kind) => game.board.nodes.find((node) => node.kind === kind);

// ---------- カプセル屋、さいころの前、「みんなで」 ----------
// カプセル屋のあるまちで、店を買う画面
function createShopSave(mapId) {
  const game = createFamilyGame(mapId);
  advanceToMonth(game, 6);
  const { board, state } = game;
  const friendTowns = MAPS[mapId].friends.map((friend) => friend.town);
  const storeNodes = [...board.stores];
  // なかまのいるまちを優先する。ゆめのタワーの建つまちは、店の画面が変わるので避ける
  const nodeIndex =
    storeNodes.find((index) => board.nodes[index].dream == null && friendTowns.includes(board.nodes[index].town)) ??
    storeNodes[0];
  const [firstShop] = board.nodes[nodeIndex].shops;
  Object.assign(state.players[0], { at: nodeIndex, money: 5200, items: ['dice2', 'air', 'phone'] });
  if (firstShop !== undefined) state.shops[firstShop] = { o: 0, l: 1 };
  state.phase = 'shop';
  state.pend = { grown: [], bought: 0, stock: game.stockAt(nodeIndex) };
  return game;
}

// 台風の予報が出ていて、カプセルとなかまをたくさん持った、さいころを振る前の画面
function createForecastSave(mapId) {
  const game = createFamilyGame(mapId);
  advanceToMonth(game, 8);
  const { board, state } = game;
  const farmIndex = board.shops.findIndex((shop) => shop.cat === 'farm');
  Object.assign(state.players[0], {
    money: 9000,
    items: ['air', 'phone', 'mirror', 'bell'],
    friends: MAPS[mapId].friends.slice(0, 3).map((friend) => friend.town),
    bank: 500,
  });
  Object.assign(state.shops[farmIndex], { o: 0, l: 2 });
  const { region } = board.towns[board.shops[farmIndex].town];
  state.fc = { kind: 'typhoon', region, m: 9, odds: 7, safe: [] };
  state.players[2].items = ['dice3'];
  return game;
}

// 「みんなで」の1年が終わる直前
function createCoopSave(mapId) {
  const game = createFamilyGame(mapId, { years: 1, coop: 1 });
  advanceToMonth(game, 3);
  // 持ち金が少ないと、お金を分けるボタンが出ない
  const [player] = game.state.players;
  player.money = Math.max(1500, player.money);
  return game;
}

export function saveShopForecastAndCoop(mapId) {
  saveGame(0, createShopSave(mapId).state);
  saveGame(1, createForecastSave(mapId).state);
  saveGame(2, createCoopSave(mapId).state);
}

// ---------- クイズ大会、ノリノリ、じゃんけん ----------
export function saveCupNoriAndJanken(mapId) {
  const cup = createFamilyGame(mapId, { seed: 8 });
  advanceUntil(cup, (state) => state.phase === 'cup');
  saveGame(0, cup.state);

  const nori = createForecastSave(mapId);
  nori.state.players[0].items = ['rock', 'dice2'];
  nori.state.players[0].fx.nori = 3;
  saveGame(1, nori.state);

  const janken = createFamilyGame(mapId, { seed: 9 });
  advanceToMonth(janken, 7);
  const [player, , opponent] = janken.state.players;
  opponent.at = player.at;
  player.money = 3000;
  janken.state.phase = 'janken';
  janken.state.pend = { q: 2, exact: false };
  saveGame(2, janken.state);
}

// ---------- 空港と温泉 ----------
// 空港に止まった画面と、温泉の1マス手前。温泉のあるまちの id を返す
export function saveAirportAndOnsen(mapId) {
  const airport = createFamilyGame(mapId, { seed: 11 });
  advanceToMonth(airport, 6);
  Object.assign(airport.state.players[0], { at: findNode(airport, 'airport').i, money: 9000 });
  airport.state.phase = 'airport';
  airport.state.pend = null;
  saveGame(0, airport.state);

  const onsen = createFamilyGame(mapId, { seed: 12 });
  advanceToMonth(onsen, 1);
  const onsenNode = findNode(onsen, 'onsen');
  onsen.state.players[0].at = onsenNode.to[0].n;
  saveGame(1, onsen.state);
  return onsenNode.spot;
}

// ---------- 店の話と旅のしおり ----------
// 話のある店を買える場面を、種を変えながら探す
function findStoryShop(mapData) {
  const buyableStoryShop = (game) => {
    if (game.state.phase !== 'shop' || game.state.turn !== 0) return undefined;
    return game.options().shops?.find((shop) => shop.can && shop.owner < 0 && storyOfShop(game.board, shop.i));
  };
  for (let seed = 12; seed < 32; seed++) {
    const game = createGame(mapData, { seed, years: 1, players: [YU, { ...GAKU, human: true }] });
    for (const player of game.state.players) player.money = 30000;
    while (game.state.phase !== 'over') {
      const shop = buyableStoryShop(game);
      if (shop) return { game, shopIndex: shop.i };
      game.apply(chooseAction(game));
    }
  }
  throw new Error('話のある店を買える場面が見つからない');
}

// 遊び終わった旅の記録と、話のある店の前のつづきを作る。買える店の番号を返す
export function saveTripAndStoryShop(mapId) {
  const trip = createGame(MAPS[mapId], {
    seed: 12,
    years: 3,
    players: [YU, { ...GAKU, human: true }, RIN, KING],
  });
  while (trip.state.phase !== 'over') trip.apply(chooseAction(trip));
  addTrip(trip);
  for (const shopKey of trip.state.players[0].why) {
    addToZukan('whys', `${mapId}:${shopKey}`);
    addToZukan('shops', `${mapId}:${shopKey}`);
  }
  const { game, shopIndex } = findStoryShop(MAPS[mapId]);
  saveGame(0, game.state);
  store.set('ztab', 'rec');
  store.set('zmap', mapId);
  return shopIndex;
}

// ---------- 5つの旅のしおりと遊びの記録 ----------
const NOTEBOOK_TRIPS = [
  { mapId: 'japan', years: 1, playerCount: 2 },
  { mapId: 'world', years: 1, playerCount: 4 },
  { mapId: 'japan', years: 3, playerCount: 4 },
  { mapId: 'world', years: 1, playerCount: 2 },
  // 考える時間が長く、店の話を読まずに閉じる旅。遊びの記録に、直すとよい点が出る
  { mapId: 'japan', years: 1, playerCount: 3, isStruggling: true },
];

function playLoggedTrip({ mapId, years, playerCount, isStruggling = false }, seed, day) {
  const isHuman = (playerIndex) => playerIndex < 2;
  const players = [YU, RIN, GAKU, KING]
    .slice(0, playerCount)
    .map(({ char, name }, i) => ({ char, name, human: isHuman(i) }));
  const game = createGame(MAPS[mapId], { seed, years, players });
  const { state } = game;
  const playLog = createPlayLog(state, { day });
  let clock = 0; // ミリ秒
  while (state.phase !== 'over') {
    const { turn, phase } = state;
    if (isHuman(turn) && ['roll', 'move'].includes(phase)) {
      playLog.addThinkingTime(turn, isStruggling && turn === 0 ? 40000 : 6000);
    }
    if (isHuman(turn) && phase === 'move') playLog.endTurn();
    for (const event of game.apply(chooseAction(game))) {
      if (event.type === 'turn') playLog.startTurn(event.p, state);
      if (event.type === 'money' && event.why === 'goal') playLog.addGoal();
      if (event.type === 'buy' && isHuman(event.p)) {
        game.hearStory(event.p, event.shop);
        playLog.openStory(event.p, clock);
        clock += isStruggling ? 900 : 5000;
        playLog.closeStory(clock);
      }
    }
    playLog.addPlayTime(9000);
  }
  // 新しい遊びの説明2つを、読まずに先へ進んだか
  playLog.addExplanation(true);
  playLog.addExplanation(!isStruggling);
  playLog.finish();
  addTrip(game, day);
}

export function saveNotebookTrips() {
  NOTEBOOK_TRIPS.forEach((trip, i) => playLoggedTrip(trip, 30 + i, new Date(2026, 6, 20 + i)));
  store.set('ztab', 'rec');
}

// ---------- 最後の月 ----------
// 1年の旅の3月。残りを遊べば、決算から結果まで出る
export function saveLastMonth(mapId) {
  const game = createGame(MAPS[mapId], {
    seed: 12,
    years: 1,
    players: [YU, { ...GAKU, level: 'easy' }, RIN, { ...KING, level: 'hard' }],
  });
  advanceToMonth(game, 3);
  saveGame(0, game.state);
}
