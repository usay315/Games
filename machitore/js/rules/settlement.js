// 決算：3月の終わりに、店のもうけ、地方のリーダー賞、借金の利子などを精算する。最後の年なら対戦を終える
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { NONE } from './state.js';

// ちょきんばこのお金が、決算で戻るときの倍率
const SAVINGS_RATE = 1.2;
// 地方のリーダー賞の計算に使う、まち1つあたりの重み
const LEADER_TOWN_WEIGHT = 0.12;

export function createSettlement(context) {
  const { state, board, emit, yearsPassed, changeMoney } = context;

  // 地方の広さ（まちの数）で決まるリーダー賞。まちがない地方は数えない
  function leaderPrize(regions) {
    const { perTown, perYear } = CONFIG.leader;
    const townCount = (region) => board.townIds.filter((town) => board.towns[town].region === region).length;
    const weight = regions.reduce((sum, region) => sum + townCount(region) * LEADER_TOWN_WEIGHT, 0);
    return roundToTen(weight * (perTown + perYear * yearsPassed()));
  }

  // 1人分の決算
  function settlementRow(player, leaders) {
    const { shopsOf, income } = context.shops;
    const shops = shopsOf(player.i);
    const totalIncome = shops.reduce((sum, shopIndex) => sum + income(shopIndex), 0);
    const [bestShop = NONE] = shops.sort((a, b) => income(b) - income(a));
    const ledRegions = Object.keys(leaders).filter((region) => leaders[region].p === player.i);
    return {
      p: player.i,
      income: totalIncome,
      best: bestShop,
      lead: ledRegions,
      leadMoney: leaderPrize(ledRegions),
      debt: player.money < 0 ? Math.round(player.money * CONFIG.debtRate) : 0,
    };
  }

  // ちょきんばこのお金を、増やして戻す。増えた分を、画面で見せる行 rows に足す
  function returnSavings(rows) {
    for (const player of state.players) {
      if (!player.bank) continue;
      const amount = Math.round(player.bank * SAVINGS_RATE);
      rows[player.i].bank = amount - player.bank;
      player.bank = 0;
      changeMoney(player.i, amount, 'bank');
    }
  }

  function announceRanking(isLastYear) {
    const { ranking, team } = context.standings;
    emit('rank', {
      year: state.year,
      ranking: ranking(),
      history: state.players.map((player) => [...player.history]),
      last: isLastYear,
      team: team(),
    });
    if (!isLastYear) return;
    state.phase = 'over';
    state.over = { ranking: ranking(), team: team() };
    emit('over', state.over);
  }

  function settle() {
    const leaders = context.standings.leaders();
    const rows = state.players.map((player) => settlementRow(player, leaders));
    emit('settle', { year: state.year, rows });
    returnSavings(rows);
    for (const row of rows) {
      changeMoney(row.p, row.income, 'income');
      changeMoney(row.p, row.leadMoney, 'leader');
      changeMoney(row.p, row.debt, 'debt');
    }
    context.capsules.withAutoDiscard(context.friends.giveGifts);
    for (const player of state.players) player.history.push(context.standings.worth(player.i));
    const isLastYear = state.year >= state.opts.years;
    announceRanking(isLastYear);
    if (isLastYear) return;
    state.year++;
    state.news = null;
  }

  return { settle };
}
