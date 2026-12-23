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
import { startMatch } from './start-match.js';
import { G, play, flow, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { showCoins } from '../ui/coins-view.js';
import { updateHud, showMsg, showTip, showCombo, placeOver } from '../ui/hud.js';
import { navi, tutorial } from '../ui/navigator.js';
import { hideNews } from '../ui/news-view.js';
import { partnerKey } from '../ui/practice-screen.js';
import { preview } from '../ui/preview.js';
import { setOverTitle } from '../ui/result-screen.js';
import { trophiesNow, gearNews, trophyNews, capsuleNews, freshTiers } from '../ui/rewards.js';
import { screens } from '../ui/screen-flow.js';

const COINS = CONFIG.coins;

// 練習を始める。kind は 'target'・'rally'・'tut'
export function startPractice(kind) {
  initSound();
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
  play.practice = kind;
  navi.hide();
  sfx.bgm('match', { vol: CONFIG.sound.matchBgm });
  screens.hide();
  // メニューのカメラから、コートへ滑らかに移す
  flow.swoop = { dur: CONFIG.screens.vsCam.dur, lift: 1.5, ease: 'inout' };
  G.closeUp = null;
  G.paused = false;
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
  setChar(me, sel.me);
  setChar(cpu, partnerKey());
  play.cpuLevel = { ...CONFIG.cpuLevels.normal, label: '練習', reaction: 0.4 };
  // CPU が拾える球を増やし、ラリーを長く続けやすくする
  if (kind === 'rally') {
    cpu.mod.speed *= CONFIG.practice.rally.speed;
    cpu.mod.reach *= CONFIG.practice.rally.reach;
  }
  // 点数は使わないが、サーブの順番と点数板の処理が G.match を必要とするので作っておく
  G.match = createMatch('game1', 'cpu');
  // left は残りの球数、streak は続けて当てた数、hits は当てた数、count はラリーの回数。
  // best は始める前の自己ベスト、done は100回を達成したか
  G.practice = {
    kind,
    left: CONFIG.practice.target.balls,
    score: 0,
    streak: 0,
    hits: 0,
    count: 0,
    best: record[kind] || 0,
    done: false,
  };
  post.recheck();
  G.streak = 0;
  G.charge = 0;
  G.cpuCharge = 0;
  G.cpuWarned = false;
  document.body.classList.add('practicing');
  targets.reset();
  targets.show(kind === 'target');
  // はじめての練習では、ロブとドロップのボタンを出さない。試合で必要になったときに教える
  $('shotBtns').style.display = TOUCH && kind !== 'tut' ? 'block' : 'none';
  if (kind === 'tut') {
    // 途中（サーブの段階の前）で試合に進んだ人は、続きから始める
    document.body.classList.add('tutoring');
    tutorial.start(record.tutAt && !record.tutDone ? record.tutAt : 0);
    showMsg('はじめての 練習', 'info', `${cpu.name}と 1つずつ やってみよう`);
    return;
  }
  setupFeed(CONFIG.practice.feed.delay + 0.8);
  showMsg(
    kind === 'target' ? 'マト当て！' : '100回ラリー！',
    'info',
    kind === 'target' ? '小さい マトほど 高い 点' : `${cpu.name}と いっしょに つづけよう`,
  );
}

// CPU がボールを持って構え、delay 秒後に practiceFeed で球を出す
export function setupFeed(delay = CONFIG.practice.feed.delay) {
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
  const F = CONFIG.practice.feed;
  // はじめての練習では、段階に合わせた場所と速さの球を出す
  const tf = G.practice?.kind === 'tut' ? tutorial.feed() : null;
  holdFeedBall();
  if (tf?.special) return feedTutorialSpecial(tf);
  const v = tf
    ? solveShot(ball.p, tf.x, tf.z, tf.time * timeK(), 'spin', 0)
    : solveShot(ball.p, rand(-F.x, F.x), rand(F.z[0], F.z[1]), rand(F.time[0], F.time[1]) * timeK(), 'spin', 0);
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = 'spin';
  ball.netHit = false;
  ball.bounceK = null;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = false;
  G.cord = false;
  G.hitter = 'cpu';
  G.bounces = 0;
  cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  snapBall(cpu);
  sfx.hit(0.45, { pos: ball.p, kind: 'spin' });
  onBallStruck();
}

// マト当てで、自分の球が最初に弾んだときに呼ぶ。マトに当たったかを調べて点を付ける
export function practiceLand(x, z) {
  const P = G.practice;
  const inCourt = isIn(x, z, -1);
  const hit = inCourt ? targets.check(x, z) : null;
  if (hit) {
    P.streak++;
    P.hits++;
    const sc = shotScore(hit, P.streak);
    P.score += sc.total;
    targets.hit(hit.i);
    fx.burst(new THREE.Vector3(x, 0.3, z), sc.center ? 70 : 45, sc.center ? 1.3 : 1);
    sfx.win();
    if (sc.center) sfx.perfect();
    stadium.cheer(sc.center ? 1.2 : 0.8);
    popScore(`+${sc.total}`, x, z, sc.center ? 'ど真ん中！' : P.streak >= 2 ? `コンボ ×${P.streak}` : '');
  } else {
    P.streak = 0;
    if (!inCourt) sfx.call('Out!');
    showTip(inCourt ? 'おしい！ マトの 外' : 'アウト', 'miss');
  }
  nextBall();
}

// 次の球に進む。残りがなくなったら結果の画面へ
function nextBall() {
  const P = G.practice;
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  P.left--;
  if (P.left <= 0) {
    G.next = 'over';
    G.timer = 1.6;
  } else {
    G.next = 'feed';
    G.timer = CONFIG.practice.next;
  }
  updateHud();
}

// はじめての練習のミラクルカウンターの段階で、CPU がゆっくりの必殺ショットを打つ。
// 飛び方は CONFIG.tutorial.miracle の kind で決まる
function feedTutorialSpecial(tf) {
  const key = CONFIG.specialKinds[tf.kind] ? tf.kind : 'heavy';
  const k = CONFIG.specialKinds[key];
  const sp = cpu.info.special || {};
  const csk = { ...k, kind: key, name: 'ゆっくり ひっさつ', color: sp.color ?? k.color, hint: 'ジャストで 返そう！' };
  const sv = specials.launch(csk, {
    from: ball.p,
    tx: tf.x,
    tz: tf.z,
    T: CONFIG.cpuSpecial.time * csk.cpuTime * tf.slow * timeK(),
    side: 1,
    recv: me.pos,
    cpu: true,
  });
  ball.v.copy(sv);
  ball.w.copy(sv.w);
  ball.kind = csk.phys;
  ball.netHit = false;
  ball.bounceK = sv.bounceK;
  ball.ghost = !!sv.ghost;
  ball.hold = 0;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = false;
  G.cord = false;
  G.hitter = 'cpu';
  G.bounces = 0;
  cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  snapBall(cpu);
  sfx.hit(0.85, { pos: ball.p, kind: csk.phys, hard: true });
  cpuSpecialFx(csk);
  showMsg(`${cpu.name}の ${csk.name}！`, 'bad', csk.hint, null, KT[csk.kind]);
  onBallStruck();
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
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  sfx.hush(false);
  const nx = tutorial.ball(res);
  G.next = nx.next;
  G.timer = nx.t;
  updateHud();
}

// 練習で1球が終わったとき（ネット、アウト、2回バウンド）に、js/game/points.js の endPoint から呼ばれる。
// winner と text は endPoint の引数と同じ。打った球がネットかアウトなら打たれた側の勝ち、2回弾んだら打った側の勝ちになる
export function practiceEnd(winner, text) {
  const P = G.practice;
  // CPU の出した球がネットかアウトになったときは、数に入れずに出しなおす
  const feedMiss = G.hitter === 'cpu' && G.rally <= 1 && winner === 'me';
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  if (feedMiss) {
    G.next = 'feed';
    G.timer = 0.6;
    return;
  }
  const why = /ネット/.test(text) ? 'ネット！' : /アウト/.test(text) ? 'アウト！' : null;
  if (P.kind === 'tut') return endTutorial({ ok: false, why });
  if (P.kind === 'target') {
    P.streak = 0;
    showTip(why || '取れなかった…', 'miss');
    return nextBall();
  }
  // ラリーは、途切れたら終わり
  const n = P.count;
  const cn = cpu.name;
  const sub =
    G.hitter === 'me'
      ? winner === 'me'
        ? `${cn}が とどかなかった。やさしく 返そう`
        : why
      : winner === 'me'
        ? `${cn}の ミス！`
        : '取れなかった…';
  showMsg(`${n}回！`, n > P.best ? 'good' : 'info', sub || '');
  sfx.crowd(n >= 10 ? 1 : 0.6);
  G.next = 'over';
  G.timer = 1.8;
  updateHud();
}

// 100回ラリーで、打つたびに呼ぶ。CPU が出した最初の球は数えない。
// 区切りの回数と自己ベスト更新を知らせ、目標の回数に届いたら終わりにする
export function practiceStruck() {
  const P = G.practice;
  const R = CONFIG.practice.rally;
  if (P.kind !== 'rally') return;
  P.count = Math.max(0, G.rally - 1);
  const n = P.count;
  if (n >= R.goal) {
    P.done = true;
    G.live = false;
    landMarker.visible = false;
    G.phase = 'point';
    G.next = 'over';
    G.timer = 2.4;
    showMsg(`${R.goal}回 たっせい！`, 'special', 'すごい！');
    sfx.special();
    stadium.cheer(1.5);
    stadium.wave();
    fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
  } else if (R.marks.includes(n)) {
    showMsg(`${n}回！`, 'good', n > P.best && P.best ? 'ベスト こえ！' : 'その 調子！');
    sfx.chance();
    stadium.cheer(1);
    if (n >= 50) stadium.wave();
  } else if (P.best && n === P.best + 1) {
    showCombo('ベスト こえ！', 'just');
    sfx.chance();
  }
  updateHud();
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
  const P = G.practice;
  const before = trophiesNow();
  G.phase = 'over';
  $('overNavi').classList.add('off');
  navi.hide();
  G.closeUp = { who: me, t: 1 };
  G.overT = 0;
  const v = P.kind === 'target' ? P.score : P.count;
  const best0 = record[P.kind] || 0;
  const nb = v > best0;
  if (nb) {
    record[P.kind] = v;
    saveRecord();
  }
  if (P.kind === 'target') {
    setOverTitle(nb ? 'ハイスコア！' : 'おしまい！');
    $('overScore').textContent = `マト当て　${P.score}点（当たった マト ${P.hits}/${CONFIG.practice.target.balls}）`;
  } else {
    setOverTitle(P.done ? `${CONFIG.practice.rally.goal}回 たっせい！` : nb ? 'ベスト きろく！' : 'ナイス ラリー！');
    $('overScore').textContent = `100回ラリー　${P.count}回`;
  }
  const bv = record[P.kind] || 0;
  const best = !bv ? '' : P.kind === 'target' ? `ハイスコア ${bv}点` : `ベスト ${bv}回`;
  const coins0 = record.coins || 0;
  showCoins([...practiceCoins(COINS, P.kind, v), ...extraCoins(COINS, freshTiers(before))]);
  $('overUnlock').innerHTML =
    trophyNews(before) +
    gearNews() +
    capsuleNews(coins0) +
    (best ? `<small>${best}${nb && best0 ? `（前は ${best0}）` : ''}</small>` : '');
  play.won = true;
  $('againBtn').textContent = 'もう一度';
  $('menuBtn').textContent = '練習へ';
  if (nb || P.done) {
    for (let i = 0; i < (P.done ? 3 : 1); i++) {
      setTimeout(
        () => {
          if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
        },
        500 + i * 700,
      );
    }
  }
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(nb || P.done ? 'victory' : null);
}

// はじめての練習の結果の画面。「しあいを してみる」を押すと startFirstMatch へ進む
function showTutOver() {
  hideNews();
  const before = trophiesNow();
  const r = tutorial.result();
  const first = !record.tutDone;
  G.phase = 'over';
  G.closeUp = { who: me, t: 1 };
  G.overT = 0;
  record.tutDone = true;
  record.tutAt = 0;
  saveRecord();
  tutorial.stop();
  document.body.classList.remove('tutoring');
  const n = Math.min(r.total, r.ok + r.from);
  // 続きから始めた人は、前にできた段階も数に入れる
  const all = n >= r.total;
  setOverTitle(all ? '全部 できた！' : 'さいごまで できた！');
  $('overScore').textContent = `はじめての 練習　${n}/${r.total} できた`;
  const coins0 = record.coins || 0;
  showCoins([...practiceCoins(COINS, 'tut', 0, first), ...extraCoins(COINS, freshTiers(before))]);
  $('overUnlock').innerHTML = `${
    trophyNews(before) + gearNews() + capsuleNews(coins0)
  }<small>次は しあいで ジャストと ひっさつを ためしてみよう！</small>`;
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
  play.won = true;
  $('againBtn').textContent = 'しあいを してみる';
  $('menuBtn').textContent = 'メニューへ';
  for (let i = 0; i < 3; i++) {
    setTimeout(
      () => {
        if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
      },
      500 + i * 700,
    );
  }
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm('victory');
}

// はじめての練習のあとの、弱い CPU との1ゲーム。CPU のキャラは、自分と違うものにする
export function startFirstMatch() {
  const M = CONFIG.tutorial.match;
  const opp = M.cpu.find((k) => k !== sel.me) || ROSTER.find((k) => k !== sel.me);
  startMatch('game1', { cpu: opp, lv: CONFIG.cpuLevels[M.level] });
}
