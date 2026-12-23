// ボールの物理計算（飛行・バウンド・ネット）と、狙った場所へ打つための初速の計算
import * as THREE from 'three';
import { CONFIG } from './config.js';

const C = CONFIG.court;
const P = CONFIG.physics;
const K = CONFIG.kinds;
// コートの長さと幅の半分（m）。原点はコートの中央で、自分のコートは +z、CPU のコートは -z の側
export const HALF_L = C.length / 2;
export const HALF_W = C.singlesWidth / 2;
// ネットの中央からポストまでの距離（m）。ポストはダブルスのサイドラインの 0.914m 外に立つ
const NET_HALF = C.doublesWidth / 2 + 0.914;

// 球が届くまでの時間と、先読みする時間にかける倍率。重力を下げる宇宙コートなどで 1 より大きくなる（js/stages.js）
export const timeK = () => P.timeK || 1;
// トスの初速と、最高点に着くまでの秒数。重力が変わっても、同じ高さまで上がるようにする
const G0 = P.gravity;
export const tossSpeed = () => CONFIG.serve.tossSpeed * Math.sqrt(P.gravity / G0);
export const tossApex = () => tossSpeed() / P.gravity;

export function netHeight(x) {
  const t = Math.min(Math.abs(x) / NET_HALF, 1);
  return C.netCenter + (C.netPost - C.netCenter) * t * t;
}

// ボールがコートに入ったか。side が 1 なら自分のコート（手前）、-1 なら CPU のコート（奥）を調べる。
// ラインに触れた球は入りなので、3cm の余裕を持たせる
export function isIn(x, z, side) {
  const m = 0.03;
  return Math.abs(x) <= HALF_W + m && z * side >= 0 && z * side <= HALF_L + m;
}

export function createBallState() {
  // 位置 p、速度 v、回転 w、球種 kind のほかに、必殺ショット用の値を持つ。
  // hold は空中で止まる残り秒数（レーザービーム）、ghost はネットをすり抜けるか（すりぬけボール）、
  // bounceK は次のバウンドの弾み方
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
// 予測で本物のボールを動かさないように、状態を別のボールへ写す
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

// ---------- 空気 ----------

const R = P.realRadius;
// 重力、空気抵抗、回転で曲がる力（マグヌス効果）を dt 秒ぶん加える。
// 曲がる力の係数は CL = S / (1 + 2S)。S は「回転の速さ×半径÷球の速さ」。
// 風（P.wind。js/weather.js が変える）があるときは、空気に対する相対速度で抵抗を計算する。
// 横の速さが 2m/s 以下なら流さず、5m/s までに少しずつ効かせる。トスが風でずれないようにするため。
// ショットの計算（flight）も予測（predict）もこの関数を通るので、風があっても狙った場所に落ちる
function air(b, dt) {
  const v = b.v;
  const w = b.w;
  const sp = v.length();
  let ax = 0;
  let ay = -P.gravity;
  let az = 0;
  if (sp > 0.05) {
    const W = P.wind;
    // windK は、いま飛んでいる球が風で曲がる量の倍率。受ける側のギア「ウインドフェザー」で小さくなる
    const wk = W && (W.x || W.z) ? Math.min(1, Math.max(0, (Math.hypot(v.x, v.z) - 2) / 3)) * (P.windK ?? 1) : 0;
    const ux = v.x - (wk && W.x * wk);
    const uz = v.z - (wk && W.z * wk);
    const sa = wk ? Math.hypot(ux, v.y, uz) : sp;
    ax -= P.drag * sa * ux;
    ay -= P.drag * sa * v.y;
    az -= P.drag * sa * uz;
    const wl = w.length();
    if (wl > 1) {
      const S = (R * wl) / sp;
      // マグヌス力 (ŵ×v̂)×K×CL×v² を、正規化していない w×v にかける係数の形にしたもの
      const k = (P.magnus * P.magnusScale * (S / (1 + 2 * S)) * sp) / wl;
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

// ---------- バウンド ----------

// コートではねたあとの速度と回転を計算し、ぶつかった速さ（m/s）を返す。ボールは中が空洞の球とみなす（I = 2/3 m r²）。
// すべりながら当たると、摩擦で横の速さが減り、回転が変わる。
// トップスピンは接地点がすべりにくく、前へ強くはねる。バックスピンはすべって止まり気味になる
function bounce(b) {
  const v = b.v;
  const w = b.w;
  const vin = -v.y;
  const vh = Math.hypot(v.x, v.z) || 1e-6;
  const dx = v.x / vh;
  const dz = v.z / vh;
  const top = w.x * dz - w.z * dx; // ＋ならトップスピン、−ならバックスピン
  const ratio = (R * top) / vh;
  // 上下の跳ね返り。トップスピンは高く、バックスピンは低くする。違いが見てわかるように、実物より強めにしている
  const ey = Math.min(
    0.88,
    Math.max(0.45, P.restitution + 0.08 * Math.min(1, Math.max(0, ratio)) - 0.25 * Math.min(1, Math.max(0, -ratio))),
  );
  const N = (1 + ey) * vin; // 上下の力積（重さ1あたり）
  // 接地点がコートの面をすべる速さ
  const ux = v.x + R * w.z;
  const uz = v.z - R * w.x;
  // すべりが止まって転がりに変わるときの力積。係数 α/(1+α) は、空洞の球（α = 2/3）では 0.4
  let jx = -0.4 * ux;
  let jz = -0.4 * uz;
  const jl = Math.hypot(jx, jz);
  const lim = P.friction * N;
  // 摩擦の限界をこえたら、すべったままはねる
  if (jl > lim) {
    jx *= lim / jl;
    jz *= lim / jl;
  }
  v.x += jx;
  v.z += jz;
  w.x -= jz / ((2 / 3) * R);
  w.z += jx / ((2 / 3) * R);
  v.y = ey * vin;
  if (v.y < 0.4) v.y = 0;
  return vin;
}

// dt 秒だけ進める。白帯・網・地面に当たったら、events に { type: 'cord' | 'net' | 'bounce', … } を足す
export function stepBall(b, dt, events) {
  // 空中で止まっている。v には動きだしたあとの速度が入っているので、予測でも同じだけ止まる
  if (b.hold > 0) {
    b.hold -= dt;
    return;
  }
  const px = b.p.x;
  const py = b.p.y;
  const pz = b.p.z;
  air(b, dt);

  if (!b.netHit && !b.ghost && pz !== 0 && Math.sign(pz) !== Math.sign(b.p.z)) {
    const t = pz / (pz - b.p.z);
    const xAt = px + (b.p.x - px) * t;
    const yAt = py + (b.p.y - py) * t;
    if (Math.abs(xAt) < NET_HALF && yAt > netHeight(xAt) - 0.07 && yAt < netHeight(xAt) + P.ballRadius * 0.5) {
      // 白帯にかすって、向こう側にぽとりと落ちる。サーブならレットになる
      b.p.set(xAt, netHeight(xAt) + P.ballRadius, -Math.sign(pz) * 0.06);
      b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.3 + 1.2, b.v.z * 0.4);
      b.w.multiplyScalar(0.3);
      events?.push({ type: 'cord', x: xAt, dir: -Math.sign(pz) });
    } else if (Math.abs(xAt) < NET_HALF && yAt < netHeight(xAt)) {
      b.netHit = true;
      const sp = b.v.length(); // 当たる前の速さ（網の揺れに使う）
      b.p.set(xAt, yAt, Math.sign(pz) * 0.08);
      b.v.set(b.v.x * 0.1, Math.min(b.v.y, 0) * 0.2, -b.v.z * 0.08);
      b.w.multiplyScalar(0.1);
      events?.push({ type: 'net', x: xAt, y: yAt, dir: -Math.sign(pz), speed: sp });
    }
  }

  if (b.p.y < P.ballRadius && b.v.y < 0) {
    b.p.y = P.ballRadius;
    const vin = bounce(b);
    // 必殺ショットの弾み方。1回目のバウンドだけ、上向きの速さに h、水平の速さに v をかける
    if (b.bounceK) {
      b.v.y *= b.bounceK.h ?? 1;
      b.v.x *= b.bounceK.v ?? 1;
      b.v.z *= b.bounceK.v ?? 1;
      b.bounceK = null;
    }
    // ハプニング「ぽよんぽよん」。P.hop は跳ねる高さの倍率。高さは速さの2乗に比例するので、平方根をかける
    if (P.hop > 0 && P.hop !== 1) b.v.y *= Math.sqrt(P.hop);
    events?.push({ type: 'bounce', x: b.p.x, z: b.p.z, vy: vin });
  }
}

// ---------- 狙った場所に打つ ----------

// 回転のベクトルを作る。トップスピンの軸は「上 × 進む向き」。side は横回転で、正なら進む向きの左へ曲がる
function spinFor(v, spin, side = 0, out = new THREE.Vector3()) {
  const h = Math.hypot(v.x, v.z) || 1e-6;
  return out.set((v.z / h) * spin, side, (-v.x / h) * spin);
}
// 空中だけを進めて、最初に地面に着く場所 x・z と時刻 t、ネットの面を通る高さ netY と位置 netX を求める。
// ネットの面を通らなければ、netY は null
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
      const k = (y0 - P.ballRadius) / Math.max(1e-6, y0 - fly.p.y); // 地面の高さまで戻す割合
      return { x: x0 + (fly.p.x - x0) * k, z: z0 + (fly.p.z - z0) * k, t: t - dt + dt * k, netY, netX };
    }
  }
  return { x: fly.p.x, z: fly.p.z, t, netY, netX };
}
// 3×3 の連立方程式をガウスの消去法で解く。解けなければ null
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
// from から (tx, tz) に約 T 秒で落ちる初速を求める。返すベクトルの .w に回転が入る。
// kind は球種（回転の量は CONFIG.kinds の spin）、side は横回転の量。
// ネットを越えられないときは、T を 0.06 秒ずつのばして計算しなおす。
// throughNet が true なら越えなくてよい（すりぬけボールと、ネットにかかるミス）
export function solveShot(from, tx, tz, T, kind = 'flat', side = 0, throughNet = false) {
  const spin = (K[kind] || K.flat).spin;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const vv = new THREE.Vector3();
  const ww = new THREE.Vector3();
  let tt = T;
  for (let tries = 0; tries < 24; tries++, tt += 0.06) {
    // 最初の見当は、重力だけの放物線で求める
    v.set((tx - from.x) / tt, (P.ballRadius - from.y + 0.5 * P.gravity * tt * tt) / tt, (tz - from.z) / tt);
    let r;
    for (let it = 0; it < 10; it++) {
      spinFor(v, spin, side, w);
      r = flight(from, v, w, tt + 2.5);
      const e = [r.x - tx, r.z - tz, r.t - tt];
      if (Math.abs(e[0]) < 0.02 && Math.abs(e[1]) < 0.02 && Math.abs(e[2]) < 0.008) break;
      // 落ちる場所と時刻のずれがなくなるように、初速を少しずつ直す（ニュートン法。J はヤコビ行列）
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
    // ネットを越えるか。打つ人と落ちる場所がネットの同じ側なら netY が null になり、調べなくてよい
    if (throughNet || r.netY === null || r.netY >= netHeight(r.netX) + CONFIG.shot.netMargin) {
      const out = v.clone();
      out.w = w.clone();
      return out;
    }
  }
  // どうしても越えられないときは、高く山なりに上げる
  const out = new THREE.Vector3((tx - from.x) / tt, 6, (tz - from.z) / tt);
  out.w = spinFor(out, spin, side);
  return out;
}

// ネットにかかるミスの初速を求める（js/miss.js）。
// ネットの向こう depth m を低く狙い、ネットの高さより下を通るまで、狙いを近く、球を速くしていく。
// side は狙う側（-1 は CPU のコート、1 は自分のコート）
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
  // それでもネットを越えるときは、上向きの速さを減らす
  for (let i = 0; i < 12 && !under(v); i++) {
    v.y -= 0.6;
    v.w = spinFor(v, spin);
  }
  return v;
}

// この先ボールがバウンドする場所と、打ちごろになる場所を予測する。side は受ける側（1 は自分、-1 は CPU）、t は今からの秒数。
// 打ちごろは、バウンドのあと 1.1m より低く落ちてきたとき。
// ネットにかかる球と、打った側のコートに落ちる球は null を返す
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
