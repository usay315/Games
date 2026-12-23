// メニューの画面。タブの切りかえと、タイルに出す進み具合
import { CHARACTERS } from '../characters.js';
import { CONFIG } from '../config.js';
import { $ } from '../dom.js';
import { ROSTER } from '../game/roster.js';
import { tour, paintShowcase, tourStart } from './menu-tour.js';
import { screens, clearCourt } from './screen-flow.js';
import { G } from '../game/state.js';
import { record, gearAll, hasMy, owned } from '../game/profile.js';
import { tower } from './tower-screen.js';
import { icon } from '../icons.js';
import { survRun, survBest } from './survival-screen.js';
import { liveCupRun, cupWins } from './cup-screen.js';
import { roundOf } from '../tournament.js';
import { CUPS } from '../stages.js';
import { capsuleDone } from '../capsule.js';
import { gearLeft, GEAR_SLOTS, gearIds, gearHas, gearSplit } from '../gears.js';
import { capCanPull } from './capsule-screen.js';
import { MY } from '../mychar.js';
import { trophiesNow, trophyFresh, comboFresh } from './rewards.js';
import { TROPHIES } from '../trophies.js';
import { comboCount, COMBO_TOTAL } from '../combos.js';
import { NOTES } from '../notes.js';
import { notes, noteFresh } from './notes-view.js';
import { paintCoins, coinGift } from './coins-view.js';

const CAPSULE = CONFIG.capsule;

// 選んでいるタブ。ページを開いているあいだは覚えておき、ほかの画面からもどったときも同じタブを開く
export const menu = { tab: 'play' };
export function menuTab(tab) {
  menu.tab = tab;
  for (const b of $('menu').querySelectorAll('[data-mtab]')) {
    const on = b.dataset.mtab === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  for (const p of $('menu').querySelectorAll('[data-mpane]')) p.hidden = p.dataset.mpane !== tab;
}

const NEW_TAG = ' <em class="nw">NEW</em>';

// 「あそぶ」のタブのタイル。タワー、練習、サバイバル、トーナメント
function paintPlayTiles() {
  $('towerProg').innerHTML = `${tower.clears ? `${icon('cup')}×${tower.clears}　` : ''}今 ${tower.floor}階`;
  $('practiceProg').innerHTML = practiceProgress();
  $('survProg').textContent = survivalProgress();
  $('cupProg').innerHTML = cupProgress();
}

function practiceProgress() {
  if (record.target || record.rally) {
    return `${icon('target')}${record.target || 0}　${icon('loop')}${record.rally || 0}`;
  }
  return record.tutDone ? 'NEW' : 'はじめて';
}

function survivalProgress() {
  if (survRun && !survRun.over) return `今 ${survRun.wins}人 勝ちぬき`;
  return survBest() ? `ベスト ${survBest()}人` : 'NEW';
}

function cupProgress() {
  const run = liveCupRun();
  if (run) return `${roundOf(run).name}から`;
  const won = CUPS.filter((c) => cupWins(c.id));
  return won.length ? won.map((c) => `${icon(c.icon)}×${cupWins(c.id)}`).join(' ') : 'NEW';
}

function paintCapsuleTile() {
  const done = capsuleDone(record, CAPSULE, gearLeft(record));
  // 1回まわせるコインがあれば、タイルを光らせる
  const ready = capCanPull();
  $('capProg').innerHTML = done ? 'コンプリート' : ready ? 'まわせる！' : `${icon('coin')} ${CAPSULE.cost}`;
  $('menu').querySelector('.mode.capsule').classList.toggle('ready', ready);
}

// ギアの枠ごとの、持っている数。「いつもの」は数えない
function paintShopTiles() {
  for (const slot of GEAR_SLOTS) {
    const ids = gearIds(slot).filter((id) => id !== 'std');
    const own = ids.filter((id) => gearHas(record, slot, id, gearAll())).length;
    const isNew = record.gearNew.some((k) => gearSplit(k).slot === slot);
    $(slot === 'shoes' ? 'shoeProg' : 'shopProg').innerHTML = `${own}/${ids.length}${isNew ? NEW_TAG : ''}`;
  }
}

// 「きろく」のタブのタイル。ずかん、合体ワザ、ひみつノート
function paintRecordTiles() {
  $('zukanProg').innerHTML =
    `${icon('medal')} ${trophiesNow().length}/${TROPHIES.length}${trophyFresh().length ? NEW_TAG : ''}`;
  $('comboProg').innerHTML = `${comboCount(record.combos)}/${COMBO_TOTAL}${comboFresh().length ? NEW_TAG : ''}`;
  $('noteProg').innerHTML =
    `${NOTES.filter((n) => notes[n.key]).length}/${NOTES.length}${noteFresh().length ? NEW_TAG : ''}`;
}

// 新しい物や、できることが中にあるタブに、点を付ける
function paintTabDots() {
  const dot = {
    team: capCanPull() || !hasMy(),
    shop: record.gearNew.length > 0,
    rec: trophyFresh().length + comboFresh().length + noteFresh().length > 0,
  };
  for (const b of $('menu').querySelectorAll('[data-mtab]')) b.classList.toggle('nw', !!dot[b.dataset.mtab]);
}

export function enterMenu() {
  if (G.match || G.phase !== 'title') clearCourt();
  $('record').textContent = record.wins ? `しょうり ${record.wins}回` : '';
  paintPlayTiles();
  paintCapsuleTile();
  paintShopTiles();
  $('myProg').textContent = hasMy() ? CHARACTERS[MY].name : 'NEW';
  $('charProg').textContent = `なかま ${ROSTER.filter(owned).length}/${ROSTER.length}`;
  paintRecordTiles();
  paintTabDots();
  menuTab(menu.tab);
  paintCoins();
  setTimeout(coinGift, 300);
  paintShowcase();
  tourStart();
}

export function initMenuScreen() {
  $('menu').addEventListener('click', (e) => {
    const t = e.target.closest('[data-mtab]');
    if (t) {
      if (t.dataset.mtab !== menu.tab) menuTab(t.dataset.mtab);
      return;
    }
    const band = e.target.closest('[data-band]'); // おすすめの帯のカード
    if (band) {
      const card = tour.cards[+band.dataset.band];
      if (card) screens.go(card.go, card.params || {});
      return;
    }
    // タイル。ずかんは開くタブ（data-zt）、お店は開く売り場（data-ss）も指定できる
    const tile = e.target.closest('[data-mode]');
    if (tile) {
      const { mode, zt, ss } = tile.dataset;
      screens.go(mode, { tab: zt, slot: ss });
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) screens.go(g.dataset.go);
  });
}
