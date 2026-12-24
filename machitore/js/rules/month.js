// 月の終わりと、次の月のはじめ：しゅうかく、応援、その月の出来事。3月の終わりには決算をする
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';

const LAST_MONTH_OF_YEAR = 3;

export function createMonth(context) {
  const { state, board, emit, amountForYear, changeMoney } = context;

  // 旬の月をむかえた店から、もうけの一部をその場で受けとる
  function harvest() {
    const rows = state.players.map((player) => ({ p: player.i, total: 0, shops: [] }));
    const newsRate = state.news?.id === 'bumper' ? 2 : 1;
    state.shops.forEach(({ o: owner }, shopIndex) => {
      const { season } = board.shops[shopIndex];
      if (owner < 0 || !season?.includes(state.month)) return;
      // 旬の月が多い店ほど、1か月分は少なくなる
      const amount = (context.shops.income(shopIndex) * CONFIG.shop.harvest * newsRate) / season.length;
      rows[owner].total += Math.max(10, roundToTen(amount));
      rows[owner].shops.push(shopIndex);
    });
    const paidRows = rows.filter((row) => row.total);
    if (!paidRows.length) return;
    emit('harvest', { month: state.month, rows: paidRows });
    for (const row of paidRows) changeMoney(row.p, row.total, 'harvest');
  }

  // 応援：決まった月に、下の順位のプレイヤーほど多くお金を渡す。1位にはない。最下位にはカプセルも渡す
  function cheer() {
    if (state.players.length < 2 || !state.opts.cheer || !CONFIG.cheer.months.includes(state.month)) return;
    const ranking = context.standings.ranking();
    const lastRank = ranking.length - 1;
    const rows = ranking
      .map((row, rank) => ({ p: row.p, d: roundToTen((amountForYear(CONFIG.cheer) * rank) / lastRank) }))
      .filter((row) => row.d);
    const lastPlayer = ranking[lastRank].p;
    emit('cheer', { rows, last: lastPlayer });
    for (const row of rows) changeMoney(row.p, row.d, 'cheer');
    if (state.players[lastPlayer].items.length < context.party.bagOf(lastPlayer)) {
      context.capsules.draw(lastPlayer, 'cheer');
    }
    context.party.startNori();
  }

  // 全員の手番が済んだあとの処理。対戦が終わるか、クイズ大会が始まると、phase が over か cup になる
  function end() {
    state.round++;
    if (state.opts.riddle) state.hints++;
    const isYearEnd = state.month === LAST_MONTH_OF_YEAR;
    state.month = (state.month % 12) + 1;
    if (isYearEnd) context.settlement.settle();
    if (state.phase === 'over') return;
    emit('month', { month: state.month, year: state.year, hints: state.hints, known: context.goal.isKnown() });
    context.capsules.withAutoDiscard(() => {
      harvest();
      cheer();
      context.happenings.startMonth();
    });
    context.party.openCup();
  }

  return { end };
}
