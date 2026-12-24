// パネル（対戦中に開くシート）で共通に使う部品。行やボタンの HTML と、選択を待つ関数
import { PLAYER_COLORS } from '../../characters.js';
import { $, faceImage, htmlToElement, sheet } from '../dom.js';

// ---------- HTML ----------
const backRow = (label) => `<div class="row"><button class="btn" data-x data-snd="back">${label}</button></div>`;
export const BACK_ROW = backRow('もどる');
export const CLOSE_ROW = backRow('とじる');

// ボタンを並べる枠と、行を並べる枠
export const buttonGrid = (buttons) => `<div class="pick">${buttons.join('')}</div>`;
export const rowList = (rows) => `<div class="shops">${rows.join('')}</div>`;

// 店やカプセルの1行。左から、絵、名前と説明、right（ボタンなど）
export const listRow = ({ attributes = 'class="shop"', icon, name, info, right = '' }) =>
  `<div ${attributes}><span class="ei">${icon}</span><div><div class="nm">${name}</div><div class="nf">${info}</div></div>${right}</div>`;

// ねだんのボタン。払えない時は押せない。note は下に小さく出す文
export const priceButton = ({ data, can, price, note, color = can ? 'sun' : '' }) =>
  `<button class="btn ${color}" ${data} ${can ? '' : 'disabled'}>${price}<small>${note}</small></button>`;

// カプセルのボタン。絵、名前、効果を並べる。index は持ち物の何番目か、note は効果の下に足す文
export const itemButton = (item, index, { disabled = false, note = '' } = {}) => {
  const noteHTML = note ? `<br>${note}` : '';
  return `<button class="item" data-k="${index}" ${disabled ? 'disabled' : ''}><span class="ei">${item.icon}</span><div><b>${item.name}</b><span>${item.text}${noteHTML}</span></div></button>`;
};

// プレイヤーの色の輪が付いた顔。width は輪の太さ
export const ringedFace = (player, width = '.16em') =>
  faceImage(player.char, `style="box-shadow:0 0 0 ${width} ${PLAYER_COLORS[player.i]}"`);

export const stars = (count) => '⭐'.repeat(count);

// ---------- 選択を待つ ----------
// シートの中のボタンが押されるのを待ち、シートを閉じる。
// selector に合うボタンなら toValue(ボタン) を、「もどる」（data-x）なら null を返す。ほかのボタンでは閉じない
export const waitForChoice = (panel, selector, toValue) =>
  new Promise((resolve) => {
    panel.el.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const isBack = 'x' in button.dataset;
      if (!isBack && !button.matches(selector)) return;
      panel.close();
      resolve(isBack ? null : toValue(button));
    });
  });

// 見出しと選択肢のシートを出し、選んだボタンの data-v を数で返す。「もどる」なら null
export const pickValue = (root, title, choicesHTML) =>
  waitForChoice(sheet(root, `<h2 class="ctr">${title}</h2>${choicesHTML}${BACK_ROW}`), '[data-v]', (button) =>
    Number(button.dataset.v),
  );

// シートの下に「つぎへ」のボタンを足し、押されるまで待って閉じる
export const waitForNext = (panel, label = 'つぎへ ▶') =>
  new Promise((resolve) => {
    const row = htmlToElement(`<div class="row foot"><button class="btn red big">${label}</button></div>`);
    panel.el.append(row);
    $('button', row).onclick = () => {
      panel.close();
      resolve();
    };
  });

// 読むだけのシートを、「とじる」（data-x）で閉じられるようにする。closeOnVeil なら、シートの外を押しても閉じる
export function makeClosable(panel, { closeOnVeil = true } = {}) {
  $('[data-x]', panel.el).onclick = panel.close;
  if (closeOnVeil && panel.veil) panel.veil.onclick = panel.close;
  return panel;
}
