// リプレイ：ラリー中のボールとキャラの姿勢を記録し、あとでゆっくり再生する
export function createReplay(maxFrames = 400) {
  const frames = [];
  return {
    // f = { t（ゲーム内の時刻）, b（ボールの位置）, bk（球種）, me, cpu（キャラの姿勢） }
    record(f) {
      frames.push(f);
      if (frames.length > maxFrames) frames.shift();
    },
    // 最後の seconds 秒ぶん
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
