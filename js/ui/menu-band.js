// メニューのおすすめの帯。記録に合わせて、今すすめる遊びのカードを決める
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { towerCpu, CUPS } from '../stages.js';
import { roundOf } from '../tournament.js';
import { icon } from '../icons.js';
import { gearSplit } from '../gears.js';
import { escapeHtml } from '../util.js';
import { $ } from '../dom.js';
import { handOf } from '../game/hands.js';
import { record, owned, hasMy, canUse } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { sel } from '../game/selection.js';
import { capCanPull } from './capsule-screen.js';
import { cupRun, cupOf, cupWins, cupOpen } from './cup-screen.js';
import { chosenChar } from './me-picker.js';
import { tour } from './menu-tour.js';
import { trophyFresh } from './rewards.js';
import { survBest, pickOne } from './survival-screen.js';
import { towerFloor, bossWord, isHiddenFloor } from './tower-screen.js';

const CAPSULE = CONFIG.capsule;

// おすすめのカードを、優先する順に CONFIG.showcase.menu.cards 枚まで返す。カードの項目は次のとおり
//   go・opt   押したときに開く画面と、その画面に渡す値
//   tile      帯に出ているあいだ光らせる、メニューのタイル
//   view      後ろに映す 3D の場所（CONFIG.showcase.view のキー）
//   k         カードの色（CSS の .k-〇〇）
//   t・s      見出しと、短い説明
//   img・ic   絵。キャラの画像か、アイコンの名前。imgCls は画像に付けるクラス（影、変身の色、左右反転）
//   nw        NEW の印を付けるか
export function bandCards() {
  const M = CONFIG.showcase.menu;
  const out = [];
  const body = (k) => portraits[k]?.body || '';
  const add = (c) => {
    if (out.length < M.cards && !out.some((x) => x.id === c.id)) out.push(c);
  };
  const notOwned = ROSTER.filter((k) => !owned(k));
  const name = (k) => CHARACTERS[k].name;
  // まだ一度も遊んでいなければ、練習をすすめる
  if (!record.tutDone && !record.wins && !record.losses) {
    add({
      id: 'tut',
      go: 'practice',
      tile: '[data-mode="practice"]',
      view: 'menuPractice',
      k: 'practice',
      t: 'はじめての 練習',
      s: 'ロボマルと 打ち方を おぼえよう',
      img: body('robo'),
      nw: true,
    });
  }
  // カプセルをまわせるとき。スペシャルカプセルを優先する。ふつうのカプセルでは、なかまでないキャラの影を見せる
  if (capCanPull('special')) {
    const top = ROSTER.filter((k) => CHARACTERS[k].rarity === CAPSULE.special.tier);
    const k = pickOne(top.filter((x) => !owned(x))) || pickOne(top);
    add({
      id: 'cap',
      go: 'capsule',
      tile: '[data-mode="capsule"]',
      view: 'menuFree',
      k: 'special',
      t: 'スペシャルカプセル',
      s: owned(k) ? `★★★ かくてい ＋ いろちがい！` : `★★★ かくてい！ ${name(k)}が 出るかも`,
      img: body(k),
      imgCls: owned(k) ? 'v-gold' : '',
    });
  } else if (capCanPull()) {
    const k = pickOne(notOwned);
    add({
      id: 'cap',
      go: 'capsule',
      tile: '[data-mode="capsule"]',
      view: 'menuFree',
      k: 'capsule',
      t: 'なかまカプセル',
      s: `コイン ${CAPSULE.cost}で 1回！ だれが 出るかな？`,
      ...(k ? { img: body(k), imgCls: 'hide' } : { ic: 'capsule' }),
    });
  }
  // まだ見ていない、新しいギアとトロフィー
  if (record.gearNew.length) {
    const { slot } = gearSplit(record.gearNew[0]);
    add({
      id: 'gear',
      go: 'shop',
      opt: { slot },
      tile: `[data-mode="shop"][data-ss="${slot}"]`,
      view: 'menuFree',
      k: 'shop',
      t: '新しい ギア！',
      s: 'おみせで そうび してみよう',
      ic: slot === 'shoes' ? 'shoe' : 'racket',
      nw: true,
    });
  }
  if (trophyFresh().length) {
    add({
      id: 'trophy',
      go: 'zukan',
      opt: { tab: 'rec' },
      tile: '[data-mode="zukan"][data-zt="rec"]',
      view: 'menuShelf',
      k: 'rec',
      t: '新しい トロフィー！',
      s: 'たなに かざったよ。見に いこう',
      ic: 'cupG',
      nw: true,
    });
  }
  // マイせんしゅをまだ作っていないとき
  if (!hasMy()) {
    add({
      id: 'my',
      go: 'my',
      tile: '[data-mode="my"]',
      view: 'menuFree',
      k: 'my',
      t: 'マイせんしゅを つくろう',
      s: '見た目・つよさ・ひっさつを じぶんで',
      ic: 'dice',
      nw: true,
    });
  }
  // タワーの次の相手。まだ勝っていないボスは影にする
  {
    const f = towerFloor();
    const key = towerCpu(f, chosenChar());
    const hide = isHiddenFloor(f);
    const V = CONFIG.variants[f.variant];
    add({
      id: 'tower',
      go: 'tower',
      tile: '[data-mode="tower"]',
      view: 'menuTower',
      k: 'tower',
      t: `タワー ${f.floor}階`,
      s: hide ? `${bossWord(f)}の 階！ だれが 来るかな？` : `つぎの あいて：${V ? V.name : ''}${name(key)}`,
      img: body(key),
      imgCls: hide ? 'hide' : f.variant ? `v-${f.variant}` : '',
    });
  }
  // トーナメントは、途中なら続きから。途中でなければ、まだ優勝していないカップをすすめる
  {
    const c = cupRun && !cupRun.done ? cupOf(cupRun.cup) : CUPS.filter(cupOpen).find((x) => !cupWins(x.id));
    if (c) {
      add({
        id: 'cup',
        go: 'cup',
        tile: '[data-mode="cup"]',
        view: 'menuCup',
        k: 'cup',
        t: c.name,
        s: cupRun && !cupRun.done ? `${roundOf(cupRun).name}から つづき` : '8人で ゆうしょうを 目指せ',
        ic: c.icon,
      });
    }
  }
  add({
    id: 'free',
    go: 'free',
    tile: '[data-mode="free"]',
    view: 'menuFree',
    k: 'free',
    t: 'フリーたいせん',
    s: `${name(canUse(sel.me) ? sel.me : 'yu')}で しあい！`,
    img: body(canUse(sel.me) ? sel.me : 'yu'),
    imgCls: handOf('me', canUse(sel.me) ? sel.me : 'yu') === 'L' ? 'flip' : '',
  });
  add({
    id: 'surv',
    go: 'surv',
    tile: '[data-mode="surv"]',
    view: 'menuPractice',
    k: 'surv',
    t: 'サバイバル',
    s: survBest() ? `ベストは ${survBest()}人。こえられる？` : 'ハート3つで 何人 勝ちぬける？',
    ic: 'burst',
  });
  return out;
}

// 今のカードと、カードの枚数を示す点を描く
export function paintBand() {
  const el = $('mBand');
  const c = tour.cards[tour.i];
  if (!c) {
    el.innerHTML = '';
    return;
  }
  const art = c.img
    ? `<span class="bArt"><img src="${c.img}" alt=""${c.imgCls ? ` class="${c.imgCls}"` : ''}></span>`
    : c.ic
      ? `<span class="bArt ic">${icon(c.ic)}</span>`
      : '';
  el.innerHTML = `<button class="bCard k-${c.k}" type="button" data-band="${tour.i}">${art}<span class="bTxt"><em${c.nw ? ' class="nw"' : ''}>${c.nw ? 'NEW' : 'おすすめ'}</em><b>${escapeHtml(c.t)}</b><small>${escapeHtml(c.s)}</small></span><span class="bGo">いく！</span></button>${
    tour.cards.length > 1
      ? `<span class="bDots">${tour.cards.map((_, i) => `<i${i === tour.i ? ' class="on"' : ''}></i>`).join('')}</span>`
      : ''
  }`;
}
