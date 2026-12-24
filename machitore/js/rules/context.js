// ルールの部品（店、目的地、カラッポンなど）が共有するもの。
//
// createGame が context を1つ作り、各部品の createXxx(context) に渡す。部品ができるたびに context.shops のように足していく。
// 部品は互いに呼びあう（目的地に着くとカラッポンが動き、カラッポンは総資産の順位を見る、など）。
// そのため、ほかの部品は createXxx の最初に取り出さず（まだ作られていないことがある）、使うときに
// context.shops.income(…) と書く。
// createContext が作る項目（state、emit、changeMoney など）は、最初に取り出してよい
import { CONFIG } from '../config.js';

// 10万円の単位に丸める。お金の値の単位は万円
export const roundToTen = (value) => Math.round(value / 10) * 10;

/**
 * createContext が作る項目。このあと createGame が、部品を1つずつ足す。
 *
 * @typedef {object} RulesContext
 * @property {import('./state.js').GameState} state
 * @property {object} board board.js の buildBoard の結果
 * @property {object} mapData 地図のデータ（data/japan.js など。形は data/SCHEMA.md）
 * @property {(type: string, detail?: object) => void} emit 出来事を画面に知らせる。種類と項目は events.js
 * @property {boolean} isCoop みんなで協力する遊びか
 * @property {() => number} yearsPassed 1年目なら 0
 * @property {(config: { base: number, perYear: number }) => number} amountForYear 年ごとに増える金額。丸めない
 * @property {(base: number, perYear: number) => number} roundedForYear 年ごとに増える金額を、10万円の単位に丸める
 * @property {(amount: number, rate: number) => number} raisedByYear 1年ごとに、1年目の額の rate の割合だけ増える金額。丸めない
 * @property {(playerIndex: number, amount: number, why: string, extra?: object) => void} changeMoney
 * @property {(feature: string) => boolean} isFeatureOpen
 */

/** @returns {RulesContext} */
export function createContext({ state, board, mapData, emit }) {
  const yearsPassed = () => state.year - 1;

  // 持ち金を amount だけ増やす（負なら減らす）。why は理由で、画面の文と音が変わる
  function changeMoney(playerIndex, amount, why, extra = {}) {
    const change = Math.round(amount);
    if (!change) return;
    const player = state.players[playerIndex];
    player.money += change;
    emit('money', { p: playerIndex, d: change, why, left: player.money, ...extra });
  }

  // 遊びの種類が、もう出てくるか。覚えることが一度に増えないように、CONFIG.features の順に年ごとに出す。
  // opts.feat は、これまでの対戦で出したことがある数で、その分は1年目から出る
  function isFeatureOpen(feature) {
    if (state.opts.feat === 'all') return true;
    const { features, newByYear } = CONFIG;
    const newCount = newByYear[Math.min(state.year, newByYear.length) - 1];
    return features.indexOf(feature) < Number(state.opts.feat) + newCount;
  }

  return {
    state,
    board,
    mapData,
    emit,
    isCoop: state.opts.coop > 0,
    yearsPassed,
    amountForYear: (config) => config.base + config.perYear * yearsPassed(),
    roundedForYear: (base, perYear) => roundToTen(base + perYear * yearsPassed()),
    raisedByYear: (amount, rate) => amount * (1 + rate * yearsPassed()),
    changeMoney,
    isFeatureOpen,
  };
}
