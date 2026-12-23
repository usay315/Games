// 案内役（ロボマル）のふきだしと、「はじめての練習」の準備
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

// 案内役のふきだし（js/navi.js）。initNavigator で入る
export let navi;
// 「はじめての練習」の段階を進める処理（js/tutorial.js）。球出しと、球が落ちたあとの判定は js/game/practice-match.js にある
export let tutorial;
// コーチの助言を、案内役のふきだしで出す。コーチ OFF なら何もしない。delay は出すまでの秒数、voice は声の名前
export const coachSay = (text, mood = 'normal', delay = 0, voice = null) => {
  if (G.coach) navi.say(text, { mood, delay, voice });
};
// 結果画面と新聞に出す、案内役のひとこと。この試合でいちばんよかったことを、上から順に探して1つほめる。
// 長いラリーなどの基準の回数は CONFIG.navi.praise。{ロボ} と {ロボね} は、navi.fmt が話す人の語尾に置きかえる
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
  // 勝ち負けに合わせた案内役の声。結果画面が出てから鳴らす
  setTimeout(() => {
    if (G.phase === 'over') sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', mood, won ? 'win' : 'lose');
  }, 600);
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
    // 相手にボールを持たせて待たせる（説明のあいだや、段階の切りかわり）
    hold: () => setupFeed(Infinity),
    feedNow: (d) => setupFeed(d),
    serve: () => {
      G.match = createMatch('game1', 'me');
      setupServe();
    },
    // 飛んでいる球を止めて、t 秒後に次の段階へ進む
    cut: (t) => {
      G.live = false;
      G.serveFlight = false;
      landMarker.visible = false;
      G.phase = 'point';
      G.next = 'tut';
      G.timer = t;
    },
    over: () => showOver(),
    // 途中で、続けるか試合へ進むかを聞く
    ask: () => askTutorial('mid'),
    // ジャストの幅を、もとの k 倍にする
    setJust: (k) => {
      if (tutorial.justWin0 !== null) me.mod.justWin = tutorial.justWin0 * k;
    },
    setCharge: (n) => {
      G.charge = n;
      updateHud();
    },
    msg: (a, b, c) => showMsg(a, b, c),
    hud: () => updateHud(),
    // 続きから始められるように、段階の番号を保存する
    save: (i) => {
      record.tutAt = i;
      saveRecord();
    },
  });
}
