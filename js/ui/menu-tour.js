// メニューの後ろに映す 3D の場所を、おすすめの帯のカードに合わせて順番に切りかえる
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

// タワーの進み具合、優勝したカップ、トロフィーを、会場の 3D に反映する
export function paintShowcase() {
  showcase.setTower({ floor: tower.floor, clears: tower.clears });
  showcase.setCups(Object.fromEntries(CUPS.map((c) => [c.id, cupWins(c.id)])));
  showcase.setShelf(trophiesNow(), zukan.fresh);
  growStadium(true);
}

// i は出しているカードの番号、t は出してからの秒数、cards は bandCards の結果。
// place は映している場所で、メニューを開いていないときは null
export const tour = { i: 0, t: 0, place: null, cards: [] };
// 帯に出しているカードと同じ遊びのタイルを光らせる
export function tourPaint() {
  const c = tour.place && tour.cards[tour.i];
  for (const b of $('menu').querySelectorAll('.modes [data-mode]')) {
    b.classList.toggle('tease', !!c && b.matches(c.tile));
  }
}

// i 番目のカードに切りかえる。映す場所が変わるときは、カメラを素早く動かす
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

// 今の画面で映す、決まった場所の名前。ない画面では null
export function placeView() {
  const s = screens.current;
  if (s === 'tower' || s === 'cup') return s;
  if (s === 'zukan' && zukan.tab === 'rec') return 'shelf';
  if (s === 'menu' && tour.place) return tour.place;
  return null;
}

// メニューで、映したい物を板（.mBody）に重ならない所へ出すための位置。画面の -1〜1 で表す。
// null の方向は CONFIG.showcase.view の値を使う。板の位置は 0.25 秒ごとに測る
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
  // 横長の画面では、左端から板までの中央。縦長の画面では、タブと板の間の中央。
  // 30px は、板の上にはみ出すカードの絵の分
  if (!view.portrait) {
    menuOffset.fx = Math.max(-0.8, ((2 * b.left) / W - 2) / 2);
  } else menuOffset.fy = Math.min(0.8, 1 - ((t ? t.bottom : 60) + b.top - 30) / H);
  return menuOffset;
}
