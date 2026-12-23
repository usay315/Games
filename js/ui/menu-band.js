// メニューのおすすめの帯。記録に合わせて、今すすめる遊びのカードを決める
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { towerCpu, CUPS } from '../stages.js';
import { roundOf } from '../tournament.js';
import { icon } from '../icons.js';
import { gearSplit } from '../gears.js';
import { skinLeft } from '../capsule.js';
import { escapeHtml, pick } from '../util.js';
import { $ } from '../dom.js';
import { record, owned, hasMy, canUse } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { sel } from '../game/selection.js';
import { capCanPull } from './capsule-screen.js';
import { flipIfLefty } from './char-select.js';
import { liveCupRun, cupOf, cupWins, cupOpen } from './cup-screen.js';
import { chosenChar } from './me-picker.js';
import { tour } from './menu-tour.js';
import { trophyFresh } from './rewards.js';
import { survBest } from './survival-screen.js';
import { towerFloor, bossWord, isHiddenFloor } from './tower-screen.js';

const CAPSULE = CONFIG.capsule;

// おすすめのカードは、下の 〇〇Card が1枚ずつ作る。今すすめるものがなければ null を返す。項目は次のとおり
//   go・params  押したときに開く画面と、その画面に渡す値
//   tile        帯に出ているあいだ光らせる、メニューのタイル
//   view        後ろに映す 3D の場所（CONFIG.showcase.view のキー）
//   color       カードの色（CSS の .k-〇〇）
//   title・note 見出しと、短い説明
//   img・icon   絵。キャラの画像か、アイコンの名前。imgCls は画像に付けるクラス（影、変身の色、左右反転）
//   isNew       NEW の印を付けるか
const bodyImg = (k) => portraits[k]?.body || '';

// まだ一度も遊んでいなければ、練習をすすめる
function tutorialCard() {
  if (record.tutDone || record.wins || record.losses) return null;
  return {
    go: 'practice',
    tile: '[data-mode="practice"]',
    view: 'menuPractice',
    color: 'practice',
    title: 'はじめての 練習',
    note: 'ロボマルと 打ち方を おぼえよう',
    img: bodyImg('robo'),
    isNew: true,
  };
}

// カプセルをまわせるとき。スペシャルカプセルを優先する。ふつうのカプセルでは、なかまでないキャラの影を見せる
function capsuleCard() {
  const place = { go: 'capsule', tile: '[data-mode="capsule"]', view: 'menuFree' };
  if (capCanPull('special')) {
    const top = ROSTER.filter((k) => CHARACTERS[k].rarity === CAPSULE.special.tier);
    const k = pick(top.filter((x) => !owned(x))) || pick(top);
    return {
      ...place,
      color: 'special',
      title: 'スペシャルカプセル',
      note: owned(k)
        ? `★★★ かくてい${skinLeft(record, CAPSULE).length ? ' ＋ いろちがい' : ''}！`
        : `★★★ かくてい！ ${CHARACTERS[k].name}が 出るかも`,
      img: bodyImg(k),
      imgCls: owned(k) ? 'v-gold' : '',
    };
  }
  if (!capCanPull()) return null;
  const k = pick(ROSTER.filter((x) => !owned(x)));
  return {
    ...place,
    color: 'capsule',
    title: 'なかまカプセル',
    note: `コイン ${CAPSULE.cost}で 1回！ だれが 出るかな？`,
    ...(k ? { img: bodyImg(k), imgCls: 'hide' } : { icon: 'capsule' }),
  };
}

// まだ見ていない、新しいギア
function gearCard() {
  if (!record.gearNew.length) return null;
  const { slot } = gearSplit(record.gearNew[0]);
  return {
    go: 'shop',
    params: { slot },
    tile: `[data-mode="shop"][data-ss="${slot}"]`,
    view: 'menuFree',
    color: 'shop',
    title: '新しい ギア！',
    note: 'おみせで そうびして みよう',
    icon: slot === 'shoes' ? 'shoe' : 'racket',
    isNew: true,
  };
}

// まだ見ていない、新しいトロフィー
function trophyCard() {
  if (!trophyFresh().length) return null;
  return {
    go: 'zukan',
    params: { tab: 'rec' },
    tile: '[data-mode="zukan"][data-zt="rec"]',
    view: 'menuShelf',
    color: 'rec',
    title: '新しい トロフィー！',
    note: 'たなに かざったよ。見に いこう',
    icon: 'cup',
    isNew: true,
  };
}

// マイせんしゅをまだ作っていないとき
function myCard() {
  if (hasMy()) return null;
  return {
    go: 'my',
    tile: '[data-mode="my"]',
    view: 'menuFree',
    color: 'my',
    title: 'マイせんしゅを 作ろう',
    note: '見た目・強さ・ひっさつを 自分で',
    icon: 'dice',
    isNew: true,
  };
}

// タワーの次の相手。まだ勝っていないボスは影にする
function towerCard() {
  const floor = towerFloor();
  const k = towerCpu(floor, chosenChar());
  const hidden = isHiddenFloor(floor);
  const variant = CONFIG.variants[floor.variant];
  const variantCls = floor.variant ? `v-${floor.variant}` : '';
  return {
    go: 'tower',
    tile: '[data-mode="tower"]',
    view: 'menuTower',
    color: 'tower',
    title: `タワー ${floor.floor}階`,
    note: hidden
      ? `${bossWord(floor)}の 階！ だれが 来るかな？`
      : `次の 相手：${variant ? variant.name : ''}${CHARACTERS[k].name}`,
    img: bodyImg(k),
    imgCls: hidden ? 'hide' : variantCls,
  };
}

// トーナメントは、途中なら続きから。途中でなければ、まだ優勝していないカップをすすめる
function cupCard() {
  const run = liveCupRun();
  const cup = run ? cupOf(run.cup) : CUPS.filter(cupOpen).find((c) => !cupWins(c.id));
  if (!cup) return null;
  return {
    go: 'cup',
    tile: '[data-mode="cup"]',
    view: 'menuCup',
    color: 'cup',
    title: cup.name,
    note: run ? `${roundOf(run).name}から つづき` : '8人で ゆうしょうを 目指せ',
    icon: cup.icon,
  };
}

function freeCard() {
  const k = canUse(sel.me) ? sel.me : 'yu';
  return {
    go: 'free',
    tile: '[data-mode="free"]',
    view: 'menuFree',
    color: 'free',
    title: 'フリーたいせん',
    note: `${CHARACTERS[k].name}で しあい！`,
    img: bodyImg(k),
    imgCls: flipIfLefty('me', k),
  };
}

const survivalCard = () => ({
  go: 'surv',
  tile: '[data-mode="surv"]',
  view: 'menuPractice',
  color: 'surv',
  title: 'サバイバル',
  note: survBest() ? `ベストは ${survBest()}人。こえられる？` : 'ハート3つで 何人 勝ちぬける？',
  icon: 'burst',
});

// おすすめのカードを、優先する順に CONFIG.showcase.menu.cards 枚まで返す
export function bandCards() {
  const cards = [
    tutorialCard(),
    capsuleCard(),
    gearCard(),
    trophyCard(),
    myCard(),
    towerCard(),
    cupCard(),
    freeCard(),
    survivalCard(),
  ];
  return cards.filter(Boolean).slice(0, CONFIG.showcase.menu.cards);
}

function cardArt(card) {
  if (card.img) {
    return `<span class="bArt"><img src="${card.img}" alt=""${card.imgCls ? ` class="${card.imgCls}"` : ''}></span>`;
  }
  return card.icon ? `<span class="bArt ic">${icon(card.icon)}</span>` : '';
}

// 今のカードと、カードの枚数を示す点を描く
export function paintBand() {
  const el = $('mBand');
  const card = tour.cards[tour.i];
  if (!card) {
    el.innerHTML = '';
    return;
  }
  const label = card.isNew ? '<em class="nw">NEW</em>' : '<em>おすすめ</em>';
  const dots =
    tour.cards.length > 1
      ? `<span class="bDots">${tour.cards.map((_, i) => `<i${i === tour.i ? ' class="on"' : ''}></i>`).join('')}</span>`
      : '';
  el.innerHTML = `<button class="bCard k-${card.color}" type="button" data-band="${tour.i}">${cardArt(card)}<span class="bTxt">${label}<b>${escapeHtml(card.title)}</b><small>${escapeHtml(card.note)}</small></span><span class="bGo">いく！</span></button>${dots}`;
}
