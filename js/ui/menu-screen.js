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
import { cupRun, cupWins } from './cup-screen.js';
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

export function enterMenu() {
  if (G.match || G.phase !== 'title') clearCourt();
  $('record').textContent = record.wins ? `しょうり ${record.wins}回` : '';
  $('towerProg').innerHTML = `${tower.clears ? `${icon('cup')}×${tower.clears}　` : ''}今 ${tower.floor}階`;
  $('practiceProg').innerHTML =
    record.target || record.rally
      ? `${icon('target')}${record.target || 0}　${icon('loop')}${record.rally || 0}`
      : record.tutDone
        ? 'NEW'
        : 'はじめて';
  $('survProg').textContent =
    survRun && !survRun.over ? `今 ${survRun.wins}人 勝ちぬき` : survBest() ? `ベスト ${survBest()}人` : 'NEW';
  $('cupProg').innerHTML =
    cupRun && !cupRun.done
      ? `${roundOf(cupRun).name}から`
      : CUPS.some((c) => cupWins(c.id))
        ? CUPS.filter((c) => cupWins(c.id))
            .map((c) => `${icon(c.icon)}×${cupWins(c.id)}`)
            .join(' ')
        : 'NEW';
  {
    const done = capsuleDone(record, CAPSULE, gearLeft(record));
    // 1回まわせるコインがあれば、タイルを光らせる
    const ready = capCanPull();
    $('capProg').innerHTML = done ? 'コンプリート' : ready ? 'まわせる！' : `${icon('coin')} ${CAPSULE.cost}`;
    $('menu').querySelector('.mode.capsule').classList.toggle('ready', ready);
  }
  const NW = ' <em class="nw">NEW</em>';
  for (const s of GEAR_SLOTS) {
    // ギアの枠ごとの、持っている数。「いつもの」は数えない
    const ids = gearIds(s).filter((id) => id !== 'std');
    const own = ids.filter((id) => gearHas(record, s, id, gearAll())).length;
    $(s === 'shoes' ? 'shoeProg' : 'shopProg').innerHTML =
      `${own}/${ids.length}${record.gearNew.some((k) => gearSplit(k).slot === s) ? NW : ''}`;
  }
  $('myProg').textContent = hasMy() ? CHARACTERS[MY].name : 'NEW';
  $('charProg').textContent = `なかま ${ROSTER.filter(owned).length}/${ROSTER.length}`;
  $('zukanProg').innerHTML =
    `${icon('medal')} ${trophiesNow().length}/${TROPHIES.length}${trophyFresh().length ? NW : ''}`;
  $('comboProg').innerHTML = `${comboCount(record.combos)}/${COMBO_TOTAL}${comboFresh().length ? NW : ''}`;
  $('noteProg').innerHTML =
    `${NOTES.filter((n) => notes[n.key]).length}/${NOTES.length}${noteFresh().length ? NW : ''}`;
  // 新しい物や、できることが中にあるタブに、点を付ける
  const dot = {
    team: capCanPull() || !hasMy(),
    shop: record.gearNew.length > 0,
    rec: trophyFresh().length + comboFresh().length + noteFresh().length > 0,
  };
  for (const b of $('menu').querySelectorAll('[data-mtab]')) b.classList.toggle('nw', !!dot[b.dataset.mtab]);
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
    const bc = e.target.closest('[data-band]'); // おすすめの帯のカード
    if (bc) {
      const c = tour.cards[+bc.dataset.band];
      if (c) screens.go(c.go, c.opt || {});
      return;
    }
    // タイル。ずかんは開くタブ（data-zt）、お店は開く売り場（data-ss）も指定できる
    const m = e.target.closest('[data-mode]');
    if (m) {
      screens.go(m.dataset.mode, m.dataset.zt ? { tab: m.dataset.zt } : m.dataset.ss ? { slot: m.dataset.ss } : {});
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) screens.go(g.dataset.go);
  });
}
