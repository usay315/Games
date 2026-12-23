// 自分のショット：入力の受けつけ、タイミングの判定、打つ処理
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

const REAIM = 0.45; // タッチで先に打ったあと、スワイプの向きで打ち直せる時間
export let input;
// ★を たす（ジャスト・フィーバーリング・ミラクルカウンター）。はじめて いっぱいに なったら、ひっさつの 打ち方を 教える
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

export function onShot(shot) {
  if (!G.match || G.phase === 'title' || G.phase === 'over' || G.paused) return;
  if (SP_SHOW_ON && G.phase === 'replay') {
    skipCutin();
    return;
  } // VS-4b：ボタンで リプレイを とばす（打つ 動きに しない）
  if (SP_SHOW_ON && performance.now() < G.skipLock) return; // VS-4b：とばした 指を はなした とき（スワイプの おわり）で トスしない
  // タッチは指がふれた瞬間をタイミングにする（スワイプの向きが決まるまでの遅れを取りのぞく）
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
    // 指がふれた時点で構えていた → 向きだけ決める
    me.pending.lane = shot.lane;
    me.pending.aim = shot.aim;
    me.pending.power = shot.power;
    me.pending.kind = shot.kind;
    return;
  }
  if (shot.touch && G.prov && G.clock - G.prov.at < REAIM) {
    // 指がふれた瞬間にもう打っていた → スワイプの向きに打ち直す
    const o = {
      ...G.prov.o,
      lane: shot.lane,
      aim: shot.aim,
      power: shot.power,
      kind: shot.kind,
      elapsed: G.clock - G.prov.at,
    };
    // 強いスワイプで高めの球だった → ジャンプショット
    if (!o.smash && !o.jump && shot.power >= 0.75 && G.prov.hitY > SHOT.jumpShotHeight) {
      o.jump = true;
      me.char.jump(0.4);
    }
    G.prov = null;
    finishShot(o, shootTo(o));
    trajectory.update2(kindColor(ball.kind), predictPath());
    cpu.planTimer = 0;
    return;
  }
  startSwing(me, isForehand(me, ball.p.x), shot.aim ?? shot.lane);
  me.pending = { ...shot, window: PLAYER.swingWindow };
}

// 指が右側にふれた瞬間：ボールが来ているなら、すぐ構えて打てる状態にする
function onPress() {
  if (G.paused) return; // 「やめる？」をたしかめているあいだは打たない
  me.pressAt = G.clock;
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending) {
    startSwing(me, isForehand(me, ball.p.x), 0);
    me.pending = { lane: null, power: 0.45, pressAt: G.clock, window: PLAYER.swingWindow + 0.1, touch: true };
  }
}

// ジャストかどうか、ずれたなら理由（はやい・おそい・ちかい・とおい）
export function judge(bp, bv, d) {
  const L = Math.hypot(bv.x, bv.z) || 1;
  const wx = me.pos.x - bp.x;
  const wz = me.pos.z - bp.z;
  const lateral = Math.abs(wx * bv.z - wz * bv.x) / L; // ボールの通り道と自分の横の距離
  const along = (wx * bv.x + wz * bv.z) / L; // プラス＝まだ近づいてくる途中
  if (lateral < PLAYER.jamDist) return 'near';
  if (Math.abs(d - PLAYER.sweetSpot) <= PLAYER.justTol) return 'just';
  if (d < PLAYER.sweetSpot) return 'late';
  if (lateral > PLAYER.sweetSpot + PLAYER.justTol) return 'far';
  return along > 0 ? 'early' : 'late';
}

// ジャストは頭の上に小さく。ずれはポイントの合間にまとめて伝える
export function judgeFeedback(res) {
  if (res === 'just') {
    G.streak++;
    meetNote('just');
    if (!G.practice || tutorial.allow('charge')) addCharge(G.hap === 'gold' ? me.mod.charge : 1); // れんしゅうでは ひっさつは ためない（はじめての れんしゅう 5 は ためる）。ゴールデンタイム：1回で まんタン
    updateHud();
    showCombo(G.streak >= 2 ? `ジャスト×${G.streak}！` : 'ジャスト！');
    G.burstT = 0;
    sfx.perfect();
    sfx.justNote(G.streak); // S-1：ジャストが 続くと 音階が 上がる
    if (G.ms && !G.practice) G.ms.just++;
  } else {
    G.streak = 0;
    G.misses[res] = (G.misses[res] || 0) + 1;
  }
}

// いまの ジャストの はば（秒）：ギアの ラケットで、相手の ひっさつ（miracleWin）・強打・スマッシュ（hardWin）を 返す ときだけ 広く
export function justWindowNow() {
  const R = me.gR;
  return (
    me.mod.justWin *
    (R.miracleWin && G.special && G.specialBy === 'cpu' ? R.miracleWin : 1) *
    (R.hardWin && G.inHard && !G.special ? R.hardWin : 1)
  );
}

const hittable = () =>
  G.live && G.hitter === 'cpu' && !ball.netHit && !G.serveFlight && ball.p.z > 0.2 && ball.p.y < SHOT.reachHigh;
export function tryPlayerHit(dt) {
  if (G.prov && G.clock - G.prov.at >= REAIM) {
    // 向きが決まらないまま時間がたった → まん中に打ったことにする
    finishShot({ ...G.prov.o, lane: 0, aim: 0 }, G.prov.r);
    G.prov = null;
  }
  const p = me.pending;
  if (!p) return;
  p.window -= dt;
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  const lastD = p.lastD ?? Infinity;
  p.lastD = d;
  const ok = hittable();
  const smash = ball.p.y > SHOT.smashHeight; // 高い球は自動でスマッシュ
  // もっと高い球はジャンプしてスマッシュ。強いショットで高めの球はジャンプショット
  const jump = ball.p.y > SHOT.jumpHeight || (!smash && p.power >= 0.75 && ball.p.y > SHOT.jumpShotHeight);
  // 届く範囲なら打つ。届かなくても、遠ざかっていく球には飛びこんで打つ
  const reach = PLAYER.reach * me.mod.reach * CONFIG.physics.reachK; // reachK：イベント球の でかボール
  const dive = ok && d >= reach && d < reach + PLAYER.diveReach + me.mod.dive + me.mod.diveR && d > lastD;
  if (ok && (d < reach || dive)) {
    me.pending = null;
    const chance = G.chance;
    // タイミングは「押した（指がふれた）瞬間」と「ポン」のずれで判定する
    let res;
    let q;
    let good = false;
    if (dive) {
      res = 'far';
      q = 0.35;
    } else if (G.justAt !== null) {
      const off = p.pressAt - G.justAt;
      const jw = justWindowNow();
      good = Math.abs(off) <= jw;
      res = Math.abs(off) <= jw ? 'just' : off < 0 ? 'early' : 'late';
      q = clamp(1 - Math.max(0, Math.abs(off) - jw) / 0.3, 0.2, 1);
    } else {
      res = judge(ball.p, ball.v, d);
      q = clamp(1 - Math.max(0, Math.abs(d - PLAYER.sweetSpot) - PLAYER.justTol) / 0.8, 0.2, 1);
    }
    if (res === 'near') q = Math.min(q, 0.45);
    const backSpecial = G.special && G.specialBy === 'cpu'; // CPU の必殺ショットを返した
    const miracle = backSpecial && res === 'just' && (!G.practice || tutorial.allow('miracle')); // ミラクルカウンター：ひっさつを「ポン」で 返した（はじめての れんしゅう 7 も）
    const csk = backSpecial ? G.sk : null;
    if (backSpecial) {
      G.special = false;
      G.specialBy = null;
      fx.setSpecial(false);
    }
    const struck = specials.struck(); // 飛んでいた ひっさつは おわり。「おもい」を返すと はじかれる（ミラクルカウンターなら はじかれない）
    const heavy = miracle ? null : struck;
    if (heavy) knockBack(me, heavy.push);
    G.hitter = 'me';
    me.lastHitZ = me.pos.z;
    me.home = null;
    G.bounces = 0;
    const inSpeed = ball.v.length(); // 来た球の 速さ（打つ音・はやい球の ミス）
    sfx.hit(p.power, { pos: ball.p, kind: p.kind, hard: smash || jump, smash, speed: inSpeed });
    sfx.swing(p.power, me.pos);
    if (HIT_FEEL_ON) {
      hitFeel(feelTier({ res, power: p.power, smash, jump, kind: p.kind, dive }), me, ball.p, { stop: !miracle });
    } // 打った しゅんかんに（ひっさつは あとで 上のせ）
    if (me.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [me.gRd.spark, 0xffffff]); // ギアの ラケット：打った ときの つぶ
    if (dive) {
      startDive(me, ball.p);
      if (G.pt) G.pt.dive = true;
    } else if (smash) {
      me.char.act('smash');
      me.char.hit(ball.p);
      if (jump) me.char.jump();
    } else {
      if (me.char.actName() === 'smash') me.char.act(isForehand(me, ball.p.x) ? 'fore' : 'back'); // 高いと思って構えたが、ふつうの高さだった
      me.char.hit(ball.p);
      if (jump) me.char.jump(0.4);
    }
    snapBall(me);
    const o = {
      lane: p.lane,
      aim: p.aim,
      power: p.power,
      kind: p.kind,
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
    };
    if (p.lane === null) {
      // スワイプの向きがまだ決まっていない：いったんまっすぐ打ち出し、決まったら打ち直す（ミスは 打ち直す ときに きめる）
      const r = shootTo({ ...o, lane: 0, aim: 0, kind: 'spin', res: 'just', allowSpecial: false, noMiss: true });
      G.special = false;
      G.prov = { o, r, at: G.clock, hitY: ball.p.y };
    } else {
      finishShot(o, shootTo(o));
    }
    onBallStruck();
    if (miracle) miracleCounter(csk);
    else if (backSpecial) {
      showCombo(heavy ? '重い！ はじかれた' : 'ひっさつを 返した！', heavy ? 'miss' : 'just');
      sfx.crowd(1.1);
    }
  } else if (p.window <= 0) {
    me.pending = null;
  }
}

// チャンス：{ type: 'lane'（空いたレーン）| 'lob'（相手がネット）| 'drop'（相手が後ろ）, lane, power（ひっさつゲージ満タン） }
// why：'open'（振って空いた）／'attack'（みじかい球を攻める）／'pass'（ネットの相手を抜く）
//      'offense'・'defense'（ロブ：攻め・立て直し）／'drop'（深い相手に、コートの中から）／'pinch'（ピンチ：高く深くクロスへ）
// 優先順：ピンチ → 相手がネット → みじかい球 → 振って空いた。ふつうのラリーはクロスが基本なので、チャンスは出さない
export function computeChance() {
  if (G.practice) return tutChance(); // れんしゅうでは「チャンス！」を出さない（ラリーを つづける・マトを ねらう）。はじめての れんしゅう 5 だけ ひっさつチャンス
  if (!(G.live && G.hitter === 'cpu' && !G.serveFlight && G.rally >= 2 && ball.p.z > 0)) return null;
  const TC = CONFIG.tactics;
  const pr = predict(ball, 1);
  if (!pr) return null;
  let best = 0;
  let gap = -1; // 相手からいちばん遠いレーン
  for (const l of [-1, 0, 1]) {
    const g = Math.abs(l * LANE_X - cpu.pos.x);
    if (g > gap) {
      gap = g;
      best = l;
    }
  }
  const power = G.charge >= me.mod.charge;
  const sp = interceptSpot(me, 1, PLAYER.speed * me.mod.speed, 0, PLAYER.sweetSpot);
  const pinch = !!sp && Math.hypot(sp.x - me.pos.x, sp.z - me.pos.z) > TC.pinchDist;
  const oppZ = Math.max(cpu.pos.z, cpu.target.z); // ネットに向かって走っているときは、行き先で考える
  const atNet = oppZ > -TC.netZ;
  const closeNet = oppZ > -TC.closeNetZ;
  if (pinch) return atNet ? { type: 'lob', why: 'defense', lane: 0 } : { type: 'pinch', lane: 0 };
  if (atNet) {
    return closeNet ? { type: 'lob', why: 'offense', lane: 0 } : { type: 'lane', why: 'pass', lane: best, power };
  }
  if (pr.bounce.z < TC.shortBounce) {
    if (cpu.pos.z < -TC.deepZ && cpu.recover <= 0) return { type: 'drop', why: 'drop', lane: 0 };
    return { type: 'lane', why: 'attack', lane: best, power };
  }
  // 「振った」：直前の2球が別のレーンで、最後が左右のどちらか
  const h = G.myLanes;
  const swung = h.length >= 2 && h[0] !== h[1] && Math.abs(h[1]) === 1;
  if ((swung && gap >= SPECIAL.gap) || G.cpuStretch > SPECIAL.weakStretch) {
    return { type: 'lane', why: 'open', lane: best, power };
  }
  return null;
}

// はじめての れんしゅう 5：★が いっぱいなら、ロボマルから 遠い がわの レーンが 金色（ラリーの 数・ふった かは 見ない）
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
