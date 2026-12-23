// クイズを1問ずつ作る。問題は地図のデータからその場で作るので、データを足せばクイズも増える。
//
// 問題の形：{ key, kind, text, choices: [文], answer: 正解の番号, why: 答えの説明 }
// 種類によって、shape（都道府県や国の id）、flag（国の ISO コード）、pins（まちの id の配列）、photo（まちの id）が付く。
//
// 種類ごとの問題は quiz-places.js（地理）、quiz-shops.js（店）、quiz-math.js（計算）
import { CONFIG } from '../config.js';
import { MATH_QUIZZES } from './quiz-math.js';
import { PLACE_QUIZZES } from './quiz-places.js';
import { SHOP_QUIZZES, askStory } from './quiz-shops.js';
import { nextRandom, pickOne, pickWeighted } from './random.js';

export { withKana } from './quiz-question.js';

const QUIZZES = { ...PLACE_QUIZZES, ...SHOP_QUIZZES, ...MATH_QUIZZES };
export const QUIZ_KINDS = Object.keys(QUIZZES);

// 地図とむずかしさ（1〜3）ごとの、種類の出やすさ。並び順は、乱数から種類を決めるときに使うので変えない
const KIND_WEIGHTS = {
  japan: {
    1: { famous: 4, landmark: 3, shape: 2, locate: 3, region: 1, north: 2, season: 2, payback: 1, rest: 2, big: 2 },
    2: {
      famous: 4,
      landmark: 2,
      shape: 3,
      locate: 3,
      capital: 3,
      region: 2,
      north: 2,
      season: 2,
      payback: 2,
      rest: 1,
      big: 1,
    },
    3: { famous: 4, landmark: 1, shape: 4, locate: 3, capital: 4, north: 3, season: 2, payback: 1 },
  },
  world: {
    1: { flag: 5, landmark: 3, locate: 3, famous: 3, region: 2, hello: 2, rest: 2, big: 2 },
    2: { flag: 4, landmark: 2, capital: 2, locate: 3, famous: 3, region: 2, hello: 2, shape: 2, north: 1, payback: 2 },
    3: { flag: 4, landmark: 1, capital: 5, locate: 3, famous: 3, shape: 3, hello: 2, north: 2 },
  },
};

// 前に間違えた問題があるとき、そこから出す割合
const REVIEW_CHANCE = 0.34;
const REVIEW_TRIES = 6; // 復習の問題を作ろうとする回数
const MAX_TRIES = 40;
const REPEAT_AFTER_TRIES = 25; // これより多く失敗したら、この対戦で出した問題でもよいことにする

// player に出す問題を1つ作る。onlyKind を渡すと、その種類だけから作る。
// むずかしさ（player.quizLv）はプレイヤーごとに違うので、年の離れた人どうしでも公平に遊べる。
// player.weak は前に間違えた問題の key、player.why は聞いた店の話の key の配列
export function createQuiz(board, state, player, onlyKind = null) {
  const level = player.quizLv || 2;
  const areaIds = new Set(board.townIds.map((id) => board.towns[id].area));
  const areas = [...areaIds].map((id) => board.areas[id]);

  const reviewKey = onlyKind ? null : pickReviewKey(state, player);
  if (!onlyKind && !reviewKey && player.why?.length && nextRandom(state) < CONFIG.story.quizChance) {
    const question = askStory(board, state, player);
    if (question) return question;
  }
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    let question;
    if (reviewKey && tries < REVIEW_TRIES) {
      question = createReview(board, state, level, areas, player, reviewKey);
    } else {
      const kind = onlyKind || pickKind(state, KIND_WEIGHTS[board.id][level]);
      question = QUIZZES[kind](board, state, level, areas, player);
    }
    if (!question) continue;
    const mayRepeat = tries > REPEAT_AFTER_TRIES;
    if (mayRepeat || !state.asked.includes(question.key)) return question;
  }
  return MATH_QUIZZES.big(board, state, 1) || MATH_QUIZZES.rest(board, state, 1);
}

// 前に間違えて、この対戦ではまだ出していない問題の key。復習しない回なら null
function pickReviewKey(state, player) {
  const weakKeys = (player.weak || []).filter((key) => !state.asked.includes(key));
  if (!weakKeys.length || nextRandom(state) >= REVIEW_CHANCE) return null;
  return pickOne(state, weakKeys);
}

// key が表す問題を、もう一度作る。key の先頭は種類で、地理の問題なら次が都道府県（国）の id
function createReview(board, state, level, areas, player, key) {
  const [kind, areaId] = key.split(':');
  if (kind === 'why') return askStory(board, state, player, key.slice('why:'.length));
  if (!QUIZZES[kind]) {
    // 今はない種類なら、いちばん出やすい種類から作る
    const [firstKind] = Object.keys(KIND_WEIGHTS[board.id][level]);
    return QUIZZES[firstKind](board, state, level, areas, player);
  }
  const area = areas.find(({ id }) => id === areaId);
  return QUIZZES[kind](board, state, level, area ? [area] : areas, player);
}

const pickKind = (state, weights) => pickWeighted(state, Object.entries(weights), ([, weight]) => weight)[0];
