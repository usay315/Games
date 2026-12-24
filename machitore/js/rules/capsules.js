// カプセル（使うと効果がある持ち物）を渡す処理と、カプセル屋
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { ITEMS } from './items.js';
import { pickOne, pickWeighted } from './random.js';

const STORE = CONFIG.store;
// 最下位のプレイヤーに良いカプセルを出やすくする強さ
const CATCH_UP = CONFIG.catchup.capsule * 4;
// カプセル屋の棚に並べる「進む」カプセルを、安いものと高いものに分ける値段
const CHEAP_MOVE_PRICE = 220;
// 売り値を計算するときの、元の値段の下限。値段が 0 のカプセル（おとしだまなど）も売れるようにする
const LOWEST_SELL_BASE = 100;

// 持ちすぎたときに手放すカプセル。いちばん出やすいものの、items の中の番号を返す
export function mostCommonIndex(items) {
  let found = 0;
  items.forEach((id, index) => {
    if (ITEMS[id].weight > ITEMS[items[found]].weight) found = index;
  });
  return found;
}

export function createCapsules(context) {
  const { state, board, emit, isCoop, yearsPassed, isFeatureOpen } = context;
  let isAutoDiscard = false;

  // ふしぎな石は1人1つまで。カプセル屋の棚（playerIndex がない）には並べない
  function canDrawRock(playerIndex) {
    if (state.opts.party === false || !isFeatureOpen('rock') || playerIndex == null) return false;
    return !state.players[playerIndex].items.includes('rock');
  }

  function canAppear(id, playerIndex) {
    const { hide, kind, need, target } = ITEMS[id];
    if (hide) return false;
    if (id === 'rock' && !canDrawRock(playerIndex)) return false;
    if (kind === 'trick' && !state.opts.tricks) return false;
    if (need === 'pest' && state.opts.pest === 'off') return false;
    if (need === 'weather' && !isFeatureOpen('weather')) return false;
    // 1人のときは、ほかのプレイヤーに使うものを出さない
    if (state.players.length < 2 && (target || id === 'cake')) return false;
    return !(isCoop && id === 'bye');
  }

  // この対戦で出るカプセルの id
  const availableItems = (playerIndex) => Object.keys(ITEMS).filter((id) => canAppear(id, playerIndex));

  // 無作為に選んだカプセルを渡し、その id を返す。最下位のプレイヤーには、良いものが出やすい
  function draw(playerIndex, why) {
    const isLast = context.standings.isLast(playerIndex);
    const weightOf = (id) => ITEMS[id].weight * (isLast ? 1 + ITEMS[id].good * CATCH_UP : 1);
    return give(playerIndex, pickWeighted(state, availableItems(playerIndex), weightOf), why, isLast);
  }

  // 決まったカプセルを渡す。
  // 持ちすぎたときは、自分の手番なら捨てるものを選ばせる（turn.js）。ほかの手番や月のはじめには選べないので、自動で手放す
  function give(playerIndex, id, why, isLucky = false) {
    const { items } = state.players[playerIndex];
    items.push(id);
    emit('capsule', { p: playerIndex, item: id, why, lucky: isLucky });
    const isFull = items.length > context.party.bagOf(playerIndex);
    if (isFull && (playerIndex !== state.turn || isAutoDiscard)) {
      const [discarded] = items.splice(mostCommonIndex(items), 1);
      emit('discard', { p: playerIndex, item: discarded, auto: true });
    }
    return id;
  }

  // run の間に渡したカプセルは、手番のプレイヤーでも、持ちすぎたら自動で手放す。月のはじめと決算で使う
  function withAutoDiscard(run) {
    isAutoDiscard = true;
    run();
    isAutoDiscard = false;
  }

  // ---------- カプセル屋 ----------
  // 初めて遊ぶ対戦の1年目は、CONFIG.store.from の月になるまで開かない
  function isStoreOpen() {
    if (!isFeatureOpen('store')) return false;
    const { feat } = state.opts;
    if (feat === 'all' || Number(feat) > 0 || state.year > 1) return true;
    return state.month >= STORE.from || state.month <= 3;
  }

  const priceOf = (id) => roundToTen(ITEMS[id].price * (1 + STORE.perYear * yearsPassed()));
  const sellPriceOf = (id) => roundToTen(Math.max(LOWEST_SELL_BASE, priceOf(id)) * STORE.sell);

  // まちのカプセル屋に並べるカプセルを、種類が偏らないように選ぶ。店がないまちなら null
  function stockAt(node) {
    if (!board.stores.has(node) || !isStoreOpen()) return null;
    const sellable = availableItems().filter((id) => ITEMS[id].price > 0);
    const stock = [];
    const addOne = (matches) => {
      const candidates = sellable.filter((id) => matches(ITEMS[id]) && !stock.includes(id));
      if (candidates.length) stock.push(pickOne(state, candidates));
    };
    addOne((item) => item.kind === 'move' && item.price <= CHEAP_MOVE_PRICE);
    addOne((item) => item.kind === 'move' && item.price > CHEAP_MOVE_PRICE);
    addOne((item) => item.kind === 'money');
    addOne((item) => item.kind !== 'move');
    return stock;
  }

  return { draw, give, withAutoDiscard, isStoreOpen, priceOf, sellPriceOf, stockAt };
}
