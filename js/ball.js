// ボールの物理（飛ぶ・はねる・ネット）と、狙った場所に打つための計算
import * as THREE from 'three';
import { CONFIG } from './config.js';

const C = CONFIG.court;
const P = CONFIG.physics;
const K = CONFIG.kinds;
export const HALF_L = C.length / 2;
export const HALF_W = C.singlesWidth / 2;
const NET_HALF = C.doublesWidth / 2 + 0.914;

// うちゅうコート（js/stages.js が P.gravity・P.timeK を かえる）：ボールが とどくまでの 秒・先読みの 秒に かける
export const timeK = () => P.timeK || 1;
// トス：重力が かわっても 同じ 高さまで 上がる 速さと、いちばん上に 来るまでの 秒
const G0 = P.gravity;
export const tossSpeed = () => CONFIG.serve.tossSpeed * Math.sqrt(P.gravity / G0);
export const tossApex = () => tossSpeed() / P.gravity;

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
  // hold：空中で止まっている のこりの秒（ひっさつ「レーザービーム」）。ghost：ネットに当たらない（ひっさつ「すりぬけボール」）
  return {
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    w: new THREE.Vector3(),
    netHit: false,
    kind: 'flat',
    bounceK: null,
    hold: 0,
    ghost: false,
  };
}
// 予測用にボールの状態を写す
export function copyBall(dst, src) {
  dst.p.copy(src.p);
  dst.v.copy(src.v);
  dst.w.copy(src.w);
  dst.netHit = src.netHit;
  dst.kind = src.kind;
  dst.bounceK = src.bounceK;
  dst.hold = src.hold;
  dst.ghost = src.ghost;
  return dst;
}

// ---------- 空気：重力・空気の抵抗・回転で曲がる力（マグヌス効果） ----------
// 回転で曲がる力の大きさは「回転の速さ×半径÷ボールの速さ（S）」で決まる：CL = S / (1 + 2S)
// かぜ（ハプニング天気。P.wind：js/weather.js が かえる）：空気の ていこうを「風との ちがい」で 計算する → 風の 向きに ながされる
//   ショットの 計算（flight）・CPU の 読み（predict）・軌道の 線も ここを 通るので、ねらった 所に おちて、ずれない
//   トス（横に ほとんど うごかない 球）は ながさない：横の 速さ 2〜5m/s で 0 → 1
const R = P.realRadius;
function air(b, dt) {
  const v = b.v;
  const w = b.w;
  const sp = v.length();
  let ax = 0;
  let ay = -P.gravity;
  let az = 0;
  if (sp > 0.05) {
    const W = P.wind;
    const wk = W && (W.x || W.z) ? Math.min(1, Math.max(0, (Math.hypot(v.x, v.z) - 2) / 3)) * (P.windK ?? 1) : 0; // windK：ギア（来る 球が 曲がりにくい）
    const ux = v.x - (wk && W.x * wk);
    const uz = v.z - (wk && W.z * wk);
    const sa = wk ? Math.hypot(ux, v.y, uz) : sp;
    ax -= P.drag * sa * ux;
    ay -= P.drag * sa * v.y;
    az -= P.drag * sa * uz;
    const wl = w.length();
    if (wl > 1) {
      const S = (R * wl) / sp;
      const k = (P.magnus * P.magnusScale * (S / (1 + 2 * S)) * sp) / wl; // (ŵ×v̂)×K×CL×v² ＝ K×CL×v÷|w|×(w×v)
      ax += k * (w.y * v.z - w.z * v.y);
      ay += k * (w.z * v.x - w.x * v.z);
      az += k * (w.x * v.y - w.y * v.x);
    }
  }
  v.x += ax * dt;
  v.y += ay * dt;
  v.z += az * dt;
  w.multiplyScalar(Math.exp(-dt / P.spinDecay));
  b.p.addScaledVector(v, dt);
}

// ---------- バウンド：回転とまさつ（ボールは中が空洞の球：I＝2/3 m r²） ----------
// ・すべりながら当たると、まさつで横の速さがへり、回転が変わる
// ・トップスピンは接地点がすべりにくく、前に強くはねる。バックスピンはすべって止まり気味
function bounce(b) {
  const v = b.v;
  const w = b.w;
  const vin = -v.y;
  const vh = Math.hypot(v.x, v.z) || 1e-6;
  const dx = v.x / vh;
  const dz = v.z / vh;
  const top = w.x * dz - w.z * dx; // 進む向きに対するトップスピンの量（＋）／バックスピン（−）
  const ratio = (R * top) / vh;
  // 上下のはね返り：トップスピンは少し高く、バックスピンは低く（ゲームとして違いが分かるように少し強め）
  const ey = Math.min(
    0.88,
    Math.max(0.45, P.restitution + 0.08 * Math.min(1, Math.max(0, ratio)) - 0.25 * Math.min(1, Math.max(0, -ratio))),
  );
  const N = (1 + ey) * vin; // 上下の力積（重さ1あたり）
  const ux = v.x + R * w.z;
  const uz = v.z - R * w.x; // 接地点のすべる速さ
  let jx = -0.4 * ux;
  let jz = -0.4 * uz; // すべりが止まって転がりになる力積（α/(1+α)＝0.4）
  const jl = Math.hypot(jx, jz);
  const lim = P.friction * N;
  if (jl > lim) {
    jx *= lim / jl;
    jz *= lim / jl;
  } // まさつの限界をこえたら、すべりながらはねる
  v.x += jx;
  v.z += jz;
  w.x -= jz / ((2 / 3) * R);
  w.z += jx / ((2 / 3) * R);
  v.y = ey * vin;
  if (v.y < 0.4) v.y = 0;
  return vin;
}

// 1ステップ進める。バウンドやネットに当たったら events に追加する
export function stepBall(b, dt, events) {
  if (b.hold > 0) {
    b.hold -= dt;
    return;
  } // 空中で止まっている（速さは止まったあとの速さのまま。予測も同じに止まる）
  const px = b.p.x;
  const py = b.p.y;
  const pz = b.p.z;
  air(b, dt);

  if (!b.netHit && !b.ghost && pz !== 0 && Math.sign(pz) !== Math.sign(b.p.z)) {
    const t = pz / (pz - b.p.z);
    const xAt = px + (b.p.x - px) * t;
    const yAt = py + (b.p.y - py) * t;
    if (Math.abs(xAt) < NET_HALF && yAt > netHeight(xAt) - 0.07 && yAt < netHeight(xAt) + P.ballRadius * 0.5) {
      // ネットの白帯にかすって、向こう側にポトリと落ちる（サーブならレット）
      b.p.set(xAt, netHeight(xAt) + P.ballRadius, -Math.sign(pz) * 0.06);
      b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.3 + 1.2, b.v.z * 0.4);
      b.w.multiplyScalar(0.3);
      events?.push({ type: 'cord', x: xAt, dir: -Math.sign(pz) });
    } else if (Math.abs(xAt) < NET_HALF && yAt < netHeight(xAt)) {
      b.netHit = true;
      const sp = b.v.length(); // 当たる 前の 速さ（ネットの 網の ゆれ。VS-4a）
      b.p.set(xAt, yAt, Math.sign(pz) * 0.08);
      b.v.set(b.v.x * 0.1, Math.min(b.v.y, 0) * 0.2, -b.v.z * 0.08);
      b.w.multiplyScalar(0.1);
      events?.push({ type: 'net', x: xAt, y: yAt, dir: -Math.sign(pz), speed: sp });
    }
  }

  if (b.p.y < P.ballRadius && b.v.y < 0) {
    b.p.y = P.ballRadius;
    const vin = bounce(b); // ぶつかった速さ（音の大きさに使う）
    // ひっさつショットの はずみ（1回目のバウンドだけ）：bounceK＝{ h：高さ, v：前への速さ }にかける。スターは ほとんど進まない、ほのおは大きくはねる
    if (b.bounceK) {
      b.v.y *= b.bounceK.h ?? 1;
      b.v.x *= b.bounceK.v ?? 1;
      b.v.z *= b.bounceK.v ?? 1;
      b.bounceK = null;
    }
    // イベント球の ぽよんぽよん（P.hop：はねる 高さの 倍。高さは 速さの 2じょう なので √）。CPU の 読み（predict）も ここを 通る
    if (P.hop > 0 && P.hop !== 1) b.v.y *= Math.sqrt(P.hop);
    events?.push({ type: 'bounce', x: b.p.x, z: b.p.z, vy: vin });
  }
}

// ---------- 狙った場所に打つ ----------
// 回転のベクトル：トップスピンの軸は「上 × 進む向き」。side は横回転（＋で左へ曲がる）
function spinFor(v, spin, side = 0, out = new THREE.Vector3()) {
  const h = Math.hypot(v.x, v.z) || 1e-6;
  return out.set((v.z / h) * spin, side, (-v.x / h) * spin);
}
// 空中だけを進めて、最初に地面に着く場所・時刻と、ネットの上を通る高さを調べる
const fly = createBallState();
function flight(from, v, w, maxT) {
  fly.p.copy(from);
  fly.v.copy(v);
  fly.w.copy(w);
  const dt = 1 / 120;
  let t = 0;
  let netY = null;
  let netX = 0;
  while (t < maxT) {
    const x0 = fly.p.x;
    const y0 = fly.p.y;
    const z0 = fly.p.z;
    air(fly, dt);
    t += dt;
    if (netY === null && z0 !== 0 && Math.sign(z0) !== Math.sign(fly.p.z)) {
      const k = z0 / (z0 - fly.p.z);
      netY = y0 + (fly.p.y - y0) * k;
      netX = x0 + (fly.p.x - x0) * k;
    }
    if (fly.p.y <= P.ballRadius && fly.v.y < 0) {
      const k = (y0 - P.ballRadius) / Math.max(1e-6, y0 - fly.p.y); // 地面の高さちょうどまで戻す
      return { x: x0 + (fly.p.x - x0) * k, z: z0 + (fly.p.z - z0) * k, t: t - dt + dt * k, netY, netX };
    }
  }
  return { x: fly.p.x, z: fly.p.z, t, netY, netX };
}
// 3×3 の連立方程式（ガウスの消去法）
function solve3(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-9) return null;
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}
// from から (tx, tz) に、だいたい T 秒で落ちる初速を求める（ネットは必ず越える。throughNet：越えなくてよい＝すりぬけボール）
// kind：球種（回転の量は config.kinds の spin）。返す速さの .w に回転のベクトルが入る
export function solveShot(from, tx, tz, T, kind = 'flat', side = 0, throughNet = false) {
  const spin = (K[kind] || K.flat).spin;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const vv = new THREE.Vector3();
  const ww = new THREE.Vector3();
  let tt = T;
  for (let tries = 0; tries < 24; tries++, tt += 0.06) {
    // 最初の見当：重力だけの放物線
    v.set((tx - from.x) / tt, (P.ballRadius - from.y + 0.5 * P.gravity * tt * tt) / tt, (tz - from.z) / tt);
    let r;
    for (let it = 0; it < 10; it++) {
      spinFor(v, spin, side, w);
      r = flight(from, v, w, tt + 2.5);
      const e = [r.x - tx, r.z - tz, r.t - tt];
      if (Math.abs(e[0]) < 0.02 && Math.abs(e[1]) < 0.02 && Math.abs(e[2]) < 0.008) break;
      const J = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      const h = 0.04;
      for (let c = 0; c < 3; c++) {
        vv.copy(v);
        vv.setComponent(c, vv.getComponent(c) + h);
        const q = flight(from, vv, spinFor(vv, spin, side, ww), tt + 2.5);
        J[0][c] = (q.x - r.x) / h;
        J[1][c] = (q.z - r.z) / h;
        J[2][c] = (q.t - r.t) / h;
      }
      const d = solve3(J, e);
      if (!d) break;
      v.x -= d[0];
      v.y -= d[1];
      v.z -= d[2];
    }
    spinFor(v, spin, side, w);
    r = flight(from, v, w, tt + 2.5);
    // ネットを越えるか（打つ人と落ちる場所がネットの同じ側なら、そもそも越えない）
    if (throughNet || r.netY === null || r.netY >= netHeight(r.netX) + CONFIG.shot.netMargin) {
      const out = v.clone();
      out.w = w.clone();
      return out;
    }
  }
  const out = new THREE.Vector3((tx - from.x) / tt, 6, (tz - from.z) / tt);
  out.w = spinFor(out, spin, side);
  return out;
}

// ネットに かかる 球（ミス・js/miss.js）：ネットの すぐ むこうへ ひくく 打つ。ネットの 高さより 下を とおるまで ちかく・はやく する
//   side：落ちる がわ（-1：おく＝CPU の コート、+1：てまえ）。depth：ネットから 何 m むこうを ねらうか
export function solveNetShot(from, tx, side, kind = 'flat', depth = 0.6) {
  const spin = (K[kind] || K.flat).spin;
  const dist = Math.abs(from.z);
  const under = (v) => {
    const r = flight(from, v, v.w, 3);
    return r.netY !== null && r.netY < netHeight(r.netX) - 0.12;
  };
  let v = null;
  for (const k of [1, 0.7, 0.45]) {
    const d = depth * k;
    const T = Math.max(0.28, (dist + d) / (16 + 10 * (1 - k)));
    v = solveShot(from, tx, side * d, T, kind, 0, true);
    if (under(v)) return v;
  }
  for (let i = 0; i < 12 && !under(v); i++) {
    v.y -= 0.6;
    v.w = spinFor(v, spin);
  } // まだ こえてしまう：上むきの 速さを へらす
  return v;
}

// この先ボールがどこでバウンドし、どこで打ちごろになるかを予測する
const sim = createBallState();
export function predict(b, side) {
  copyBall(sim, b);
  const ev = [];
  const dt = 1 / 60;
  let bounce = null;
  for (let t = 0, end = 4 * timeK(); t < end; t += dt) {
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
  return bounce ? { bounce, hit: { x: sim.p.x, y: sim.p.y, z: sim.p.z, t: 4 * timeK() } } : null;
}
