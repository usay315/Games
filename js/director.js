// 画面が変わったときの、カメラの移動。今の場所から次の画面のカメラへ、短い時間で移す
//
// 行き先は毎フレーム js/game/camera.js が決める。行き先そのものが動いていてもよいように、
// ここでは「出発した場所」と「今の行き先」を混ぜる割合だけを計算する。
import * as THREE from 'three';

const EASE = {
  // 速く出て、ゆっくり止まる（easeOutExpo）。画面の切りかえに使う
  out: (u) => (u >= 1 ? 1 : (1 - 2 ** (-10 * u)) / (1 - 2 ** -10)),
  // ゆっくり出て、ゆっくり止まる（smootherstep）。VS のあとなど、長めの移動に使う
  inout: (u) => u * u * u * (u * (u * 6 - 15) + 10),
};

export function createDirector() {
  const from = new THREE.Vector3();
  const fromLook = new THREE.Vector3();
  // 移動を始めてからの秒数。-1 なら動いていない
  let t = -1;
  let dur = 0.55;
  let lift = 0;
  let delay = 0;
  let ease = EASE.out;
  return {
    get on() {
      return t >= 0;
    },
    // 移動を始める。pos と look は、出発するカメラの場所と見る所。
    // dur は移動の秒数、lift は途中で上にふくらむ高さ（m）、delay は動きだすまで止まっている秒数、ease は EASE のキー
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
    // cam と look に行き先を入れて毎フレーム呼ぶと、途中の場所に書きかえる。動いている間は true を返す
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
