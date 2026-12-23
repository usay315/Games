// 「はじめての練習」を始めるか、続けるかの確認
import { CHARACTERS } from '../characters.js';
import { initSound, sfx } from '../sound.js';
import { $ } from '../dom.js';
import { startPractice, startFirstMatch } from '../game/practice-match.js';
import { sel } from '../game/selection.js';
import { G } from '../game/state.js';
import { toast } from './hud.js';
import { navi, tutorial } from './navigator.js';
import { partnerKey, practiceLoading } from './practice-screen.js';
import { screens } from './screen-flow.js';

// 出している確認の種類。'first' は初めて遊ぶ人へのすすめ、'mid' は練習の5段階目を終えたとき
let askKind = null;
// 「はい」と「いいえ」を押したときの処理
let askFn = null;
// 確認を出す。'mid' のときは、答えるまで練習を止める
export function askTutorial(kind) {
  const mid = kind === 'mid';
  // 顔はロボマル。自分がロボマルを使っているときは、別のキャラにする
  if (!mid) navi.setCast([sel.me]);
  $('tutAskH').textContent = mid ? 'ここまで できた！' : 'はじめて？';
  $('tutAskP').textContent = mid
    ? '次は サーブと ミラクル カウンター。つづける？'
    : `${CHARACTERS[partnerKey()].name}と 練習 してみる？（4〜5分）`;
  $('tutYes').textContent = mid ? 'つづける' : 'やる';
  $('tutNo').textContent = mid ? 'しあいへ' : 'あとで';
  $('tutAskFace').replaceChildren(navi.faceFor('happy'));
  askKind = kind;
  askFn = mid
    ? {
        yes: () => {
          G.paused = false;
          tutorial.begin();
        },
        no: () => {
          G.paused = false;
          startFirstMatch();
        },
      }
    : { yes: () => goTutorial(), no: () => toast('練習の「はじめての 練習」で いつでも できるよ') };
  if (mid) G.paused = true;
  $('tutAsk').classList.add('show');
}

// 練習の画面へ移り、読みこみが終わったら「はじめての練習」を始める
function goTutorial() {
  screens.go('practice');
  const go = () => {
    if (screens.busy || practiceLoading > 0) return void setTimeout(go, 120);
    if (screens.current === 'practice') startPractice('tut');
  };
  setTimeout(go, 150);
}

// 練習の途中に出した確認を閉じる。コートを片づけるとき（clearCourt）に呼ぶ
export function closeMidPracticePrompt() {
  if (askKind !== 'mid') return;
  $('tutAsk').classList.remove('show');
  askKind = null;
}

export function initTutorialDialog() {
  for (const [id, k] of [
    ['tutYes', 'yes'],
    ['tutNo', 'no'],
  ]) {
    $(id).addEventListener('click', (e) => {
      e.stopPropagation();
      initSound();
      if (k === 'yes') sfx.ok();
      else sfx.back();
      $('tutAsk').classList.remove('show');
      const f = askFn?.[k];
      askKind = null;
      askFn = null;
      f?.();
    });
  }
  // 「次へ」のボタン。いまの段階をとばす
  $('tutSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    if (G.paused || !tutorial.on) return;
    initSound();
    sfx.tap();
    tutorial.skip();
  });
}
