// カメラの「シュッ」（docs/screens-3d.md の A）
// ・画面が変わったとき：いまのカメラから、つぎの画面のカメラの場所へ。はじめ速く、さいごは ゆっくり止まる（イーズアウト）
//   前は 毎フレーム 少しずつ 追いかけるだけで、いつ着くのか はっきりしなかった
// ・行き先は 毎フレーム main.js が決める（回るカメラ・キャラの前・試合のカメラ）。ここは「出発した所 → 行き先」の まぜぐあいだけ
// ・lift：とちゅうで 少し上にふくらむ（m）
// ・ease：'out'（はじめ速く。画面の切りかえ）・'inout'（ゆっくり出て ゆっくり止まる。VS のあとの 上がるカメラ）。delay：出発する前に 止まっている秒
import * as THREE from 'three';

const EASE = {
  out: (u) => (u >= 1 ? 1 : (1 - 2 ** (-10 * u)) / (1 - 2 ** -10)), // easeOutExpo
  inout: (u) => u * u * u * (u * (u * 6 - 15) + 10), // smootherstep
};

export function createDirector() {
  const from = new THREE.Vector3();
  const fromLook = new THREE.Vector3();
  let t = -1;
  let dur = 0.55;
  let lift = 0;
  let delay = 0;
  let ease = EASE.out;
  return {
    get on() {
      return t >= 0;
    },
    // pos・look：出発する所（いまのカメラ）
    swoop(pos, look, { dur: d = 0.55, lift: l = 0, delay: w = 0, ease: e = 'out' } = {}) {
      from.copy(pos);
      fromLook.copy(look);
      t = 0;
      dur = Math.max(0.05, d);
      lift = l;
      delay = w;
      ease = EASE[e] || EASE.out;
    },
    cancel() {
      t = -1;
    },
    // cam・look（行き先）を、とちゅうの場所に書きかえる。動いている間は true
    apply(dt, cam, look) {
      if (t < 0) return false;
      t += dt;
      const u = Math.min(1, Math.max(0, t - delay) / dur);
      const e = ease(u);
      cam.lerpVectors(from, cam, e);
      cam.y += Math.sin(Math.PI * e) * lift;
      look.lerpVectors(fromLook, look, e);
      if (u >= 1) t = -1;
      return true;
    },
  };
}
