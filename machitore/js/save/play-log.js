// 遊びの記録。どこで迷ったか、何を読んだかを数にして、保護者が設定の画面で見られるようにする。
// 新しい LOGS_KEPT 回分をこの端末（machitore.watch）にだけ残し、どこにも送らない。名前はキャラの名前だけを使う。
// 見る項目とめやすの理由は docs/machitore/plan.md の「子どもテストで見ること」にある
import { CONFIG } from '../config.js';
import { withoutKana } from '../kana.js';
import { formatDay, store } from './storage.js';

export const LOGS_KEPT = 5;
// 1つの行動にかかった時間の上限（秒）。これより長いときは、席を立ったとみなす
export const MAX_STEP_SECONDS = 180;
// 店の話を1回読んだ時間の上限（秒）
const MAX_READ_SECONDS = 60;
// 考えた時間を手番ごとに残すのは、最初のこの回数だけ
const FIRST_TURNS = 3;
// この月数を過ぎるまでは、月ごとの割合にばらつきが大きいので評価しない
const MIN_MONTHS = 6;

const average = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const roundToTenth = (value) => Math.round(value * 10) / 10;
const secondsOf = (ms) => Math.min(MAX_STEP_SECONDS, ms / 1000);

/**
 * 保存する記録。前の記録も読めるように、項目の名前と形を変えない。
 * @typedef {object} PlayLogData
 * @property {string} id 地図と乱数の種。続きから始めても同じになる
 * @property {string} d 始めた日
 * @property {string} map
 * @property {number} years 遊ぶ長さ（年）
 * @property {string} far 目的地までの道の長さの設定
 * @property {number} sec 遊んだ時間（秒）
 * @property {number} goals 目的地に着いた回数。全員の合計
 * @property {number} months 進んだ月数
 * @property {boolean} over 最後まで遊んだか
 * @property {[number, number]} note 新しい遊びの説明を出した回数と、読まずに先へ進んだ回数
 * @property {PlayerLogData[]} p
 *
 * @typedef {object} PlayerLogData
 * @property {number} i プレイヤーの番号
 * @property {string} c キャラ
 * @property {string} n 名前
 * @property {boolean} h 人か（false なら CPU）
 * @property {number[]} first 最初の手番で考えた時間（秒）
 * @property {number} turns 手番の数
 * @property {number} sec 考えた時間の合計（秒）
 * @property {number} why 店の話を開いた回数
 * @property {number} read 店の話を読んだ時間の合計（秒）
 * @property {number} fast 店の話をすぐに閉じた回数
 * @property {number} pest カラッポンが付いていた手番の数
 */

// 新しい順に並んだ記録
export const playLogs = () => store.get('watch', []);

const newPlayerLog = (player) => ({
  i: player.i,
  c: player.char,
  n: player.name,
  h: !!player.human,
  first: [],
  turns: 0,
  sec: 0,
  why: 0,
  read: 0,
  fast: 0,
  pest: 0,
});

const newLog = (id, state, day) => ({
  id,
  d: formatDay(day),
  map: state.map,
  years: state.opts.years,
  far: state.opts.far || 'normal',
  sec: 0,
  goals: 0,
  months: 0,
  over: false,
  note: [0, 0],
  p: state.players.map(newPlayerLog),
});

// 1回の対戦を記録する。続きから始めたときは、前の記録に足していく。isSaved が false なら端末に残さない
export function createPlayLog(state, { day = new Date(), isSaved = true } = {}) {
  const id = `${state.map}:${state.seed}`;
  const log = playLogs().find((saved) => saved.id === id) || newLog(id, state, day);
  let currentStory = null; // 開いている店の話（{ playerIndex, openedAt }）
  let turn = null; // いまの手番（{ playerIndex, seconds }）

  function save() {
    log.sec = roundToTenth(log.sec);
    for (const player of log.p) {
      player.sec = roundToTenth(player.sec);
      player.read = roundToTenth(player.read);
    }
    if (!isSaved) return;
    const others = playLogs().filter((saved) => saved.id !== id);
    store.set('watch', [log, ...others].slice(0, LOGS_KEPT));
  }

  // 店の話を閉じた。now は performance.now() の値
  function closeStory(now) {
    if (!currentStory) return;
    const seconds = Math.min(MAX_READ_SECONDS, (now - currentStory.openedAt) / 1000);
    const player = log.p[currentStory.playerIndex];
    player.read += seconds;
    if (seconds < CONFIG.playLog.quick) player.fast++;
    currentStory = null;
  }

  return {
    data: log,
    save,
    closeStory,
    // 手番の始まり
    startTurn(playerIndex, state) {
      turn = { playerIndex, seconds: 0 };
      log.months = state.round;
      log.years = state.opts.years;
      const player = log.p[playerIndex];
      player.h = !!state.players[playerIndex].human;
      if (!player.h) return;
      player.turns++;
      if (state.pest.on === playerIndex) player.pest++;
    },
    // さいころや行き先を決めるのに、人が考えた時間
    addThinkingTime(playerIndex, ms) {
      const seconds = secondsOf(ms);
      log.p[playerIndex].sec += seconds;
      if (turn?.playerIndex === playerIndex) turn.seconds += seconds;
    },
    // 行き先が決まり、手番で考えることが終わった
    endTurn() {
      const player = turn && log.p[turn.playerIndex];
      if (player?.h && turn.seconds > 0 && player.first.length < FIRST_TURNS) {
        player.first.push(roundToTenth(turn.seconds));
      }
      turn = null;
    },
    // 店の話を開いた
    openStory(playerIndex, now) {
      closeStory(now);
      log.p[playerIndex].why++;
      currentStory = { playerIndex, openedAt: now };
    },
    // 新しい遊びの説明を出した。isQuick は、読まずに先へ進んだか
    addExplanation(isQuick) {
      log.note[0]++;
      if (isQuick) log.note[1]++;
    },
    // だれかが目的地に着いた
    addGoal() {
      log.goals++;
    },
    // 遊んだ時間
    addPlayTime(ms) {
      log.sec += secondsOf(ms);
    },
    // 最後まで遊んだ
    finish() {
      log.over = true;
      save();
    },
  };
}

// 記録を項目ごとにめやすと比べる。ok はめやすの中か、todo は外れたときに勧めること
export function advise(log) {
  const humans = log.p.filter((player) => player.h);
  if (!humans.length) return [];
  return [goalAdvice(log), firstTurnsAdvice(humans), pestAdvice(log, humans), storyAdvice(humans), noteAdvice(log)]
    .filter(Boolean)
    .map((advice) => ({ ...advice, todo: advice.ok ? '' : advice.todo }));
}

function goalAdvice(log) {
  if (log.months < MIN_MONTHS) return null;
  const [min, max] = CONFIG.playLog.goal;
  const monthsPerGoal = roundToTenth(log.months / Math.max(1, log.goals));
  return {
    icon: '🚩',
    name: 'もくてきちに {着|つ}くまで',
    val: `1回 ${monthsPerGoal}か月（${log.goals}回）`,
    ok: monthsPerGoal >= min && monthsPerGoal <= max,
    todo: monthsPerGoal > max ? 'もくてきちまでの 道を「ちかい」に' : 'もくてきちまでの 道を「とおい」に',
  };
}

function firstTurnsAdvice(humans) {
  const measured = humans.filter((player) => player.first.length);
  if (!measured.length) return null;
  const slowest = Math.max(...measured.map((player) => average(player.first)));
  return {
    icon: '🎲',
    name: 'さいしょの 3手',
    val: measured.map((player) => `${player.n} ${Math.round(average(player.first))}びょう`).join('・'),
    ok: slowest <= CONFIG.playLog.first,
    todo: 'タイトルの「れんしゅう」を 先に あそぶ',
  };
}

function pestAdvice(log, humans) {
  if (log.months < MIN_MONTHS) return null;
  const highestShare = Math.max(...humans.map((player) => player.pest / Math.max(1, player.turns)));
  return {
    icon: '👛',
    name: 'カラッポンと いっしょの 月',
    val: humans.map((player) => `${player.n} ${player.pest}か月`).join('・'),
    ok: highestShare <= CONFIG.playLog.pest,
    todo: 'カラッポンを「やさしい」に',
  };
}

function storyAdvice(humans) {
  const openedCount = humans.reduce((sum, player) => sum + player.why, 0);
  const readSeconds = humans.reduce((sum, player) => sum + player.read, 0);
  const secondsPerStory = openedCount ? readSeconds / openedCount : 0;
  return {
    icon: '💡',
    name: '「なぜ ここ？」を 読んだ',
    val: openedCount ? `${openedCount}回・1回 ${roundToTenth(secondsPerStory)}びょう` : '0回',
    ok: openedCount > 0 && secondsPerStory >= CONFIG.playLog.read,
    todo: 'せっていの「よみ上げ」を「ゆっくり」に',
  };
}

function noteAdvice(log) {
  const [shownCount, skippedCount] = log.note;
  if (!shownCount) return null;
  return {
    icon: '📌',
    name: '新しい {遊|あそ}びの せつめい',
    val: `${shownCount}回の うち ${skippedCount}回は すぐ 先へ`,
    ok: skippedCount / shownCount <= CONFIG.playLog.skip,
    todo: 'えんしゅつを「みじかく」に',
  };
}

export const minutes = (log) => Math.max(1, Math.round(log.sec / 60));

// コピー用の文。ふりがなは付けない
export function playLogText(log) {
  const map = log.map === 'world' ? '世界' : '日本';
  const status = log.over ? '' : '・とちゅう';
  const title = `遊びの ようす（${map}・${log.years}年・${log.d}・${minutes(log)}分${status}）`;
  const lines = advise(log).map((advice) => {
    const todo = advice.ok ? '' : ` → ${withoutKana(advice.todo)}`;
    return `${withoutKana(advice.name)}：${advice.val}${todo}`;
  });
  return [title, ...lines].join('\n');
}
