// CPU がカプセルを使うかどうか。さいころを振る前に、使いどきのカプセルを上から順に探し、最初に見つけたものを使う
import { CONFIG } from '../config.js';

// 目的地が分からないときに、計算に使う歩数
const UNKNOWN_GOAL_STEPS = 12;

/**
 * CpuView（cpu.js）に、カプセルの使いどきを決めるための項目を足したもの。
 *
 * @typedef {import('./cpu.js').CpuView & {
 *   goalSteps: number,
 *   others: object[],
 *   rival: number | undefined,
 *   nearest: object | null,
 *   nearestSteps: number,
 * }} ItemView
 * goalSteps は目的地までの歩数、rival は自分を除いて総資産がいちばん多いプレイヤーの番号、
 * nearest はほかのプレイヤーのうち目的地にいちばん近い人、nearestSteps はその歩数
 */

/** @returns {ItemView} */
function createItemView(view) {
  const { game, player, knowsGoal, goalDistance } = view;
  const others = game.state.players.filter((other) => other.i !== player.i);
  const nearest = others.length
    ? others.reduce((best, other) => (goalDistance?.[other.at] < goalDistance?.[best.at] ? other : best))
    : null;
  return {
    ...view,
    goalSteps: knowsGoal ? goalDistance[player.at] : UNKNOWN_GOAL_STEPS,
    others,
    rival: game.ranking().find((row) => row.p !== player.i)?.p,
    nearest,
    nearestSteps: nearest && goalDistance ? goalDistance[nearest.at] : Infinity,
  };
}

// 値段の高い店から育てる。安い店しかなければ、対戦の終わりが近づくまで待つ
function chooseShopToRenovate({ game, player, monthsLeft }) {
  const { state, board } = game;
  const [best] = game
    .shopsOf(player.i)
    .filter((shopIndex) => shopIndex !== board.dream && state.shops[shopIndex].l < CONFIG.shop.maxLevel)
    .sort((a, b) => board.shops[b].price - board.shops[a].price);
  return board.shops[best].price >= 800 || monthsLeft < 8 ? { shop: best } : null;
}

function chooseAirTown({ game, player, goalSteps, goalDistance }) {
  if (goalSteps <= 9) return null;
  const [best] = game.airTowns(player.i).sort((a, b) => goalDistance[a] - goalDistance[b]);
  return goalDistance[best] < goalSteps - 4 ? { node: best } : null;
}

// 電話で買う店：買うとまちのスターになる店を先に、次に1年のもうけが大きい店
function choosePhoneShop({ game, player, favorite }) {
  if (player.money <= 1000) return null;
  const { state, board } = game;
  const completesTown = (shopIndex) =>
    board.nodes[board.shops[shopIndex].node].shops.every(
      (other) => other === shopIndex || state.shops[other].o === player.i,
    );
  const score = (shopIndex) => {
    const { cat, income } = board.shops[shopIndex];
    return (completesTown(shopIndex) ? 1e6 : 0) + (cat === favorite ? 1.5 : 1) * income;
  };
  const [best] = game
    .phoneShops(player.i)
    .filter((shopIndex) => board.shops[shopIndex].price <= player.money * 0.6)
    .sort((a, b) => score(b) - score(a));
  return best == null ? null : { shop: best };
}

function chooseCopyTarget({ others }) {
  const [richest] = others.filter((other) => other.items.length).sort((a, b) => b.items.length - a.items.length);
  return richest ? { target: richest.i } : null;
}

// 総資産がいちばん多いプレイヤーか、目的地にいちばん近いプレイヤーを遅くする
function chooseSnailTarget({ nearest, rival, rand }) {
  if (!nearest || rand() >= 0.5) return null;
  return { target: rand() < 0.5 ? rival : nearest.i };
}

// 目的地の近くにいるプレイヤーを、遠くにいる自分のところへ呼ぶ
function chooseBellTarget({ player, goalSteps, nearest, nearestSteps }) {
  if (!nearest || nearest.at === player.at || goalSteps - nearestSteps <= 6) return null;
  return { target: nearest.i };
}

function chooseExchangeTarget({ others, player, rand }) {
  if (player.items.length >= 5 || rand() >= 0.4) return null;
  const target = others.find((other) => other.items.length);
  return target ? { target: target.i } : null;
}

const when = (isGoodTime) => (isGoodTime ? {} : null);
const always = () => ({});

// カプセルの使いどき。上にあるものほど先に調べる。
// 関数は、使うなら行動に足す項目（なければ空のオブジェクト）、使わないなら null を返す
const RULES = [
  // カラッポンがくっついているとき
  ['bye', ({ hasPest, rival }) => (hasPest ? { target: rival } : null)],
  ['snack', ({ hasPest, game }) => when(hasPest && game.state.pest.sleep < 1)],
  ['soap', ({ hasPest, game }) => when(hasPest && game.pestForm() !== 'chibi')],
  // 目的地にちょうど着ける
  ['pick', ({ goalSteps }) => (goalSteps >= 1 && goalSteps <= 6 ? { value: goalSteps } : null)],
  // お金が増える。早く使うほど得をする
  ['cash', always],
  ['cake', always],
  ['flag', ({ game, player }) => when(game.shopsOf(player.i).length > 2)],
  ['seed', ({ monthsLeft }) => when(monthsLeft > 7)],
  ['study', always],
  ['bank', ({ hasPest, player, monthsLeft }) => when((hasPest || player.money > 4000) && monthsLeft > 1)],
  ['cat', always],
  ['pass', always],
  ['build', chooseShopToRenovate],
  // 目的地に大きく近づく
  ['jump', ({ goalSteps }) => when(goalSteps > 9)],
  ['air', chooseAirTown],
  ['swap', ({ goalSteps, nearest, nearestSteps }) => (goalSteps - nearestSteps > 8 ? { target: nearest.i } : null)],
  ['again', ({ goalSteps }) => when(goalSteps > 4)],
  // さいころを増やす。遠いときほど、個数の多いものを使う
  ['dice5', ({ goalSteps }) => when(goalSteps >= 13)],
  ['dice4', ({ goalSteps }) => when(goalSteps >= 11)],
  ['dice3', ({ goalSteps }) => when(goalSteps >= 8)],
  ['tic3', ({ goalSteps }) => when(goalSteps >= 6)],
  ['tic2', ({ goalSteps }) => when(goalSteps >= 6)],
  ['tic1', ({ goalSteps }) => when(goalSteps >= 5)],
  ['lucky', ({ goalSteps }) => when(goalSteps >= 5)],
  ['dice2', ({ goalSteps }) => when(goalSteps >= 5)],
  // 急がないもの
  ['snail', chooseSnailTarget],
  ['sale', ({ player }) => when(player.money > 1500)],
  ['deal', ({ player }) => when(player.money > 1200)],
  ['phone', choosePhoneShop],
  ['mirror', chooseCopyTarget],
  ['bell', chooseBellTarget],
  ['goal', ({ goalSteps, nearestSteps }) => when(goalSteps > 14 && nearestSteps < 4)],
  ['home', ({ goalSteps, player, rand }) => when(goalSteps > 14 && player.money > 2000 && rand() < 0.4)],
  ['hunt', ({ goalSteps, player, rand }) => when(goalSteps > 12 && player.money > 1500 && rand() < 0.4)],
  ['heli', ({ goalSteps, rand }) => when(goalSteps > 16 && rand() < 0.3)],
  ['peek', chooseExchangeTarget],
];

// 使うカプセルがなければ null。強さで決まる割合で、使えても使わない
export function chooseItem(view) {
  const { options, skill, rand } = view;
  if (!options.items.length || rand() >= skill.item) return null;
  const itemView = createItemView(view);
  for (const [id, chooseDetail] of RULES) {
    if (!options.items.includes(id)) continue;
    const detail = chooseDetail(itemView);
    if (detail) return { type: 'item', id, ...detail };
  }
  return null;
}
