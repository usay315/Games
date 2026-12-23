// ボールの先読み。軌道の線、移動アシスト、CPU の移動、チャンスの判定に使う。
// どの関数も、ボールの写しを stepBall で進めて調べるので、風や重力の変化もそのまま反映される
import { CONFIG } from '../config.js';
import { HALF_L, createBallState, copyBall, stepBall, predict, findHitSpot, timeK } from '../ball.js';
import { clamp } from '../util.js';
import { me, cpu } from './actors.js';
import { G, ball } from './state.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const SERVICE_LINE = CONFIG.court.serviceLine;

const pathSim = createBallState();
const pathEvents = [];
// 軌道の線を打ち切る z（m）。観客席の前の壁の位置で、js/stadium.js と合わせる
const PATH_END_Z = HALF_L + CONFIG.court.backRoom + 2.6;
// これからボールが通る点を [x, y, z, x, y, z, …] で返す。2回目のバウンド、ネット、観客席の前のどれかで終わる。
// 高いロブは2回目のバウンドまで4秒以上かかるので、8秒先まで調べる
export function predictPath() {
  copyBall(pathSim, ball);
  const out = [ball.p.x, ball.p.y, ball.p.z];
  let bounces = 0;
  for (let i = 1, end = 60 * 8 * timeK(); i < end; i++) {
    pathEvents.length = 0;
    stepBall(pathSim, 1 / 60, pathEvents);
    for (const e of pathEvents) if (e.type === 'bounce') bounces++;
    if (i % 2 === 0 || pathEvents.length) out.push(pathSim.p.x, pathSim.p.y, pathSim.p.z);
    if (bounces >= 2 || pathSim.netHit || Math.abs(pathSim.p.z) > PATH_END_Z) break;
  }
  return out;
}

// 走って間に合う打点を選び、そのときに立つ場所 { x, z, t } を返す（js/ball.js の findHitSpot）。ネットにかかる球なら null。
// side は受ける側（1 は自分、-1 は CPU）、speed は走る速さ、offset は打点から体を横に離す距離（m）
export function interceptSpot(a, side, speed, offset, src = ball) {
  const bounced = G.bounces > 0 && src.p.z * side > 0;
  return findHitSpot(src, a.pos, { side, speed, offset, bounced });
}

const crossSim = createBallState();
// ボールが奥へ飛んで z を通るときの x と高さ。CPU がネットぎわでボレーを待つ位置を決めるのに使う
export function crossAt(z, src = ball) {
  copyBall(crossSim, src);
  crossSim.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    stepBall(crossSim, 1 / 60, null);
    if (crossSim.netHit) return null;
    if (crossSim.p.z <= z) return { x: crossSim.p.x, y: crossSim.p.y };
  }
  return null;
}

const airSim = createBallState();
const airEvents = [];
// 自分に来たロブを、はねる前にスマッシュできる立ち位置。なければ null
export function airSpot() {
  if (G.serveFlight) return null;
  copyBall(airSim, ball);
  airSim.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    airEvents.length = 0;
    stepBall(airSim, 1 / 60, airEvents);
    if (airEvents.length) return null;
    if (airSim.v.y < 0 && airSim.p.y < SHOT.reachHigh - 0.3 && airSim.p.z > 1.5) {
      if (airSim.p.y < SHOT.smashHeight) return null;
      const side = airSim.p.x - me.pos.x >= 0 ? 1 : -1;
      return { x: airSim.p.x - side * PLAYER.sweetSpot * 0.6, z: airSim.p.z + 0.2 };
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
