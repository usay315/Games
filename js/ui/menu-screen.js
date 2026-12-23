// メニュー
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

// おすすめの 帯：その 子の いまに 合わせた カードを 上から CONFIG.showcase.menu.cards まい（bandCards）。every 秒ごとに 次へ。
//   カードには 見せる 場所（view：CONFIG.showcase.view の menu…）が あり、うしろの カメラも その 場所へ「シュッ」と 動く。その 遊びの タイルが 光る（.tease）
//   タップで その 遊びへ（go・opt）。タブ（menu.tab）は この ゲームを ひらいて いる 間 おぼえる（カプセルから もどると「なかま」の まま）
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
        : 'はじめて'; // はじめての れんしゅうが まだ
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
    const ready = capCanPull();
    $('capProg').innerHTML = done ? 'コンプリート' : ready ? 'まわせる！' : `${icon('coin')} ${CAPSULE.cost}`;
    $('menu').querySelector('.mode.capsule').classList.toggle('ready', ready);
  } // 1回 まわせる だけ コインが ある：光る
  const NW = ' <em class="nw">NEW</em>';
  for (const s of GEAR_SLOTS) {
    // おみせ：ラケット・くつ ごとに もって いる 数（「いつもの」を のぞく）と NEW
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
  // タブの 点：中に 新しい もの・できる ことが ある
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
    const bc = e.target.closest('[data-band]'); // おすすめの 帯
    if (bc) {
      const c = tour.cards[+bc.dataset.band];
      if (c) screens.go(c.go, c.opt || {});
      return;
    }
    const m = e.target.closest('[data-mode]'); // タイル：ずかんは タブ（data-zt）・おみせは ラケット／くつ（data-ss）から
    if (m) {
      screens.go(m.dataset.mode, m.dataset.zt ? { tab: m.dataset.zt } : m.dataset.ss ? { slot: m.dataset.ss } : {});
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) screens.go(g.dataset.go);
  });
}
