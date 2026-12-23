// フリー対戦のキャラ選び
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

export const lvTag = (k, small = false) =>
  owned(k) && friendLv(k) > 1
    ? `<i class="lv${friendLv(k) >= CAPSULE.lv.gold ? ' gd' : ''}">${small ? '' : 'Lv'}${friendLv(k)}</i>`
    : '';
export const starText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
// キャラ選び（フリーたいせん）：10人の顔のカード（5×2）・えらんだキャラの くわしい（星3つ・とくい・ひっさつ）・あいて・つよさ
//   えらんだキャラは、画面の左に大きく（いまのレンダラーで。コートの自分の場所に立たせて、カメラを前へ）
//   まだ なかまに なっていない キャラは、かげ と カプセルの しるし（相手には えらべる）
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
    const nm = !ok ? '？？？' : c.custom ? `<span class="myn">${c.nameParts.join('<wbr>')}</span>` : c.name; // マイせんしゅの 長い 名前は 2行（まえ／うしろ）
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
      `<div class="sd">${CONFIG.specialKinds[sp.kind].desc}</div>${
        // ひっさつの とびかた（12種で ちがう）
        skinRow()
      }`; // いろちがい（K-1）
    $('cpuInfo').innerHTML =
      sel.cpu === 'random'
        ? '相手：<b>おまかせ</b>'
        : `相手：<b>${CHARACTERS[sel.cpu].name}</b> ${handBtn('cpu', sel.cpu)}`;
  };
  // いろちがい（K-1・スペシャルカプセル）：もって いる 色が ある キャラだけ。ふつう・ゴールド・ダーク（見た目だけ。強さは そのまま）
  const skinRow = () => {
    const have = CAPSULE.special.skins.filter((v) => (record.skins || []).includes(`${v}.${sel.me}`));
    if (!have.length || !canUse(sel.me)) return '';
    const cur = skinFor(sel.me);
    return `<div class="skins">いろ <button type="button" data-skin=""${!cur ? ' class="on"' : ''}>ふつう</button>${have.map((v) => `<button type="button" data-skin="${v}" class="sk-${v}${cur === v ? ' on' : ''}">${CONFIG.variants[v].name}</button>`).join('')}<small>見た目だけ</small></div>`;
  };
  const cards = () => {
    for (const k of ROSTER) sfx.prepare(`cv_${k}`); // 12人の 掛け声を 先に 読む（登場の 声に 間に合うように。ぜんぶで 約0.3MB）
    // マイせんしゅ（K-3）：つくって いれば いちばん 前。まだ なら おわりに「つくる」
    const keys = meRoster();
    const n = keys.length + (hasMy() ? 0 : 1);
    $('pickMe').innerHTML =
      keys.map((k) => card(k)).join('') +
      (hasMy()
        ? ''
        : `<button class="chr myNew" data-mynew="1"><i class="tkI">＋</i><div class="nm">マイせんしゅ</div><div class="ty myt">つくる</div></button>`);
    $('pickMe').style.setProperty('--cols', n > 10 ? Math.ceil(n / 2) : Math.min(5, n)); // 4人なら4列・12人なら 6×2・13まいなら 7×2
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
    // スマホ横：相手（CPU）の 顔は 横に すべらせる 1だん。えらんで いる 顔が 見える ところまで ずらす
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
  // 利き手のボタン（くわしい の行）：そのキャラの利き手を切りかえる。自分・CPU で別々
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
    } // いろちがいを かえる
    if (e.target.closest('[data-gearopen]')) gearPop.open();
    else if (e.target.closest('[data-myedit]')) screens.go('my');
    else toggleHand(e);
  };
  $('pickMe').onclick = (e) => {
    if (e.isTrusted) stopRoulette($('rollMe')); // 🎲 おまかせの とちゅうで 手で えらんだ
    const b = e.target.closest('.chr');
    if (!b) return;
    if (b.dataset.mynew) return screens.go('my'); // マイせんしゅを つくる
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
