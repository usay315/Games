// クイズを出して、答えを受け取る：クイズのマスと、カラッポンのいたずらを防ぐクイズ。
// クイズ大会は party.js、問題を作る処理は quiz.js にある
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { createQuiz } from './quiz.js';
import { rememberQuiz } from './state.js';

const QUIZ = CONFIG.quiz;
// 賞金の倍率。年のニュースのクイズ大会の年と、ものしりブックを使ったとき
const QUIZ_YEAR_RATE = 2;
const STUDY_BOOK_RATE = 3;

export function createQuizTurn(context) {
  const { state, board, emit, yearsPassed, changeMoney } = context;

  // why は、マスのクイズなら tile、カラッポンを防ぐクイズなら pest
  function ask(playerIndex, why) {
    const quiz = createQuiz(board, state, state.players[playerIndex]);
    rememberQuiz(state, quiz);
    state.pend = { q: quiz, why };
    state.phase = 'quiz';
    emit('quiz', { p: playerIndex, why });
  }

  // 賞金の倍率。間違えたときは 1
  function prizeRate(playerIndex, isCorrect) {
    if (!isCorrect) return 1;
    const newsRate = state.news?.id === 'quizcup' ? QUIZ_YEAR_RATE : 1;
    const studyRate = state.players[playerIndex].fx.study ? STUDY_BOOK_RATE : 1;
    const friendRate = 1 + CONFIG.friend.quiz * context.friends.countWithPower(playerIndex, 'quiz');
    return newsRate * studyRate * friendRate;
  }

  function payPrize(playerIndex, isCorrect) {
    const rate = prizeRate(playerIndex, isCorrect);
    if (isCorrect) delete state.players[playerIndex].fx.study;
    const amount = isCorrect ? QUIZ.right + QUIZ.perYear * yearsPassed() : QUIZ.wrong;
    changeMoney(playerIndex, roundToTen(amount * rate), isCorrect ? 'quizOk' : 'quizNg', { x: rate });
  }

  function answer({ choice }) {
    const playerIndex = state.turn;
    const player = state.players[playerIndex];
    const { q: quiz, why } = state.pend;
    const isCorrect = choice === quiz.answer;
    if (isCorrect) player.quizOk++;
    else player.quizNg++;
    emit('answer', { p: playerIndex, ok: isCorrect, choice, q: quiz, why });
    state.pend = null;
    if (isCorrect) context.trip.countForMission(playerIndex, 'quiz');
    if (why === 'pest') {
      context.pest.actAfterQuiz(playerIndex, isCorrect);
      context.turn.passToNext();
      return;
    }
    payPrize(playerIndex, isCorrect);
    context.turn.finish(playerIndex);
  }

  return { ask, answer };
}
