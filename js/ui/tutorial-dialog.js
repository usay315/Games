// 「はじめての練習」をするかどうかの確認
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

// 「つづける？」の まど：mid（はじめての れんしゅう 5 の あと。そのあいだ 止める）・first（はじめて ひらいた とき：「れんしゅう してみる？」）
let askKind = null;
let askFn = null;
export function askTutorial(kind) {
  const mid = kind === 'mid';
  if (!mid) navi.setCast([sel.me]); // 顔：ロボマル（じぶんが ロボマルなら ハル）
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

// れんしゅうの 画面へ 行って、じゅんびが できたら はじめての れんしゅう
function goTutorial() {
  screens.go('practice');
  const go = () => {
    if (screens.busy || practiceLoading > 0) return void setTimeout(go, 120);
    if (screens.current === 'practice') startPractice('tut');
  };
  setTimeout(go, 150);
}

// 練習のとちゅうに出した確認（つづける？）を閉じる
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
  // 「つぎへ ▶」：いまの だんかいを とばす
  $('tutSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    if (G.paused || !tutorial.on) return;
    initSound();
    sfx.tap();
    tutorial.skip();
  });
}
