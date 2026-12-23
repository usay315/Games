// 画面の一覧と、行き来するときの準備・片づけ。切りかえのしくみは js/screens.js
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { createScreens } from '../screens.js';
import { $ } from '../dom.js';
import { setHap, hideHapBand } from '../game/happening.js';
import { fx, bus, trajectory, specials, targets, bossMarks, showcase } from '../game/scene-setup.js';
import { windTo } from '../game/shot.js';
import { G, flow, ball } from '../game/state.js';
import { enterCapsule, exitCapsule } from './capsule-screen.js';
import { refreshPicker } from './char-select.js';
import { enterCup, stopCupAnim } from './cup-screen.js';
import { gearPop } from './gear-popup.js';
import { helpAt, helpTab } from './help-screen.js';
import { tourStop } from './menu-tour.js';
import { enterMy, exitMy } from './my-screen.js';
import { tutorial } from './navigator.js';
import { enterPractice } from './practice-screen.js';
import { preview } from './preview.js';
import { trophiesNow } from './rewards.js';
import { buildSettings } from './settings-screen.js';
import { enterShop, exitShop } from './shop-screen.js';
import { enterStage } from './stage-select.js';
import { enterSurv } from './survival-screen.js';
import { enterTower } from './tower-screen.js';
import { zukan, enterZukan } from './zukan-screen.js';
import { closeMidPracticePrompt } from './tutorial-dialog.js';
import { enterMenu } from './menu-screen.js';

// 最初の画面を出したか。最初だけは、カメラの移動と効果音をつけない
let screensShown = false;
export let screens;

// コートの片づけ。試合を途中で終えたときと、結果の画面からほかの画面へ移るときに呼ぶ
export function clearCourt() {
  windTo(null);
  G.match = null;
  G.phase = 'title';
  G.next = null;
  G.closeUp = null;
  G.paused = false;

  hideHapBand();
  // ハプニングで変わった重力や風も、元にもどる
  setHap(null);
  G.festa = false;

  G.boss = null;
  G.bossCrit = false;
  G.bossZone = false;
  bossMarks.show(false);
  document.body.classList.remove('bossing', 'bossShow');

  G.practice = null;
  targets.show(false);
  document.body.classList.remove('practicing', 'tutoring');
  tutorial.stop();
  closeMidPracticePrompt();

  // 必殺ショットと、カウンターのスローの演出
  G.special = false;
  G.specialBy = null;
  fx.setSpecial(false);
  specials.clear();
  G.counter = false;
  G.ccam = null;
  G.timeScale = 1;
  G.slowTimer = 0;
  G.slowNext = null;
  G.spUp = null;
  $('spLines').className = '';

  ball.p.set(0, -10, 0);
  ball.v.set(0, 0, 0);
  trajectory.clear();
  bus.emit('reset');
}

// 画面が切りかわるときの、カメラの移動と効果音。wiped は、画面をおおう切りかえだったか（音は別に鳴る）
function onScreenChange(name, prev, { wiped }) {
  if (!screensShown) {
    screensShown = true;
    return;
  }
  if (name === 'over') return; // 得点のカメラのまま見せる
  flow.swoop = CONFIG.screens.swoop;
  if (!wiped) sfx.swoosh();
}

// Esc キー。小窓が開いていれば閉じ、メニューなら前の画面へもどり、試合中なら「やめる？」を出す
function onEscape(e) {
  if (e.code !== 'Escape') return;
  if ($('gearPop').style.display === 'flex') gearPop.close();
  else if ($('quitAsk').style.display === 'flex') $('quitNo').click();
  else if (screens.current) screens.back();
  else $('quitBtn').click();
}

export function initScreenFlow() {
  screens = createScreens({
    backBtn: $('backBtn'),
    wipeEl: $('wipe'),
    wipeSound: () => sfx.wipe(),
    onChange: onScreenChange,
  });
  screens
    .add('title', {
      el: $('title'),
      enter() {
        G.phase = 'title';
      },
    })
    .add('menu', {
      el: $('menu'),
      back: 'title',
      enter: enterMenu,
      exit: tourStop,
    })
    .add('free', {
      el: $('free'),
      back: 'menu',
      group: 'free',
      enter() {
        refreshPicker();
        preview.start();
      },
      exit() {
        preview.stop();
      },
    })
    .add('stage', { el: $('stage'), back: 'free', group: 'free', enter: enterStage })
    .add('tower', { el: $('tower'), back: 'menu', enter: enterTower })
    .add('cup', {
      el: $('cup'),
      back: 'menu',
      enter: enterCup,
      exit: stopCupAnim,
    })
    .add('surv', { el: $('surv'), back: 'menu', enter: enterSurv })
    .add('practice', {
      el: $('practice'),
      back: 'menu',
      enter: enterPractice,
      exit() {
        targets.show(false);
      },
    })
    .add('zukan', {
      el: $('zukan'),
      back: 'menu',
      enter: enterZukan,
      exit() {
        preview.stop();
        zukan.fresh = [];
        showcase.setShelf(trophiesNow());
      },
    })
    .add('capsule', { el: $('capsule'), back: 'menu', enter: enterCapsule, exit: exitCapsule })
    .add('shop', { el: $('shop'), back: 'menu', enter: enterShop, exit: exitShop })
    .add('my', { el: $('my'), back: 'menu', enter: enterMy, exit: exitMy })
    .add('help', { el: $('help'), back: 'menu', group: 'menu', enter: () => helpTab(helpAt) })
    .add('settings', { el: $('settings'), back: 'menu', group: 'menu', enter: buildSettings })
    .add('over', { el: $('over'), wipe: false }); // 勝った人のアップの上に出す
  window.addEventListener('keydown', onEscape);
}
