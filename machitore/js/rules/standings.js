// 総資産と順位、地方ごとの店の持ち主、協力する遊びの目標
import { CONFIG, valueForYears } from '../config.js';
import { ITEMS } from './items.js';
import { NONE } from './state.js';

export function createStandings(context) {
  const { state, board, isCoop } = context;

  // 総資産：持ち金、ちょきんばこ、植えたまほうのたね、店にかけた金額の合計
  function worth(playerIndex) {
    const { shopsOf, investedIn } = context.shops;
    const player = state.players[playerIndex];
    const seedValue = player.fx.seed ? ITEMS.seed.price : 0;
    const shopValue = shopsOf(playerIndex).reduce((sum, shopIndex) => sum + investedIn(shopIndex), 0);
    return player.money + player.bank + seedValue + shopValue;
  }

  // 総資産の多い順。同じなら持ち金の多い順
  function ranking() {
    return state.players
      .map(({ i, money }) => ({ p: i, worth: worth(i), money, shops: context.shops.shopsOf(i).length }))
      .sort((a, b) => b.worth - a.worth || b.money - a.money);
  }

  // 順位。1位なら 0
  const rankOf = (playerIndex) => ranking().findIndex((row) => row.p === playerIndex);
  // 最下位か。1人で遊んでいるときは false
  const isLast = (playerIndex) => state.players.length > 1 && rankOf(playerIndex) === state.players.length - 1;

  // 地方（世界では州）ごとの、店をいちばん多く持つプレイヤーと店の数。店の数が同じなら、値段の合計が大きいほう
  function leaders() {
    const totals = {}; // 地方 → 持ち主 → 店の数と値段の合計
    state.shops.forEach(({ o: owner }, shopIndex) => {
      if (owner < 0) return;
      const { town, price } = board.shops[shopIndex];
      const { region } = board.towns[town];
      totals[region] ??= {};
      totals[region][owner] ??= { count: 0, price: 0 };
      totals[region][owner].count++;
      totals[region][owner].price += price;
    });
    return Object.fromEntries(
      Object.entries(totals).map(([region, owners]) => {
        const rows = Object.entries(owners).sort((a, b) => b[1].count - a[1].count || b[1].price - a[1].price);
        const [owner, { count }] = rows[0];
        return [region, { p: Number(owner), n: count }];
      }),
    );
  }

  // 県・国の中で、店の値段の合計がいちばん大きいプレイヤー。だれも店を持っていなければ NONE
  function areaOwner(area) {
    const totals = {}; // 持ち主 → 値段の合計
    board.shops.forEach(({ town, price }, shopIndex) => {
      const owner = context.shops.ownerOf(shopIndex);
      if (owner >= 0 && board.towns[town].area === area) totals[owner] = (totals[owner] || 0) + price;
    });
    const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    return rows.length ? Number(rows[0][0]) : NONE;
  }

  // 協力する遊びの目標と、全員の総資産の合計。競争のときは null。
  // 目標は、1人あたりの金額 × 難しさ × 人数を、100万円の単位に丸めたもの
  function team() {
    if (!isCoop) return null;
    const { base, level } = CONFIG.coop;
    const rawTarget = valueForYears(base, state.opts.years) * level[state.opts.coop] * state.players.length;
    const target = Math.round(rawTarget / 100) * 100;
    const sum = state.players.reduce((total, player) => total + worth(player.i), 0);
    return { target, sum, ok: sum >= target };
  }

  return { worth, ranking, rankOf, isLast, leaders, areaOwner, team };
}
