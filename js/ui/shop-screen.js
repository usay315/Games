// どうぐのお店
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
import { preview } from './preview.js';

// ぜんぶの ギアが ならぶ（ギアの 一覧も かねる）。おすと 台座の キャラが ためしに もつ・はく（gearTry。もって いない ものも）
//   下に いいところ・がまん する ところと、おみせの ギアは「買う」（コイン。買うと すぐ そうび）・もって いる ものは「そうび する」
//   ごほうび・カプセルの ギアは 手に 入れ方を 出す。おうちの人の「ぜんぶ かいほう」なら ぜんぶ もって いる
//   新しく 手に 入れた もの（record.gearNew）は この 画面の あいだ NEW（入った ときに 見た ことに する）
const shop = { slot: 'racket', id: null, fresh: [] };
function gearHowText(s, id) {
  const d = gearDef(s, id);
  const how = gearHow(s, id);
  if (how === 'shop') return `${icon('coin')} おみせで ${d.shop}`;
  if (how === 'capsule') return `${icon('capsule')} なかまカプセルの おまけで ときどき 出る`;
  if (how === 'reward') {
    return `${icon('medal')} ごほうび：${d.reward === 'space' ? CONFIG.gear.spaceHint : TROPHIES.find((t) => t.id === d.reward)?.hint || ''}`;
  }
  return 'はじめから もって いる';
}

function paintShop() {
  const all = gearAll();
  const s = shop.slot;
  const cur = gearOn(record, s, all);
  const coins = record.coins || 0;
  if (!shop.id || !gearIds(s).includes(shop.id)) shop.id = profile.gearTry?.[s] || cur;
  $('shopCoins').innerHTML = `${icon('coin')}<b>${coins}</b>`;
  for (const b of $('shopTabs').children) b.classList.toggle('on', b.dataset.sslot === s);
  const c = gearCount(record, all);
  $('shopCount').textContent = `もって いる ギア ${c.own}/${c.total}`;
  $('shopList').innerHTML = gearIds(s)
    .map((id) => {
      const d = gearDef(s, id);
      const has = gearHas(record, s, id, all) || id === 'std';
      const how = gearHow(s, id);
      const tag = has
        ? id === cur
          ? `<em class="eq">そうび</em>`
          : ''
        : how === 'shop'
          ? `<em class="pr${coins >= d.shop ? ' ok' : ''}">${icon('coin')}${d.shop}</em>`
          : `<em class="lk">${icon(how === 'capsule' ? 'capsule' : 'medal')}</em>`;
      return `<button class="gi${id === shop.id ? ' on' : ''}${has ? '' : ' no'}" data-sid="${id}" style="--gc:${gearCssColor(d)}"><i class="sw">${gearIcon(s)}</i><b>${d.name}</b>${tag}${gearNewTag(shop.fresh, s, id)}</button>`;
    })
    .join('');
  const id = shop.id;
  const d = gearDef(s, id);
  const has = gearHas(record, s, id, all) || id === 'std';
  const how = gearHow(s, id);
  let btn = '';
  if (has) {
    btn =
      id === cur
        ? '<button class="big" type="button" disabled>そうび ちゅう</button>'
        : '<button class="big" id="shopEquip" type="button">そうび する</button>';
  } else if (how === 'shop') {
    btn =
      coins >= d.shop
        ? `<button class="big buy" id="shopBuy" type="button">${icon('coin')} ${d.shop}で 買う</button>`
        : `<button class="big" type="button" disabled>${icon('coin')} あと ${d.shop - coins}</button>`;
  }
  $('shopInfo').innerHTML =
    `<div class="sd"><b>${d.name}</b><span class="gd">◎ ${d.good}</span>${d.bad ? `<span class="bd">△ ${d.bad}</span>` : ''}${has || how === 'shop' ? '' : `<span class="how">${gearHowText(s, id)}</span>`}</div>${
      btn ? `<div class="formats">${btn}</div>` : ''
    }`;
}

// ためしに もつ・はく（台座の キャラが すぐ かわる）
function shopTry(id) {
  shop.id = id;
  const now = equippedGear();
  profile.gearTry = { ...now, ...(profile.gearTry || {}), [shop.slot]: id };
  if (profile.gearTry.racket === now.racket && profile.gearTry.shoes === now.shoes) profile.gearTry = null;
  preview.show(me.key, true);
  if (shop.slot === 'shoes') footBurst(me, CONFIG.gear.stepFx.shop); // くつ：はいた とき 足元に つぶ（G-3）
  paintShop();
}

function shopBuy() {
  const s = shop.slot;
  const id = shop.id;
  const d = gearDef(s, id);
  const c0 = record.coins || 0;
  if (!gearBuy(record, s, id)) return;
  record.gear[s] = id;
  saveRecord();
  if (profile.gearTry) {
    profile.gearTry[s] = id;
    const now = equippedGear();
    if (profile.gearTry.racket === now.racket && profile.gearTry.shoes === now.shoes) profile.gearTry = null;
  }
  preview.show(me.key, true);
  paintShop();
  countUp($('shopCoins').querySelector('b'), c0, record.coins, 0.4, undefined, null);
  sfx.charge();
  sfx.spx('sparkle', 0.6);
  const p = me.char.root.position;
  specials.sparkle(new THREE.Vector3(p.x, p.y + 0.9, p.z), d.color ?? 0xffd23f, 26, 2.4);
  toast(`${d.name} ゲット！ そうび したよ`, s === 'racket' ? 'racket' : 'shoe');
}

function shopEquip() {
  record.gear[shop.slot] = shop.id;
  saveRecord();
  if (profile.gearTry) {
    const now = equippedGear();
    if (profile.gearTry.racket === now.racket && profile.gearTry.shoes === now.shoes) profile.gearTry = null;
  }
  preview.show(me.key, true);
  paintShop();
  sfx.spx('sparkle', 0.4);
}

export function enterShop(o = {}) {
  if (o.slot) shop.slot = o.slot; // メニューの タイル（ラケット・くつ）から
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
  if (profile.gearTry) {
    profile.gearTry = null;
    setChar(me, sel.me);
  } // ためしに もった ものを もどす
}

export function initShopScreen() {
  $('shop').addEventListener('click', (e) => {
    const t = e.target.closest('[data-sslot]');
    if (t) {
      if (t.dataset.sslot !== shop.slot) {
        shop.slot = t.dataset.sslot;
        shop.id = null;
        paintShop();
      }
      return;
    }
    const g = e.target.closest('[data-sid]');
    if (g) {
      shopTry(g.dataset.sid);
      return;
    }
    if (e.target.closest('#shopBuy')) shopBuy();
    else if (e.target.closest('#shopEquip')) shopEquip();
  });
  $('shop').addEventListener('pointerdown', (e) => {
    if (e.target === $('shop')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
  });
}
