// CPU だけで対戦を最後まで進めて、強さの差やお金の増え方を調べるための数を集める。balance.mjs が使う
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';

const CHARACTER_IDS = ['yu', 'gaku', 'rin', 'rex'];
// 1回の対戦がこの行動数を超えたら、終わらない不具合とみなす
const MAX_ACTIONS = 60000;

// 起きた回数をそのまま数える出来事。右は集計での名前
const COUNTED_EVENTS = {
  touch: 'pestTouches',
  quiz: 'quizzes',
  buy: 'purchases',
  grow: 'upgrades',
  star: 'townStars',
  capsule: 'capsuleTiles',
  bought: 'capsulePurchases',
  local: 'localEvents',
  friend: 'friends',
  trio: 'trioStops',
  news: 'news',
  dream: 'dreamTowers',
  storm: 'storms',
};

// お金が動いた理由（money の出来事の why）ごとの合計。右は集計での名前
const MONEY_TOTALS = {
  goal: 'goalMoney',
  plus: 'tileMoney',
  minus: 'tileMoney',
  income: 'settleMoney',
  harvest: 'harvestMoney',
  drop: 'foundMoney',
  pest: 'pestMoney',
};

const emptyTotals = () => ({
  arrivals: 0,
  exactArrivals: 0,
  roundsPerGoal: [], // 目的地に着くまでにかかった月数。着いた順
  leaders: [], // 年の終わりに1位だったプレイヤーの番号
  gigaPests: 0,
  rainbowRides: 0,
  shieldedPlayers: 0, // 嵐の被害を防いだ人数
  debts: 0,
  ...Object.fromEntries([...Object.values(COUNTED_EVENTS), ...Object.values(MONEY_TOTALS)].map((name) => [name, 0])),
});

// 種から決まる乱数。CPU に渡すと、毎回同じ行動を選ぶ
function cpuRandom(seed) {
  let value = seed * 7919 + 13;
  return () => {
    value = (value * 1103515245 + 12345) & 0x7fffffff;
    return value / 0x7fffffff;
  };
}

function countEvent(totals, event) {
  const countName = COUNTED_EVENTS[event.type];
  if (countName) totals[countName]++;
  if (event.type === 'evolve' && event.form === 'giga') totals.gigaPests++;
  if (event.type === 'rainbow' && event.act === 'catch') totals.rainbowRides++;
  if (event.type === 'storm') totals.shieldedPlayers += event.rows.filter((row) => row.by).length;
  if (event.type === 'rank') totals.leaders.push(event.ranking[0].p);
  if (event.type === 'money') {
    const moneyName = MONEY_TOTALS[event.why];
    if (moneyName) totals[moneyName] += event.d;
    if (event.left < 0) totals.debts++;
  }
}

// levels は人数分の CPU の強さ。ほかの項目は、そのまま createGame に渡す
export function simulateGame(
  mapData,
  { seed = 1, years = 3, levels = ['normal', 'normal', 'normal', 'normal'], ...gameOptions } = {},
) {
  const game = createGame(mapData, {
    seed,
    years,
    players: levels.map((level, i) => ({ char: CHARACTER_IDS[i], name: `P${i}`, level })),
    ...gameOptions,
  });
  const random = cpuRandom(seed);
  const totals = emptyTotals();
  let lastArrivalRound = 0;
  for (let actions = 1; game.state.phase !== 'over'; actions++) {
    if (actions > MAX_ACTIONS) throw new Error('対戦が終わらない');
    const action = chooseAction(game, random);
    if (!action) throw new Error(`CPU が行動を選べない：${game.state.phase}`);
    for (const event of game.apply(action)) {
      countEvent(totals, event);
      if (event.type === 'arrive') {
        totals.arrivals++;
        if (event.exact) totals.exactArrivals++;
        totals.roundsPerGoal.push(game.state.round - lastArrivalRound);
        lastArrivalRound = game.state.round;
      }
    }
    // 対戦の状態は、いつでも JSON にして保存できる形でなければならない
    JSON.stringify(game.state);
  }
  return { game, totals, ranking: game.state.over.ranking };
}
