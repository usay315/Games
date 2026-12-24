// CPU の考え方：いまの場面で選ぶ行動を1つ決める。
// 強さは3段階で、CONFIG.cpu の割合で決まる。弱い CPU は、良い行動をときどき選ばない。
// 買い物（cpu-shop.js）、行き先（cpu-move.js）、カプセル（cpu-items.js）は別のファイルに分けている
import { CHARACTERS } from '../characters.js';
import { CONFIG } from '../config.js';
import { mostCommonIndex } from './capsules.js';
import { chooseItem } from './cpu-items.js';
import { chooseDestination } from './cpu-move.js';
import { chooseShopping } from './cpu-shop.js';
import { distancesFrom } from './paths.js';

// 目的地がなぞなぞのとき、いくつ目のヒントで場所が分かることにするか
const HINTS_TO_KNOW_GOAL = { hard: 1, normal: 2, easy: 3 };
// 空港から飛ぶのは、目的地にこの歩数より近づけて、値段の FARE_MARGIN 倍より多くお金があるときだけ
const STEPS_WORTH_FLYING = 6;
const FARE_MARGIN = 2.5;
// お金を渡すのは、持ち金がこれより多いときだけ。相手のマイナスを埋めて、少し足す
const RICH_ENOUGH_TO_GIVE = 1500;
const GIVE_LIMIT = 500;
const GIVE_EXTRA = 100;

const skillOf = (player) => CONFIG.cpu[player.level] || CONFIG.cpu.normal;

/**
 * 行動を決めるときに使う、いまの状況。
 *
 * @typedef {object} CpuView
 * @property {object} game createGame の結果
 * @property {() => number} rand 0以上1未満の乱数。対戦の乱数（state.seed）とは別にする
 * @property {object} options いまできる行動（game.options の結果）
 * @property {import('./state.js').PlayerState} player 手番のプレイヤー
 * @property {{ plan: number, buy: number, quiz: number, item: number }} skill 強さ。CONFIG.cpu の1つ
 * @property {string} [favorite] 好きな店の種類。買いたがる
 * @property {boolean} hasPest カラッポンがくっついているか
 * @property {boolean} knowsGoal 目的地の場所が分かっているか
 * @property {Int16Array | null} goalDistance 目的地から各マスまでの歩数。目的地が決まる前は null
 * @property {number} monthsLeft 対戦の残りの月
 */

/** @returns {CpuView} */
function createView(game, rand) {
  const { state, board } = game;
  const player = state.players[state.turn];
  const hasGoal = state.goal >= 0;
  const hintsToKnow = HINTS_TO_KNOW_GOAL[player.level] ?? HINTS_TO_KNOW_GOAL.easy;
  return {
    game,
    rand,
    options: game.options(),
    player,
    skill: skillOf(player),
    favorite: CHARACTERS[player.char]?.like,
    hasPest: state.pest.on === player.i,
    knowsGoal: hasGoal && (game.goalKnown() || state.hints >= hintsToKnow),
    goalDistance: hasGoal ? distancesFrom(board, state.goal) : null,
    monthsLeft: state.opts.years * 12 - state.round,
  };
}

// 強さで決まる割合で正解する。間違えるときは、正解のほかから選ぶ
function answerQuiz(quiz, skill, rand) {
  const count = quiz.choices.length;
  if (rand() < skill.quiz) return { type: 'answer', choice: quiz.answer };
  return { type: 'answer', choice: (quiz.answer + 1 + Math.floor(rand() * (count - 1))) % count };
}

function chooseFlight({ options, player, skill, rand }) {
  const [best] = options.ports
    .filter(({ can, left }) => can && left != null && options.now - left >= STEPS_WORTH_FLYING)
    .filter(({ price }) => player.money > price * FARE_MARGIN)
    .sort((a, b) => a.left - b.left);
  return best && rand() < skill.item ? { type: 'flyto', node: best.node } : { type: 'flyto' };
}

// 協力する遊びで、持ち金がマイナスのプレイヤーを助ける
function chooseGift({ game, options, player }) {
  if (!options.give || player.money <= RICH_ENOUGH_TO_GIVE) return null;
  const poorPlayer = game.state.players.find((other) => other.i !== player.i && other.money < 0);
  if (!poorPlayer) return null;
  return { type: 'give', target: poorPlayer.i, v: Math.min(GIVE_LIMIT, GIVE_EXTRA - poorPlayer.money) };
}

// さいころを振る前：天気に備える、お金を渡す、カプセルを使う。どれもしなければさいころを振る
function chooseBeforeRoll(view) {
  const { options, player, skill, rand } = view;
  if (options.prep?.can && rand() < 0.3 + skill.item * 0.7 && !player.items.includes('roof')) {
    return { type: 'prep' };
  }
  return chooseGift(view) || chooseItem(view) || { type: 'roll' };
}

const CHOOSERS = {
  start: () => ({ type: 'start' }),
  roll: chooseBeforeRoll,
  move: chooseDestination,
  shop: chooseShopping,
  quiz: ({ options, skill, rand }) => answerQuiz(options.q, skill, rand),
  // クイズ大会で答えるのは、手番のプレイヤーとは限らない
  cup: ({ game, options, rand }) => answerQuiz(options.q, skillOf(game.state.players[options.who]), rand),
  airport: chooseFlight,
  janken: ({ rand }) => ({ type: 'janken', a: Math.floor(rand() * 3) }),
  discard: ({ options }) => ({ type: 'discard', index: mostCommonIndex(options.items) }),
};

// 手番のプレイヤーの行動を決めて返す。対戦が終わっていれば null。
// 人のプレイヤーに代わって選ぶときも使う（画面の自動進行、テスト、道具）
export function chooseAction(game, rand = Math.random) {
  const choose = CHOOSERS[game.state.phase];
  return choose ? choose(createView(game, rand)) : null;
}
