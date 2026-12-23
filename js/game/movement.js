// 自分と CPU の移動
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L, HALF_W, predict } from '../ball.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { gearMove } from '../gears.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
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

export function moveActor(a, wish, speed, accel, dt, zMin, zMax) {
  if (a.slowT > 0) {
    a.slowT -= dt;
    speed *= a.slowK;
  } // よろけている（ひっさつ「ジャイアントスマッシュ」）
  const wet = CONFIG.physics.grip < 1;
  if (a.gear) {
    // ギアの くつ（js/gears.js）：前・後ろ・コート・フィーバー・走りだし・止まり
    const gm = gearMove(a.gS, Math.sign(a.pos.z) || 1, wish, a.vel, {
      court: stage.state.court,
      fever: fever.level,
      wet,
    });
    speed *= gm.speed;
    accel *= gm.accel;
  }
  const dv = wish.clone().multiplyScalar(speed).sub(a.vel);
  if (!(wet && a.gS?.noSlip)) accel *= CONFIG.physics.grip; // あめ：走りだし・止まりが すべる（自分も CPU も。js/stages.js）。クレースパイクは すべらない
  if (dv.length() > accel * dt) dv.setLength(accel * dt);
  a.vel.add(dv);
  a.pos.addScaledVector(a.vel, dt);
  a.pos.x = clamp(a.pos.x, -HALF_W - 3, HALF_W + 3);
  a.pos.z = clamp(a.pos.z, zMin, zMax);
}

// はじかれる（ひっさつ「ファイアショット」を返した）：うしろへ よろけて、砂ぼこり
export function knockBack(a, push) {
  a.vel.z += Math.sign(a.pos.z) * push * 7;
  fx.bounce(a.pos.x, a.pos.z, 8);
  fx.shake(0.12);
  sfx.spx('thud', 0.8);
}

// よろける（ひっさつ「ジャイアントスマッシュ」が はねた）：少しのあいだ 足が おそい
export function stun(a, s) {
  a.slowT = s.t;
  a.slowK = s.k;
  if (a === me) showCombo('よろけた！', 'miss');
}

export function toward(a, target, slow = 0.6) {
  const d = new THREE.Vector3(target.x - a.pos.x, 0, target.z - a.pos.z);
  const len = d.length();
  if (len < 0.05) return d.set(0, 0, 0);
  return d.multiplyScalar(Math.min(1, len / slow) / len);
}

export function updatePlayer(dt) {
  const m = input.read();
  const srvMe = G.match && currentServer(G.match) === 'me';
  if (G.phase === 'toss' && srvMe) {
    me.vel.set(0, 0, 0);
    return;
  }
  if (G.phase === 'serve' && srvMe) {
    // サーブ前は、ベースラインの後ろで左右だけ動ける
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
  if (G.assist && wish.lengthSq() < 0.01 && me.plan) {
    const sp = interceptSpot(me, 1, speed * PLAYER.assistSpeedRate, 0, PLAYER.sweetSpot);
    wish = toward(
      me,
      (ball.kind === 'lob' && airSpot()) || (sp ? { x: sp.x, z: Math.max(sp.z, 1.5) } : standSpot(me.plan)),
    ); // ロブならスマッシュできる場所へ
    speed *= PLAYER.assistSpeedRate;
  } else if (G.assist && wish.lengthSq() < 0.01 && G.live && G.hitter === 'me') {
    // 打ったら、次の球にそなえて戻る（リカバリー）
    me.homeTimer = (me.homeTimer ?? 0) - dt;
    if (me.homeTimer <= 0 || !me.home) {
      me.home = recoverSpot();
      me.homeTimer = 0.25;
    }
    wish = toward(me, me.home, 0.35);
    speed *= PLAYER.assistSpeedRate;
  }
  moveActor(me, wish, speed, PLAYER.accel, dt, 1.0, HALF_L + BACK_ROOM);
}

export function updateCpu(dt) {
  if (G.phase === 'serve' || G.phase === 'toss') return;
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') {
    moveActor(cpu, toward(cpu, cpu.target), CPU.speed * cpu.mod.speed, CPU.accel, dt, -HALF_L - BACK_ROOM, -1);
    return;
  } // マトあて：球出しの 場所に いる
  // ボールが近づいたらテイクバックを始める
  if (
    G.live &&
    G.hitter === 'me' &&
    !cpu.swung &&
    cpu.recover <= 0 &&
    ball.p.z < 0 &&
    Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z) < 3.2
  ) {
    cpu.swung = true;
    const f = foreseeHit(cpu, 0.8); // 高い球なら、はじめからスマッシュの構え
    cpu.char.act(f && f.p.y > SHOT.smashHeight ? 'smash' : isForehand(cpu, ball.p.x) ? 'fore' : 'back', {
      volley: G.bounces === 0,
    });
  }
  if (cpu.recover > 0) {
    cpu.recover -= dt;
    moveActor(cpu, new THREE.Vector3(), CPU.speed * cpu.mod.speed, CPU.accel * 0.6, dt, -HALF_L - BACK_ROOM, -1);
    return;
  }
  if (G.live && G.hitter === 'me' && !ball.netHit) {
    if (cpu.react > 0) {
      cpu.react -= dt;
      moveActor(cpu, new THREE.Vector3(), CPU.speed * cpu.mod.speed, CPU.accel, dt, -HALF_L - BACK_ROOM, -1);
      return;
    }
    cpu.planTimer -= dt;
    if (cpu.planTimer <= 0) {
      const cr = cpu.pos.z > -7 ? crossAt(cpu.pos.z, specials.planBall()) : null; // だます ひっさつは、ほんとうの道すじで考える（返せる確率を どの型でも同じに）
      if (cr && cr.y < SHOT.reachHigh - 0.4) {
        cpu.target.set(cr.x + (cr.x > cpu.pos.x ? -0.6 : 0.6), 0, cpu.pos.z);
      } // ネットでボレーを待つ
      else {
        const sp = interceptSpot(
          cpu,
          -1,
          CPU.speed * cpu.mod.speed,
          Math.max(0, cpu.react),
          CPU.sweet * 0.65,
          specials.planBall(),
        );
        if (sp) cpu.target.set(sp.x, 0, Math.min(sp.z, -1.5));
      }
      cpu.planTimer = 0.2;
    }
  }
  moveActor(cpu, toward(cpu, cpu.target), CPU.speed * cpu.mod.speed, CPU.accel, dt, -HALF_L - BACK_ROOM, -1);
}

// lane：打つ方向に体を少しひねる（-1 左 / 0 まん中 / 1 右）
// ボールがラケットを持つ手の側（フォア）か。自分は奥（-Z）、CPU は手前を向いているので、右手の側が反対。左ききはさらに反対
export function isForehand(a, bx) {
  return (bx - a.pos.x) * (a === me ? 1 : -1) * (a.hand === 'L' ? -1 : 1) >= 0;
}

// テイクバックを始める（当たった瞬間に char.hit() で振りぬく）
export function startSwing(a, forehand, lane) {
  const f = a === me && G.live ? foreseeHit(me, 0.8) : null; // 高い球なら、はじめからスマッシュの構え
  a.char.act(f && f.p.y > SHOT.smashHeight ? 'smash' : forehand ? 'fore' : 'back', {
    lane: lane || 0,
    volley: G.live && G.bounces === 0 && !G.serveFlight,
  });
}
