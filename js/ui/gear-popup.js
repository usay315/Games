// ギア（ラケット・シューズ）をえらぶ小窓と、共通の表示部品
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { preloadShoes } from '../shoes.js';
import { icon } from '../icons.js';
import { GEAR_SLOTS, gearDef, gearList, gearOn, gearKey, gearSeen } from '../gears.js';
import { $ } from '../dom.js';
import { footBurst } from '../game/actor-view.js';
import { me } from '../game/actors.js';
import { record, saveRecord, gearAll } from '../game/profile.js';
import { preview } from './preview.js';

export const gearCssColor = (d) =>
  d.color != null ? `#${new THREE.Color(d.color).getHexString()}` : 'rgba(255,255,255,.18)';
export const gearIcon = (s) => icon(s === 'racket' ? 'racket' : 'shoe');
export const gearNewTag = (fresh, s, id) => (fresh.includes(gearKey(s, id)) ? '<i class="gnw">NEW</i>' : '');
// もって いる ギアの しるし（G-2b：VS・タワーの 地図・サバイバル・トーナメントの 次の 相手）：色の まる＋ラケット・くつ。names：名前も。ふつうの ものは 出さない
export const gearChips = (g, names = false) =>
  g
    ? GEAR_SLOTS.filter((s) => g[s] && g[s] !== 'std')
        .map((s) => {
          const d = gearDef(s, g[s]);
          return `<span class="gch" style="--gc:${gearCssColor(d)}"><i class="gdot">${gearIcon(s)}</i>${names ? `<em>${d.name}</em>` : ''}</span>`;
        })
        .join('')
    : '';
export const preloadGear = (g) => {
  if (g?.shoes && g.shoes !== 'std') preloadShoes(gearDef('shoes', g.shoes));
}; // 次の 相手の くつを 先に 読む（VS の 絵に まにあう ように・G-3）
// ギアの そうび（G-1・docs/gear.md）：ラケット・くつを えらぶ まど（#gearPop）。そうびは 全員の キャラで 同じ
//   もって いる ものが 2つ いじょう ある とき だけ「ギア」の ボタンを 出す（G-2：おみせ・ごほうび・カプセルで ふえる）。新しい ものが あれば NEW
export const hasGearChoice = () => GEAR_SLOTS.some((s) => gearList(record, s, gearAll()).length > 1);
export const gearBtn = () =>
  hasGearChoice()
    ? `<button class="chr gearOpen" data-gearopen="1"><i class="tkI">${icon('racket')}</i><div class="nm">ギア</div>${record.gearNew.length ? '<i class="gnw">NEW</i>' : ''}</button>`
    : ''; // キャラの ならびの さいご
export const gearPop = {
  slot: 'racket',
  fresh: [],
  open() {
    this.fresh = [...record.gearNew];
    if (gearSeen(record)) saveRecord();
    this.paint();
    $('gearPop').style.display = 'flex';
  },
  close() {
    $('gearPop').style.display = 'none';
    this.fresh = [];
    for (const b of document.querySelectorAll('[data-gearopen] .gnw')) b.remove();
  },
  paint() {
    const all = gearAll();
    const s = this.slot;
    const cur = gearOn(record, s, all);
    for (const b of $('gearTabs').children) b.classList.toggle('on', b.dataset.gslot === s);
    $('gearList').innerHTML = gearList(record, s, all)
      .map((id) => {
        const d = gearDef(s, id);
        return `<button class="gi${id === cur ? ' on' : ''}" data-gid="${id}" style="--gc:${gearCssColor(d)}"><i class="sw">${gearIcon(s)}</i><b>${d.name}</b>${d.capsule ? `<em>${icon('capsule')}</em>` : ''}${gearNewTag(this.fresh, s, id)}</button>`;
      })
      .join('');
    const d = gearDef(s, cur);
    $('gearDesc').innerHTML =
      `<b>${d.name}</b><span class="gd">◎ ${d.good}</span>${d.bad ? `<span class="bd">△ ${d.bad}</span>` : ''}`;
  },
  pick(id) {
    record.gear[this.slot] = id;
    saveRecord();
    this.paint();
    if (preview.on) {
      preview.show(me.key, true);
      if (this.slot === 'shoes') footBurst(me, CONFIG.gear.stepFx.shop);
    } // キャラ選びの 3D：はきかえて 見せる（くつは 足元に つぶ）
  },
};

export function initGearPopup() {
  $('gearTabs').onclick = (e) => {
    const b = e.target.closest('[data-gslot]');
    if (b) {
      gearPop.slot = b.dataset.gslot;
      gearPop.paint();
    }
  };
  $('gearList').onclick = (e) => {
    const b = e.target.closest('[data-gid]');
    if (b) gearPop.pick(b.dataset.gid);
  };
  $('gearOk').onclick = () => gearPop.close();
  $('gearPop').addEventListener('click', (e) => {
    if (e.target === $('gearPop')) gearPop.close();
  });
}
