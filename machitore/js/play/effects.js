// 地図の上に重ねる飾り。盤の位置について動く文字、とび出す名物の絵文字、紙ふぶき、天気
import { htmlToElement } from '../ui/dom.js';
import { createGoalArrow } from './goal-arrow.js';

const FLOAT_TEXT_MS = 1500;
const EMOTE_MS = 2400;
// 盤からの高さ（stage.project の単位）。数字や言葉は、消えるまでに FLOAT_RISE だけ上がる
const EMOTE_HEIGHT = 5.2;
const FLOAT_HEIGHT = 3.6;
const FLOAT_RISE = 2.4;

export function createEffects({ canvas, game, stage, floatLayer, speedControl }) {
  const floats = new Set();
  const goalArrow = createGoalArrow({ canvas, game, stage, floatLayer, speedControl });

  function addFloat(html, className, options) {
    const element = htmlToElement(`<div class="fl ${className}" style="opacity:0">${html}</div>`);
    floatLayer.append(element);
    const float = { element, startedAt: performance.now(), ...options };
    floats.add(float);
    return float;
  }

  // 数字や言葉が浮かんで消える。at はマスの番号、位置（{ p, up }）、位置を返す関数のどれか
  function floatText(at, html, isNegative = false) {
    addFloat(html, isNegative ? 'neg' : '', { at, duration: speedControl.shorten(FLOAT_TEXT_MS, 0.8) });
  }

  // 駒の上に出すスタンプ。画面の外にはみ出さないように、横幅を先に測っておく
  function floatEmote(playerIndex, html) {
    const float = addFloat(html, 'emo', { at: abovePlayer(playerIndex), duration: EMOTE_MS, height: EMOTE_HEIGHT });
    float.margin = float.element.offsetWidth / 2 + 8;
  }

  function placeFloat(float, now) {
    const { element, at, height } = float;
    const elapsed = (now - float.startedAt) / float.duration; // 0 で出て、1 で消える
    if (elapsed >= 1) {
      element.remove();
      floats.delete(float);
      return;
    }
    const point = stage.project(typeof at === 'function' ? at() : at, height || FLOAT_HEIGHT + elapsed * FLOAT_RISE);
    if (float.margin) keepOnScreen(point, float.margin);
    element.style.left = `${point.x}px`;
    element.style.top = `${point.y}px`;
    element.style.opacity = elapsed > 0.75 ? (1 - elapsed) * 4 : 1;
  }

  stage.handlers.onFrame = () => {
    const now = performance.now();
    for (const float of floats) placeFloat(float, now);
    goalArrow.update();
  };

  // 駒の頭の上の位置を返す関数。駒が動いても追いかけられるように、呼ばれるたびに計算する
  function abovePlayer(playerIndex) {
    return () => {
      const token = stage.tokens[playerIndex];
      return { p: token.pos.clone().addScaledVector(token.up, token.h), up: token.up };
    };
  }

  // 店の建物の位置
  function shopPosition(shopIndex) {
    const { p, up } = stage.shopFrame(shopIndex);
    return { p, up };
  }

  // マスから絵文字が扇形にとび出す。動きは CSS（.popE）で付ける
  function popIcons(node, icons) {
    const { x, y } = stage.project(node, 1.5);
    icons.forEach((icon, i) => {
      const angle = ((i + 0.5) / icons.length - 0.5) * 2.2;
      const style = [
        `left:${x}px`,
        `top:${y}px`,
        `--x:${(Math.sin(angle) * 9).toFixed(1)}em`,
        `--y:${(-7 - Math.cos(angle) * 4 - (i % 3)).toFixed(1)}em`,
        `--r:${(i % 2 ? 1 : -1) * 40}deg`,
        `animation-delay:${(i * 0.09).toFixed(2)}s`,
      ].join(';');
      const element = htmlToElement(`<i class="popE" style="${style}">${icon}</i>`);
      floatLayer.append(element);
      setTimeout(() => element.remove(), 2600);
    });
  }

  // 紙ふぶき。frame は位置と向き（stage.tokenFrame など）、options は speed（勢い）と life（秒）
  function confetti(frame, count, options) {
    stage.spray(frame, count, { colors: stage.confettiColors, ...options });
  }

  // 店から出す紙ふぶき。散る向きは駒の位置のものを使う
  function confettiAtShop(shopIndex, playerIndex, count, options) {
    confetti({ ...stage.tokenFrame(playerIndex), ...shopPosition(shopIndex) }, count, options);
  }

  // 嵐の幕を画面全体にかける。kind は typhoon、rain、snow
  function showStorm(kind, ms) {
    const element = htmlToElement(`<div class="wx ${kind}"></div>`);
    floatLayer.append(element);
    setTimeout(() => element.remove(), ms);
  }

  return { floatText, floatEmote, abovePlayer, shopPosition, popIcons, confetti, confettiAtShop, showStorm };
}

// 上下は、上の表示と下のボタンに重ならない範囲に収める
function keepOnScreen(point, margin) {
  point.x = Math.min(innerWidth - margin, Math.max(margin, point.x));
  point.y = Math.min(innerHeight * 0.72, Math.max(110, point.y));
}
