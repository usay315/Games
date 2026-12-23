// 練習の進行：マトあて・ラリー・はじめての練習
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
  G.festa = false; // 練習に イベント球は ない
  play.practice = kind;
  navi.hide();
  sfx.bgm('match', { vol: CONFIG.sound.matchBgm });
  screens.hide();
  flow.swoop = { dur: CONFIG.screens.vsCam.dur, lift: 1.5, ease: 'inout' }; // れんしゅう：メニューの カメラから すーっと コートへ
  G.closeUp = null;
  G.paused = false;
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
  setChar(me, sel.me);
  setChar(cpu, partnerKey());
  play.cpuLevel = { ...CONFIG.cpuLevels.normal, label: '練習', reaction: 0.4 };
  if (kind === 'rally') {
    cpu.mod.speed *= CONFIG.practice.rally.speed;
    cpu.mod.reach *= CONFIG.practice.rally.reach;
  } // とりにくい球も ひろう
  G.match = createMatch('game1', 'cpu'); // 点数は使わない（サーブの係・点数板が見るので、形だけ）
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
  $('shotBtns').style.display = TOUCH && kind !== 'tut' ? 'block' : 'none'; // はじめての れんしゅう：ロブ・ドロップの ボタンは 出さない（試合で はじめて 光ったときに 教える）
  if (kind === 'tut') {
    // はじめての れんしゅう：ロボマルの あいさつ → 1 はしる（5 の あとで「しあいへ」を えらんだ 人は 6 サーブから）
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

// ロボマルが 球を出す じゅんび：コートの おくで、ボールを手に（delay 秒あと practiceFeed）
export function setupFeed(delay = CONFIG.practice.feed.delay) {
  resetRally();
  G.phase = 'feed';
  G.timer = delay;
  cpu.target.set(rand(-1, 1), 0, -(HALF_L + 0.3));
  updateHud();
}

export function holdFeedBall() {
  const hs = cpu.hand === 'L' ? -1 : 1;
  ball.p.set(cpu.pos.x - 0.55 * hs, 0.95, cpu.pos.z + 0.35); // フォアの がわ・こしの 高さ
}

export function practiceFeed() {
  const F = CONFIG.practice.feed;
  const tf = G.practice?.kind === 'tut' ? tutorial.feed() : null; // はじめての れんしゅう：ゆっくり・あなたの よこへ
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

// マトあて：じぶんの球が はじめに はねた（あいての コート・外）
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

// はじめての れんしゅう 7 ミラクル：ロボマルが ゆっくりの ひっさつを 出す（とび方は まっすぐな「おもい」・CONFIG.tutorial.miracle）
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

// はじめての れんしゅう：じぶんの 球が はじめに はねた（サーブは サービスボックスに 入ったか）→ 1きゅう おわり
export function tutorialLand(x, z, ok) {
  const serve = G.serveFlight;
  if (!ok) {
    sfx.call(serve ? 'Fault' : 'Out!');
    showTip(serve ? 'フォルト' : 'アウト', 'miss');
  }
  endTutorial({ ok, x, z, why: ok ? null : serve ? 'フォルト' : 'アウト！' });
}

// 1きゅう おわり → js/tutorial.js が 数えて、つぎ（球出し・サーブ・つぎの だんかい）を きめる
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

// 1きゅう・ラリーが おわった（endPoint から。ネット・アウト・2かい はねた）
//   winner・text は endPoint と同じ：打った人の球が ネット・アウトなら あいての かち、2かい はねたら 打った人の かち
export function practiceEnd(winner, text) {
  const P = G.practice;
  const feedMiss = G.hitter === 'cpu' && G.rally <= 1 && winner === 'me'; // ロボマルの 出した球が ネット・アウト
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  if (feedMiss) {
    G.next = 'feed';
    G.timer = 0.6;
    return;
  } // 数えないで もう1回
  const why = /ネット/.test(text) ? 'ネット！' : /アウト/.test(text) ? 'アウト！' : null;
  if (P.kind === 'tut') return endTutorial({ ok: false, why }); // はじめての れんしゅう：ネット・とれなかった
  if (P.kind === 'target') {
    P.streak = 0;
    showTip(why || '取れなかった…', 'miss');
    return nextBall();
  }
  // ラリー：おちたら おわり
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

// 100かいラリー：打つたびに 数える（ロボマルの 出した球は 数えない）。きりのいい数で おいわい・100かいで おわり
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

// マトに あたった てん（マトの上に うかんで きえる）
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

// けっか：ハイスコア・ベストを 覚える。トロフィーが とれたら 知らせる
export function showPracticeOver() {
  hideNews(); // ミラクル新聞は 試合だけ
  if (G.practice.kind === 'tut') return showTutOver();
  const P = G.practice;
  const before = trophiesNow();
  G.phase = 'over';
  $('overNavi').classList.add('off');
  navi.hide(); // れんしゅうの けっかには ロボマルの ひとことは 出さない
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
  const best = !bv ? '' : P.kind === 'target' ? `ハイスコア ${bv}点` : `ベスト ${bv}回`; // まだ きろくが なければ 出さない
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

// はじめての れんしゅう の おわり：「ぜんぶ できた！」・トロフィー・ロボマルの ひとこと（声）
//   ボタン：「しあいを してみる」（よわい CPU と 1ゲーム）・「メニューへ」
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
  saveRecord(); // トロフィー「はじめての れんしゅう」
  tutorial.stop();
  document.body.classList.remove('tutoring');
  const n = Math.min(r.total, r.ok + r.from);
  const all = n >= r.total; // つづきから した 人は、前に やった ぶんも 入れる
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

// はじめての れんしゅうの あと：よわい CPU と 1ゲーム（コートは いまの ハード・はれ。あいては じぶんと ちがう 人）
export function startFirstMatch() {
  const M = CONFIG.tutorial.match;
  const opp = M.cpu.find((k) => k !== sel.me) || ROSTER.find((k) => k !== sel.me);
  startMatch('game1', { cpu: opp, lv: CONFIG.cpuLevels[M.level] });
}
