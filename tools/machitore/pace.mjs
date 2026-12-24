// 1手番にかかる秒数を測る。画面を自動で押すロボットに遊ばせて、人の手番と CPU の手番の平均を出す
// 秒はゲームの中の時計（?turbo=1）で数えるので、測る機械の速さには左右されない。人が考える時間は0として測る。
// 準備の画面に出る「だいたい○分」は、この道具で測った秒数をもとにしている
//
// 使い方：node tools/machitore/pace.mjs ['{"pace":1.6,"cpu":"fast"}' …] [引数]
//   設定（JSON）は、書いた数だけ順に測る。省略すると '{"pace":1,"cpu":"fast"}'
//     pace   進む速さ。0.7・1・1.6・2.6
//     cpu    CPU の番。same（見る）・fast（早送り）・skip（飛ばす）
//     scene  演出。full（全部）・short（短く）
//     first  true なら初めて遊ぶ人として測る。遊び方の説明が出る分だけ長くなる
//   --seeds 5,6,7  旅の種。1つだけだと、起きた出来事しだいで2秒ほどずれる
//   --turns 24     種ごとに測る手番の数
//   --why          人の手番で、どの出来事に何秒かかったかも出す
import { list, num, parseArgs } from '../pipeline/lib/util.mjs';
import { openPage, withBrowser } from './lib/browser.mjs';
import { BUTTONS } from './lib/page-robot.mjs';

const DEFAULT_CONFIG = '{"pace":1,"cpu":"fast"}';
// 同時に開くページの数。増やしすぎると、1つあたりの制限時間に間に合わなくなる
const PARALLEL_PAGES = 3;
// 測る時間の上限（ミリ秒）。ここまでに終わった手番だけで平均を出す
const TIME_LIMIT = 75000;
const HUMAN = 0; // 人が遊ぶプレイヤーの番号
const BREAKDOWN_LINES = 26;

// ロボットが押すボタン。上にあるものを優先する
const ROBOT_BUTTONS = [
  BUTTONS.quizNext,
  BUTTONS.jankenHand,
  BUTTONS.flight,
  BUTTONS.quizChoice,
  BUTTONS.item,
  BUTTONS.leaveTown,
  BUTTONS.confirmMove,
  BUTTONS.moveTarget,
  BUTTONS.nextNode,
  BUTTONS.roll,
];

// ここから3つの関数はページの中で動く。外の変数は使えないので、値は引数で渡す
// 2回目以降に遊ぶ人の端末と同じ記録を入れて、初めての説明が出ないようにする
async function markAsExperienced() {
  const { CONFIG } = await import('./js/config.js');
  const { default: japan } = await import('./data/japan.js');
  const save = (key, value) => localStorage.setItem(`machitore.${key}`, JSON.stringify(value));
  const flags = (keys) => Object.fromEntries(keys.map((key) => [key, 1]));
  save('feat', flags([...CONFIG.features, 'mission', 'nori', 'janken', 'rock']));
  save('seen', flags(['roll', 'plus', 'minus', 'capsule', 'quiz', 'happen', 'onsen', 'airport']));
  save('zukan', { plays: 1, locals: flags(japan.events.map((event) => `japan:${event.area}`)) });
}

function startGame({ config, seed }) {
  localStorage.setItem('machitore.settings', JSON.stringify({ guide: 'auto', ...config }));
  window.__mt.go('start', {
    map: 'japan',
    opts: {
      years: 3,
      seed,
      ...(config.first ? { feat: 0 } : {}),
      players: [
        { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
        { char: 'gaku', name: 'ガク', level: 'easy' },
        { char: 'rin', name: 'リン', level: 'normal' },
      ],
    },
  });
}

// 手番ごとの秒数 turns と、人の手番の出来事ごとの内訳 breakdown（{ 出来事: { count, seconds } }）を返す
async function measureTurns({ seed, turnCount, timeLimit, buttons, human }) {
  const { pressFirst } = await import('/tools/machitore/lib/page-robot.mjs');
  // CPU が使う乱数も毎回同じにする
  let randomValue = seed + 2;
  Math.random = () => {
    randomValue = (randomValue * 16807) % 2147483647;
    return randomValue / 2147483647;
  };
  const { play } = window.__mt;
  const { state } = play.game;
  const gameSeconds = () => play.stage.stats.t;
  const trace = []; // [出来事, プレイヤー, 秒] が、見せ終わるたびに加わる
  play.trace = trace;
  const turns = [];
  const breakdown = {};
  const deadline = performance.now() + timeLimit;
  let turnStartedAt = gameSeconds();
  let traceStart = 0;
  let current = state.turn;
  while (turns.length < turnCount && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    pressFirst(buttons);
    if (state.turn === current) continue;
    const now = gameSeconds();
    turns.push({ player: current, seconds: now - turnStartedAt });
    if (current === human) {
      for (const [event, , seconds] of trace.slice(traceStart)) {
        breakdown[event] ??= { count: 0, seconds: 0 };
        breakdown[event].count++;
        breakdown[event].seconds += seconds;
      }
    }
    traceStart = trace.length;
    turnStartedAt = now;
    current = state.turn;
  }
  return { turns, breakdown, errorCount: window.__mt.errors?.length || 0 };
}

async function measureTrip({ browser, url }, config, seed, turnCount) {
  const page = await openPage(browser, { viewport: { width: 560, height: 320 }, hasTouch: true });
  page.setDefaultTimeout(60000);
  await page.goto(`${url}/machitore/index.html?q=low&turbo=1`);
  await page.waitForFunction(() => window.__mt?.ready);
  if (!config.first) await page.evaluate(markAsExperienced);
  await page.evaluate(startGame, { config, seed });
  await page.waitForSelector(BUTTONS.roll);
  const result = await page.evaluate(measureTurns, {
    seed,
    turnCount,
    timeLimit: TIME_LIMIT,
    buttons: ROBOT_BUTTONS,
    human: HUMAN,
  });
  await page.context().close();
  return result;
}

const average = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

function reportTurns(configText, trips) {
  const turns = trips.flatMap((trip) => trip.turns);
  const secondsOf = (isPlayer) => turns.filter(({ player }) => isPlayer(player)).map(({ seconds }) => seconds);
  const human = secondsOf((player) => player === HUMAN).sort((a, b) => a - b);
  const cpu = secondsOf((player) => player !== HUMAN);
  const median = human[Math.floor(human.length / 2)];
  const longest = Math.max(...turns.map(({ seconds }) => seconds));
  const errorCount = trips.reduce((sum, trip) => sum + trip.errorCount, 0);
  console.log(configText);
  console.log(`  人の手番 平均${average(human).toFixed(1)}秒（中央値 ${median?.toFixed(1)}秒、${human.length}手番）`);
  console.log(`  CPU の手番 平均${average(cpu).toFixed(1)}秒（${cpu.length}手番）`);
  console.log(`  最長の手番 ${longest.toFixed(1)}秒、エラー ${errorCount}件`);
  return human.length;
}

// 人の手番の内訳。時間のかかった出来事から順に出す
function reportBreakdown(trips, humanTurnCount) {
  const totals = {};
  for (const { breakdown } of trips) {
    for (const [event, { count, seconds }] of Object.entries(breakdown)) {
      totals[event] ??= { count: 0, seconds: 0 };
      totals[event].count += count;
      totals[event].seconds += seconds;
    }
  }
  const longestFirst = Object.entries(totals).sort(([, a], [, b]) => b.seconds - a.seconds);
  for (const [event, { count, seconds }] of longestFirst.slice(0, BREAKDOWN_LINES)) {
    const perTurn = (seconds / humanTurnCount).toFixed(2);
    console.log(`    1手番あたり${perTurn}秒  ${event}（${count}回、1回 ${(seconds / count).toFixed(2)}秒）`);
  }
}

// --why は値を取らない。次に続く設定（JSON）を値として読まないように、先に外す
const args = parseArgs(process.argv.slice(2).filter((arg) => arg !== '--why'));
const showBreakdown = process.argv.includes('--why');
const configTexts = args._.length ? args._ : [DEFAULT_CONFIG];
const seeds = list(args.seeds, [5, 6, 7]).map(Number);
const turnCount = num(args.turns, 24);

await withBrowser(async (session) => {
  for (const configText of configTexts) {
    const config = JSON.parse(configText);
    const trips = [];
    for (let i = 0; i < seeds.length; i += PARALLEL_PAGES) {
      const batch = seeds.slice(i, i + PARALLEL_PAGES);
      trips.push(...(await Promise.all(batch.map((seed) => measureTrip(session, config, seed, turnCount)))));
    }
    const humanTurnCount = reportTurns(configText, trips);
    if (showBreakdown) reportBreakdown(trips, humanTurnCount);
  }
});
