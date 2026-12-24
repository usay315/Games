// まちトレ！のルールの計算。画面、音、3D には触れないので、Node のテストや道具からもそのまま使える。
//
// createGame が対戦を1つ作る。apply に行動（{ type: 'roll' } など。一覧は actions.js）を渡すと状態が進み、
// 起きた出来事（一覧は events.js）の配列が返る。状態 state の形は state.js にある。
// ルールの部品は役割ごとのファイルに分かれていて、context（context.js）を通して互いに呼びあう
import { CONFIG, valueForYears } from '../config.js';
import { createActions } from './actions.js';
import { buildBoard } from './board.js';
import { createCapsules } from './capsules.js';
import { createContext } from './context.js';
import { createDrops } from './drops.js';
import { createEventLog } from './events.js';
import { createFriends } from './friends.js';
import { createGoal } from './goal.js';
import { createHappenTile } from './happen-tile.js';
import { createHappenings } from './happenings.js';
import { createItemEffects } from './item-effects.js';
import { createItemTargets } from './item-targets.js';
import { createLanding } from './landing.js';
import { createMonth } from './month.js';
import { createMovement } from './movement.js';
import { createNews } from './news.js';
import { createOptions } from './options.js';
import { createParty } from './party.js';
import { distancesFrom } from './paths.js';
import { createPest } from './pest.js';
import { openPlannedLine } from './planned-lines.js';
import { createQuizTurn } from './quiz-turn.js';
import { createRainbow } from './rainbow.js';
import { createSettlement } from './settlement.js';
import { createShops } from './shops.js';
import { createSpots } from './spots.js';
import { createStandings } from './standings.js';
import { createState, fillMissingState, NONE } from './state.js';
import { createTownEvents } from './town-events.js';
import { createTrip } from './trip.js';
import { createTurn } from './turn.js';
import { createWeather } from './weather.js';

// 状態に合わせて盤を作る。途中で開通した線路もつなぐ
function buildBoardFor(state, mapData) {
  const board = buildBoard(mapData, {
    far: state.opts.far,
    regions: state.regions,
    custom: state.custom,
    version: state.opts.map,
    dream: valueForYears(CONFIG.dream.price, state.dreamYears),
  });
  for (let i = 0; i < state.lines; i++) openPlannedLine(board, i);
  while (state.shops.length < board.shops.length) state.shops.push({ o: NONE, l: 0 });
  return board;
}

function createParts(state, board, mapData, emit) {
  const context = createContext({ state, board, mapData, emit });
  return Object.assign(context, {
    // 店、お金、順位
    shops: createShops(context),
    standings: createStandings(context),
    capsules: createCapsules(context),
    drops: createDrops(context),
    // 手番の流れ
    turn: createTurn(context),
    month: createMonth(context),
    settlement: createSettlement(context),
    movement: createMovement(context),
    landing: createLanding(context),
    happenTile: createHappenTile(context),
    quizTurn: createQuizTurn(context),
    itemTargets: createItemTargets(context),
    itemEffects: createItemEffects(context),
    // 目的地とカラッポン
    goal: createGoal(context),
    pest: createPest(context),
    // まちや月ごとの出来事
    friends: createFriends(context),
    townEvents: createTownEvents(context),
    happenings: createHappenings(context),
    news: createNews(context),
    rainbow: createRainbow(context),
    weather: createWeather(context),
    trip: createTrip(context),
    party: createParty(context),
    spots: createSpots(context),
  });
}

// 対戦を作る。optionsOrState は、始めるときの設定（state.js の createState を見る）か、保存した state。
// 保存した state を渡すと、続きから始まる。どちらも、返した game.state は apply のたびに中身が変わる
export function createGame(mapData, optionsOrState) {
  const isSaved = !!optionsOrState.v;
  const state = isSaved ? optionsOrState : createState(mapData, optionsOrState);
  fillMissingState(state);
  const board = buildBoardFor(state, mapData);
  const eventLog = createEventLog();
  const context = createParts(state, board, mapData, eventLog.emit);
  const { shops, standings, capsules, goal, friends, party, itemTargets } = context;
  const actions = createActions(context);

  // 行動を1つ進めて、起きた出来事を返す。いまの場面でできない行動なら例外を投げる
  function apply(action) {
    const events = eventLog.begin();
    if (state.phase === 'over') return events;
    const handler = actions[action.type];
    if (!handler?.phases.includes(state.phase)) {
      throw new Error(`いまの場面（${state.phase}）ではできない行動：${action.type}`);
    }
    handler.run(action);
    return events;
  }

  return {
    state,
    board,
    apply,
    options: createOptions(context),
    canUse: itemTargets.canUse,

    // いま答えるプレイヤー。クイズ大会では、手番とちがうプレイヤーも答える
    actor: () => (state.phase === 'cup' ? state.pend.who : state.turn),
    // 途中で長さを変える。いまの年より短くはできない
    setYears(years) {
      state.opts.years = Math.max(state.year, Math.trunc(years) || 0);
    },
    // 人と CPU を入れかえる。extra は、いっしょに変えるプレイヤーの項目
    setHuman(playerIndex, isHuman, extra = {}) {
      Object.assign(state.players[playerIndex], { human: !!isHuman }, extra);
    },

    // 順位
    worth: standings.worth,
    ranking: standings.ranking,
    rankOf: standings.rankOf,
    leaders: standings.leaders,
    areaOwner: standings.areaOwner,
    team: standings.team,

    // 店
    shopsOf: shops.shopsOf,
    income: shops.income,
    priceOf: shops.priceOf,
    isTownStar: (townId, playerIndex) => shops.isTownStar(board.towns[townId].node, playerIndex),
    isDreamTowerBuilt: shops.isDreamTowerBuilt,
    hearStory: shops.hearStory,
    phoneShops: itemTargets.phoneShops,

    // 目的地と移動
    goalKnown: goal.isKnown,
    prize: goal.prize,
    airTowns: itemTargets.airTowns,
    regionOf: context.movement.regionOf,
    distance: (from, to) => distancesFrom(board, from)[to],
    trioTowns: new Set((mapData.trios || []).flatMap((trio) => trio.towns)),

    // カラッポン、持ち物、まちの楽しみ
    pestForm: context.pest.form,
    bagOf: party.bagOf,
    diceBonus: party.diceBonus,
    friendOf: friends.friendOf,
    isStoreOpen: capsules.isStoreOpen,
    stockAt: capsules.stockAt,
    isFeatureOpen: context.isFeatureOpen,
  };
}
