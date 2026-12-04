// ボールの物理（飛ぶ・はねる・ネット）と、狙った場所に打つための計算
import * as THREE from 'three';
import { CONFIG } from './config.js';

const C = CONFIG.court;
const P = CONFIG.physics;
const K = CONFIG.kinds;
export const HALF_L = C.length / 2;
export const HALF_W = C.singlesWidth / 2;
const NET_HALF = C.doublesWidth / 2 + 0.914;

export function netHeight(x) {
  const t = Math.min(Math.abs(x) / NET_HALF, 1);
  return C.netCenter + (C.netPost - C.netCenter) * t * t;
}

// side: +1 = 自分のコート（手前）、-1 = CPUのコート（奥）
export function isIn(x, z, side) {
  const m = 0.03;
  return Math.abs(x) <= HALF_W + m && z * side >= 0 && z * side <= HALF_L + m;
}

export function createBallState() {
  return { p: new THREE.Vector3(), v: new THREE.Vector3(), netHit: false, kind: 'flat' };
}

// 1ステップ進める。バウンドやネットに当たったら events に追加する
export function stepBall(b, dt, events) {
  const px = b.p.x, py = b.p.y, pz = b.p.z;
  const k = K[b.kind] || K.flat;
  b.v.y -= k.g * dt;
  b.p.addScaledVector(b.v, dt);

  if (!b.netHit && pz !== 0 && Math.sign(pz) !== Math.sign(b.p.z)) {
    const t = pz / (pz - b.p.z);
    const xAt = px + (b.p.x - px) * t;
    const yAt = py + (b.p.y - py) * t;
    if (Math.abs(xAt) < NET_HALF && yAt > netHeight(xAt) - 0.07 && yAt < netHeight(xAt) + P.ballRadius * 0.5) {
      // ネットの白帯にかすって、向こう側にポトリと落ちる（サーブならレット）
      b.p.set(xAt, netHeight(xAt) + P.ballRadius, -Math.sign(pz) * 0.06);
      b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.3 + 1.2, b.v.z * 0.4);
      events?.push({ type: 'cord' });
    } else if (Math.abs(xAt) < NET_HALF && yAt < netHeight(xAt)) {
      b.netHit = true;
      b.p.set(xAt, yAt, Math.sign(pz) * 0.08);
      b.v.set(b.v.x * 0.1, Math.min(b.v.y, 0) * 0.2, -b.v.z * 0.08);
      events?.push({ type: 'net' });
    }
  }

  if (b.p.y < P.ballRadius && b.v.y < 0) {
    const vin = -b.v.y;   // ぶつかった速さ（音の大きさに使う）
    b.p.y = P.ballRadius;
    b.v.y = -b.v.y * k.by;
    b.v.x *= k.bxz;
    b.v.z *= k.bxz;
    if (b.v.y < 0.4) b.v.y = 0;
    events?.push({ type: 'bounce', x: b.p.x, z: b.p.z, vy: vin });
  }
}

// from から (tx, tz) に、だいたい T 秒で落ちる初速を求める（ネットは必ず越える）
// g：球種の落ちる強さ（config.kinds の g）
export function solveShot(from, tx, tz, T, g = P.gravity) {
  let t = T;
  for (let i = 0; i < 40; i++, t += 0.05) {
    const vx = (tx - from.x) / t;
    const vz = (tz - from.z) / t;
    const vy = (P.ballRadius - from.y + 0.5 * g * t * t) / t;
    const tn = -from.z / vz;
    if (tn > 0 && tn < t) {
      const yN = from.y + vy * tn - 0.5 * g * tn * tn;
      if (yN < netHeight(from.x + vx * tn) + CONFIG.shot.netMargin) continue;
    }
    return new THREE.Vector3(vx, vy, vz);
  }
  return new THREE.Vector3((tx - from.x) / t, 6, (tz - from.z) / t);
}

// この先ボールがどこでバウンドし、どこで打ちごろになるかを予測する
const sim = createBallState();
export function predict(b, side) {
  sim.p.copy(b.p); sim.v.copy(b.v); sim.netHit = b.netHit; sim.kind = b.kind;
  const ev = [];
  const dt = 1 / 60;
  let bounce = null;
  for (let t = 0; t < 4; t += dt) {
    ev.length = 0;
    stepBall(sim, dt, ev);
    if (sim.netHit) return null;
    for (const e of ev) {
      if (e.type !== 'bounce') continue;
      if (bounce) return { bounce, hit: { x: sim.p.x, y: sim.p.y, z: sim.p.z, t } };
      bounce = { x: e.x, z: e.z, t };
      if (e.z * side < 0) return null;
    }
    if (bounce && t > bounce.t + 0.12 && sim.v.y < 0 && sim.p.y < 1.1) {
      return { bounce, hit: { x: sim.p.x, y: sim.p.y, z: sim.p.z, t } };
    }
    if (bounce && Math.abs(sim.p.z) > HALF_L + C.backRoom) {
      return { bounce, hit: { x: sim.p.x, y: sim.p.y, z: sim.p.z, t } };
    }
  }
  return bounce ? { bounce, hit: { x: sim.p.x, y: sim.p.y, z: sim.p.z, t: 4 } } : null;
}
