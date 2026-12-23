// 自分の打球の入力。スワイプやキーを受けつけ、タイミングを判定して打つ。
// 球の飛び方は js/game/shot.js の shootTo が決める。
//
// タッチでは、指がふれた瞬間に打つ構えに入り、スワイプの向きはあとから決まる。
// 向きが決まる前に球が届いたら、まっすぐ打っておき、REAIM 秒以内に決まれば打ち直す。
// 打ち直せるように、仮に打った内容を G.prov に残す
import { CONFIG } from '../config.js';
import { predict } from '../ball.js';
import { createInput } from '../input.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { LANE_X } from '../signs.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
import { skipCutin } from './camera.js';
import { HIT_FEEL_ON, SP_SHOW_ON, feelTier, hitFeel } from './feel.js';
import { inPlayerZone, playerReach } from './hit-range.js';
import { knockBack, isForehand, startSwing } from './movement.js';
import { predictPath, interceptSpot } from './prediction.js';
import { renderer, fx, trajectory, specials } from './scene-setup.js';
import { toss, playerServe } from './serve.js';
import { onBallStruck, shootTo, finishShot, startDive, miracleCounter } from './shot.js';
import { kindColor } from './shot-kinds.js';
import { G, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { firstHint } from '../ui/hints.js';
import { updateHud, showCombo } from '../ui/hud.js';
import { tutorial } from '../ui/navigator.js';
import { meetNote } from '../ui/notes-view.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const SPECIAL = CONFIG.special;
const TACTICS = CONFIG.tactics;

// 仮に打った球を、スワイプの向きに合わせて打ち直せる秒数
const REAIM = 0.45;
export let input;
// ゲージを n だけ増やす。初めて満タンになったら、必殺ショットの打ち方を教える
export function addCharge(n) {
  const was = G.charge;
  const full = me.mod.charge;
  G.charge = Math.min(full, G.charge + n);
  if (G.charge > was) meetNote('star');
  if (was < full && G.charge >= full && !G.practice) {
    firstHint('full', '★が いっぱい{ロボ}！ 相手を 左・右に ふると 金色の レーンが 出る{ロボね}！', {
      delay: 0.5,
      voice: 'chance',
    });
  }
}

// 打ち方が決まったときに呼ばれる（引数は js/input.js を参照）。場面によって、トス、サーブ、ラリーの打球になる
export function onShot(shot) {
  if (!G.match || G.phase === 'title' || G.phase === 'over' || G.paused) return;
  // リプレイ中の操作は、リプレイを飛ばすだけにする
  if (SP_SHOW_ON && G.phase === 'replay') {
    skipCutin();
    return;
  }
  // リプレイを飛ばした指を離したときに、トスを上げてしまわないようにする
  if (SP_SHOW_ON && performance.now() < G.skipLock) return;
  // タッチでは、指がふれた瞬間を打ったタイミングにする。スワイプの向きが決まるまでの遅れを除くため
  shot.pressAt = shot.touch && G.clock - me.pressAt < 0.5 ? me.pressAt : G.clock;
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) {
    toss();
    return;
  }
  if (G.phase === 'toss' && srvMe) {
    playerServe(shot);
    return;
  }
  if (me.recover > 0.25 && !G.prov) return; // 飛びこんだあとは、起き上がるまで打てない
  if (shot.touch && me.pending && me.pending.lane === null) {
    // 指がふれたときに構えていて、まだ打っていない。向きと強さだけを決める
    me.pending.lane = shot.lane;
    me.pending.aim = shot.aim;
    me.pending.power = shot.power;
    me.pending.kind = shot.kind;
    return;
  }
  if (shot.touch && G.prov && G.clock - G.prov.at < REAIM) {
    redirectShot(shot);
    return;
  }
  startSwing(me, isForehand(me, ball.p.x), shot.aim ?? shot.lane);
  me.pending = { ...shot, window: PLAYER.swingWindow };
}

// 向きが決まる前に仮に打った球を、スワイプの向きに打ち直す
function redirectShot(shot) {
  const o = {
    ...G.prov.o,
    lane: shot.lane,
    aim: shot.aim,
    power: shot.power,
    kind: shot.kind,
    elapsed: G.clock - G.prov.at,
  };
  // 高めの球を強くスワイプしていたら、ジャンプショットにする
  if (!o.smash && !o.jump && shot.power >= SHOT.strongPower && G.prov.hitY > SHOT.jumpShotHeight) {
    o.jump = true;
    me.char.jump(0.4);
  }
  G.prov = null;
  finishShot(o, shootTo(o));
  trajectory.redirect(kindColor(ball.kind), predictPath());
  cpu.planTimer = 0;
}

// 画面の右側に指がふれた瞬間に呼ばれる。球が来ていれば、向きが決まっていなくても構えに入る
function onPress() {
  if (G.paused) return;
  me.pressAt = G.clock;
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending) {
    startSwing(me, isForehand(me, ball.p.x), 0);
    me.pending = { lane: null, power: 0.45, pressAt: G.clock, window: PLAYER.swingWindow + 0.1, touch: true };
  }
}

// 立っている位置と球の距離から、ジャストか、ずれた理由（早い・遅い・近い・遠い）を返す。
// bp は球の位置、bv は速度、d は球との水平距離
export function judge(bp, bv, d) {
  const L = Math.hypot(bv.x, bv.z) || 1;
  const wx = me.pos.x - bp.x;
  const wz = me.pos.z - bp.z;
  // 自分から球の通り道までの横の距離
  const lateral = Math.abs(wx * bv.z - wz * bv.x) / L;
  const along = (wx * bv.x + wz * bv.z) / L; // 正なら、まだ近づいてくる途中
  if (lateral < PLAYER.jamDist) return 'near';
  if (Math.abs(d - PLAYER.sweetSpot) <= PLAYER.justTol) return 'just';
  if (d < PLAYER.sweetSpot) return 'late';
  if (lateral > PLAYER.sweetSpot + PLAYER.justTol) return 'far';
  return along > 0 ? 'early' : 'late';
}

// 判定の結果を記録する。ジャストは頭の上に小さく出し、ずれた理由は数えておいて、得点のあとにアドバイスで伝える
export function judgeFeedback(res) {
  if (res === 'just') {
    G.streak++;
    meetNote('just');
    // 練習ではゲージをためない（はじめての練習の、必殺ショットの段階を除く）。ゴールデンタイムでは1回で満タンになる
    if (!G.practice || tutorial.allow('charge')) addCharge(G.hap === 'gold' ? me.mod.charge : 1);
    updateHud();
    showCombo(G.streak >= 2 ? `ジャスト×${G.streak}！` : 'ジャスト！');
    G.burstT = 0;
    sfx.perfect();
    sfx.justNote(G.streak); // 続くほど音が上がる
    if (G.ms && !G.practice) G.ms.just++;
  } else {
    G.streak = 0;
    G.misses[res] = (G.misses[res] || 0) + 1;
  }
}

// いまジャストと判定する幅（秒）。ギアのラケットを使うと、CPU の必殺ショット（miracleWin）や強打（hardWin）を返すときに広がる
export function justWindowNow() {
  const R = me.gR;
  return (
    me.mod.justWin *
    (R.miracleWin && G.special && G.specialBy === 'cpu' ? R.miracleWin : 1) *
    (R.hardWin && G.inHard && !G.special ? R.hardWin : 1)
  );
}

// 構えているあいだに球が届いたら打つ。1/120 秒ごとに呼ぶ（js/game/loop.js）
export function tryPlayerHit(dt) {
  if (G.prov && G.clock - G.prov.at >= REAIM) {
    // 向きが決まらないまま時間がたったので、まっすぐ打ったことにする
    finishShot({ ...G.prov.o, lane: 0, aim: 0 }, G.prov.r);
    G.prov = null;
  }
  const swing = me.pending;
  if (!swing) return;
  // 構えは一定の時間で終わる。それまでに球が届かなければ空振りになる
  swing.window -= dt;
  const contact = findContact(swing);
  if (contact) hitBall(swing, contact);
  else if (swing.window <= 0) me.pending = null;
}

// 球が届いていれば、打ち方と、体と球の水平距離 d を返す。届いていなければ null
function findContact(swing) {
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  const lastD = swing.lastD ?? Infinity;
  swing.lastD = d;
  if (!(G.live && G.hitter === 'cpu' && !ball.netHit && !G.serveFlight && inPlayerZone(ball.p))) return null;
  // 届く範囲なら打つ。少し届かなくても、遠ざかっていく球には飛びこむ
  const reach = playerReach();
  const dive = d >= reach && d < reach + PLAYER.diveReach + me.mod.dive + me.mod.diveR && d > lastD;
  if (!(d < reach || dive)) return null;
  const height = ball.p.y;
  const smash = height > SHOT.smashHeight; // 高い球はスマッシュになる
  // もっと高い球には、ジャンプしてスマッシュする。強く振ったときは、少し高いだけの球もジャンプショットになる
  const jump = height > SHOT.jumpHeight || (!smash && swing.power >= SHOT.strongPower && height > SHOT.jumpShotHeight);
  return { d, dive, smash, jump };
}

// 構え swing の向きと強さで、届いた球を打つ
function hitBall(swing, { d, dive, smash, jump }) {
  me.pending = null;
  const { chance } = G;
  const { res, q, good } = judgeTiming(swing.pressAt, d, dive);
  const returned = G.special && G.specialBy === 'cpu' ? G.sk : null; // 返した CPU の必殺ショット
  // ミラクルカウンターは、CPU の必殺ショットをジャストで返したとき
  const miracle = !!returned && res === 'just' && (!G.practice || tutorial.allow('miracle'));
  if (returned) {
    G.special = false;
    G.specialBy = null;
    fx.setSpecial(false);
  }
  // 飛んでいた必殺ショットはここで終わる。「ファイアショット」を返すとはじかれるが、ミラクルカウンターならはじかれない
  const struck = specials.struck();
  const heavy = miracle ? null : struck;
  if (heavy) knockBack(me, heavy.push);
  G.hitter = 'me';
  me.lastHitZ = me.pos.z;
  me.home = null;
  G.bounces = 0;
  const inSpeed = ball.v.length(); // 来た球の速さ（m/s）
  sfx.hit(swing.power, { pos: ball.p, kind: swing.kind, hard: smash || jump, smash, speed: inSpeed });
  sfx.swing(swing.power, me.pos);
  if (HIT_FEEL_ON) {
    const tier = feelTier({ res, power: swing.power, smash, jump, kind: swing.kind, dive });
    hitFeel(tier, me, ball.p, { stop: !miracle });
  }
  if (me.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [me.gRd.spark, 0xffffff]);
  swingAtBall(dive, smash, jump);
  snapBall(me);
  launchShot({
    lane: swing.lane,
    aim: swing.aim,
    power: swing.power,
    kind: swing.kind,
    res,
    q,
    elapsed: 0,
    allowSpecial: !dive && (!G.practice || tutorial.allow('special')) && !miracle,
    good,
    chance,
    dive,
    smash: smash && !miracle,
    jump: jump && !miracle,
    heavy,
    counter: miracle,
    inSpeed,
    hitY: ball.p.y,
  });
  onBallStruck();
  if (miracle) miracleCounter(returned);
  else if (returned) {
    showCombo(heavy ? '重い！ はじかれた' : 'ひっさつを 返した！', heavy ? 'miss' : 'just');
    sfx.crowd(1.1);
  }
}

// タイミングの判定。res は結果の種類、q は当たりの良さ（0〜1）、good はジャストの範囲で押したか。
// 押した瞬間とジャストの時刻（G.justAt）のずれで判定し、時刻を予測できなかったときは距離で判定する
function judgeTiming(pressAt, d, dive) {
  if (dive) return { res: 'far', q: 0.35, good: false };
  if (G.justAt !== null) {
    const off = pressAt - G.justAt;
    const justWindow = justWindowNow();
    const good = Math.abs(off) <= justWindow;
    const wrong = off < 0 ? 'early' : 'late';
    return { res: good ? 'just' : wrong, q: clamp(1 - Math.max(0, Math.abs(off) - justWindow) / 0.3, 0.2, 1), good };
  }
  const res = judge(ball.p, ball.v, d);
  const q = clamp(1 - Math.max(0, Math.abs(d - PLAYER.sweetSpot) - PLAYER.justTol) / 0.8, 0.2, 1);
  return { res, q: res === 'near' ? Math.min(q, 0.45) : q, good: false };
}

// 打つ瞬間の体の動き
function swingAtBall(dive, smash, jump) {
  if (dive) {
    startDive(me, ball.p);
    if (G.pt) G.pt.dive = true;
    return;
  }
  if (smash) {
    me.char.act('smash');
  } else if (me.char.actName() === 'smash') {
    // スマッシュの構えで待っていたが、球がふつうの高さだったので振りを変える
    me.char.act(isForehand(me, ball.p.x) ? 'fore' : 'back');
  }
  me.char.hit(ball.p);
  if (jump && smash) me.char.jump();
  else if (jump) me.char.jump(0.4);
}

// 球を打ち出す。o は shootTo に渡す値
function launchShot(o) {
  if (o.lane === null) {
    // スワイプの向きがまだ決まっていないので、いったんまっすぐ打つ。ミスも、向きが決まって打ち直すときに決める
    const r = shootTo({ ...o, lane: 0, aim: 0, kind: 'spin', res: 'just', allowSpecial: false, noMiss: true });
    G.special = false;
    G.prov = { o, r, at: G.clock, hitY: o.hitY };
  } else {
    finishShot(o, shootTo(o));
  }
}

// 打つ前に見せるチャンスを決める。なければ null。{ type, why, lane, power } を返す。
// type  'lane'（空いたレーンへ打つ）、'lob'、'drop'、'pinch'（高く深く、クロスへ返す）
// why   'open'（左右に振って空いた）、'attack'（短い球を攻める）、'pass'（ネットの CPU の横を抜く）、
//       'offense'・'defense'（攻めのロブ・立て直しのロブ）、'drop'（深く下がった CPU に、手前へ落とす）
// power ゲージが満タンで、必殺ショットを打てる
//
// ピンチ、CPU がネットにいる、短い球、左右に振った、の順に調べる。
// ふつうのラリーではクロスに返すのが基本なので、チャンスを出さない
export function computeChance() {
  if (G.practice) return tutChance();
  if (!(G.live && G.hitter === 'cpu' && !G.serveFlight && G.rally >= 2 && ball.p.z > 0)) return null;
  const path = predict(ball, 1);
  if (!path) return null;
  // CPU からいちばん遠いレーンと、その距離
  let best = 0;
  let gap = -1;
  for (const l of [-1, 0, 1]) {
    const g = Math.abs(l * LANE_X - cpu.pos.x);
    if (g > gap) {
      gap = g;
      best = l;
    }
  }
  const power = G.charge >= me.mod.charge;
  const spot = interceptSpot(me, 1, PLAYER.speed * me.mod.speed, PLAYER.sweetSpot);
  const pinch = !!spot && Math.hypot(spot.x - me.pos.x, spot.z - me.pos.z) > TACTICS.pinchDist;
  // ネットへ走っているときは、いまの位置ではなく行き先で考える
  const oppZ = Math.max(cpu.pos.z, cpu.target.z);
  const atNet = oppZ > -TACTICS.netZ;
  const closeNet = oppZ > -TACTICS.closeNetZ;
  if (pinch) return atNet ? { type: 'lob', why: 'defense', lane: 0 } : { type: 'pinch', lane: 0 };
  if (atNet) {
    return closeNet ? { type: 'lob', why: 'offense', lane: 0 } : { type: 'lane', why: 'pass', lane: best, power };
  }
  if (path.bounce.z < TACTICS.shortBounce) {
    if (cpu.pos.z < -TACTICS.deepZ && cpu.recover <= 0) return { type: 'drop', why: 'drop', lane: 0 };
    return { type: 'lane', why: 'attack', lane: best, power };
  }
  // 直前の2球を違うレーンに打ち、最後が左右どちらかなら、CPU を振ったとみなす
  const [first, last] = G.myLanes;
  const swung = G.myLanes.length >= 2 && first !== last && Math.abs(last) === 1;
  if ((swung && gap >= SPECIAL.gap) || G.cpuStretch > SPECIAL.weakStretch) {
    return { type: 'lane', why: 'open', lane: best, power };
  }
  return null;
}

// はじめての練習でのチャンス。必殺ショットの段階だけ、ゲージが満タンなら、CPU から遠い側のレーンを光らせる
function tutChance() {
  if (
    !tutorial.allow('special') ||
    G.charge < me.mod.charge ||
    !(G.live && G.hitter === 'cpu' && !G.serveFlight && ball.p.z > 0)
  ) {
    return null;
  }
  return { type: 'lane', why: 'open', lane: cpu.pos.x > 0 ? -1 : 1, power: true };
}

export function initPlayerShot() {
  me.pressAt = -9;
  input = createInput(renderer.domElement, onShot, onPress);
}
