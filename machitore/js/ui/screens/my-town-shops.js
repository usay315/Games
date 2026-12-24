// じぶんのえきの店。店の種類の一覧、3つの店の入力欄、種類を選ぶシート
// 店は、地図のデータと同じ [絵文字, 名前, 種類, 大きさ] の並び
import { CONFIG, formatMoney } from '../../config.js';
import { cleanName } from '../../save/my-towns.js';
import { $, $$ } from '../dom.js';
import { segmentButtons } from '../segment-buttons.js';
import { handleClicks, openPopup } from './screen-base.js';

const NAME_LENGTH = 10;

// [絵文字, 初めの名前, 種類]。絵文字を選ぶと、名前と種類が入る。名前はあとで変えられる
const SHOP_KINDS = [
  ['🍞', 'パンや', 'food'],
  ['🍰', 'ケーキや', 'food'],
  ['🍜', 'ラーメンや', 'food'],
  ['🍦', 'アイスや', 'food'],
  ['🍣', 'おすしや', 'food'],
  ['🍬', 'だがしや', 'food'],
  ['🍎', 'りんごえん', 'farm'],
  ['🍓', 'いちごえん', 'farm'],
  ['🐄', 'ぼくじょう', 'farm'],
  ['🌻', 'お花ばたけ', 'farm'],
  ['🐟', 'さかなや', 'fish'],
  ['🎣', 'つりぼり', 'fish'],
  ['📚', 'ほんや', 'make'],
  ['🧸', 'おもちゃや', 'make'],
  ['👕', 'ふくや', 'make'],
  ['🏭', 'こうじょう', 'make'],
  ['⚽', 'サッカーじょう', 'sight'],
  ['🎾', 'テニスコート', 'sight'],
  ['🏊', 'プール', 'sight'],
  ['🎡', 'ゆうえんち', 'sight'],
  ['🦁', 'どうぶつえん', 'sight'],
  ['🏰', 'おしろ', 'sight'],
  ['♨️', 'おんせん', 'sight'],
  ['🎵', 'おんがくホール', 'sight'],
  ['🔭', 'プラネタリウム', 'tech'],
  ['🤖', 'ロボットや', 'tech'],
  ['🚀', 'ロケットきち', 'tech'],
  ['🚲', 'じてんしゃや', 'tech'],
  ['🎮', 'ゲームや', 'tech'],
  ['🏫', '学校', 'tech'],
];
export const DEFAULT_SHOPS = [
  ['🍞', 'パンや', 'food', 1],
  ['📚', 'ほんや', 'make', 2],
  ['🎡', 'ゆうえんち', 'sight', 3],
];
const SIZES = [
  [1, '小'],
  [2, '中'],
  [3, '大'],
  [4, 'とくだい'],
];

const priceText = (size) => formatMoney(CONFIG.shop.price[size]);

const shopRow = ([icon, name, , size], index) =>
  [
    `<div class="shop mShop"><button class="btn" data-ic="${index}" aria-label="絵を かえる">${icon}</button>`,
    `<input class="inp" data-sn="${index}" maxlength="14" value="${name}" autocomplete="off" spellcheck="false">`,
    `${segmentButtons(`sz${index}`, SIZES, size)}<small>${priceText(size)}</small></div>`,
  ].join('');

export function drawShops(shops) {
  $('#mShops').innerHTML = shops.map(shopRow).join('');
}

// key は sz0 のように、sz と店の番号をつないだもの
export function changeShopSize(screen, shops, key, size) {
  const index = Number(key.slice(2));
  shops[index][3] = size;
  $$('.mShop small', screen)[index].textContent = priceText(size);
}

// 使えない文字を取りのぞく。何も残らなければ、絵に合う初めの名前に戻す
// 初めの名前には「学校」のように漢字の入ったものがあるので、そのまま通す
export function renameShop(input, shops) {
  const shop = shops[Number(input.dataset.sn)];
  const isDefaultName = SHOP_KINDS.some(([, name]) => name === input.value);
  const newName = isDefaultName ? input.value : cleanName(input.value, NAME_LENGTH);
  shop[1] = newName || SHOP_KINDS.find(([icon]) => icon === shop[0])[1];
  input.value = shop[1];
}

export function openShopKindSheet(shops, index) {
  const buttons = SHOP_KINDS.map(([icon, name], i) => `<button data-j="${i}"><i>${icon}</i>${name}</button>`);
  const popup = openPopup(`<h2 class="ctr">どんな お店？</h2><div class="icG">${buttons.join('')}</div>`);
  handleClicks(popup.el, {
    '[data-j]': (button) => {
      const size = shops[index][3];
      shops[index] = [...SHOP_KINDS[Number(button.dataset.j)], size];
      popup.close();
      drawShops(shops);
    },
  });
}
