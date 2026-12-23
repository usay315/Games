// 自分と CPU の移動。移動アシスト、よろけ、振りの構えもここで扱う
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L, HALF_W, predict } from '../ball.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { gearMove } from '../gears.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
import { CPU_REACH_HIGH, cpuAtNet } from './hit-range.js';
import { input } from './player-shot.js';
import { interceptSpot, crossAt, airSpot, standSpot, recoverSpot } from './prediction.js';
import { fx, fever, stage, specials } from './scene-setup.js';
import { serveSide } from './serve.js';
import { G, ball } from './state.js';
import { foreseeHit } from './swing-timing.js';
import { showCombo } from '../ui/hud.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;
const BACK_ROOM = CONFIG.court.backRoom;

// a を wish（行きたい向き。長さは 0〜1）へ動かす。speed は走る速さ、accel は加速度、zMin と zMax は動ける範囲
export function moveActor(a, wish, speed, accel, dt, zMin, zMax) {
  // よろけているあいだは遅くなる
  if (a.slowT > 0) {
    a.slowT -= dt;
    speed *= a.slowK;
  }
  const wet = CONFIG.physics.grip < 1;
  if (a.gear) {
    // ギアのくつは、走る向き・コート・フィーバー・加速と減速に応じて効く（js/gears.js）
    const gm = gearMove(a.gS, Math.sign(a.pos.z) || 1, wish, a.vel, {
      court: stage.state.court,
      fever: fever.level,
      wet,
    });
    speed *= gm.speed;
    accel *= gm.accel;
  }
  const dv = wish.clone().multiplyScalar(speed).sub(a.vel);
  // 雨では走りだしと止まりが滑る。くつ「クレースパイク」をはいていれば滑らない
  if (!(wet && a.gS?.noSlip)) accel *= CONFIG.physics.grip;
  if (dv.length() > accel * dt) dv.setLength(accel * dt);
  a.vel.add(dv);
  a.pos.addScaledVector(a.vel, dt);
  a.pos.x = clamp(a.pos.x, -HALF_W - 3, HALF_W + 3);
  a.pos.z = clamp(a.pos.z, zMin, zMax);
}

// 後ろへはじかれる。「ファイアショット」を返したときと、ボスにクリティカルが決まったときに使う
export function knockBack(a, push) {
  a.vel.z += Math.sign(a.pos.z) * push * 7;
  fx.bounce(a.pos.x, a.pos.z, 8);
  fx.shake(0.12);
  sfx.spx('thud', 0.8);
}

// 「ジャイアントスマッシュ」がはねたときによろける。s.t 秒のあいだ、走る速さが s.k 倍になる
export function stun(a, s) {
  a.slowT = s.t;
  a.slowK = s.k;
  if (a === me) showCombo('よろけた！', 'miss');
}

// a から target への向き。残りが slow（m）より近くなったら、行き過ぎないように長さを縮める
export function toward(a, target, slow = 0.6) {
  const d = new THREE.Vector3(target.x - a.pos.x, 0, target.z - a.pos.z);
  const len = d.length();
  if (len < 0.05) return d.set(0, 0, 0);
  return d.multiplyScalar(Math.min(1, len / slow) / len);
}

// 自分を動かす。操作がなく移動アシストが ON なら、球を打てる場所へ走り、打ったあとは戻る
export function updatePlayer(dt) {
  const m = input.read();
  const srvMe = G.match && currentServer(G.match) === 'me';
  if (G.phase === 'toss' && srvMe) {
    me.vel.set(0, 0, 0);
    return;
  }
  if (G.phase === 'serve' && srvMe) {
    // 自分のサーブでは、トスを上げるまで、ベースラインの後ろを左右にだけ動ける
    const { sx } = serveSide();
    const x = me.pos.x + m.x * PLAYER.speed * 0.6 * dt;
    me.pos.x = sx > 0 ? clamp(x, 0.2, HALF_W - 0.1) : clamp(x, -HALF_W + 0.1, -0.2);
    return;
  }
  if (me.recover > 0) {
    me.recover -= dt;
    moveActor(me, new THREE.Vector3(), PLAYER.speed, PLAYER.accel * 0.6, dt, 1.0, HALF_L + BACK_ROOM);
    return;
  }
  if (G.live && G.hitter === 'cpu') {
    me.planTimer -= dt;
    if (me.planTimer <= 0) {
      me.plan = predict(ball, 1);
      me.planTimer = 0.15;
    }
  } else me.plan = null;
  let wish = new THREE.Vector3(m.x, 0, m.z);
  let speed = PLAYER.speed * me.mod.speed;
  if (G.assist && wish.lengthSq() < 0.01) {
    const assistSpeed = speed * PLAYER.assistSpeedRate;
    const assistWish = findAssistWish(assistSpeed, dt);
    if (assistWish) {
      wish = assistWish;
      speed = assistSpeed;
    }
  }
  moveActor(me, wish, speed, PLAYER.accel, dt, 1.0, HALF_L + BACK_ROOM);
}

// 移動アシストが向かう向き。行き先がなければ null
function findAssistWish(speed, dt) {
  if (me.plan) {
    // ロブならスマッシュできる場所へ、ほかの球なら打ちやすい場所へ走る
    const spot = interceptSpot(me, 1, speed, PLAYER.sweetSpot);
    const smashSpot = ball.kind === 'lob' ? airSpot() : null;
    return toward(me, smashSpot || (spot ? { x: spot.x, z: Math.max(spot.z, 1.5) } : standSpot(me.plan)));
  }
  if (G.live && G.hitter === 'me') {
    // 打ったあとは、次の球に備えて戻る
    me.homeTimer = (me.homeTimer ?? 0) - dt;
    if (me.homeTimer <= 0 || !me.home) {
      me.home = recoverSpot();
      me.homeTimer = 0.25;
    }
    return toward(me, me.home, 0.35);
  }
  return null;
}

// CPU を動かす。球を追うか、ネットでボレーを待つか、いつ振りの構えに入るかを決める
export function updateCpu(dt) {
  if (G.phase === 'serve' || G.phase === 'toss') return;
  // マト当てとはじめての練習では、球を出す位置にいる
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') {
    moveCpu(toward(cpu, cpu.target), CPU.accel, dt);
    return;
  }
  const myBall = G.live && G.hitter === 'me'; // 自分が打った球が飛んでいる
  if (myBall && !cpu.swung && cpu.recover <= 0 && ball.p.z < 0) readyCpuSwing();
  if (cpu.recover > 0) {
    cpu.recover -= dt;
    moveCpu(new THREE.Vector3(), CPU.accel * 0.6, dt);
    return;
  }
  if (myBall && !ball.netHit) {
    // 打たれてから反応するまでは動かない
    if (cpu.react > 0) {
      cpu.react -= dt;
      moveCpu(new THREE.Vector3(), CPU.accel, dt);
      return;
    }
    cpu.planTimer -= dt;
    if (cpu.planTimer <= 0) {
      setCpuTarget();
      cpu.planTimer = 0.2;
    }
  }
  moveCpu(toward(cpu, cpu.target), CPU.accel, dt);
}

const moveCpu = (wish, accel, dt) =>
  moveActor(cpu, wish, CPU.speed * cpu.mod.speed, accel, dt, -HALF_L - BACK_ROOM, -1);

// 球が近づいたら、振りの構えに入る
function readyCpuSwing() {
  if (Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z) >= 3.2) return;
  cpu.swung = true;
  cpu.char.act(swingKind(foreseeHit(cpu, 0.8), isForehand(cpu, ball.p.x)), { volley: G.bounces === 0 });
}

// 振りの種類。hit は当たりそうな時刻と場所（foreseeHit の返り値）で、高い球ならスマッシュにする
function swingKind(hit, forehand) {
  if (hit && hit.p.y > SHOT.smashHeight) return 'smash';
  return forehand ? 'fore' : 'back';
}

// CPU の行き先を決める。
// だます必殺ショットでも、最後に落ちる軌道で考える。返せる確率が型によって変わらないようにするため
function setCpuTarget() {
  const planBall = specials.planBall();
  const cross = cpuAtNet() ? crossAt(cpu.pos.z, planBall) : null;
  // ネットの近くでは、球の通り道の横でボレーを待つ
  if (cross && cross.y < CPU_REACH_HIGH) {
    cpu.target.set(cross.x + (cross.x > cpu.pos.x ? -0.6 : 0.6), 0, cpu.pos.z);
    return;
  }
  const spot = interceptSpot(cpu, -1, CPU.speed * cpu.mod.speed, CPU.sweet * 0.65, planBall);
  if (spot) cpu.target.set(spot.x, 0, Math.min(spot.z, -1.5));
}

// ボールの x（bx）が、ラケットを持つ手の側（フォア）にあるか。
// 自分は奥、CPU は手前を向いているので左右が逆になり、左ききではさらに逆になる
export function isForehand(a, bx) {
  return (bx - a.pos.x) * (a === me ? 1 : -1) * (a.hand === 'L' ? -1 : 1) >= 0;
}

// 振りの構えに入る。当たった瞬間に char.hit() で振りぬく。
// lane は打つ方向（-1 左、0 中央、1 右）で、そちらへ体を少しひねる
export function startSwing(a, forehand, lane) {
  const hit = a === me && G.live ? foreseeHit(me, 0.8) : null;
  a.char.act(swingKind(hit, forehand), {
    lane: lane || 0,
    volley: G.live && G.bounces === 0 && !G.serveFlight,
  });
}
