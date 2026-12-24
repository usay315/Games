// 月のはじめに起きる出来事。順番は startMonth にまとめる。
// 種類ごとの店のもうけ、新しい線路、おみくじ、まほうのたねはこのファイルで、
// ニュース（news.js）、にじいろ列車（rainbow.js）、天気（weather.js）は別のファイルで計算する
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { openPlannedLine } from './planned-lines.js';
import { nextRandom, pickOne } from './random.js';
import { countDown } from './state.js';

const CATEGORY_DAY = CONFIG.shopEvent;
// おみくじの名前と、1年目の金額（万円）。良い順
export const FORTUNES = [
  ['大吉', 600],
  ['中吉', 400],
  ['小吉', 260],
  ['すえ吉', 140],
];
// おみくじの金額の、年ごとの増え方（1年目の金額に対する割合）
const FORTUNE_GROWTH = 0.6;
// おみくじの番号を決める乱数の倍率。小さいほど良いくじが出やすい。
// 1位の値から始めて、順位が下がるほど小さくする。最下位では LAST_PLACE_LUCK だけ小さい
const TOP_PLACE_LUCK = 1.15;
const LAST_PLACE_LUCK = 0.5;
const ALONE_LUCK = 0.9; // 1人で遊ぶとき
// まほうのたねが咲いたときのお金（万円）
const BLOOM = { base: 900, perYear: 500 };
const LINE_MONTH = 10;
const FORTUNE_MONTH = 1;
// 全員のさいころが1個増える月（夏休み）。画面では月の絵で知らせる
const SUMMER_MONTH = 7;

export function createHappenings(context) {
  const { state, board, emit, roundedForYear, changeMoney, isFeatureOpen } = context;

  // ある種類の店（畑、海の店など）を持つ全員に、もうけの一部を配る
  function payCategoryDay() {
    const categories = CATEGORY_DAY.months[state.month];
    // 1年目の5月はニュースが初めて出る月なので、重ねない
    const isFirstNewsMonth = state.month === 5 && state.year === 1 && isFeatureOpen('news');
    if (!categories || !isFeatureOpen('cat') || isFirstNewsMonth) return;
    const isOwned = (category) =>
      state.shops.some((shop, shopIndex) => shop.o >= 0 && board.shops[shopIndex].cat === category);
    const ownedCategories = categories.filter(isOwned);
    if (!ownedCategories.length) return;
    const category = pickOne(state, ownedCategories);
    const rows = [];
    for (const { i } of state.players) {
      const shops = context.shops.shopsOf(i).filter((shopIndex) => board.shops[shopIndex].cat === category);
      if (!shops.length) continue;
      const income = shops.reduce((sum, shopIndex) => sum + context.shops.income(shopIndex), 0);
      const lowest = roundedForYear(CATEGORY_DAY.min, CATEGORY_DAY.min);
      rows.push({ p: i, shops, d: Math.max(lowest, roundToTen(income * CATEGORY_DAY.rate)) });
    }
    emit('catday', { cat: category, month: state.month, rows });
    for (const row of rows) changeMoney(row.p, row.d, 'catday');
  }

  // 年に1本、新しい線路が開通する
  function openLine() {
    if (state.month !== LINE_MONTH || !isFeatureOpen('line') || state.lines >= board.plans.length) return;
    const lineIndex = state.lines;
    const edge = openPlannedLine(board, lineIndex);
    state.lines++;
    if (!edge) return;
    emit('line', { k: lineIndex, a: board.nodes[edge.a].town, b: board.nodes[edge.b].town, kind: edge.type });
  }

  // おみくじ。下の順位のプレイヤーほど、良いくじが出やすい
  function drawFortunes() {
    if (state.month !== FORTUNE_MONTH) return;
    const lastRank = state.players.length - 1;
    const rows = state.players.map(({ i }) => {
      const luck =
        lastRank > 0 ? TOP_PLACE_LUCK - (context.standings.rankOf(i) / lastRank) * LAST_PLACE_LUCK : ALONE_LUCK;
      const fortune = Math.min(FORTUNES.length - 1, Math.floor(nextRandom(state) * FORTUNES.length * luck));
      const amount = FORTUNES[fortune][1];
      return { p: i, k: fortune, d: roundedForYear(amount, amount * FORTUNE_GROWTH) };
    });
    emit('omikuji', { rows });
    for (const row of rows) {
      changeMoney(row.p, row.d, 'omikuji');
      if (row.k === 0) context.capsules.draw(row.p, 'omikuji');
    }
  }

  // まほうのたねが咲くまでの月を減らし、咲いたらお金を渡す
  function growSeeds() {
    for (const player of state.players) {
      if (!countDown(player.fx, 'seed')) continue;
      emit('bloom', { p: player.i });
      changeMoney(player.i, roundedForYear(BLOOM.base, BLOOM.perYear), 'seed');
    }
  }

  function startSummer() {
    if (state.month !== SUMMER_MONTH) return;
    for (const { fx: effects } of state.players) effects.dice = (effects.dice || 0) + 1;
  }

  // 月のはじめの出来事を、決まった順に起こす。順番を変えると、乱数の使われ方が変わる
  function startMonth() {
    for (const shop of state.shops) countDown(shop, 'z');
    growSeeds();
    context.weather.strike();
    context.news.announce();
    context.rainbow.startMonth();
    payCategoryDay();
    context.weather.announce();
    openLine();
    drawFortunes();
    startSummer();
    context.news.dropStarsAgain();
  }

  return { startMonth };
}
