// 試合をやめるときの確認
import { initSound, sfx } from '../sound.js';
import { $ } from '../dom.js';
import { G, play, PLAYING } from '../game/state.js';
import { returnTicket } from './me-picker.js';
import { screens, clearCourt } from './screen-flow.js';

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
    if (play.tower) {
      returnTicket(play.towerTicket);
      play.towerTicket = null;
    } // タワーの へんしんチケット：おわらずに やめたら もどす（トーナメント・サバイバルは つづきが ある ので そのまま）
    $('shotBtns').style.display = 'none';
    clearCourt();
    $('warn').className = '';
    sfx.bgm('menu');
    screens.go(play.tower ? 'tower' : play.cup ? 'cup' : play.surv ? 'surv' : play.practice ? 'practice' : 'menu'); // タワーの試合は タワーの地図へ・トーナメントは やぐらへ・サバイバルは サバイバルへ（同じ 相手の まま）・れんしゅうは れんしゅうへ
  });
}
