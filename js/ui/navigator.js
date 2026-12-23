// 案内役（ロボマル）のふきだしと、はじめての練習の進行役
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { createMatch } from '../match.js';
import { createNavi } from '../navi.js';
import { createTutorial } from '../tutorial.js';
import { $, TOUCH } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { setupFeed } from '../game/practice-match.js';
import { record, saveRecord } from '../game/profile.js';
import { portraits } from '../game/roster.js';
import { scene, stadium, landMarker, fx, bus } from '../game/scene-setup.js';
import { setupServe } from '../game/serve.js';
import { G } from '../game/state.js';
import { updateHud, showMsg } from './hud.js';
import { showOver } from './result-screen.js';
import { askTutorial } from './tutorial-dialog.js';

// ④ ロボマルの ふきだし（左の はし・点数板の 下）：コーチ ON の コツ・あいての ★・はじめての ひっさつ。けっかの ひとことは いつも
export let navi;
// はじめての れんしゅう（js/tutorial.js）：ロボマルが 1つずつ 教える 7だんかい。球出し・サーブ・はねた所は ここ（practiceFeed・tutLand・tutEnd）
export let tutorial;
// コーチの ひとことを ふきだしで（コーチ OFF なら 出さない）
export const coachSay = (text, mood = 'normal', delay = 0, voice = null) => {
  if (G.coach) navi.say(text, { mood, delay, voice });
};
// ④ けっかの ひとこと（コーチ OFF でも 出す）：この試合で いちばん よかった ことを 1つ ほめる
//   ミラクル → ひっさつ → 長い ラリー → ジャスト → ロブ・ドロップ → いちばん ながい ラリー の じゅん。かず は CONFIG.navi.praise
export function naviPraise(won) {
  const m = G.ms || {};
  const P = CONFIG.navi.praise;
  const head = won ? 'やった{ロボね}！' : 'おしかった{ロボね}！';
  const body = m.found?.length
    ? `合体ワザ「${m.found[0].name}」を 発見した{ロボ}！`
    : G.boss && won
      ? m.crits
        ? `マトに ${m.crits}回 当てて ボスを たおした{ロボ}！`
        : 'ボスを たおした{ロボ}！ すごい{ロボ}！'
      : G.boss && m.crits
        ? `マトに ${m.crits}回 当てた{ロボね}！ 次は たおせる{ロボ}！`
        : m.miracles
          ? 'ミラクル カウンター、すごかった{ロボ}！'
          : m.specials
            ? 'ひっさつ、決まった{ロボね}！'
            : m.maxRally >= P.rally
              ? `${m.maxRally}回の ラリー、つづいた{ロボね}！`
              : m.just >= P.just
                ? `ジャスト ${m.just}回！ いい タイミングだった{ロボ}！`
                : m.lobdrop
                  ? 'ロブ・ドロップ、上手だった{ロボ}！'
                  : m.maxRally >= P.minRally
                    ? `一番 長い ラリーは ${m.maxRally}回 だった{ロボ}！`
                    : won
                      ? '次も この 調子だ{ロボ}！'
                      : '次は ジャストを ねらおう{ロボね}！';
  return { text: `${head}\n${body}`, mood: won || m.miracles || m.specials ? 'happy' : 'normal' };
}

export function showNaviPraise(won) {
  navi.hide();
  const { text, mood } = naviPraise(won);
  const el = $('overNavi');
  el.querySelector('.face').replaceChildren(navi.faceFor(mood));
  el.querySelector('p').textContent = navi.fmt(text);
  el.classList.remove('off');
  setTimeout(() => {
    if (G.phase === 'over') sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', mood, won ? 'win' : 'lose');
  }, 600); // ロボマルの 声「やったロボ！ おめでとうロボ！」「ドンマイロボ！ …」
}

export function initNavigator() {
  navi = createNavi({ el: $('navi'), sfx, portraits });
  tutorial = createTutorial({
    G,
    me,
    cpu,
    scene,
    bus,
    navi,
    sfx,
    fx,
    stadium,
    touch: TOUCH,
    hold: () => setupFeed(Infinity), // ロボマルが ボールを もって まつ（はしる・あいさつ・だんかいの あいだ）
    feedNow: (d) => setupFeed(d),
    serve: () => {
      G.match = createMatch('game1', 'me');
      setupServe();
    },
    cut: (t) => {
      G.live = false;
      G.serveFlight = false;
      landMarker.visible = false;
      G.phase = 'point';
      G.next = 'tut';
      G.timer = t;
    },
    over: () => showOver(),
    ask: () => askTutorial('mid'),
    setJust: (k) => {
      if (tutorial.justWin0 !== null) me.mod.justWin = tutorial.justWin0 * k;
    },
    setCharge: (n) => {
      G.charge = n;
      updateHud();
    },
    msg: (a, b, c) => showMsg(a, b, c),
    hud: () => updateHud(),
    save: (i) => {
      record.tutAt = i;
      saveRecord();
    },
  });
}
