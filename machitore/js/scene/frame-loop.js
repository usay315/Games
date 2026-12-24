// 毎フレームの呼び出しと、時間とフレーム数の計測

// 動くものがなくなって、この秒数がたったら、描く回数を減らす
const CALM_AFTER = 0.8;
// 描く回数を減らしているときの、フレームの間隔（ミリ秒）。1秒に約30回になる
const CALM_INTERVAL = 29;
// ?turbo=1 のとき、何フレームに1回描くか
const TURBO_DRAW_EVERY = 60;

/**
 * update(dt, time) で動かし、draw() で描く。dt と time の単位は秒。
 * isActive() が false の状態（プレイヤーが考えているあいだなど）が続くと、電池と熱のために描く回数を減らす
 */
export function createFrameLoop({ quality, update, draw, isActive, onFrame }) {
  // t は始まってからの秒数。log に配列を入れると、フレームごとの時間（ミリ秒）を記録する
  const stats = { fps: 60, t: 0, log: null };
  // ?turbo=1 は tools/machitore/pace.mjs 用。画面の更新を待たずに、1フレームを 1/60 秒として次々に進める
  const turbo = new URLSearchParams(location.search).has('turbo') ? new MessageChannel() : null;
  let turboFrames = 0;
  let requestId = 0;
  let isStopped = false;
  let lastTime = 0;
  let calmSeconds = 0;

  if (turbo) turbo.port1.onmessage = () => frame(performance.now());

  function frame(now) {
    if (isStopped) return;
    if (turbo) turbo.port2.postMessage(0);
    else requestId = requestAnimationFrame(frame);

    const interval = now - lastTime;
    const isCalm = calmSeconds > CALM_AFTER;
    if (isCalm && !turbo && !stats.log && interval < CALM_INTERVAL) return;
    if (stats.log && lastTime) stats.log.push(interval);
    lastTime = now;

    const elapsed = turbo ? 1 / 60 : Math.min(0.1, interval / 1000 || 0.016);
    // 画面が長く止まったあとに、動きが飛びすぎないようにする
    const dt = Math.min(0.05, elapsed);
    stats.t += dt;
    stats.fps += (1 / Math.max(0.001, elapsed) - stats.fps) * 0.05;
    quality.observe(elapsed, isCalm);

    update(dt, stats.t);
    calmSeconds = isActive() ? 0 : calmSeconds + elapsed;
    if (!turbo || turboFrames++ % TURBO_DRAW_EVERY === 0) draw();
    onFrame(stats.t);
  }

  return {
    stats,
    start() {
      requestId = requestAnimationFrame(frame);
    },
    stop() {
      isStopped = true;
      cancelAnimationFrame(requestId);
    },
  };
}
