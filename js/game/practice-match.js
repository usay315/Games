// 練習の進行。マト当て（target）、100回ラリー（rally）、はじめての練習（tut）の3つがある。
// はじめての練習の段階と説明は js/tutorial.js が受けもつ
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L, isIn, solveShot, timeK } from '../ball.js';
import { initSound, sfx } from '../sound.js';
import { createMatch } from '../match.js';
import { shotScore } from '../practice.js';
import { KT } from '../uifx.js';
import { practiceCoins, extraCoins } from '../coins.js';
import { rand } from '../util.js';
import { $, TOUCH } from '../dom.js';
import { me, cpu, setChar } from './actors.js';
import { cpuSpecialFx } from './cpu-shot.js';
import { setHap, hideHapBand } from './happening.js';
import { isForehand } from './movement.js';
import { record, saveRecord } from './profile.js';
import { ROSTER } from './roster.js';
import { post, stadium, landMarker, fx, specials, targets, bossMarks } from './scene-setup.js';
import { sel } from './selection.js';
import { resetRally } from './serve.js';
import { onBallStruck } from './shot.js';
import { resetGauges, standAtBaseline, startMatch } from './start-match.js';
import { G, play, flow, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { showCoins } from '../ui/coins-view.js';
import { updateHud, showMsg, showTip, showCombo, placeOver } from '../ui/hud.js';
import { navi, tutorial } from '../ui/navigator.js';
import { hideNews } from '../ui/news-view.js';
import { partnerKey } from '../ui/practice-screen.js';
import { setOverTitle } from '../ui/result-screen.js';
import { trophiesNow, grantGears, celebrateTrophies, capsuleNews, freshTiers } from '../ui/rewards.js';
import { screens } from '../ui/screen-flow.js';

const COINS = CONFIG.coins;
const PRACTICE = CONFIG.practice;

// 練習を始める。kind は 'target'・'rally'・'tut'
export function startPractice(kind) {
  initSound();
  leaveMatch();
  play.practice = kind;
  navi.hide();
  sfx.bgm('match', { vol: CONFIG.sound.matchBgm });
  screens.hide();
  // メニューのカメラから、コートへ滑らかに移す
  flow.swoop = { dur: CONFIG.screens.vsCam.dur, lift: 1.5, ease: 'inout' };
  G.closeUp = null;
  G.paused = false;
  standAtBaseline();
  setChar(me, sel.me);
  setupPartner(kind);
  // 点数は使わないが、サーブの順番と点数板の処理が G.match を必要とするので作っておく
  G.match = createMatch('game1', 'cpu');
  // left は残りの球数、streak は続けて当てた数、hits は当てた数、count はラリーの回数。
  // best は始める前の自己ベスト、done は100回を達成したか
  G.practice = {
    kind,
    left: PRACTICE.target.balls,
    score: 0,
    streak: 0,
    hits: 0,
    count: 0,
    best: record[kind] || 0,
    done: false,
  };
  post.recheck();
  resetGauges();
  document.body.classList.add('practicing');
  targets.reset();
  targets.show(kind === 'target');
  // はじめての練習では、ロブとドロップのボタンを出さない。試合で必要になったときに教える
  $('shotBtns').style.display = TOUCH && kind !== 'tut' ? 'block' : 'none';
  if (kind === 'tut') {
    // 途中（サーブの段階の前）で試合に進んだ人は、続きから始める
    document.body.classList.add('tutoring');
    tutorial.start(record.tutAt && !record.tutDone ? record.tutAt : 0);
    showMsg('はじめての 練習', 'info', `${cpu.name}と 1つずつ やって みよう`);
    return;
  }
  setupFeed(PRACTICE.feed.delay + 0.8);
  if (kind === 'target') showMsg('マト当て！', 'info', '小さい マトほど 高い 点');
  else showMsg('100回ラリー！', 'info', `${cpu.name}と いっしょに つづけよう`);
}

// 前の試合のモード、ボス、ハプニングを片づける
function leaveMatch() {
  play.tower = null;
  play.cup = null;
  play.surv = null;
  G.bossBgm = false;
  G.boss = null;
  bossMarks.show(false);
  document.body.classList.remove('bossing', 'bossShow');
  hideHapBand();
  setHap(null);
  G.festa = false;
}

// 練習の相手をする CPU
function setupPartner(kind) {
  setChar(cpu, partnerKey());
  play.cpuLevel = { ...CONFIG.cpuLevels.normal, label: '練習', reaction: 0.4 };
  // CPU が拾える球を増やし、ラリーを長く続けやすくする
  if (kind === 'rally') {
    cpu.mod.speed *= PRACTICE.rally.speed;
    cpu.mod.reach *= PRACTICE.rally.reach;
  }
}

// CPU がボールを持って構え、delay 秒後に practiceFeed で球を出す
export function setupFeed(delay = PRACTICE.feed.delay) {
  resetRally();
  G.phase = 'feed';
  G.timer = delay;
  cpu.target.set(rand(-1, 1), 0, -(HALF_L + 0.3));
  updateHud();
}

// 球を出す前のボールの位置。フォア側の腰の高さ
export function holdFeedBall() {
  const hs = cpu.hand === 'L' ? -1 : 1;
  ball.p.set(cpu.pos.x - 0.55 * hs, 0.95, cpu.pos.z + 0.35);
}

// CPU から自分へ球を出す
export function practiceFeed() {
  const FEED = PRACTICE.feed;
  // はじめての練習では、段階に合わせた場所と速さの球を出す
  const lesson = G.practice?.kind === 'tut' ? tutorial.feed() : null;
  holdFeedBall();
  if (lesson?.special) return feedTutorialSpecial(lesson);
  const v = lesson
    ? solveShot(ball.p, lesson.x, lesson.z, lesson.time * timeK(), 'spin', 0)
    : solveShot(ball.p, rand(-FEED.x, FEED.x), rand(...FEED.z), rand(...FEED.time) * timeK(), 'spin', 0);
  startFeedRally(v, 'spin');
  ball.bounceK = null;
  sfx.hit(0.45, { pos: ball.p, kind: 'spin' });
  onBallStruck();
}

// CPU の球出し。ボールを速さ v で飛ばし、CPU に打つ動きをさせて、ラリーを始める。v は solveShot か specials.launch の戻り値
function startFeedRally(v, kind) {
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = kind;
  ball.netHit = false;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = false;
  G.cord = false;
  G.hitter = 'cpu';
  G.bounces = 0;
  cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  snapBall(cpu);
}

// はじめての練習のミラクルカウンターの段階で、CPU がゆっくりの必殺ショットを打つ。
// 飛び方は CONFIG.tutorial.miracle の kind で決まる
function feedTutorialSpecial(lesson) {
  const kind = CONFIG.specialKinds[lesson.kind] ? lesson.kind : 'heavy';
  const def = CONFIG.specialKinds[kind];
  const special = {
    ...def,
    kind,
    name: 'ゆっくり ひっさつ',
    color: cpu.info.special?.color ?? def.color,
    hint: 'ジャストで 返そう！',
  };
  const v = specials.launch(special, {
    from: ball.p,
    tx: lesson.x,
    tz: lesson.z,
    T: CONFIG.cpuSpecial.time * special.cpuTime * lesson.slow * timeK(),
    side: 1,
    recv: me.pos,
    cpu: true,
  });
  startFeedRally(v, special.phys);
  ball.bounceK = v.bounceK;
  ball.ghost = !!v.ghost;
  ball.hold = 0;
  sfx.hit(0.85, { pos: ball.p, kind: special.phys, hard: true });
  cpuSpecialFx(special);
  showMsg(`${cpu.name}の ${special.name}！`, 'bad', special.hint, null, KT[special.kind]);
  onBallStruck();
}

// マト当てで、自分の球が最初に弾んだときに呼ぶ。マトに当たったかを調べて点を付ける
export function practiceLand(x, z) {
  const { practice } = G;
  const inCourt = isIn(x, z, -1);
  const hit = inCourt ? targets.check(x, z) : null;
  if (hit) {
    practice.streak++;
    practice.hits++;
    const score = shotScore(hit, practice.streak);
    practice.score += score.total;
    targets.hit(hit.i);
    fx.burst(new THREE.Vector3(x, 0.3, z), score.center ? 70 : 45, score.center ? 1.3 : 1);
    sfx.win();
    if (score.center) sfx.perfect();
    stadium.cheer(score.center ? 1.2 : 0.8);
    const combo = practice.streak >= 2 ? `コンボ ×${practice.streak}` : '';
    popScore(`+${score.total}`, x, z, score.center ? 'ど真ん中！' : combo);
  } else {
    practice.streak = 0;
    if (!inCourt) sfx.call('Out!');
    showTip(inCourt ? 'おしい！ マトの 外' : 'アウト', 'miss');
  }
  nextBall();
}

// 球を止め、次の場面までの待ちに入る
function stopBall() {
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
}

// 次の球に進む。残りがなくなったら結果の画面へ
function nextBall() {
  stopBall();
  G.practice.left--;
  if (G.practice.left <= 0) {
    G.next = 'over';
    G.timer = 1.6;
  } else {
    G.next = 'feed';
    G.timer = PRACTICE.next;
  }
  updateHud();
}

// はじめての練習で、自分の球が最初に弾んだときに呼ぶ。ok は、コート（サーブならサービスボックス）に入ったか
export function tutorialLand(x, z, ok) {
  const serve = G.serveFlight;
  if (!ok) {
    sfx.call(serve ? 'Fault' : 'Out!');
    showTip(serve ? 'フォルト' : 'アウト', 'miss');
  }
  endTutorial({ ok, x, z, why: ok ? null : serve ? 'フォルト' : 'アウト！' });
}

// はじめての練習の1球の終わり。js/tutorial.js が結果を数え、次の場面と待ち時間を返す
export function endTutorial(res) {
  stopBall();
  sfx.hush(false);
  const { next, t } = tutorial.ball(res);
  G.next = next;
  G.timer = t;
  updateHud();
}

// 練習で1球が終わったとき（ネット、アウト、2回バウンド）に、js/game/points.js の endPoint から呼ばれる。
// 引数は endPoint と同じ。打った球がネットかアウトなら打たれた側の勝ち、2回弾んだら打った側の勝ちになる
export function practiceEnd(winner, text, how) {
  const { practice } = G;
  // CPU の出した球がネットかアウトになったときは、数に入れずに出しなおす
  const feedMiss = G.hitter === 'cpu' && G.rally <= 1 && winner === 'me';
  stopBall();
  if (feedMiss) {
    G.next = 'feed';
    G.timer = 0.6;
    return;
  }
  const why = how === 'miss' ? text : null;
  if (practice.kind === 'tut') return endTutorial({ ok: false, why });
  if (practice.kind === 'target') {
    practice.streak = 0;
    showTip(why || '取れなかった…', 'miss');
    return nextBall();
  }
  // ラリーは、途切れたら終わり
  const n = practice.count;
  showMsg(`${n}回！`, n > practice.best ? 'good' : 'info', rallyEndText(winner, why) || '');
  sfx.crowd(n >= 10 ? 1 : 0.6);
  G.next = 'over';
  G.timer = 1.8;
  updateHud();
}

// ラリーが途切れた理由。why は、打った球がネットかアウトだったときの文
function rallyEndText(winner, why) {
  if (G.hitter === 'me') return winner === 'me' ? `${cpu.name}が とどかなかった。やさしく 返そう` : why;
  return winner === 'me' ? `${cpu.name}の ミス！` : '取れなかった…';
}

// 100回ラリーで、打つたびに呼ぶ。CPU が出した最初の球は数えない。
// 区切りの回数と自己ベスト更新を知らせ、目標の回数に届いたら終わりにする
export function practiceStruck() {
  const { practice } = G;
  const RALLY = PRACTICE.rally;
  if (practice.kind !== 'rally') return;
  const n = Math.max(0, G.rally - 1);
  practice.count = n;
  if (n >= RALLY.goal) {
    practice.done = true;
    stopBall();
    G.next = 'over';
    G.timer = 2.4;
    showMsg(`${RALLY.goal}回 たっせい！`, 'special', 'すごい！');
    sfx.special();
    stadium.cheer(1.5);
    stadium.wave();
    burstOverMe();
  } else if (RALLY.marks.includes(n)) {
    showMsg(`${n}回！`, 'good', n > practice.best && practice.best ? 'ベスト こえ！' : 'その 調子！');
    sfx.chance();
    stadium.cheer(1);
    if (n >= 50) stadium.wave();
  } else if (practice.best && n === practice.best + 1) {
    showCombo('ベスト こえ！', 'just');
    sfx.chance();
  }
  updateHud();
}

// 自分の頭の上から紙ふぶきを出す
function burstOverMe() {
  fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
}

// コートの (x, z) の上に点数を浮かべて消す。ボス HP バトルのダメージにも使う
export function popScore(text, x, z, sub) {
  const el = $('pPop');
  el.innerHTML = '';
  el.append(text);
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    el.append(s);
  }
  placeOver(el, x, 1.6, z);
  el.className = '';
  void el.offsetWidth;
  el.className = 'show';
}

// 練習の結果の画面。自己ベストを保存し、コインとトロフィーを渡す
export function showPracticeOver() {
  hideNews();
  if (G.practice.kind === 'tut') return showTutOver();
  const { kind, score, hits, count, done } = G.practice;
  const trophies0 = trophiesNow();
  $('overNavi').classList.add('off');
  navi.hide();
  poseWinner();

  const value = kind === 'target' ? score : count;
  const oldBest = record[kind] || 0;
  const isBest = value > oldBest;
  if (isBest) {
    record[kind] = value;
    saveRecord();
  }
  if (kind === 'target') {
    setOverTitle(isBest ? 'ハイスコア！' : 'おしまい！');
    $('overScore').textContent = `マト当て　${score}点（当たった マト ${hits}/${PRACTICE.target.balls}）`;
  } else {
    setOverTitle(done ? `${PRACTICE.rally.goal}回 たっせい！` : isBest ? 'ベスト きろく！' : 'ナイス ラリー！');
    $('overScore').textContent = `100回ラリー　${count}回`;
  }
  giveRewards(practiceCoins(COINS, kind, value), trophies0, bestNote(kind, isBest ? oldBest : 0));

  let confetti = 0;
  if (done) confetti = 3;
  else if (isBest) confetti = 1;
  openResult({ again: 'もう一度', menu: '練習へ', confetti });
}

// 自己ベストの行。old は更新する前の記録で、更新していなければ 0
function bestNote(kind, old) {
  const best = record[kind] || 0;
  if (!best) return '';
  const text = kind === 'target' ? `ハイスコア ${best}点` : `ベスト ${best}回`;
  return `<small>${text}${old ? `（前は ${old}）` : ''}</small>`;
}

// はじめての練習の結果の画面。「しあいを して みる」を押すと startFirstMatch へ進む
function showTutOver() {
  const trophies0 = trophiesNow();
  const result = tutorial.result();
  const first = !record.tutDone;
  poseWinner();
  record.tutDone = true;
  record.tutAt = 0;
  saveRecord();
  tutorial.stop();
  document.body.classList.remove('tutoring');
  // 続きから始めた人は、前にできた段階も数に入れる
  const cleared = Math.min(result.total, result.ok + result.from);
  const all = cleared >= result.total;
  setOverTitle(all ? '全部 できた！' : 'さいごまで できた！');
  $('overScore').textContent = `はじめての 練習　${cleared}/${result.total} できた`;
  giveRewards(
    practiceCoins(COINS, 'tut', 0, first),
    trophies0,
    '<small>次は しあいで ジャストと ひっさつを ためして みよう！</small>',
  );
  praiseTutorial(all);
  openResult({ again: 'しあいを して みる', menu: 'メニューへ', confetti: 3 });
}

// 案内役が、結果の画面で最後までやったことをほめる
function praiseTutorial(all) {
  navi.hide();
  const el = $('overNavi');
  el.querySelector('.face').replaceChildren(navi.faceFor('happy'));
  el.querySelector('p').textContent = navi.fmt(
    all ? '全部 できた{ロボ}！ すごい{ロボ}！' : 'さいごまで がんばった{ロボ}！ すごい{ロボ}！',
  );
  el.classList.remove('off');
  setTimeout(() => {
    if (G.phase === 'over') sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', all ? 'clear' : 'great');
  }, 600);
}

// 自分をアップで映す。overActed を false にすると、js/game/render.js が踊りを始める
function poseWinner() {
  G.phase = 'over';
  G.closeUp = { who: me, t: 1 };
  G.overActed = false;
}

// コインを渡し、新しく取れたトロフィーなどを知らせる。trophies0 は練習の前に取っていたトロフィー、note は最後に足す行
function giveRewards(coins, trophies0, note) {
  const coins0 = record.coins || 0;
  showCoins([...coins, ...extraCoins(COINS, freshTiers(trophies0))]);
  $('overUnlock').innerHTML = celebrateTrophies(trophies0) + grantGears() + capsuleNews(coins0) + note;
}

// 結果の画面を開く。again と menu はボタンの文字、confetti は紙ふぶきを出す回数。出すときは勝利の曲も流す
function openResult({ again, menu, confetti }) {
  $('againBtn').textContent = again;
  $('menuBtn').textContent = menu;
  for (let i = 0; i < confetti; i++) {
    setTimeout(
      () => {
        if (G.phase === 'over') burstOverMe();
      },
      500 + i * 700,
    );
  }
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(confetti ? 'victory' : null);
}

// はじめての練習のあとの、弱い CPU との1ゲーム。CPU のキャラは、自分と違うものにする
export function startFirstMatch() {
  const M = CONFIG.tutorial.match;
  const opp = M.cpu.find((k) => k !== sel.me) || ROSTER.find((k) => k !== sel.me);
  startMatch('game1', { cpu: opp, lv: CONFIG.cpuLevels[M.level] });
}
