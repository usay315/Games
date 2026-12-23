// タワー・トーナメント・サバイバルで使うキャラとへんしんチケットの選択
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { icon } from '../icons.js';
import { tkSplit, tkList, tkCount, tkGive, tkUse } from '../capsule.js';
import { handOf } from '../game/hands.js';
import { record, saveRecord, meRoster, canUse } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { sel, saveSel } from '../game/selection.js';
import { gearBtn, gearPop } from './gear-popup.js';

const TICKETS = CONFIG.capsule.tickets;

export const charButtons = (cur) =>
  meRoster()
    .filter(canUse)
    .map(
      (k) =>
        `<button class="chr${k === cur ? ' on' : ''}" data-k="${k}"><img src="${portraits[k]?.face || ''}" alt=""${handOf('me', k) === 'L' ? ' class="flip"' : ''}><div class="nm">${CHARACTERS[k].name}</div></button>`,
    )
    .join('');
// カプセルの おまけ。1まい ＝ へんしん（ゴールド・ダーク・きょだい・ぼうそう）× キャラ 1人。タワー・トーナメント・サバイバルで 1回 つかえる
// ・えらぶ：「自分の キャラ」の ならびの おわりの「チケット」→ チケットの ならびに かわる（もどる で キャラへ）。えらんだ ものは sel.tk（'gold.rin'）
// ・つかう：タワーは その しあい、トーナメント・サバイバルは その ちょうせんの あいだ ずっと。はじめる ときに もって いる 数から へらす（tkTake）
//   しあいが 1つ おわると（勝っても 負けても）つかった ことに なる（tkSpend）。その 前に やめたら もどす（tkBack）
//   とちゅうで ページを とじた：record.tkHeld に のこって いる ので、つぎに ひらいた とき もどす
// ・まだ なかまに なって いない キャラの チケットも つかえる（ためしに 1回）。なかよし Lv は その キャラの まま
const ticketPanel = { open: false };
const hasTicket = (key) =>
  !!key && record.tickets?.[key] > 0 && !!CONFIG.variants[tkSplit(key).v] && ROSTER.includes(tkSplit(key).k);
export const chosenChar = () => (hasTicket(sel.tk) ? tkSplit(sel.tk).k : sel.me); // えらんで いる 自分の キャラ（チケットなら その キャラ）
export const ticketName = (key) => {
  const { v, k } = tkSplit(key);
  return `${CONFIG.variants[v].name}${CHARACTERS[k].name}`;
};
export const ticketFace = (key) => {
  const { v, k } = tkSplit(key);
  return `<img src="${portraits[k]?.face || ''}" alt="" class="v-${v}">`;
};
// 「自分の キャラ」の ならび（タワー・トーナメント・サバイバル）
export function meButtons() {
  if (sel.tk && !hasTicket(sel.tk)) sel.tk = null;
  const list = tkList(record, TICKETS.order).filter((t) => hasTicket(t.key));
  const info = sel.tk
    ? `<div class="tkInfo"><b>${ticketName(sel.tk)}</b>${CONFIG.variants[tkSplit(sel.tk).v].meDesc}<small>タワーは 1しあい、トーナメントと サバイバルは さいごまで。つかうと なくなるよ</small></div>`
    : '';
  if (ticketPanel.open && list.length) {
    return (
      `<button class="chr tkBack" data-tkback="1"><i class="tkI">←</i><div class="nm">もどる</div></button>` +
      list
        .map(
          (t) =>
            `<button class="chr tk${t.key === sel.tk ? ' on' : ''}" data-tk="${t.key}">${ticketFace(t.key)}<div class="nm">${CONFIG.variants[t.v].name}</div>${t.n > 1 ? `<i class="tkN">${t.n}</i>` : ''}</button>`,
        )
        .join('') +
      info
    );
  }
  ticketPanel.open = false;
  return (
    charButtons(sel.tk ? null : sel.me) +
    (list.length
      ? `<button class="chr tkOpen${sel.tk ? ' on' : ''}" data-tkopen="1">${sel.tk ? ticketFace(sel.tk) : `<i class="tkI">${icon('ticket')}</i>`}<div class="nm">${sel.tk ? CONFIG.variants[tkSplit(sel.tk).v].name : 'チケット'}</div><i class="tkN">${tkCount(record)}</i></button>`
      : '') +
    gearBtn() +
    info
  );
}

// ならびを おした：'ui'（チケットの ならびを ひらく・とじる）・'tk'（チケット）・'me'（キャラ）・false（ほかの 所）
export function pickMe(e) {
  const b = e.target.closest('[data-k],[data-tk],[data-tkopen],[data-tkback],[data-gearopen]');
  if (!b) return false;
  if (b.dataset.gearopen) {
    gearPop.open();
    return false;
  } // ギア：まどを ひらく だけ（ならびは そのまま）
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

// はじめる：えらんだ チケットを 1まい へらして とっておく（{ key, v, k }）。えらんで いない・もう ない ときは null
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
  const h = record.tkHeld || [],
    i = h.indexOf(key);
  if (i >= 0) h.splice(i, 1);
};
// しあいが 1つ おわった：つかった ことに する
export function spendTicket(t) {
  if (!t || t.done) return;
  t.done = true;
  unholdTicket(t.key);
  saveRecord();
}

// しあいが 1つも おわらない うちに やめた：もどす
export function returnTicket(t) {
  if (!t || t.done) return;
  t.done = true;
  unholdTicket(t.key);
  tkGive(record, t.key);
  saveRecord();
}

export function initMePicker() {
  // 前に とじた とき とって おいた まま だった チケットを もどす
  if (Array.isArray(record.tkHeld) && record.tkHeld.length)
    for (const key of record.tkHeld) if (typeof key === 'string') tkGive(record, key);
  record.tkHeld = [];
  saveRecord();
}
