// どうぐのお店。ギアの一覧・試着・購入・装備
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { TROPHIES } from '../trophies.js';
import { icon } from '../icons.js';
import { gearIds, gearDef, gearOn, gearHas, gearHow, gearSeen, gearBuy, gearCount } from '../gears.js';
import { $ } from '../dom.js';
import { footBurst } from '../game/actor-view.js';
import { me, setChar } from '../game/actors.js';
import { record, saveRecord, gearAll, profile, equippedGear } from '../game/profile.js';
import { specials } from '../game/scene-setup.js';
import { sel } from '../game/selection.js';
import { countUp } from './coins-view.js';
import { gearCssColor, gearIcon, gearNewTag } from './gear-popup.js';
import { toast } from './hud.js';
import { preview, dragToSpin } from './preview.js';

// slot は開いている棚（'racket' か 'shoes'）。id は見ているギアで、null なら装備中のギアを見せる
// fresh は、この画面を開いている間だけ「NEW」をつけるギア
const shop = { slot: 'racket', id: null, fresh: [] };
// ギアの手に入れ方の文
function gearHowText(slot, id) {
  const d = gearDef(slot, id);
  const how = gearHow(slot, id);
  if (how === 'shop') return `${icon('coin')} おみせで ${d.shop}`;
  if (how === 'capsule') return `${icon('capsule')} なかまカプセルの おまけで ときどき 出る`;
  if (how === 'reward') {
    return `${icon('medal')} ごほうび：${d.reward === 'space' ? CONFIG.gear.spaceHint : TROPHIES.find((t) => t.id === d.reward)?.hint || ''}`;
  }
  return 'はじめから もって いる';
}

const coinsNow = () => record.coins || 0;
// 装備できるか。「いつもの」は、いつでも装備できる
const hasGear = (slot, id) => id === 'std' || gearHas(record, slot, id, gearAll());

// 一覧と、選んだギアの説明・ボタンを描く。まだ持っていないギアも並べ、試着できるようにする
function paintShop() {
  const { slot } = shop;
  const worn = gearOn(record, slot, gearAll());
  if (!shop.id || !gearIds(slot).includes(shop.id)) shop.id = profile.gearTry?.[slot] || worn;
  $('shopCoins').innerHTML = `${icon('coin')}<b>${coinsNow()}</b>`;
  for (const b of $('shopTabs').children) b.classList.toggle('on', b.dataset.sslot === slot);
  const count = gearCount(record, gearAll());
  $('shopCount').textContent = `もって いる ギア ${count.own}/${count.total}`;
  $('shopList').innerHTML = gearIds(slot)
    .map((id) => gearCard(slot, id, worn))
    .join('');
  $('shopInfo').innerHTML = gearInfo(slot, shop.id, worn);
}

// 一覧の1枚。worn は装備中のギア
function gearCard(slot, id, worn) {
  const d = gearDef(slot, id);
  const cls = `gi${id === shop.id ? ' on' : ''}${hasGear(slot, id) ? '' : ' no'}`;
  return (
    `<button class="${cls}" data-sid="${id}" style="--gc:${gearCssColor(d)}"><i class="sw">${gearIcon(slot)}</i><b>${d.name}</b>` +
    `${gearTag(slot, id, worn)}${gearNewTag(shop.fresh, slot, id)}</button>`
  );
}

// 一覧の札。装備中か、値段か、お店で買えない印
function gearTag(slot, id, worn) {
  if (hasGear(slot, id)) return id === worn ? `<em class="eq">そうび</em>` : '';
  const how = gearHow(slot, id);
  if (how !== 'shop') return `<em class="lk">${icon(how === 'capsule' ? 'capsule' : 'medal')}</em>`;
  const price = gearDef(slot, id).shop;
  return `<em class="pr${coinsNow() >= price ? ' ok' : ''}">${icon('coin')}${price}</em>`;
}

// 選んだギアの説明。お店で買えないギアには、手に入れ方を書く
function gearInfo(slot, id, worn) {
  const d = gearDef(slot, id);
  const bad = d.bad ? `<span class="bd">△ ${d.bad}</span>` : '';
  const how =
    hasGear(slot, id) || gearHow(slot, id) === 'shop' ? '' : `<span class="how">${gearHowText(slot, id)}</span>`;
  const btn = gearButton(slot, id, worn);
  return (
    `<div class="sd"><b>${d.name}</b><span class="gd">◎ ${d.good}</span>${bad}${how}</div>` +
    `${btn ? `<div class="formats">${btn}</div>` : ''}`
  );
}

// 「そうび する」か「買う」のボタン。お店で買えないギアにはつけない
function gearButton(slot, id, worn) {
  if (hasGear(slot, id)) {
    return id === worn
      ? '<button class="big" type="button" disabled>そうび ちゅう</button>'
      : '<button class="big" id="shopEquip" type="button">そうび する</button>';
  }
  if (gearHow(slot, id) !== 'shop') return '';
  const price = gearDef(slot, id).shop;
  return coinsNow() >= price
    ? `<button class="big buy" id="shopBuy" type="button">${icon('coin')} ${price}で 買う</button>`
    : `<button class="big" type="button" disabled>${icon('coin')} あと ${price - coinsNow()}</button>`;
}

// ラケットもくつも装備中のものと同じなら、試着を終える
function endTryIfWorn() {
  const worn = equippedGear();
  const trying = profile.gearTry;
  if (trying && trying.racket === worn.racket && trying.shoes === worn.shoes) profile.gearTry = null;
}

// 台座のキャラに試着させる
function shopTry(id) {
  shop.id = id;
  profile.gearTry = { ...equippedGear(), ...(profile.gearTry || {}), [shop.slot]: id };
  endTryIfWorn();
  preview.show(me.key, true);
  if (shop.slot === 'shoes') footBurst(me, CONFIG.gear.stepFx.shop); // 足元に粒を出す
  paintShop();
}

// コインで買い、すぐに装備する
function shopBuy() {
  const { slot, id } = shop;
  const d = gearDef(slot, id);
  const coinsBefore = coinsNow();
  if (!gearBuy(record, slot, id)) return;
  record.gear[slot] = id;
  saveRecord();
  if (profile.gearTry) profile.gearTry[slot] = id;
  endTryIfWorn();
  preview.show(me.key, true);
  paintShop();
  countUp($('shopCoins').querySelector('b'), coinsBefore, record.coins, 0.4, undefined, null);
  sfx.charge();
  sfx.spx('sparkle', 0.6);
  const p = me.char.root.position;
  specials.sparkle(new THREE.Vector3(p.x, p.y + 0.9, p.z), d.color ?? 0xffd23f, 26, 2.4);
  toast(`${d.name} ゲット！ そうび したよ`, slot === 'racket' ? 'racket' : 'shoe');
}

function shopEquip() {
  record.gear[shop.slot] = shop.id;
  saveRecord();
  endTryIfWorn();
  preview.show(me.key, true);
  paintShop();
  sfx.spx('sparkle', 0.4);
}

export function enterShop({ slot } = {}) {
  if (slot) shop.slot = slot; // メニューのタイルから来たとき
  shop.fresh = [...record.gearNew];
  if (gearSeen(record)) saveRecord();
  shop.id = null;
  profile.gearTry = null;
  preview.start(sel.me);
  paintShop();
}

export function exitShop() {
  preview.stop();
  shop.fresh = [];
  // 試着をやめて、装備中のギアにもどす
  if (profile.gearTry) {
    profile.gearTry = null;
    setChar(me, sel.me);
  }
}

export function initShopScreen() {
  $('shop').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-sslot]');
    if (tab) {
      if (tab.dataset.sslot === shop.slot) return;
      shop.slot = tab.dataset.sslot;
      shop.id = null;
      paintShop();
      return;
    }
    const card = e.target.closest('[data-sid]');
    if (card) shopTry(card.dataset.sid);
    else if (e.target.closest('#shopBuy')) shopBuy();
    else if (e.target.closest('#shopEquip')) shopEquip();
  });
  dragToSpin($('shop'));
}
