// ポーズの計算。混ぜる、時間でつなぐ、腕を伸ばす（IK）
import * as THREE from 'three';
import { clamp } from '../util.js';

// base に pose を amount（0〜1）の割合で混ぜたポーズ。pose にない骨は base のまま
export function mixPose(base, pose, amount) {
  const out = {};
  for (const k in base) {
    const a = base[k];
    const b = pose[k] ?? a;
    out[k] = Array.isArray(a)
      ? [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount]
      : a + (b - a) * amount;
  }
  return out;
}

// ポーズの bone の y の回転（左右のひねり）に dy を足す
export const addY = (pose, bone, dy) =>
  pose[bone] ? { ...pose, [bone]: [pose[bone][0], pose[bone][1] + dy, pose[bone][2]] } : pose;

const boneValue = (pose, k, base) => pose?.[k] ?? base[k];

// time 秒のポーズ。keys は [秒, ポーズ] の並びで、ポーズが null か、骨が書かれていないときは base を使う。
// 間はキャットマル・ロム曲線でつなぐ。途中のキーでは止まらずに通りぬけ、最初と最後のキーでは速度が 0 になる
export function sample(keys, time, base) {
  const last = keys.length - 1;
  let i = 0;
  while (i < last && time > keys[i + 1][0]) i++;
  const j = Math.min(i + 1, last);
  const t0 = keys[i][0];
  const t1 = keys[j][0];
  const h = t1 - t0;
  const u = h > 0 ? clamp((time - t0) / h, 0, 1) : 1;
  const u2 = u * u;
  const u3 = u2 * u;
  // 曲線の係数。h00 と h01 は両端の値に、h10 と h11 は両端の速度にかける
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  // 速度を出すのに使う、1つ前と1つ後のキー
  const prev = i > 0 && h > 0 ? keys[i - 1] : null;
  const next = j < last && h > 0 ? keys[j + 1] : null;
  const curve = (x0, x1, xPrev, xNext) =>
    h00 * x0 +
    h10 * (prev ? ((x1 - xPrev) / (t1 - prev[0])) * h : 0) +
    h01 * x1 +
    h11 * (next ? ((xNext - x0) / (next[0] - t0)) * h : 0);
  const out = {};
  for (const k in base) {
    const a = boneValue(keys[i][1], k, base);
    const b = boneValue(keys[j][1], k, base);
    const p = prev && boneValue(prev[1], k, base);
    const n = next && boneValue(next[1], k, base);
    out[k] = Array.isArray(a)
      ? [curve(a[0], b[0], p?.[0], n?.[0]), curve(a[1], b[1], p?.[1], n?.[1]), curve(a[2], b[2], p?.[2], n?.[2])]
      : curve(a, b, p, n);
  }
  return out;
}

// 体の部分ごとの時間のずれ（秒）。正の値は先に動く。
// 腰と脚が先に回り、胸、腕、ラケットの順に遅れてついてくるので、むちのような振りになる
const LAG = {
  hipY: 0.03,
  hips: 0.035,
  rUL: 0.03,
  rLL: 0.03,
  rF: 0.03,
  lUL: 0.03,
  lLL: 0.03,
  lF: 0.03,
  spine: 0.022,
  chest: 0.012,
  lUA: 0.01,
  lLA: 0.01,
  rLA: -0.01,
  rH: -0.02,
};
// LAG のずれをつけた sample。amount はずれの強さで、0 ならずれない
export function sampleLag(keys, time, base, amount) {
  if (!amount) return sample(keys, time, base);
  const out = {};
  // 同じ時刻のポーズは1回だけ計算する
  const poses = new Map();
  for (const k in base) {
    const lag = (LAG[k] || 0) * amount;
    if (!poses.has(lag)) poses.set(lag, sample(keys, time + lag, base));
    out[k] = poses.get(lag)[k];
  }
  return out;
}

// 計算のたびに使い回す変数
const _eff = new THREE.Vector3();
const _target = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _part = new THREE.Quaternion();
const IK_STEPS = 5;
// 1回に回す割合（肩、ひじ、手首）
const IK_GAIN = [0.65, 0.4, 0.15];
// 腕を伸ばす IK（CCD 法）。手首から肩へ順に骨を少しずつ回し、eff（ラケットの芯や手）を target に近づける。
// chain は [肩, ひじ, 手首] の骨、w は強さ（0〜1）、saved は元の向きを入れておく作業用の配列
export function reachIK(chain, eff, target, w, saved) {
  if (!(w > 0.001)) return;
  chain.forEach((b, i) => saved[i].copy(b.quaternion));
  for (let step = 0; step < IK_STEPS; step++) {
    for (let i = chain.length - 1; i >= 0; i--) {
      const b = chain[i];
      eff.getWorldPosition(_eff);
      b.worldToLocal(_eff);
      _target.copy(target);
      b.worldToLocal(_target);
      if (_eff.lengthSq() < 1e-8 || _target.lengthSq() < 1e-8) continue;
      _turn.setFromUnitVectors(_eff.normalize(), _target.normalize());
      b.quaternion.multiply(_part.identity().slerp(_turn, IK_GAIN[i]));
      b.updateMatrixWorld(true);
    }
  }
  if (w < 1) {
    chain.forEach((b, i) => b.quaternion.slerpQuaternions(saved[i], b.quaternion, w));
    chain[0].updateMatrixWorld(true);
  }
}
