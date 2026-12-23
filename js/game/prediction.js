// ボールの軌道の先読み（判定と CPU の移動に使う）
import { CONFIG } from '../config.js';
import { HALF_L, createBallState, copyBall, stepBall, predict, timeK } from '../ball.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
import { G, ball } from './state.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const SERVICE_LINE = CONFIG.court.serviceLine;

// ボールが z の位置を通るときの x と高さ（ネットでボレーを待つため）
const simC = createBallState();
// これからボールが通る道すじ（2回目のバウンド・ネット・コートの外まで）：[x,y,z, ...]
const simP = createBallState();
const evP = [];
// 2回目のバウンドまで。高いロブは2回目まで4秒以上かかるので、8秒まで見る。奥・手前は観客席の前の壁まで
const PATH_END_Z = HALF_L + CONFIG.court.backRoom + 2.6; // 観客席の前（js/stadium.js と同じ）
export function predictPath() {
  copyBall(simP, ball);
  simP.netHit = ball.netHit;
  const out = [ball.p.x, ball.p.y, ball.p.z];
  let bounces = 0;
  for (let i = 1, end = 60 * 8 * timeK(); i < end; i++) {
    evP.length = 0;
    stepBall(simP, 1 / 60, evP);
    for (const e of evP) if (e.type === 'bounce') bounces++;
    if (i % 2 === 0 || evP.length) out.push(simP.p.x, simP.p.y, simP.p.z);
    if (bounces >= 2 || simP.netHit || Math.abs(simP.p.z) > PATH_END_Z) break;
  }
  return out;
}

// 2バウンドする前に打てる場所：バウンドしたあと、打てる高さ（0.22 m〜）で、走って間に合う点。
// 打ちごろ（0.45〜1.5m：落ちてくるところ優先、深すぎる所は減点）に間に合えばそこ、だめなら間に合ういちばん早い点、
// それもなければ2回目のバウンド直前（飛びこみ）。side：1＝手前（自分）、-1＝向こう（CPU）
// 返り値 { x, z }：立つ場所（ボールの通り道から offset だけ横）
const simI = createBallState();
const evI = [];
export function interceptSpot(a, side, speed, delay, offset, src = ball) {
  copyBall(simI, src);
  simI.netHit = src.netHit;
  let bounced = G.bounces > 0 && src.p.z * side > 0;
  let reach = null;
  let last = null;
  let best = null;
  let bestScore = Infinity;
  for (let t = 1 / 60, end = 4 * timeK(); t < end; t += 1 / 60) {
    evI.length = 0;
    stepBall(simI, 1 / 60, evI);
    if (simI.netHit) return null;
    let second = false;
    for (const e of evI) {
      if (e.type === 'bounce' && e.z * side > 0) {
        if (bounced) second = true;
        bounced = true;
      }
    }
    if (second) break;
    if (!bounced || simI.p.z * side < 0.3) continue;
    const y = simI.p.y;
    if (y < 0.22 || y > SHOT.reachHigh - 0.5) continue;
    const dir = Math.sign(simI.p.x - a.pos.x) || 1;
    const spot = { x: simI.p.x - dir * offset, z: simI.p.z, t };
    last = spot;
    if (Math.hypot(spot.x - a.pos.x, spot.z - a.pos.z) / speed + delay <= t) {
      reach = reach || spot;
      // 打ちごろ（高さ 0.45〜1.5m）の中から点数でえらぶ：落ちてくるところがいちばん。上がりぎわは少し減点。
      // ベースラインの 1.5m よりうしろは、下がるほど減点（深く高い球は、下がらずライジングでとらえる）
      if (y >= 0.45 && y <= 1.5) {
        const score = (simI.v.y < 0.8 ? 0 : 0.6) + Math.max(0, Math.abs(simI.p.z) - (HALF_L + 1.5)) * 0.5;
        if (score < bestScore - 1e-6) {
          bestScore = score;
          best = spot;
        }
      }
    }
  }
  return best || reach || last;
}

export function crossAt(z, src = ball) {
  copyBall(simC, src);
  simC.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    stepBall(simC, 1 / 60, null);
    if (simC.netHit) return null;
    if (simC.p.z <= z) return { x: simC.p.x, y: simC.p.y };
  }
  return null;
}

// ロブ：バウンドする前にスマッシュできる高さまで落ちてくる場所（なければ null）
const simA = createBallState();
const evA = [];
export function airSpot() {
  if (G.serveFlight) return null;
  copyBall(simA, ball);
  simA.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    evA.length = 0;
    stepBall(simA, 1 / 60, evA);
    if (evA.length) return null;
    if (simA.v.y < 0 && simA.p.y < SHOT.reachHigh - 0.3 && simA.p.z > 1.5) {
      if (simA.p.y < SHOT.smashHeight) return null;
      const side = simA.p.x - me.pos.x >= 0 ? 1 : -1;
      return { x: simA.p.x - side * PLAYER.sweetSpot * 0.6, z: simA.p.z + 0.2 };
    }
  }
  return null;
}

// ボールを打つのにちょうどいい立ち位置（ボールの横、ラケット1本分）
export function standSpot(plan) {
  const h = plan.hit;
  const side = h.x - me.pos.x >= 0 ? 1 : -1;
  return { x: h.x - side * PLAYER.sweetSpot, z: Math.max(h.z + 0.3, 1.5) };
}

// 打ったあとに戻る場所（リカバリー）
// ・左右：相手が打てる範囲のまん中＝ほぼコートのまん中（相手が打つ場所の側に少しだけ寄る）
// ・前後：ベースラインのすぐうしろ。ただしサービスラインより前（ネットの近く）で打ったときは、
//   下がるとちゅうで打たれてしまう（いちばん取りにくい場所に立つ）ので、ネットで構える
export function recoverSpot() {
  const atNet = (me.lastHitZ ?? HALF_L) < SERVICE_LINE + 0.5;
  const pr = G.serveFlight ? null : predict(ball, -1);
  const ox = pr ? pr.hit.x : cpu.pos.x;
  return { x: clamp(ox * 0.2, -0.9, 0.9), z: atNet ? 3.6 : HALF_L + 0.6 };
}
