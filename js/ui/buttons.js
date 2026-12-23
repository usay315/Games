// 画面のボタンに共通の処理（音、試合の長さ、いどうアシスト）
import { initSound, sfx } from '../sound.js';
import { soundOf } from '../uifx.js';
import { $ } from '../dom.js';
import { G, play } from '../game/state.js';
import { updateHud } from './hud.js';
import { screens } from './screen-flow.js';

export function initButtons() {
  for (const b of document.querySelectorAll('[data-format]')) {
    b.addEventListener('click', () => {
      play.nextFormat = b.dataset.format;
      screens.go('stage');
    });
  }
  // ボタンの音（タイトル・メニュー・試合のあと…）。さわったときに音の準備もする（iPad はタップの中で音を始める決まり）
  for (const id of [
    'title',
    'menu',
    'free',
    'stage',
    'tower',
    'cup',
    'surv',
    'practice',
    'zukan',
    'capsule',
    'shop',
    'my',
    'help',
    'settings',
    'over',
    'quitAsk',
    'gearPop',
    'backBtn',
  ]) {
    $(id).addEventListener(
      'click',
      (e) => {
        const btn = e.target.closest('button, summary');
        if (!btn) return;
        initSound();
        sfx[soundOf(btn)](); // 決める・もどる・切りかえ・そのほか（js/uifx.js）
        if (
          G.phase === 'title' &&
          !e.target.closest('[data-format], #stageGo, #towerGo, #cupGo, #survGo, [data-practice]')
        ) {
          sfx.bgm('menu');
        } // メニューの BGM（ファイルがあれば）
      },
      true,
    );
  }
  $('assistBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    G.assist = !G.assist;
    updateHud();
  });
}
