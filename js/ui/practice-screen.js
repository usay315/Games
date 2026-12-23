// 練習メニューの画面。練習そのものは js/game/practice-match.js
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { icon } from '../icons.js';
import { $ } from '../dom.js';
import { startPractice } from '../game/practice-match.js';
import { record } from '../game/profile.js';
import { stage, targets } from '../game/scene-setup.js';
import { sel, saveSel } from '../game/selection.js';
import { G } from '../game/state.js';
import { gearBtn, gearPop } from './gear-popup.js';
import { charButtons } from './me-picker.js';
import { screens, clearCourt } from './screen-flow.js';

// 練習相手のキャラ。自分と同じになるときは、代わりのキャラにする
export const partnerKey = () => (sel.me === CONFIG.practice.partner ? CONFIG.practice.alt : CONFIG.practice.partner);
// 読みこみ中のコートの数。0 になるまで、練習のボタンを待ちの表示にする
export let practiceLoading = 0;
function paintPractice() {
  const partner = CHARACTERS[partnerKey()].name;
  $('bestTarget').textContent = record.target ? `ハイスコア ${record.target}点` : 'まだ きろく なし';
  $('bestRally').textContent = record.rally ? `ベスト ${record.rally}回` : 'まだ きろく なし';
  $('practiceTargetSub').textContent =
    `${partner}の ボールを 打って マトに 当てよう（${CONFIG.practice.target.balls}球）`;
  $('practiceRallySub').textContent = `${partner}と いっしょに 長く つづけよう`;
  $('practiceTutSub').textContent =
    record.tutAt && !record.tutDone ? 'つづきから：サーブ・ミラクル' : `${partner}が 1つずつ 教えるよ（5分 くらい）`;
  $('bestTut').innerHTML = record.tutDone ? `${icon('beginner')} クリア！` : '';
  $('practiceMe').innerHTML = charButtons(sel.me) + gearBtn();
  for (const b of document.querySelectorAll('[data-practice]')) b.classList.toggle('wait', practiceLoading > 0);
}

export function enterPractice() {
  if (G.match || G.phase !== 'title') clearCourt();
  practiceLoading++;
  stage.set({ court: 'hard', weather: 'sunny' }).finally(() => {
    practiceLoading--;
    if (screens.current === 'practice') paintPractice();
  });
  // 画面の後ろに見えるコートに、マトを並べておく
  targets.reset();
  targets.show(true);
  paintPractice();
}

export function initPracticeScreen() {
  $('practiceMe').onclick = (e) => {
    if (e.target.closest('[data-gearopen]')) {
      gearPop.open();
      return;
    }
    const b = e.target.closest('[data-k]');
    if (!b) return;
    sel.me = b.dataset.k;
    saveSel();
    paintPractice();
  };
  $('practice').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-practice]');
    if (!b || screens.current !== 'practice') return;
    await stage.ready;
    if (screens.current === 'practice') startPractice(b.dataset.practice);
  });
}
