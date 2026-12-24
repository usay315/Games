// 動作確認と道具のための窓口（window.__mt）
//
// tools/machitore の tour.mjs と pace.mjs、ブラウザの開発者ツールから使う。ゲーム本体は値を入れるだけで、読まない。
// 項目の名前を変えるときは、tools/machitore も合わせて直す。
export function exposeDebugApi({ go, titleGlobe }) {
  const errors = [];
  window.__mt = {
    go,
    // 遊んでいる対戦（startPlay の戻り値）。遊んでいなければ null
    play: null,
    // タイトルの後ろの地球の舞台
    get demo() {
      return titleGlobe.getStage();
    },
    errors,
    // タイトルを出し終えたら true
    ready: false,
  };
  addEventListener('error', (event) => errors.push(String(event.message)));
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason?.stack || event.reason)));
}

export function setDebugPlay(play) {
  window.__mt.play = play;
}

export function markDebugReady() {
  window.__mt.ready = true;
}
