// 試合を途中でやめるときの確認。開いている間は試合を止める
import { initSound, sfx } from '../sound.js';
import { $ } from '../dom.js';
import { G, play, PLAYING } from '../game/state.js';
import { returnTicket } from './me-picker.js';
import { screens, clearCourt } from './screen-flow.js';

// 遊んでいたモードの画面。トーナメントとサバイバルは、もどってから同じ相手と続けられる
function modeScreen() {
  if (play.tower) return 'tower';
  if (play.cup) return 'cup';
  if (play.surv) return 'surv';
  return play.practice ? 'practice' : 'menu';
}

export function initQuitDialog() {
  $('quitBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!PLAYING.includes(G.phase)) return;
    initSound();
    sfx.tap();
    G.paused = true;
    $('quitAsk').style.display = 'flex';
  });
  $('quitNo').addEventListener('click', () => {
    $('quitAsk').style.display = 'none';
    G.paused = false;
  });
  $('quitYes').addEventListener('click', () => {
    $('quitAsk').style.display = 'none';
    // タワーの試合を途中で終えるときは、へんしんチケットを返す
    // トーナメントとサバイバルは続きから遊べるので、返さない
    if (play.tower) {
      returnTicket(play.towerTicket);
      play.towerTicket = null;
    }
    $('shotBtns').style.display = 'none';
    clearCourt();
    $('warn').className = '';
    sfx.bgm('menu');
    screens.go(modeScreen());
  });
}
