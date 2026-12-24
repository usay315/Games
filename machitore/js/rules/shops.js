// 店の持ち主、もうけ、値段と、店を買う・売る処理
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { countDown, NONE } from './state.js';
import { storyOfShop } from './shop-stories.js';

const SHOP = CONFIG.shop;
// バーゲン券とおとくいカードを使ったときの、店の値段の倍率
const SALE_TICKET_RATE = 0.5;
const REGULAR_CARD_RATE = 0.8;

export function createShops(context) {
  const { state, board, emit, isCoop, changeMoney } = context;

  const ownerOf = (shopIndex) => state.shops[shopIndex].o;
  const isForSale = (shopIndex) => ownerOf(shopIndex) === NONE;
  // ゆめのタワー。地図に1つだけの特別な店で、育てることも売ることもできない
  const isDreamTower = (shopIndex) => board.shops[shopIndex].cat === 'dream';
  const isDreamTowerBuilt = () => board.dream >= 0 && !isForSale(board.dream);

  // プレイヤーが持つ店の番号
  function shopsOf(playerIndex) {
    const owned = [];
    state.shops.forEach(({ o: owner }, shopIndex) => {
      if (owner === playerIndex) owned.push(shopIndex);
    });
    return owned;
  }

  // まちのスターか（まちの店を全部持っているか）。協力する遊びでは、全員の店を合わせて全部売れていればよい
  function isTownStar(node, playerIndex) {
    const { shops } = board.nodes[node];
    if (!shops.length) return false;
    return shops.every((shopIndex) => (isCoop ? !isForSale(shopIndex) : ownerOf(shopIndex) === playerIndex));
  }

  // 1年のもうけ
  function income(shopIndex) {
    const shop = board.shops[shopIndex];
    if (isDreamTower(shopIndex)) return shop.income;
    const { o: owner, l: level } = state.shops[shopIndex];
    const hasOwner = owner >= 0;
    const growthRate = 1 + (Math.max(1, level) - 1) * SHOP.growGain;
    const starRate = hasOwner && isTownStar(shop.node, owner) ? SHOP.fullTown : 1;
    const friendRate = hasOwner ? 1 + CONFIG.friend.shop * context.friends.countWithPower(owner, shop.cat) : 1;
    const boomRate = state.news?.id === 'boom' && state.news.cat === shop.cat ? CONFIG.news.boom : 1;
    return Math.round(shop.income * growthRate * starRate * friendRate * boomRate);
  }

  // 店を育てる費用
  const growthCost = (shopIndex) => Math.round(board.shops[shopIndex].price * SHOP.growCost);

  // いま育てられるか。1つの店は、1回の手番に1段階だけ育てられる
  function canGrow(playerIndex, shopIndex) {
    const { o: owner, l: level } = state.shops[shopIndex];
    return (
      board.shops[shopIndex].node === state.players[playerIndex].at &&
      !isDreamTower(shopIndex) &&
      owner === playerIndex &&
      level < SHOP.maxLevel &&
      state.players[playerIndex].money >= growthCost(shopIndex) &&
      !state.pend.grown.includes(shopIndex)
    );
  }

  // 店にかけた金額。買った値段と、育てた費用の合計
  const investedIn = (shopIndex) => board.shops[shopIndex].price * (1 + (state.shops[shopIndex].l - 1) * SHOP.growCost);

  function discountRate({ fx: effects }) {
    if (effects.sale) return SALE_TICKET_RATE;
    return effects.deal ? REGULAR_CARD_RATE : 1;
  }

  // プレイヤーが買うときの値段。ゆめのタワーは割り引かない
  function priceOf(playerIndex, shopIndex) {
    const { price } = board.shops[shopIndex];
    if (isDreamTower(shopIndex)) return price;
    const newsRate = state.news?.id === 'sale' ? CONFIG.news.sale : 1;
    return Math.round(price * discountRate(state.players[playerIndex]) * newsRate);
  }

  // 店の話（なぜここ？）を聞いた。聞いた話だけが、このプレイヤーのクイズに出る
  function hearStory(playerIndex, shopIndex) {
    const story = storyOfShop(board, shopIndex);
    const heard = state.players[playerIndex].why;
    if (story && !heard.includes(story.key)) heard.push(story.key);
    return story;
  }

  // 店を買った結果、まちのスターになったかを調べる
  function checkTownStar(playerIndex, shopIndex) {
    const { node, town } = board.shops[shopIndex];
    if (!isTownStar(node, playerIndex)) return;
    state.players[playerIndex].n.star++;
    emit('star', { p: playerIndex, town });
    context.friends.join(playerIndex, town);
  }

  // 割引は、半額を先に使う
  function useDiscount({ fx: effects }) {
    if (effects.sale) delete effects.sale;
    else countDown(effects, 'deal');
  }

  function buy(playerIndex, shopIndex) {
    const player = state.players[playerIndex];
    const price = priceOf(playerIndex, shopIndex);
    const isDream = isDreamTower(shopIndex);
    const isDiscounted = !isDream && discountRate(player) < 1;
    if (!isDream) useDiscount(player);
    state.shops[shopIndex] = { o: playerIndex, l: 1 };
    // でんわで買うのは、まちにいない場面なので pend がない
    if (state.pend) {
      state.pend.new ??= [];
      state.pend.new.push(shopIndex);
    }
    emit('buy', { p: playerIndex, shop: shopIndex, price, sale: isDiscounted });
    changeMoney(playerIndex, -price, 'buy');
    if (isDream) emit('dream', { p: playerIndex, shop: shopIndex });
    else checkTownStar(playerIndex, shopIndex);
    context.trip.countForMission(playerIndex, 'buy', shopIndex);
    hearStory(playerIndex, shopIndex);
  }

  // 店を売る値段。売れないときは null。
  // 売れるのは、そのまちにいるときの自分の店だけ。この手番で買ったり育てたりした店は売れない
  function sellPrice(playerIndex, shopIndex) {
    const shop = board.shops[shopIndex];
    const canSell =
      state.phase === 'shop' &&
      state.shops[shopIndex]?.o === playerIndex &&
      !isDreamTower(shopIndex) &&
      shop.node === state.players[playerIndex].at &&
      !state.pend.grown.includes(shopIndex) &&
      !state.pend.new?.includes(shopIndex);
    return canSell ? roundToTen(investedIn(shopIndex) * CONFIG.party.sellShop) : null;
  }

  return {
    ownerOf,
    isForSale,
    isDreamTower,
    isDreamTowerBuilt,
    shopsOf,
    isTownStar,
    income,
    growthCost,
    canGrow,
    investedIn,
    priceOf,
    hearStory,
    buy,
    sellPrice,
  };
}
