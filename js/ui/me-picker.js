// タワー、トーナメント、サバイバルで使うキャラの選択。へんしんチケットもここで選ぶ
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { icon } from '../icons.js';
import { tkSplit, tkList, tkCount, tkGive, tkUse } from '../capsule.js';
import { record, saveRecord, meRoster, canUse } from '../game/profile.js';
import { ROSTER } from '../game/roster.js';
import { sel, saveSel } from '../game/selection.js';
import { faceImg, flipIfLefty } from './char-select.js';
import { gearBtn, gearPop } from './gear-popup.js';

const TICKETS = CONFIG.capsule.tickets;

// 自分が使えるキャラの並び。cur は選んでいるキャラ。練習の画面でも使う
export const charButtons = (cur) =>
  meRoster()
    .filter(canUse)
    .map(
      (k) =>
        `<button class="chr${k === cur ? ' on' : ''}" data-k="${k}">${faceImg(k, flipIfLefty('me', k))}<div class="nm">${CHARACTERS[k].name}</div></button>`,
    )
    .join('');
// へんしんチケットは、1枚で1人のキャラを変身（ゴールド、ダーク、きょだい、ぼうそう）させる。
// なかまでないキャラの分も使える。選んだチケットは sel.tk に、'gold.rin' のような「変身.キャラ」の形で入れる。
// 始めるときに枚数から引いて record.tkHeld に預け（holdTicket）、1試合終わると使ったことにする（spendTicket）。
// その前に中止したら返す（returnTicket）。預けたままページを閉じた分は、次に開いたときに返す。
// 効果が続くのは、タワーではその試合だけ、トーナメントとサバイバルでは最後まで
const ticketPanel = { open: false };
const hasTicket = (key) =>
  !!key && record.tickets?.[key] > 0 && !!CONFIG.variants[tkSplit(key).v] && ROSTER.includes(tkSplit(key).k);
// 自分が使うキャラ。チケットを選んでいれば、そのチケットのキャラ
export const chosenChar = () => (hasTicket(sel.tk) ? tkSplit(sel.tk).k : sel.me);
export const ticketName = (key) => {
  const { v, k } = tkSplit(key);
  return `${CONFIG.variants[v].name}${CHARACTERS[k].name}`;
};
export const ticketFace = (key) => {
  const { v, k } = tkSplit(key);
  return faceImg(k, `v-${v}`);
};
// 「自分の キャラ」の並び。チケットの一覧を開いているあいだは、キャラの代わりにチケットを並べる
export function meButtons() {
  if (sel.tk && !hasTicket(sel.tk)) sel.tk = null;
  const tickets = tkList(record, TICKETS.order).filter((t) => hasTicket(t.key));
  const info = sel.tk
    ? `<div class="tkInfo"><b>${ticketName(sel.tk)}</b>${CONFIG.variants[tkSplit(sel.tk).v].meDesc}<small>タワーは 1しあい、トーナメントと サバイバルは さいごまで。つかうと なくなるよ</small></div>`
    : '';
  if (ticketPanel.open && tickets.length) {
    return `<button class="chr tkBack" data-tkback="1"><i class="tkI">←</i><div class="nm">もどる</div></button>${tickets.map(ticketButton).join('')}${info}`;
  }
  ticketPanel.open = false;
  return charButtons(sel.tk ? null : sel.me) + (tickets.length ? openTicketsButton() : '') + gearBtn() + info;
}

const ticketButton = ({ key, v, n }) =>
  `<button class="chr tk${key === sel.tk ? ' on' : ''}" data-tk="${key}">${ticketFace(key)}<div class="nm">${CONFIG.variants[v].name}</div>${n > 1 ? `<i class="tkN">${n}</i>` : ''}</button>`;

// チケットの一覧を開くボタン。チケットを選んでいるときは、変身したキャラの顔を出す
function openTicketsButton() {
  const face = sel.tk ? ticketFace(sel.tk) : `<i class="tkI">${icon('ticket')}</i>`;
  const name = sel.tk ? CONFIG.variants[tkSplit(sel.tk).v].name : 'チケット';
  return `<button class="chr tkOpen${sel.tk ? ' on' : ''}" data-tkopen="1">${face}<div class="nm">${name}</div><i class="tkN">${tkCount(record)}</i></button>`;
}

// 並びのどこが押されたかを調べて、選択を変える。戻り値は、チケットの一覧を開け閉めしたら 'ui'、
// チケットを選んだら 'tk'、キャラを選んだら 'me'。並びを描きなおさなくてよいときは false
export function pickMe(e) {
  const b = e.target.closest('[data-k],[data-tk],[data-tkopen],[data-tkback],[data-gearopen]');
  if (!b) return false;
  if (b.dataset.gearopen) {
    gearPop.open();
    return false;
  }
  if (b.dataset.tkopen) {
    ticketPanel.open = true;
    return 'ui';
  }
  if (b.dataset.tkback) {
    ticketPanel.open = false;
    return 'ui';
  }
  if (b.dataset.tk) {
    sel.tk = sel.tk === b.dataset.tk ? null : b.dataset.tk;
    ticketPanel.open = false;
    return 'tk';
  }
  sel.me = b.dataset.k;
  sel.tk = null;
  saveSel();
  return 'me';
}

// 選んだチケットを1枚引いて預かる。選んでいないときや、もう持っていないときは null。
// done は、使ったことにしたか、返したあとで true になる
export function holdTicket() {
  const key = sel.tk;
  sel.tk = null;
  ticketPanel.open = false;
  if (!hasTicket(key) || !tkUse(record, key)) return null;
  record.tkHeld = [...(record.tkHeld || []), key];
  saveRecord();
  return { key, ...tkSplit(key), done: false };
}

const unholdTicket = (key) => {
  const h = record.tkHeld || [];
  const i = h.indexOf(key);
  if (i >= 0) h.splice(i, 1);
};
// 1試合終わったので、チケットを使ったことにする
export function spendTicket(t) {
  if (!t || t.done) return;
  t.done = true;
  unholdTicket(t.key);
  saveRecord();
}

// 1試合も終わらないうちに中止したので、チケットを返す。使ったあとなら何もしない
export function returnTicket(t) {
  if (!t || t.done) return;
  t.done = true;
  unholdTicket(t.key);
  tkGive(record, t.key);
  saveRecord();
}

export function initMePicker() {
  // 前回、預けたままページを閉じたチケットを返す
  if (Array.isArray(record.tkHeld) && record.tkHeld.length) {
    for (const key of record.tkHeld) if (typeof key === 'string') tkGive(record, key);
  }
  record.tkHeld = [];
  saveRecord();
}
