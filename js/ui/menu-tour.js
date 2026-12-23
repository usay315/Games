// メニューのうしろに映す3Dの場所を、順番に切りかえる
import { CONFIG } from '../config.js';
import { CUPS } from '../stages.js';
import { $ } from '../dom.js';
import { showcase, view } from '../game/scene-setup.js';
import { flow } from '../game/state.js';
import { cupWins } from './cup-screen.js';
import { bandCards, paintBand } from './menu-band.js';
import { trophiesNow, growStadium } from './rewards.js';
import { screens } from './screen-flow.js';
import { tower } from './tower-screen.js';
import { zukan } from './zukan-screen.js';

// タワーの 進み具合・カップの ゆうしょうを 3D に
export function paintShowcase() {
  showcase.setTower({ floor: tower.floor, clears: tower.clears });
  showcase.setCups(Object.fromEntries(CUPS.map((c) => [c.id, cupWins(c.id)])));
  showcase.setShelf(trophiesNow(), zukan.fresh);
  growStadium(true);
}

export const tour = { i: 0, t: 0, place: null, cards: [] };
// いま 帯に 出して いる 遊びの タイルを 光らせる
export function tourPaint() {
  const c = tour.place && tour.cards[tour.i];
  for (const b of $('menu').querySelectorAll('.modes [data-mode]')) {
    b.classList.toggle('tease', !!c && b.matches(c.tile));
  }
}

export function tourGo(i) {
  const c = tour.cards[i];
  tour.i = i;
  tour.t = 0;
  paintBand();
  tourPaint();
  if (c && c.view !== tour.place) {
    tour.place = c.view;
    flow.swoop = { dur: CONFIG.showcase.menu.swoop, ease: 'inout' };
  }
}

export function tourStart() {
  tour.cards = bandCards();
  tour.i = 0;
  tour.t = 0;
  tour.place = tour.cards[0]?.view || 'menuFree';
  paintBand();
  tourPaint();
}

export function tourStop() {
  tour.place = null;
  tourPaint();
}

export function tourStep(dt) {
  if (screens.current !== 'menu' || !tour.place || tour.cards.length < 2) return;
  if ((tour.t += dt) >= CONFIG.showcase.menu.every) tourGo((tour.i + 1) % tour.cards.length);
}

// いまの画面で 決まった カメラを 使うか（ない ときは 回るカメラ）
export function placeView() {
  const s = screens.current;
  if (s === 'tower' || s === 'cup') return s;
  if (s === 'zukan' && zukan.tab === 'rec') return 'shelf';
  if (s === 'menu' && tour.place) return tour.place;
  return null;
}

// メニューの カメラ：板（.mBody）の ない 所に 見せる（横長は 板の 左の まん中・たて長は タブと 帯の あいだ）。-1〜1。0.25秒ごとに はかる
const menuOffset = { fx: null, fy: null };
let menuOffsetTimer = 0;
export function menuShift(dt) {
  if ((menuOffsetTimer -= dt) > 0) return menuOffset;
  menuOffsetTimer = 0.25;
  const W = innerWidth;
  const H = innerHeight;
  const b = $('menu').querySelector('.mBody')?.getBoundingClientRect();
  const t = $('menu').querySelector('.mTabs')?.getBoundingClientRect();
  menuOffset.fx = menuOffset.fy = null;
  if (!b || !b.width) return menuOffset;
  if (!view.portrait) {
    menuOffset.fx = Math.max(-0.8, ((2 * b.left) / W - 2) / 2);
  } // 左はし（-1）と 板の 左（2*left/W-1）の まん中
  else menuOffset.fy = Math.min(0.8, 1 - ((t ? t.bottom : 60) + b.top - 30) / H); // タブの 下と 帯の 上（はみ出す 絵の ぶん 少し 上）の まん中
  return menuOffset;
}
