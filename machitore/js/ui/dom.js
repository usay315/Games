// HTML を組み立てる小さな部品。要素の取得、ふりがな、顔の絵、紙（sheet）、短い知らせ（toast）、場面の切りかえ（wipe）
import { CHARACTERS } from '../characters.js';
import { withKana } from '../rules/quiz.js';
import { initButtonSounds } from './button-sounds.js';
import { worthChart } from './chart.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// ---------- 文字 ----------
// 文の中の {漢字|かな} を、ふりがな付きの HTML にする。同じ文に2回通しても結果は変わらない
export const ruby = (text) => String(text ?? '').replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
// ふりがなを付けられない所（alt、aria-label）のために、{漢字|かな} を漢字だけにする
export const withoutKana = (text) => String(text).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
// まち、県、国の名前。かなだけの名前には、ふりがなを付けない
export const nameWithKana = (place) => ruby(withKana(place.name, place.kana));

// ---------- 絵 ----------
const imageUrl = (file) => new URL(`../../img/${file}`, import.meta.url).href;
export const landmarkPhotoUrl = (townId) => imageUrl(`lm_${townId}.webp`);
export const faceImage = (character, attributes = '') =>
  `<img src="${imageUrl(`face_${character}.webp`)}" alt="${CHARACTERS[character].name}" ${attributes} draggable="false">`;

// ---------- 要素 ----------
// HTML の文字列から要素を1つ作る。ふりがなもここで付く
export function htmlToElement(html) {
  const template = document.createElement('template');
  template.innerHTML = ruby(html).trim();
  return template.content.firstElementChild;
}

// 紙を1枚出す。side なら右に寄せる。veil は紙のうしろを暗くする幕で、押した時の動きは出した側で付ける
export function sheet(root, html, { side = false, cls = '', veil = true } = {}) {
  const veilElement = veil ? htmlToElement('<div class="veil"></div>') : null;
  const element = htmlToElement(`<div class="sheet ${side ? 'side' : ''} ${cls}" role="dialog">${html}</div>`);
  if (veilElement) root.append(veilElement);
  root.append(element);
  return {
    el: element,
    veil: veilElement,
    close() {
      veilElement?.remove();
      element.remove();
    },
  };
}

// 短い知らせを ms ミリ秒だけ出す。同時に出すのは3つまでで、古いものから消す
const MAX_TOASTS = 3;
export function toast(html, ms = 1500, cls = '') {
  let list = $('#panel .notes');
  if (!list) {
    list = htmlToElement('<div class="notes"></div>');
    $('#panel').append(list);
  }
  const element = htmlToElement(`<div class="toast ${cls}">${ruby(html)}</div>`);
  list.append(element);
  while (list.children.length > MAX_TOASTS) list.firstElementChild.remove();
  setTimeout(() => element.remove(), ms);
}

// 画面をおおって、見えない間に change で中身を入れかえる。change が失敗しても、おおいは外す
const WIPE_CLOSE_MS = 380;
const WIPE_HOLD_MS = 120;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function wipe(change) {
  const cover = $('#wipe');
  cover.classList.add('on');
  await wait(WIPE_CLOSE_MS);
  try {
    await change?.();
  } finally {
    await wait(WIPE_HOLD_MS);
    cover.classList.remove('on');
  }
}

initButtonSounds();

// 移した先の中継ぎ。使う側の import を直したら消す
export { formatMoney as money } from '../config.js';
export { createHud, sayBox } from './hud.js';
export { mapPaths } from './map-svg.js';
export const chart = (players, history, size) => worthChart(history, size);
