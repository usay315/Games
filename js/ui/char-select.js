// フリー対戦のキャラ選び。選んだキャラは台座の 3D で大きく見せる（js/ui/preview.js）
import { writeText } from '../storage.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { sfx } from '../sound.js';
import { icon } from '../icons.js';
import { skinSet } from '../capsule.js';
import { MY } from '../mychar.js';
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

// なかよしレベルの印。レベル1のキャラと、なかまでないキャラには付けない。small が true なら数字だけにする
export const lvTag = (k, small = false) =>
  owned(k) && friendLv(k) > 1
    ? `<i class="lv${friendLv(k) >= CAPSULE.lv.gold ? ' gd' : ''}">${small ? '' : 'Lv'}${friendLv(k)}</i>`
    : '';
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
// キャラ選びの表示とボタンを用意して、全体を描きなおす関数を返す。
// なかまでないキャラは影とカプセルの印で出し、自分には選べない。相手には選べる
function buildPicker() {
  const face = (k, L, sk) => {
    const cl = [L && 'flip', sk && `v-${sk}`].filter(Boolean).join(' ');
    return `<img src="${portraits[k]?.face || ''}" alt=""${cl ? ` class="${cl}"` : ''}>`;
  };
  const card = (k, small) => {
    const c = CHARACTERS[k];
    const role = small ? 'cpu' : 'me';
    const L = handOf(role, k) === 'L';
    const ok = small || canUse(k);
    // マイせんしゅの名前が長いときは、2つの言葉の間で折りかえす
    const nm = !ok ? '？？？' : c.custom ? `<span class="myn">${c.nameParts.join('<wbr>')}</span>` : c.name;
    return `<button class="chr${ok ? '' : ' lock'}" data-k="${k}">${face(k, L, !small && ok && skinFor(k))}<div class="nm">${nm}</div>${
      small || !ok ? '' : `<div class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</div>`
    }${ok ? (small ? '' : lvTag(k)) : `<i class="lk">${icon('capsule')}</i>`}</button>`;
  };
  const handBtn = (role, k) => {
    const L = handOf(role, k) === 'L';
    return `<span class="hand ${L ? 'L' : 'R'}" data-hand="${k}" data-role="${role}">${L ? '左きき' : '右きき'} ${icon('swap')}</span>`;
  };
  const info = () => {
    const c = CHARACTERS[sel.me];
    const sp = c.special;
    const up = friendLv(sel.me) > 1 ? new Set(CAPSULE.boost[c.type] || []) : new Set();
    const st = (s, n) =>
      `<span>${n} <i>${starText(Math.round(c.stats[s]))}</i>${up.has(s) ? '<em>UP</em>' : ''}</span>`;
    $('pickInfo').innerHTML =
      `<div class="pi"><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${sel.me === MY ? '<span class="gearChip myEdit" data-myedit="1">なおす</span>' : ''}${friendLv(sel.me) > 1 ? `<span class="lvb">なかよし Lv${friendLv(sel.me)}</span>` : ''}${handBtn('me', sel.me)}${hasGearChoice() ? `<span class="gearChip" data-gearopen="1">${icon('racket')}ギア${record.gearNew.length ? '<i class="gnw">NEW</i>' : ''}</span>` : ''}</div>` +
      `<div class="st">${st('power', 'パワー')} ${st('speed', 'スピード')} ${st('tech', 'テクニック')}</div>` +
      `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${`#${new THREE.Color(sp.color ?? CONFIG.specialKinds[sp.kind].color).getHexString()}`}">${sp.name}</b></span></div>` +
      `<div class="sd">${CONFIG.specialKinds[sp.kind].desc}</div>${skinRow()}`;
    $('cpuInfo').innerHTML =
      sel.cpu === 'random'
        ? '相手：<b>おまかせ</b>'
        : `相手：<b>${CHARACTERS[sel.cpu].name}</b> ${handBtn('cpu', sel.cpu)}`;
  };
  // 色ちがいの選択。使えるキャラで、1色以上持っているときだけ出す。変わるのは見た目だけで、強さは同じ
  const skinRow = () => {
    const have = CAPSULE.special.skins.filter((v) => (record.skins || []).includes(`${v}.${sel.me}`));
    if (!have.length || !canUse(sel.me)) return '';
    const cur = skinFor(sel.me);
    return `<div class="skins">いろ <button type="button" data-skin=""${!cur ? ' class="on"' : ''}>ふつう</button>${have.map((v) => `<button type="button" data-skin="${v}" class="sk-${v}${cur === v ? ' on' : ''}">${CONFIG.variants[v].name}</button>`).join('')}<small>見た目だけ</small></div>`;
  };
  const cards = () => {
    // 登場のときの声に間に合うように、全員の掛け声を先に読む（合わせて約 0.3MB）
    for (const k of ROSTER) sfx.prepare(`cv_${k}`);
    // マイせんしゅは先頭に並ぶ。まだ作っていなければ、最後に「つくる」のカードを置く
    const keys = meRoster();
    const n = keys.length + (hasMy() ? 0 : 1);
    $('pickMe').innerHTML =
      keys.map((k) => card(k)).join('') +
      (hasMy()
        ? ''
        : `<button class="chr myNew" data-mynew="1"><i class="tkI">＋</i><div class="nm">マイせんしゅ</div><div class="ty myt">つくる</div></button>`);
    // 10枚までは5列にし、それより多いときは2段に分ける
    $('pickMe').style.setProperty('--cols', n > 10 ? Math.ceil(n / 2) : Math.min(5, n));
    $('pickCpu').innerHTML =
      `<button class="chr" data-k="random"><div class="any">？</div><div class="nm">おまかせ</div></button>${ROSTER.map(
        (k) => card(k, true),
      ).join('')}`;
    info();
    mark();
  };
  const mark = () => {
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
  };
  $('pickLevel').innerHTML = Object.entries(CONFIG.cpuLevels)
    .map(([k, v]) => `<button data-level="${k}">${v.label}</button>`)
    .join('');
  $('pickLevel').onclick = (e) => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    sel.level = b.dataset.level;
    writeText('tennis.level', sel.level);
    mark();
  };
  // 利き手のボタン。キャラごとに、自分と CPU で別々に覚える
  const toggleHand = (e) => {
    const h = e.target.closest('[data-hand]');
    if (!h) return false;
    const { role, hand: k } = h.dataset;
    switchHand(role, k);
    if (role === 'me') preview.show(sel.me, true);
    cards();
    return true;
  };
  const locked = () => toast('なかまカプセルで 出るよ！', 'capsule');
  $('cpuInfo').onclick = toggleHand;
  $('pickInfo').onclick = (e) => {
    const sk = e.target.closest('[data-skin]');
    if (sk) {
      skinSet(record, sel.me, sk.dataset.skin || null);
      saveRecord();
      preview.show(sel.me, true);
      cards();
      return;
    }
    if (e.target.closest('[data-gearopen]')) gearPop.open();
    else if (e.target.closest('[data-myedit]')) screens.go('my');
    else toggleHand(e);
  };
  $('pickMe').onclick = (e) => {
    // おまかせのルーレットの途中で手で選んだら、ルーレットを止める。ルーレットが押したときは isTrusted が false になる
    if (e.isTrusted) stopRoulette($('rollMe'));
    const b = e.target.closest('.chr');
    if (!b) return;
    if (b.dataset.mynew) return screens.go('my');
    if (!canUse(b.dataset.k)) return locked();
    sel.me = b.dataset.k;
    saveSel();
    preview.show(sel.me);
    info();
    mark();
  };
  $('pickCpu').onclick = (e) => {
    const b = e.target.closest('.chr');
    if (!b) return;
    sel.cpu = b.dataset.k;
    saveSel();
    info();
    mark();
  };
  cards();
  return cards;
}

// キャラ選びを描きなおす関数。initCharSelect で入る
export let refreshPicker;

export function initCharSelect() {
  refreshPicker = buildPicker();
  $('rollMe').onclick = () =>
    roulette(
      $('rollMe'),
      'free',
      [...$('pickMe').children].filter((b) => canUse(b.dataset.k)),
    );
}
