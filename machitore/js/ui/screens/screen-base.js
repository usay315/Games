// どの画面でも使う部分。#screen の中身の入れかえ、上の帯、小さなシート、クリックの振り分け
import { $, htmlToElement, sheet } from '../dom.js';

const VERSION_QUERY = new URL(import.meta.url).search;
const mapDataCache = {};

// 地図のデータ（data/japan.js、data/world.js）。一度読んだものを使い回す
export async function loadMapData(map) {
  mapDataCache[map] ||= (await import(`../../../data/${map}.js${VERSION_QUERY}`)).default;
  return mapDataCache[map];
}

export function clearScreen() {
  $('#screen').innerHTML = '';
}

// 画面を丸ごと入れかえる。html の {漢字|かな} は、ここでふりがなになる
export function showScreen(html, className = '') {
  clearScreen();
  const screen = htmlToElement(`<section class="scr ${className}">${html}</section>`);
  $('#screen').append(screen);
  return screen;
}

export const topBar = (title) =>
  `<div class="topBar"><button class="btn" data-go="back" data-snd="back">◀ もどる</button><h1>${title}</h1></div>`;

// 設定などの1行。左に名前と説明、右にボタン
export const optionRow = (name, control, note = '') =>
  `<div class="opt"><span>${name}${note ? `<small>${note}</small>` : ''}</span>${control}</div>`;

// クリックされた要素を、セレクターごとの関数へ振り分ける。上から順に調べ、最初に合った1つだけを呼ぶ
export function handleClicks(root, handlers) {
  root.addEventListener('click', (event) => {
    for (const [selector, handler] of Object.entries(handlers)) {
      const target = event.target.closest(selector);
      if (target) {
        handler(target);
        return;
      }
    }
  });
}

// 中身を描きなおす。スクロールの位置は変えない
export function redrawInPlace(screen, draw) {
  const { scrollTop } = screen;
  draw();
  screen.scrollTop = scrollTop;
}

// 小さなシートを開く。シートの外か data-x のボタンを押すと閉じる
export function openPopup(html, className = '') {
  const popup = sheet($('#panel'), html, { cls: className });
  popup.veil.onclick = popup.close;
  handleClicks(popup.el, { '[data-x]': popup.close });
  return popup;
}

// 消すボタンは2回押させる。1回目は文を変えて false、2回目は true を返す
export function confirmDelete(button) {
  if (button.dataset.sure) return true;
  button.dataset.sure = 1;
  button.textContent = '本当に けす？';
  button.classList.add('red');
  return false;
}

// 文をクリップボードへ写す。使えない端末では、選んだ状態の文を出して手でコピーしてもらう
export async function copyText(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'うつしました ✓';
  } catch {
    const textArea = htmlToElement('<textarea class="cpT" readonly rows="8"></textarea>');
    textArea.value = text;
    button.closest('.sheet').append(textArea);
    textArea.focus();
    textArea.select();
    button.textContent = '下の 文を えらんで コピー';
  }
}
