// フリー対戦のキャラ選び。選んだキャラは台座の 3D で大きく見せる（js/ui/preview.js）
import { writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { sfx } from '../sound.js';
import { icon } from '../icons.js';
import { skinSet } from '../capsule.js';
import { MY } from '../mychar.js';
import { cssColor } from '../util.js';
import { $ } from '../dom.js';
import { handOf, switchHand } from '../game/hands.js';
import { skinFor, record, saveRecord, owned, hasMy, meRoster, canUse, friendLv } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { sel, saveSel } from '../game/selection.js';
import { hasGearChoice, gearPop } from './gear-popup.js';
import { toast } from './hud.js';
import { preview } from './preview.js';
import { stopRoulette, roulette } from './roulette.js';
import { screens } from './screen-flow.js';

const CAPSULE = CONFIG.capsule;

// キャラの顔の <img>。cls は、左右反転の flip や、色ちがいの v-gold などのクラス
export const faceImg = (k, cls = '') => `<img src="${portraits[k]?.face || ''}" alt=""${cls ? ` class="${cls}"` : ''}>`;
// キャラの絵は右ききの姿なので、左ききのときは左右反転のクラスを付ける
export const flipIfLefty = (role, k) => (handOf(role, k) === 'L' ? 'flip' : '');
// 使っている色ちがいのクラス。ふつうの色なら空の文字列
export const skinClass = (k) => (skinFor(k) ? `v-${skinFor(k)}` : '');
// なかよしレベルの印。レベル1のキャラと、なかまでないキャラには付けない
export const lvTag = (k) =>
  owned(k) && friendLv(k) > 1 ? `<i class="lv${friendLv(k) >= CAPSULE.lv.gold ? ' gd' : ''}">Lv${friendLv(k)}</i>` : '';
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

// キャラ1人のカード。role は自分の並びなら 'me'、相手の並びなら 'cpu'。
// なかまでないキャラは影とカプセルの印で出し、自分には選べない。相手には選べる
function charCard(role, k) {
  const c = CHARACTERS[k];
  const flip = flipIfLefty(role, k);
  if (role === 'cpu') {
    return `<button class="chr" data-k="${k}">${faceImg(k, flip)}<div class="nm">${c.name}</div></button>`;
  }
  if (!canUse(k)) {
    return `<button class="chr lock" data-k="${k}">${faceImg(k, flip)}<div class="nm">？？？</div><i class="lk">${icon('capsule')}</i></button>`;
  }
  const cls = [flip, skinClass(k)].filter(Boolean).join(' ');
  // マイせんしゅの名前が長いときは、2つの言葉の間で折りかえす
  const name = c.custom ? `<span class="myn">${c.nameParts.join('<wbr>')}</span>` : c.name;
  return `<button class="chr" data-k="${k}">${faceImg(k, cls)}<div class="nm">${name}</div><div class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</div>${lvTag(k)}</button>`;
}

const handButton = (role, k) => {
  const L = handOf(role, k) === 'L';
  return `<span class="hand ${L ? 'L' : 'R'}" data-hand="${k}" data-role="${role}">${L ? '左きき' : '右きき'} ${icon('swap')}</span>`;
};

// 色ちがいの選択。使えるキャラで、1色以上持っているときだけ出す。変わるのは見た目だけで、強さは同じ
function skinRow() {
  const have = CAPSULE.special.skins.filter((v) => (record.skins || []).includes(`${v}.${sel.me}`));
  if (!have.length || !canUse(sel.me)) return '';
  const cur = skinFor(sel.me);
  const buttons = have.map(
    (v) =>
      `<button type="button" data-skin="${v}" class="sk-${v}${cur === v ? ' on' : ''}">${CONFIG.variants[v].name}</button>`,
  );
  return `<div class="skins">いろ <button type="button" data-skin=""${!cur ? ' class="on"' : ''}>ふつう</button>${buttons.join('')}<small>見た目だけ</small></div>`;
}

// 選んだ2人の説明
function paintInfo() {
  const c = CHARACTERS[sel.me];
  const special = c.special;
  const kind = CONFIG.specialKinds[special.kind];
  const lv = friendLv(sel.me);
  const boosted = lv > 1 ? CAPSULE.boost[c.type] || [] : [];
  const stat = (key, label) =>
    `<span>${label} <i>${starText(Math.round(c.stats[key]))}</i>${boosted.includes(key) ? '<em>UP</em>' : ''}</span>`;
  const editChip = sel.me === MY ? '<span class="gearChip myEdit" data-myedit="1">なおす</span>' : '';
  const lvChip = lv > 1 ? `<span class="lvb">なかよし Lv${lv}</span>` : '';
  const gearChip = hasGearChoice()
    ? `<span class="gearChip" data-gearopen="1">${icon('racket')}ギア${record.gearNew.length ? '<i class="gnw">NEW</i>' : ''}</span>`
    : '';
  $('pickInfo').innerHTML =
    `<div class="pi"><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${editChip}${lvChip}${handButton('me', sel.me)}${gearChip}</div>` +
    `<div class="st">${stat('power', 'パワー')} ${stat('speed', 'スピード')} ${stat('tech', 'テクニック')}</div>` +
    `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${cssColor(special.color ?? kind.color)}">${special.name}</b></span></div>` +
    `<div class="sd">${kind.desc}</div>${skinRow()}`;
  $('cpuInfo').innerHTML =
    sel.cpu === 'random'
      ? '相手：<b>おまかせ</b>'
      : `相手：<b>${CHARACTERS[sel.cpu].name}</b> ${handButton('cpu', sel.cpu)}`;
}

// 選んでいるカードと強さに印を付ける
function markSelected() {
  for (const b of $('pickMe').children) b.classList.toggle('on', b.dataset.k === sel.me);
  for (const b of $('pickCpu').children) b.classList.toggle('on', b.dataset.k === sel.cpu);
  for (const b of $('pickLevel').children) b.classList.toggle('on', b.dataset.level === sel.level);
  // スマホの横画面では、相手の顔が横にスクロールする1段になる。選んだ顔が見える位置までずらす
  const row = $('pickCpu');
  const on = row.querySelector('.on');
  if (on && row.scrollWidth > row.clientWidth + 2) {
    const r = on.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    if (r.left < rr.left) row.scrollLeft -= rr.left - r.left + 6;
    else if (r.right > rr.right) row.scrollLeft += r.right - rr.right + 6;
  }
}

// キャラ選びの全体を描きなおす
export function refreshPicker() {
  // 登場のときの声に間に合うように、全員の掛け声を先に読む（合わせて約 0.3MB）
  for (const k of ROSTER) sfx.prepare(`cv_${k}`);
  // マイせんしゅは先頭に並ぶ。まだ作っていなければ、最後に「つくる」のカードを置く
  const cards = meRoster().map((k) => charCard('me', k));
  if (!hasMy()) {
    cards.push(
      `<button class="chr myNew" data-mynew="1"><i class="tkI">＋</i><div class="nm">マイせんしゅ</div><div class="ty myt">つくる</div></button>`,
    );
  }
  $('pickMe').innerHTML = cards.join('');
  // 10枚までは5列にし、それより多いときは2段に分ける
  $('pickMe').style.setProperty('--cols', cards.length > 10 ? Math.ceil(cards.length / 2) : Math.min(5, cards.length));
  $('pickCpu').innerHTML =
    `<button class="chr" data-k="random"><div class="any">？</div><div class="nm">おまかせ</div></button>${ROSTER.map(
      (k) => charCard('cpu', k),
    ).join('')}`;
  paintInfo();
  markSelected();
}

// 利き手のボタン。キャラごとに、自分と CPU で別々に覚える
function toggleHand(e) {
  const button = e.target.closest('[data-hand]');
  if (!button) return;
  const { role, hand: k } = button.dataset;
  switchHand(role, k);
  if (role === 'me') preview.show(sel.me, true);
  refreshPicker();
}

// 自分の説明の中のボタン。色ちがい、ギア、「なおす」、利き手
function onInfoClick(e) {
  const skin = e.target.closest('[data-skin]');
  if (skin) {
    skinSet(record, sel.me, skin.dataset.skin || null);
    saveRecord();
    preview.show(sel.me, true);
    refreshPicker();
    return;
  }
  if (e.target.closest('[data-gearopen]')) gearPop.open();
  else if (e.target.closest('[data-myedit]')) screens.go('my');
  else toggleHand(e);
}

function onMeClick(e) {
  // おまかせのルーレットの途中で手で選んだら、ルーレットを止める。ルーレットが押したときは isTrusted が false になる
  if (e.isTrusted) stopRoulette($('rollMe'));
  const b = e.target.closest('.chr');
  if (!b) return;
  if (b.dataset.mynew) {
    screens.go('my');
    return;
  }
  if (!canUse(b.dataset.k)) {
    toast('なかまカプセルで 出るよ！', 'capsule');
    return;
  }
  sel.me = b.dataset.k;
  saveSel();
  preview.show(sel.me);
  paintInfo();
  markSelected();
}

function onCpuClick(e) {
  const b = e.target.closest('.chr');
  if (!b) return;
  sel.cpu = b.dataset.k;
  saveSel();
  paintInfo();
  markSelected();
}

function onLevelClick(e) {
  const b = e.target.closest('[data-level]');
  if (!b) return;
  sel.level = b.dataset.level;
  writeText('tennis.level', sel.level);
  markSelected();
}

export function initCharSelect() {
  $('pickLevel').innerHTML = Object.entries(CONFIG.cpuLevels)
    .map(([k, v]) => `<button data-level="${k}">${v.label}</button>`)
    .join('');
  $('pickLevel').onclick = onLevelClick;
  $('cpuInfo').onclick = toggleHand;
  $('pickInfo').onclick = onInfoClick;
  $('pickMe').onclick = onMeClick;
  $('pickCpu').onclick = onCpuClick;
  refreshPicker();
  $('rollMe').onclick = () =>
    roulette(
      $('rollMe'),
      'free',
      [...$('pickMe').children].filter((b) => canUse(b.dataset.k)),
    );
}
