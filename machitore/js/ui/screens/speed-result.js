// はやさしらべの表示。始める前のシート、計測中の画面、結果のシート
// 計測は scene/speed-test.js、舞台の入れかえは main.js が行う
import { setSetting, settings } from '../../save/settings.js';
import { GRADE, gradeOf, graphicsText, lastSpeedResult, SPEED_PARTS, speedText } from '../../scene/speed-test.js';
import { $, $$, htmlToElement, ruby } from '../dom.js';
import { mapName } from '../map-names.js';
import { clearScreen, copyText, handleClicks, openPopup } from './screen-base.js';

const CLOSE_BUTTON = '<button class="btn" data-x data-snd="back">とじる</button>';

// ---------- 始める前 ----------
export function showSpeedMenu(go) {
  const last = lastSpeedResult();
  const popup = openPopup(
    [
      '<h2 class="ctr">📏 はやさ しらべ</h2>',
      '<p class="ctr">10びょう くらい、じどうで ゲームが うごくよ。おわるまで さわらないで {待|ま}ってね。</p>',
      '<div class="row"><button class="btn red" data-m="japan">🗾 日本で しらべる</button><button class="btn red" data-m="world">🌍 {世界|せかい}で しらべる</button></div>',
      last ? '<div class="row"><button class="btn" data-old>まえの けっか</button></div>' : '',
      `<div class="row">${CLOSE_BUTTON}</div>`,
    ].join(''),
  );
  handleClicks(popup.el, {
    '[data-m]': (button) => {
      popup.close();
      go('speed', button.dataset.m);
    },
    '[data-old]': () => {
      popup.close();
      showSpeedResult(go, last);
    },
  });
}

// ---------- 計測中 ----------
const WARM_UP_MS = 900; // measureSpeed が、測りはじめる前に待つ時間
const PROGRESS_INTERVAL_MS = 200;

// 進みぐあいの帯を出す。返した関数に SPEED_PARTS の id を渡すと、いま測っているものの名前が変わる
export function showSpeedProgress() {
  clearScreen();
  const view = htmlToElement(
    '<div class="scr spdS"><div class="spdN"><b>📏 しらべて いるよ</b><span></span><i><s></s></i></div></div>',
  );
  $('#screen').append(view);
  const startedAt = performance.now();
  const totalMs = SPEED_PARTS.reduce((sum, [, , , ms]) => sum + ms, WARM_UP_MS);
  const updateBar = () => {
    if (!view.isConnected) return;
    $('s', view).style.width = `${Math.min(100, ((performance.now() - startedAt) / totalMs) * 100)}%`;
    setTimeout(updateBar, PROGRESS_INTERVAL_MS);
  };
  updateBar();
  return (partId) => {
    const [, icon, name] = SPEED_PARTS.find(([id]) => id === partId);
    $('span', view).innerHTML = ruby(`${icon} ${name}`);
  };
}

// ---------- 結果 ----------
const FULL_BAR_FPS = 60;

// 3つとも毎秒30回でそろっているか。iPad の低電力モードは、描画を毎秒30回におさえる
const isLockedAt30 = (result) =>
  SPEED_PARTS.every(([id]) => {
    const { fps, low } = result.res[id];
    return Math.abs(fps - 30) <= 1 && low >= 27;
  });

function speedRow(result, [id, icon, name]) {
  const measured = result.res[id];
  const grade = gradeOf(measured);
  const width = Math.min(100, (measured.fps / FULL_BAR_FPS) * 100);
  return [
    `<div class="${grade}"><i>${icon}</i><span>${name}</span><b>${measured.fps}<small>回／1びょう</small></b>`,
    `<u><s style="width:${width}%"></s></u><em>${GRADE[grade].join(' ')}</em><small>おそい とき ${measured.low}回</small></div>`,
  ].join('');
}

function speedAdvice(result, { isSlow, isLight }) {
  if (isLockedAt30(result)) {
    return 'ちょうど 30回で そろって いる ときは、きかいの「{低電力|ていでんりょく}モード」が 入って いるかも。';
  }
  if (!isSlow) return 'この きかいなら、このままで だいじょうぶ。';
  return isLight
    ? '△が あるよ。ほかの アプリを とじて、もう一回 しらべて みよう。'
    : '△が あるよ。{画質|がしつ}を「かるい」に すると、なめらかに なるかも。';
}

function machineText({ gfx, draw, size, dpr }) {
  const [calls, triangles] = draw;
  return [
    `{画質|がしつ}：${graphicsText(gfx)}`,
    `絵の {量|りょう}：${calls}回・${Math.round(triangles / 10000)}万三角形`,
    `{画面|がめん}：${size.join('×')}（×${dpr}）`,
  ].join('　');
}

function chooseLightGraphics(button) {
  setSetting('gfx', 'light');
  button.textContent = 'かるく しました ✓';
  button.disabled = true;
  // うしろに見えている、せっていの画面のボタンも合わせる
  for (const choice of $$('[data-seg="gfx"] button')) choice.classList.toggle('on', choice.dataset.v === 'light');
}

// result は measureSpeed の戻り値
export function showSpeedResult(go, result) {
  const isSlow = SPEED_PARTS.some(([id]) => gradeOf(result.res[id]) === 'slow');
  const isLight = settings().gfx === 'light';
  const lightButton = isSlow && !isLight ? '<button class="btn sun" data-li>かるい に する</button>' : '';
  const popup = openPopup(
    [
      `<h2 class="ctr">📏 はやさ しらべ：${mapName(result.map)}</h2>`,
      `<div class="spdL">${SPEED_PARTS.map((part) => speedRow(result, part)).join('')}</div>`,
      `<p class="sub">${machineText(result)}</p>`,
      `<p class="tip">${speedAdvice(result, { isSlow, isLight })}</p>`,
      `<div class="row">${lightButton}<button class="btn" data-cp>{数字|すうじ}を コピー</button><button class="btn" data-ag>もう一回</button>${CLOSE_BUTTON}</div>`,
    ].join(''),
    'spdP',
  );
  handleClicks(popup.el, {
    '[data-cp]': (button) => copyText(button, speedText(result)),
    '[data-ag]': () => {
      popup.close();
      go('speed', result.map);
    },
    '[data-li]': chooseLightGraphics,
  });
}
