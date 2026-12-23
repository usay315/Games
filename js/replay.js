// リプレイ用に、ラリー中のボールとキャラの姿勢を記録する
// 再生は js/game/replay-view.js。maxFrames を超えた古いフレームは捨てる。
export function createReplay(maxFrames = 400) {
  const frames = [];
  return {
    // f = { t（ゲーム内の時刻）, b（ボールの位置）, bk（球種）, me・cpu（キャラの姿勢）, sx（必殺ショットの見た目） }
    record(f) {
      frames.push(f);
      if (frames.length > maxFrames) frames.shift();
    },
    // 最後の seconds 秒ぶんを返す
    last(seconds) {
      if (!frames.length) return [];
      const end = frames[frames.length - 1].t;
      return frames.filter((f) => f.t >= end - seconds);
    },
    clear() {
      frames.length = 0;
    },
  };
}
