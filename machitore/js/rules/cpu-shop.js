// CPU の買い物：店を買う、育てる、カプセル屋で買う
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';

// 買い物で残しておくお金の下限（万円）
const LOWEST_SAVINGS = 120;
// 残りがこの月数以下なら、持ち金を残さずに店を買う。店の値段は総資産に入るので、買っても損はしない
const LAST_SPURT_MONTHS = 6;
// 大きなバッグを買うのは、残りがこの月数より長く、値段の BAG_MONEY_MARGIN 倍より多くお金があるとき
const BAG_MONTHS_LEFT = 8;
const BAG_MONEY_MARGIN = 6;
// カプセルを買うのは、残りがこの月数より長く、持っている数が CAPSULE_COUNT_LIMIT より少ないとき
const CAPSULE_MONTHS_LEFT = 3;
const CAPSULE_COUNT_LIMIT = 5;
// カプセルに使う、持ち金に対する割合の上限
const CAPSULE_BUDGET = 0.22;
// 「進む」カプセルは、この数まで優先して買う
const MOVE_ITEM_TARGET = 2;

// 店を買うか育てる価値。値段に対するもうけの割合に、点を足す
function shopScore({ game, player, favorite }, option) {
  const { state, board } = game;
  const shop = board.shops[option.i];
  const isBuying = option.can === 'buy';
  const income = isBuying ? shop.income : shop.income * CONFIG.shop.growGain;
  const unownedCount = board.nodes[shop.node].shops.filter((i) => state.shops[i].o !== player.i).length;
  let score = income / option.price;
  if (isBuying && unownedCount === 1) score += 0.6; // これを買うと、まちのスターになる
  if (shop.cat === favorite) score += 0.25;
  if (shop.cat === 'dream') score += 1;
  return score;
}

// 買うか育てる店。お金を残せる中で、価値のいちばん高いもの
function chooseShop(view) {
  const { options, player, skill, monthsLeft, rand } = view;
  const savings = Math.max(LOWEST_SAVINGS, player.money * (1 - skill.buy) * 0.6);
  const canAfford = ({ price }) => {
    const rest = player.money - price;
    return rest >= savings || (monthsLeft <= LAST_SPURT_MONTHS && rest >= 0);
  };
  const best = options.shops
    .filter((option) => option.can)
    .map((option) => ({ ...option, score: shopScore(view, option) }))
    .sort((a, b) => b.score - a.score)
    .find(canAfford);
  if (!best || rand() >= 0.55 + skill.buy * 0.45) return null;
  return { type: best.can, shop: best.i };
}

function chooseBag({ game, options, player, monthsLeft }) {
  const bag = options.store?.bag;
  if (!bag || monthsLeft <= BAG_MONTHS_LEFT) return null;
  const isAlmostFull = player.items.length >= game.bagOf(player.i) - 1;
  return isAlmostFull && player.money > bag.price * BAG_MONEY_MARGIN ? { type: 'bag' } : null;
}

// カプセル屋：「進む」カプセルが少なければそれを、足りていればほかの種類を、高いほうから選ぶ
function chooseCapsule({ options, player, skill, monthsLeft, rand }) {
  if (!options.store || monthsLeft <= CAPSULE_MONTHS_LEFT || player.items.length >= CAPSULE_COUNT_LIMIT) return null;
  if (rand() >= skill.item) return null;
  const isMoveItem = (id) => ITEMS[id].kind === 'move';
  const needsMoveItem = player.items.filter(isMoveItem).length < MOVE_ITEM_TARGET;
  const isWanted = ({ id }) => isMoveItem(id) === needsMoveItem;
  const [best] = options.store.list
    .filter(({ can, price }) => can && price <= player.money * CAPSULE_BUDGET)
    .sort((a, b) => Number(isWanted(b)) - Number(isWanted(a)) || b.price - a.price);
  return best ? { type: 'capsule', id: best.id } : null;
}

export function chooseShopping(view) {
  return chooseShop(view) || chooseBag(view) || chooseCapsule(view) || { type: 'leave' };
}
