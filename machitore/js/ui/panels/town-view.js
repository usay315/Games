// まちのパネルの HTML。見出し、まちの紹介、店の一覧、カプセル屋。押した時の動きは town.js にある
import { PLAYER_COLORS } from '../../characters.js';
import { CONFIG, formatMoney } from '../../config.js';
import { withoutKana } from '../../kana.js';
import { ITEMS } from '../../rules/items.js';
import { storyOfShop, storyBody } from '../../rules/shop-stories.js';
import { landmarkPhotoUrl, nameWithKana } from '../dom.js';
import { listRow, priceButton, ringedFace, rowList, stars } from './common.js';

const NO_MONEY = 'お金が たりない';

// view は town.js の render() が渡す、このパネルを描くのに要るものの全部
export function townHTML(view) {
  const { game, town, play } = view;
  const options = play ? game.options() : null;
  const shops = play ? options.shops : shopsToLookAt(game, town);
  const shopList = rowList(shops.map((shop) => shopRow(view, shop)));
  const capsuleStore = play ? capsuleStoreHTML(view, options.store) : capsuleStoreTip(game, town);
  const button = play
    ? '<button class="btn red" data-a="leave">つぎへ ▶</button>'
    : '<button class="btn" data-a="close" data-snd="back">とじる</button>';
  return `${headHTML(view)}
      ${introHTML(view)}
      ${friendTip(view)}${starTip(view, shops)}
      ${shopList}${capsuleStore}
      <div class="row foot">${button}</div>`;
}

// 見るだけの時の店の一覧。game.options().shops と同じ形にする
function shopsToLookAt({ state, board, income }, town) {
  const node = board.nodes[town.node];
  const shopIndexes = node.dream != null ? [...node.shops, board.dream] : node.shops;
  return shopIndexes.map((i) => ({
    i,
    owner: state.shops[i]?.o ?? -1,
    level: state.shops[i]?.l ?? 0,
    price: board.shops[i].price,
    income: income(i),
    can: null,
  }));
}

// ---------- 見出しと紹介 ----------
function headHTML({ game, mapData, town, playerIndex, play, first }) {
  const area = game.board.areas[town.area];
  const region = mapData.regions.find((r) => r.id === town.region);
  const stamp = first ? '<span class="stamp">はじめて<br>来た！</span>' : '';
  const money = play
    ? `<div class="mo"><small>もっている お金</small>${formatMoney(game.state.players[playerIndex].money)}</div>`
    : '';
  return [
    `<div class="tHead"><h2${titleStyle(town.name)}>${nameWithKana(town)}</h2>`,
    `<span class="ar" style="--rc:${region.color}">${nameWithKana(area)}</span>${stamp}${money}</div>`,
  ].join('');
}

// 長い名前は、1行に収まるように字を小さくする
function titleStyle({ length }) {
  if (length <= 5) return '';
  return ` style="font-size:${length > 8 ? 1.15 : 1.4}em"`;
}

function introHTML({ town, landmark }) {
  const festival = town.fest ? `<br>🏮 ${town.fest.m}月は「${town.fest.name}」` : '';
  const photo = landmark
    ? `<button class="lmTh" data-lm aria-label="${withoutKana(landmark.name)}の しゃしんを 見る"><img src="${landmarkPhotoUrl(town.id)}" alt=""></button>`
    : '';
  return `<div class="fact"><span>${town.fact}${festival}</span>${photo}</div>`;
}

function friendTip({ game, town }) {
  const friend = game.happenings.friendOf(town.id);
  if (!friend) return '';
  const owner = game.state.players.find((player) => player.friends.includes(town.id));
  const text = owner
    ? `「${friend.name}」は ${owner.name}の なかま`
    : `お店を ぜんぶ 買うと「<b>${friend.name}</b>」が なかまに！`;
  return `<p class="tip frT">${friend.icon} ${text}</p>`;
}

// まちの店を全部買うと「まちのスター」になり、もうけが2倍になる。1つでも買ったら、残りの数を知らせる
function starTip({ game, playerIndex, play }, shops) {
  if (!play) return '';
  const { state, board } = game;
  const townShops = shops.filter((shop) => shop.i !== board.dream);
  const isBought = (shop) => (state.opts.coop ? shop.owner >= 0 : shop.owner === playerIndex);
  const left = townShops.filter((shop) => !isBought(shop)).length;
  if (left === 0 || left === townShops.length) return '';
  return `<p class="tip">あと <b>${left}つ</b>で まちの スター！ もうけが 2{倍|ばい}</p>`;
}

// ---------- 店の1行 ----------
function shopRow(view, shop) {
  const { state, board } = view.game;
  if (shop.i === board.dream) return dreamRow(view, shop);
  const { icon, name } = board.shops[shop.i];
  const isSold = shop.owner >= 0;
  const isMine = isMyShop(view, shop);
  const story = storyOfShop(board, shop.i);
  const isStoryOpen = story && view.openStory === shop.i;

  let ownerClass = '';
  if (isMine) ownerClass = 'mine';
  else if (isSold) ownerClass = 'other';
  const sellButton =
    isMine && shop.sell != null
      ? `<button class="sellB" data-sellshop="${shop.i}" data-v="${shop.sell}">売る</button>`
      : '';
  const storyButton = story
    ? `<button class="whyB ${isStoryOpen ? 'on' : ''}" data-why="${shop.i}" aria-expanded="${Boolean(isStoryOpen)}">なぜ ここ？</button>`
    : '';
  return listRow({
    attributes: `class="shop ${ownerClass}" style="--c:${ownerColor(shop)}"`,
    icon,
    name: `${name} ${isSold ? stars(shop.level) : ''}`,
    info: shopInfo(view, shop) + sellButton + storyButton,
    right: shopButton(view, shop, state.players[shop.owner]) + (isStoryOpen ? storyBody(story) : ''),
  });
}

const isMyShop = ({ play, playerIndex }, shop) => play && shop.owner === playerIndex;
const ownerColor = (shop) => (shop.owner >= 0 ? PLAYER_COLORS[shop.owner] : 'transparent');

function shopInfo({ game, play, quizLv }, shop) {
  const { news, shops } = game.state;
  const { price, income, season, cat } = game.board.shops[shop.i];
  const parts = [`1年の もうけ <b>${formatMoney(shop.income)}</b>`];
  if (shop.owner < 0 && play && quizLv > 1) {
    const years = Math.max(1, Math.round(price / Math.max(1, income)));
    parts.push(`（${years}年で {元|もと}が とれる）`);
  }
  if (season?.length) parts.push(` <em>しゅうかく ${season.map((month) => `${month}月`).join('・')}</em>`);
  if (news?.id === 'boom' && news.cat === cat) parts.push(' <em>🔥ブーム</em>');
  // z は、嵐でこわれた店が元に戻るまでの月数
  if (shop.level && shops[shop.i].z) parts.push(' <em class="ngT">なおして いる ところ</em>');
  return parts.join('');
}

// 行の右側。買う、育てる、のどちらもできない店では、ねだんか持ち主の顔を出す
function shopButton(view, shop, owner) {
  const { board } = view.game;
  const { price: listPrice } = board.shops[shop.i];
  if (!owner) {
    if (!view.play) return `<div class="ow">${formatMoney(listPrice)}</div>`;
    const saleMark = shop.price < listPrice ? '🏷️' : '';
    return priceButton({
      data: `data-buy="${shop.i}"`,
      can: shop.can,
      price: saleMark + formatMoney(shop.price),
      note: shop.can ? '買う' : NO_MONEY,
    });
  }
  const isMine = isMyShop(view, shop);
  if (isMine && shop.level < CONFIG.shop.maxLevel) return growButton(view, shop);
  return `<div class="ow">${ringedFace(owner)} ${isMine ? 'さいこう！' : ''}</div>`;
}

function growButton({ game }, shop) {
  let note = NO_MONEY;
  if (shop.can) note = `{育|そだ}てる ⭐${shop.level + 1}`;
  else if (game.state.pend?.grown?.includes(shop.i)) note = '{育|そだ}てた！';
  return priceButton({
    data: `data-grow="${shop.i}"`,
    can: shop.can,
    price: formatMoney(shop.price),
    note,
    color: 'green',
  });
}

function dreamRow({ game, play }, shop) {
  const { state, board } = game;
  const { icon, name, price } = board.shops[shop.i];
  let right = `<div class="ow">${formatMoney(price)}</div>`;
  if (shop.owner >= 0) {
    right = `<div class="ow">${ringedFace(state.players[shop.owner])}</div>`;
  } else if (play) {
    right = priceButton({
      data: `data-buy="${shop.i}"`,
      can: shop.can,
      price: formatMoney(shop.price),
      note: shop.can ? 'たてる！' : NO_MONEY,
      color: shop.can ? 'red' : '',
    });
  }
  return listRow({
    attributes: `class="shop dreamR" style="--c:${ownerColor(shop)}"`,
    icon,
    name,
    info: `1年の もうけ <b>${formatMoney(shop.income)}</b>。みんなの 青の マスも ${CONFIG.dream.plus}{倍|ばい}に`,
    right,
  });
}

// ---------- カプセル屋 ----------
const capsuleStoreTip = ({ board, happenings }, town) =>
  board.stores.has(town.node) && happenings.storeOpen()
    ? '<p class="tip">💊 この まちには カプセル{屋|や}が あるよ</p>'
    : '';

function capsuleStoreHTML({ game, playerIndex }, store) {
  if (!store) return '';
  const { money } = game.state.players[playerIndex];
  const sellButton = store.sell.length ? '<button class="btn" data-sellp>売る</button>' : '';
  const bag = store.bag ? bagRow(store.bag, money, game.bagOf(playerIndex)) : '';
  const items = store.list.map((item) => capsuleRow(item, money));
  return `<h3 class="stH"><span>💊 カプセル{屋|や}さん</span><small>${storeStatus(store)}</small>${sellButton}</h3>${rowList([bag, ...items])}`;
}

function storeStatus({ full, left }) {
  if (full) return 'カプセルが いっぱい（売ると 買える）';
  if (left) return `1回に ${CONFIG.store.max}つまで（あと ${left}つ）`;
  return 'きょうは もう おしまい';
}

function bagRow(bag, money, currentSize) {
  const can = money >= bag.price;
  return listRow({
    icon: '🎒',
    name: '大きな バッグ',
    info: `カプセルを <b>${bag.size}こ</b>まで {持|も}てる（いまは ${currentSize}こ）`,
    right: priceButton({ data: 'data-bag', can, price: formatMoney(bag.price), note: can ? '買う' : NO_MONEY }),
  });
}

// 買えるカプセルには、残るお金の引き算を見せる
function capsuleRow({ id, price, can }, money) {
  const { icon, name, text } = ITEMS[id];
  const subtraction = can
    ? `<br><span class="calc">${formatMoney(money)} − ${formatMoney(price)} ＝ <b>${formatMoney(money - price)}</b></span>`
    : '';
  let note = '買う';
  if (!can) note = money < price ? NO_MONEY : '買えない';
  return listRow({
    icon,
    name,
    info: text + subtraction,
    right: priceButton({ data: `data-cap="${id}"`, can, price: formatMoney(price), note }),
  });
}
