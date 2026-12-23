// 画面のボタンに共通の処理。押したときの音、メニューの BGM、試合の長さの選択、いどうアシストの切りかえ
import { initSound, sfx } from '../sound.js';
import { soundOf } from '../uifx.js';
import { $ } from '../dom.js';
import { G, play } from '../game/state.js';
import { updateHud } from './hud.js';
import { screens } from './screen-flow.js';

// 押したときに音を鳴らす場所の id。画面と小窓と「もどる」ボタン
const SOUND_AREAS = [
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
];

export function initButtons() {
  for (const b of document.querySelectorAll('[data-format]')) {
    b.addEventListener('click', () => {
      play.nextFormat = b.dataset.format;
      screens.go('stage');
    });
  }
  // capture で受けて、それぞれのボタンの処理より先に音を鳴らす。
  // iPad はタップの処理の中でしか音を始められないので、音の準備もここで行う
  for (const id of SOUND_AREAS) {
    $(id).addEventListener(
      'click',
      (e) => {
        const btn = e.target.closest('button, summary');
        if (!btn) return;
        initSound();
        sfx[soundOf(btn)](); // ok・back・toggle・tap のどれか
        // 試合や練習を始めるボタンでなければ、メニューの BGM を流す
        if (
          G.phase === 'title' &&
          !e.target.closest('[data-format], #stageGo, #towerGo, #cupGo, #survGo, [data-practice]')
        ) {
          sfx.bgm('menu');
        }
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
