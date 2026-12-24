// CPU だけで対戦を何度も進め、強さの差、逆転の起きやすさ、お金の増え方を表にする
//
// 使い方：node tools/machitore/balance.mjs [引数]
//   --map japan|world|all  地図。省略すると all
//   --games 200            対戦の回数。省略すると150
//   --quick                --games を省略したときの回数を30に減らす
//   --years 3              1回の対戦の年数
//   --seed 0               乱数の種の始まり。値を変えて何度か動かすと、偶然の差の大きさが分かる
//   --coop 1|2|3           「みんなで」の難しさ。目標の金額に届いた割合を出し、強さの差は調べない
import { formatMoney } from '../../machitore/js/config.js';
import { num, parseArgs } from '../pipeline/lib/util.mjs';
import { MAPS, mapById } from './lib/maps.mjs';
import { simulateGame } from './lib/simulate.mjs';

const PLAYER_COUNT = 4;
const LEVELS = ['easy', 'normal', 'hard'];
// 強さの差を調べる3人戦の、手番の順の全通り。順番の有利不利を打ち消す
const LEVEL_ORDERS = [
  ['easy', 'normal', 'hard'],
  ['easy', 'hard', 'normal'],
  ['normal', 'easy', 'hard'],
  ['normal', 'hard', 'easy'],
  ['hard', 'easy', 'normal'],
  ['hard', 'normal', 'easy'],
];
// --seed の1つ分で使う種の幅。回数を増やしても、ほかの --seed と同じ対戦にならない
const SEED_STRIDE = 100000;
// 強さの差を調べる対戦の種は、最初の対戦の種と重ならないようにずらす
const LEVEL_SEED_OFFSET = 5000;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const percentOf = (values, isMatch) => Math.round((100 * values.filter(isMatch).length) / values.length);

function reportBoard(mapId, board, { games, years, elapsed }) {
  const totalPrice = board.shops.reduce((sum, shop) => sum + shop.price, 0);
  const size = `まち ${board.townIds.length}・マス ${board.nodes.length}・お店 ${board.shops.length}`;
  console.log(
    `\n■ ${mapId}：${size}（ぜんぶ 買うと ${formatMoney(totalPrice)}）／${years}年 × ${games}回（${elapsed}ms）`,
  );
}

function reportGoal(results, average, years) {
  const perYear = (average('arrivals') / years).toFixed(1);
  const exact = Math.round((100 * average('exactArrivals')) / average('arrivals'));
  const rounds = mean(results.flatMap((result) => result.totals.roundsPerGoal)).toFixed(1);
  console.log(`  もくてきち：1年に ${perYear}回（ぴったり ${exact}%・1回に ${rounds}か月）`);
}

function reportWorth(results, years) {
  const averageWorth = (place) => formatMoney(mean(results.map(({ ranking }) => ranking.at(place).worth)));
  const lastToFirst = Math.round(100 * mean(results.map(({ ranking }) => ranking.at(-1).worth / ranking[0].worth)));
  console.log(
    `  そうしさん：1位 ${averageWorth(0)}・2位 ${averageWorth(1)}・4位 ${averageWorth(-1)}（4位 ÷ 1位 ＝ ${lastToFirst}%）`,
  );
  const worthByYear = Array.from({ length: years }, (_, year) =>
    formatMoney(mean(results.flatMap(({ game }) => game.state.players.map((player) => player.history[year + 1])))),
  );
  console.log(`  年ごとの 平均：${worthByYear.join(' → ')}`);
  if (years === 1) return;
  const stayedFirst = (year) => percentOf(results, ({ totals, ranking }) => totals.leaders[year] === ranking[0].p);
  console.log(
    `  とちゅうの 1位が 最後に 1位：1年目 ${stayedFirst(0)}%・最後の 前の 年 ${stayedFirst(years - 2)}%（ぐうぜんなら 25%・低いほど 逆転が ある）`,
  );
}

function reportMoneySources(average, years) {
  const perPlayerYear = (name) => formatMoney(average(name) / PLAYER_COUNT / years);
  const pestLoss = formatMoney(-average('pestMoney') / PLAYER_COUNT / years);
  const sources = [
    `目的地 ${perPlayerYear('goalMoney')}`,
    `マス ${perPlayerYear('tileMoney')}`,
    `けっさん ${perPlayerYear('settleMoney')}`,
    `しゅうかく ${perPlayerYear('harvestMoney')}`,
    `ひろった ${perPlayerYear('foundMoney')}`,
    `カラッポン −${pestLoss}`,
  ];
  console.log(`  お金の もと（1人 1年）：${sources.join('・')}`);
}

function reportEventCounts(results, average, years) {
  const perGame = (name) => average(name).toFixed(1);
  const perPlayerYear = (name) => (average(name) / PLAYER_COUNT / years).toFixed(2);
  const basics = [
    `買う ${perGame('purchases')}`,
    `育てる ${perGame('upgrades')}`,
    `まちの スター ${perGame('townStars')}`,
    `クイズ ${perGame('quizzes')}`,
    `カプセル ${perGame('capsuleTiles')}`,
    `タッチ ${perGame('pestTouches')}`,
    `ギガ ${average('gigaPests').toFixed(2)}`,
    `マイナスの 人 ${percentOf(results, ({ totals }) => totals.debts > 0)}%`,
  ];
  console.log(`  1ゲーム：${basics.join('・')}`);
  const extrasPerPlayer = [
    `カプセル屋 ${perPlayerYear('capsulePurchases')}`,
    `ごとうち ${perPlayerYear('localEvents')}`,
    `にじいろ列車 ${perPlayerYear('rainbowRides')}`,
    `三大 ${perPlayerYear('trioStops')}`,
  ];
  const extrasPerGame = [
    `なかま ${perGame('friends')}`,
    `ゆめの タワー ${Math.round(100 * average('dreamTowers'))}%`,
    `天気 ${perGame('storms')}（守れた 人 ${perGame('shieldedPlayers')}）`,
    `ニュース ${perGame('news')}`,
  ];
  console.log(`  新しい 遊び（1人 1年に 何回）：${extrasPerPlayer.join('・')}／1ゲーム：${extrasPerGame.join('・')}`);
}

function reportCoop(results, coop) {
  const teams = results.map(({ game }) => game.state.over.team);
  const sums = teams.map((team) => team.sum).sort((a, b) => a - b);
  const median = sums[Math.floor(sums.length / 2)];
  const reached = percentOf(teams, (team) => team.ok);
  console.log(
    `  みんなで（むずかしさ ${coop}）：めあて ${formatMoney(teams[0].target)}・まん中 ${formatMoney(median)}・とどいた ${reached}%`,
  );
}

// 強さの違う CPU 3人で対戦して、それぞれが勝つ割合を調べる
function reportLevels(mapData, { games, years, firstSeed }) {
  const winners = Array.from({ length: games }, (_, i) => {
    const levels = LEVEL_ORDERS[i % LEVEL_ORDERS.length];
    const { ranking } = simulateGame(mapData, { seed: firstSeed + LEVEL_SEED_OFFSET + i, years, levels });
    return levels[ranking[0].p];
  });
  const winRates = LEVELS.map((level) => `${level} ${percentOf(winners, (winner) => winner === level)}%`);
  console.log(`  強さ（3人で 勝った わり）：${winRates.join('・')}`);
}

function reportSeats(results) {
  const winRates = Array.from({ length: PLAYER_COUNT }, (_, playerIndex) =>
    percentOf(results, ({ ranking }) => ranking[0].p === playerIndex),
  );
  console.log(`  順番の 差（1番目〜4番目が 勝つ わり）：${winRates.join('・')}%`);
}

function reportMap(mapId, { games, years, firstSeed, coop }) {
  const mapData = mapById(mapId);
  const startedAt = Date.now();
  const results = Array.from({ length: games }, (_, i) =>
    simulateGame(mapData, { seed: firstSeed + i + 1, years, coop }),
  );
  const average = (name) => mean(results.map(({ totals }) => totals[name]));
  reportBoard(mapId, results[0].game.board, { games, years, elapsed: Date.now() - startedAt });
  reportGoal(results, average, years);
  reportWorth(results, years);
  reportMoneySources(average, years);
  reportEventCounts(results, average, years);
  if (coop) {
    reportCoop(results, coop);
    return;
  }
  reportLevels(mapData, { games, years, firstSeed });
  reportSeats(results);
}

const args = parseArgs(process.argv.slice(2));
const mapIds = !args.map || args.map === 'all' ? Object.keys(MAPS) : [args.map];
for (const mapId of mapIds) {
  reportMap(mapId, {
    games: num(args.games, args.quick ? 30 : 150),
    years: num(args.years, 3),
    firstSeed: num(args.seed, 0) * SEED_STRIDE,
    coop: num(args.coop, 0),
  });
}
