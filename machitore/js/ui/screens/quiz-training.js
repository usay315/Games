// クイズとっくんの画面。10問を続けて出す。前にまちがえた問題は createQuiz が優先して出す
import { createGame } from '../../rules/engine.js';
import { createQuiz } from '../../rules/quiz.js';
import { checkMedals } from '../../save/medals.js';
import { addQuiz, quizLog, weakQuestions } from '../../save/quiz-log.js';
import { countUp } from '../../save/records.js';
import { store } from '../../save/storage.js';
import { sfx } from '../../sound/effects.js';
import { $, $$, sheet, toast } from '../dom.js';
import { MAP_CHOICES } from '../map-names.js';
import { loadMapShape } from '../map-svg.js';
import { quizPanel } from '../panels/quiz.js';
import { onSegment, segmentButtons, optionRow } from '../segment-buttons.js';
import { handleClicks, loadMapData, showScreen, topBar } from './screen-base.js';
import { QUIZ_LEVELS } from './setup-view.js';

const QUESTION_COUNT = 10;

function trainingHTML(choice) {
  const { ok, ng } = quizLog();
  const answered = ok + ng;
  const rows = [
    `<p class="ctr" style="margin:.2em">${QUESTION_COUNT}{問|もん} つづけて チャレンジ。まえに まちがえた {問題|もんだい}が また 出るよ。</p>`,
    optionRow('マップ', segmentButtons('map', MAP_CHOICES, choice.map)),
    optionRow('むずかしさ', segmentButtons('lv', QUIZ_LEVELS, choice.lv)),
    answered ? optionRow('いままでの せいせき', `<b class="okT">${ok}／${answered} {問|もん} せいかい</b>`) : '',
    optionRow('もう{一度|いちど} 出る {問題|もんだい}', '<b id="weakN"></b>'),
    '<div class="row"><button class="btn red big" data-start>はじめる</button></div>',
  ].join('');
  return `${topBar('❓ クイズとっくん')}<div class="box" style="max-width:36em;width:100%">${rows}</div>`;
}

// 10問を出す。正解の数と、まちがえた問題を返す
async function askQuestions({ map, lv: level }) {
  const mapData = await loadMapData(map);
  const geo = await loadMapShape(map);
  const game = createGame(mapData, {
    players: [{ char: 'yu', name: '', human: true, quizLv: level, weak: weakQuestions(map, level) }],
  });
  const { board, state } = game;
  let correctCount = 0;
  const missed = [];
  for (let i = 0; i < QUESTION_COUNT; i++) {
    const quiz = createQuiz(board, state, state.players[0]);
    state.asked.push(quiz.key);
    const count = `${i + 1}／${QUESTION_COUNT}　◎${correctCount}`;
    const panel = quizPanel($('#panel'), game, quiz, { geo, count });
    const answer = await panel.ask();
    const isCorrect = answer === quiz.answer;
    if (isCorrect) correctCount++;
    else missed.push(quiz);
    addQuiz(map, level, quiz, isCorrect);
    await panel.reveal(answer, isCorrect);
    panel.close();
  }
  return { correctCount, missed };
}

function praiseFor(correctCount) {
  if (correctCount >= 9) return '🏆 すごい！';
  if (correctCount >= 6) return '🎉 いいね！';
  return '💪 また やろう！';
}

function openTrainingResult(go, { correctCount, missed }) {
  const reasons = missed.map((quiz) => `<div class="fact"><span>${quiz.why}</span></div>`).join('');
  const review = missed.length
    ? `<p class="ctr sub">まちがえた {問題|もんだい}は、また あとで 出るよ。もう{一度|いちど} 見て おこう</p>${reasons}`
    : '';
  const buttons = `<button class="btn" data-snd="back">おわる</button><button class="btn red">もう ${QUESTION_COUNT}{問|もん}</button>`;
  const result = sheet(
    $('#panel'),
    `<h2 class="ctr">${praiseFor(correctCount)} ${QUESTION_COUNT}{問|もん}中 ${correctCount}{問|もん} せいかい</h2>${review}<div class="row">${buttons}</div>`,
  );
  const [endButton, againButton] = $$('button', result.el);
  endButton.onclick = () => {
    result.close();
    showQuizTraining(go);
  };
  againButton.onclick = () => {
    result.close();
    showQuizTraining(go);
    $('#screen [data-start]').click();
  };
}

export function showQuizTraining(go) {
  const choice = store.get('train', { map: 'japan', lv: 1 });
  const screen = showScreen(trainingHTML(choice), 'solid');
  const showWeakCount = () => {
    $('#weakN').textContent = `${weakQuestions(choice.map, choice.lv).length}こ`;
  };
  showWeakCount();
  onSegment(screen, (key, value) => {
    choice[key] = key === 'lv' ? Number(value) : value;
    store.set('train', choice);
    showWeakCount();
  });
  handleClicks(screen, {
    '[data-go]': () => go('title'),
    '[data-start]': async () => {
      const result = await askQuestions(choice);
      if (!result.missed.length) countUp('perfect');
      sfx.star();
      openTrainingResult(go, result);
      for (const medal of checkMedals()) toast(`🏅 <b>メダル</b> ${medal.icon} ${medal.name}`, 2600);
    },
  });
}
