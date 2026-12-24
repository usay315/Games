// 値を少しずつ変えるアニメーション。速さを変えると、途中まで進んでいるものにもすぐ効く

// 変化のつけ方。進み具合 t（0〜1）を受けとり、見た目の進み具合を返す
export const linear = (t) => t;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
// 1 を少し行きすぎてから戻る
export const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
// 終わりに近づくほどゆっくりになる。power が大きいほど、はじめが速い
export const easeOut = (power) => (t) => 1 - (1 - t) ** power;

// 1フレームより短い動きは、途中を見せずに終わりの状態にする（ミリ秒）
const SHORTEST = 16;

export function createAnimation() {
  let speed = 1;
  const running = new Set();

  // ms ミリ秒かけて onProgress に 0〜1 を渡す。終わると解決する Promise を返す
  function tween(ms, onProgress, easing = easeInOut) {
    return new Promise((resolve) => {
      if (ms / speed < SHORTEST) {
        onProgress(1);
        resolve();
        return;
      }
      running.add({ elapsed: 0, duration: ms / 1000, onProgress, easing, resolve });
    });
  }

  function update(dt) {
    for (const item of running) {
      item.elapsed += dt * speed;
      const progress = Math.min(1, item.elapsed / item.duration);
      item.onProgress(item.easing(progress));
      if (progress >= 1) {
        running.delete(item);
        item.resolve();
      }
    }
  }

  // 残りを終わりの状態にする。待っている側を止めたままにしないため、片づけのときに呼ぶ
  function finishAll() {
    for (const item of running) {
      item.onProgress(1);
      item.resolve();
    }
    running.clear();
  }

  return {
    tween,
    wait: (ms) => tween(ms, () => {}),
    update,
    finishAll,
    isRunning: () => running.size > 0,
    get speed() {
      return speed;
    },
    set speed(value) {
      speed = value;
    },
  };
}
