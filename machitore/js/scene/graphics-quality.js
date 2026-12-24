// 画質。設定が「おまかせ」のときは、描画の遅い端末で画素の細かさと影を自動で下げる
import { settings } from '../save/settings.js';

// これより長くかかったフレームを、遅いとみなす（秒）
const SLOW_FRAME = 0.027;
// 遅いフレームがこれだけたまったら、画質を1段下げる
const SLOW_LIMIT = 70;

// 自動で下げた画質。次の対戦も同じ画質で始めて、始まるたびに重くなるのを防ぐ
let automatic = null;

const isLightSetting = () => settings().gfx === 'light';

// onResize は、画素の細かさが変わったときに呼ぶ関数
export function createGraphicsQuality({ low, sun, onResize }) {
  automatic ??= { pixelRatio: Math.min(devicePixelRatio || 1, 2), hasShadow: true };
  let pixelRatio = 1;
  let slowFrames = 0;

  // 今の設定を反映する
  function apply() {
    slowFrames = 0;
    pixelRatio = isLightSetting() ? 1 : automatic.pixelRatio;
    if (!low) sun.castShadow = !isLightSetting() && automatic.hasShadow;
    onResize();
  }

  // 毎フレーム呼ぶ。elapsed は前のフレームからの秒数。
  // isCalm のあいだはフレームをわざと減らしているので、数えない
  function observe(elapsed, isCalm) {
    if (low || document.visibilityState !== 'visible') return;
    if (isCalm) slowFrames = 0;
    else if (elapsed > SLOW_FRAME) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 0.6);
    if (slowFrames > SLOW_LIMIT && !isLightSetting()) {
      slowFrames = 0;
      lower();
    }
  }

  function lower() {
    if (pixelRatio > 1.05) {
      pixelRatio = Math.max(1, pixelRatio - 0.35);
      automatic.pixelRatio = pixelRatio;
      onResize();
    } else if (sun.castShadow) {
      sun.castShadow = false;
      automatic.hasShadow = false;
    }
  }

  return {
    apply,
    observe,
    get pixelRatio() {
      return low ? 1 : pixelRatio;
    },
    // 今の画質。速さの計測の結果に書く
    summary: () => ({ dpr: low ? 1 : pixelRatio, shadow: sun.castShadow, low }),
  };
}
