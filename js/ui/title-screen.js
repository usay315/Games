// タイトル画面
import { readText, writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { initSound, sfx } from '../sound.js';
import { icon } from '../icons.js';
import { $ } from '../dom.js';
import { record, profile, canUse, setUnlockAll } from '../game/profile.js';
import { sel } from '../game/selection.js';
import { flow } from '../game/state.js';
import { refreshPicker } from './char-select.js';
import { toast } from './hud.js';
import { screens } from './screen-flow.js';
import { uifx } from './title-logo.js';
import { tower } from './tower-screen.js';
import { askTutorial } from './tutorial-dialog.js';

const TUTORIAL_ASKED_KEY = 'tennis.tutAsked';
const startGame = () => {
  if ($('title').classList.contains('loading')) return;
  initSound();
  sfx.bgm('menu');
  // ロゴとボタンが、ラケットで打たれたように奥へ飛んでいく。画面の切りかえと同時に見せる
  if (screens.current === 'title' && !screens.busy) uifx.smash([$('logo'), $('startBtn')]);
  screens.go('menu');
  // まだ何も遊んでいない人に、「はじめての練習」を1回だけすすめる
  const fresh =
    !record.tutDone && !record.wins && !record.losses && !record.target && !record.rally && !(tower.top > 0);
  if (fresh && readText(TUTORIAL_ASKED_KEY) !== '1') {
    const ask = () => {
      if (screens.busy) return void setTimeout(ask, 150);
      if (screens.current !== 'menu') return;
      writeText(TUTORIAL_ASKED_KEY, '1');
      askTutorial('first');
    };
    setTimeout(ask, 500);
  }
};

export function initTitleScreen() {
  screens.go('title');
  $('startBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
  });
  $('title').addEventListener('click', startGame); // 画面のどこを押しても始まる
  // 保護者用の操作。右下のかぎを ui.unlockHold 秒長押しすると、すべてのキャラとギアが使える
  // もう一度長押しすると、元にもどる
  {
    const b = $('unlockBtn');
    let t = 0;
    const paint = () => {
      b.innerHTML = icon(profile.unlockAll ? 'unlock' : 'lock');
    };
    const cancel = () => {
      clearTimeout(t);
      t = 0;
      b.classList.remove('hold');
    };
    paint();
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      b.classList.add('hold');
      t = setTimeout(() => {
        setUnlockAll(!profile.unlockAll);
        if (!canUse(sel.me)) sel.me = 'yu';
        paint();
        cancel();
        refreshPicker();
        sfx.charge();
        toast(profile.unlockAll ? '全部の キャラと ギアを かいほう しました' : 'かいほうを 元に もどしました');
      }, CONFIG.ui.unlockHold * 1000);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, cancel);
    b.addEventListener('click', (e) => e.stopPropagation()); // 押してもゲームを始めない
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  window.addEventListener('keydown', (e) => {
    if (screens.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
  });
}

// 読みこみが終わったら呼ぶ。スタートを押せるようにし、後ろのデモ試合を始める
export function openTitle() {
  $('title').classList.remove('loading');
  flow.titleReady = true;
}
