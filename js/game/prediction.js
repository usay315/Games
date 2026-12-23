// ボールの先読み。軌道の線、移動アシスト、CPU の移動、チャンスの判定に使う。
// どの関数も、ボールの写しを stepBall で進めて調べるので、風や重力の変化もそのまま反映される
import { CONFIG } from '../config.js';
import { HALF_L, createBallState, copyBall, stepBall, predict, timeK } from '../ball.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
import { G, ball } from './state.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const SERVICE_LINE = CONFIG.court.serviceLine;

const simC = createBallState();
const simP = createBallState();
const evP = [];
// 軌道の線を打ち切る z（m）。観客席の前の壁の位置で、js/stadium.js と合わせる
const PATH_END_Z = HALF_L + CONFIG.court.backRoom + 2.6;
// これからボールが通る点を [x, y, z, x, y, z, …] で返す。2回目のバウンド、ネット、観客席の前のどれかで終わる。
// 高いロブは2回目のバウンドまで4秒以上かかるので、8秒先まで調べる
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

const simI = createBallState();
const evI = [];
// 2回はねる前に、走って間に合う打点を選び、そのときに立つ場所 { x, z, t } を返す。ネットにかかる球なら null。
// 打ちごろの高さ（0.45〜1.5m）で間に合う点があれば、その中から選ぶ。
// なければ間に合ういちばん早い点、それもなければ2回目のバウンドの直前（飛びこみ）にする。
// side は受ける側（1 は自分、-1 は CPU）、speed は走る速さ、delay は動きだすまでの秒数、
// offset は打点から体を横に離す距離（m）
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
      // 小さいほど良い点数。落ちてくる球を最もよいとし、上がりぎわの球は減点する。
      // ベースラインの 1.5m より後ろは、下がるほど減点する。深い球を追って下がりすぎず、上がりぎわで打つようにするため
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

// ボールが奥へ飛んで z を通るときの x と高さ。CPU がネットぎわでボレーを待つ位置を決めるのに使う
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

const simA = createBallState();
const evA = [];
// 自分に来たロブを、はねる前にスマッシュできる立ち位置。なければ null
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

// 予測した打点（predict の返り値 plan）から、ラケット1本分だけ横に立つ位置
export function standSpot(plan) {
  const h = plan.hit;
  const side = h.x - me.pos.x >= 0 ? 1 : -1;
  return { x: h.x - side * PLAYER.sweetSpot, z: Math.max(h.z + 0.3, 1.5) };
}

// 打ったあとに戻る位置。
// 左右は、ほぼコートの中央で、CPU が打つ場所の側へ少しだけ寄る。
// 前後は、ベースラインのすぐ後ろ。ネットの近くで打ったときは、下がる途中で打たれるのを避けて、ネットのそばで構える
export function recoverSpot() {
  const atNet = (me.lastHitZ ?? HALF_L) < SERVICE_LINE + 0.5;
  const pr = G.serveFlight ? null : predict(ball, -1);
  const ox = pr ? pr.hit.x : cpu.pos.x;
  return { x: clamp(ox * 0.2, -0.9, 0.9), z: atNet ? 3.6 : HALF_L + 0.6 };
}
