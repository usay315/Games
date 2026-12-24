// まちに止まったときの出来事：お祭り、三大めぐり、博覧会、ご当地の出来事
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { nextRandom } from './random.js';

const { local: LOCAL, news: NEWS, trio: TRIO } = CONFIG;
// お祭りの月に止まったときのお金（万円）
const FESTIVAL = { base: 300, perYear: 150 };
// 三大めぐりのまち1つごとの賞金の、年ごとの増え方（万円）
const TRIO_STAMP_PER_YEAR = 80;

export function createTownEvents(context) {
  const { state, board, mapData, emit, amountForYear, roundedForYear, changeMoney } = context;

  function festival(playerIndex, town) {
    if (town.fest?.m !== state.month) return;
    emit('fest', { p: playerIndex, town: town.id });
    changeMoney(playerIndex, roundToTen(amountForYear(FESTIVAL)), 'fest');
  }

  // 三大めぐり：1つ目と2つ目は少し、3つそろうとたくさんもらえる。
  // 一部の地方だけの盤などで、3つのまちがそろっていないものは数えない
  function visitTrio(playerIndex, townId) {
    const player = state.players[playerIndex];
    for (const trio of mapData.trios || []) {
      if (!trio.towns.includes(townId) || !trio.towns.every((id) => board.towns[id])) continue;
      const count = trio.towns.filter((id) => player.visited[id]).length;
      const isComplete = count === 3;
      emit('trio', { p: playerIndex, id: trio.id, n: count, town: townId });
      const prize = isComplete
        ? roundedForYear(TRIO.all, TRIO.perYear)
        : roundedForYear(TRIO.stamp, TRIO_STAMP_PER_YEAR);
      changeMoney(playerIndex, prize, 'trio');
      if (isComplete) player.n.trio++;
    }
  }

  // 年のニュースの博覧会：会場のまちに初めて止まると、お金とカプセルがもらえる
  function visitExpo(playerIndex, townId) {
    const { news } = state;
    if (news?.id !== 'expo' || news.town !== townId || news.got.includes(playerIndex)) return;
    news.got.push(playerIndex);
    emit('expo', { p: playerIndex, town: townId });
    changeMoney(playerIndex, roundedForYear(NEWS.expo, NEWS.expoYear), 'expo');
    context.capsules.draw(playerIndex, 'expo');
  }

  function applyLocalEffect(playerIndex, effect, isInSeason) {
    const { capsules } = context;
    const effects = state.players[playerIndex].fx;
    const money = roundedForYear(LOCAL.money, LOCAL.perYear);
    if (effect === 'money') {
      changeMoney(playerIndex, money * (isInSeason ? LOCAL.season : 1), 'local');
      return;
    }
    if (isInSeason) changeMoney(playerIndex, money, 'local');
    if (effect === 'capsule') capsules.draw(playerIndex, 'local');
    else if (effect === 'dice') effects.dice = (effects.dice || 0) + 1;
    else if (effect === 'sale') effects.sale = 1;
    else if (effect === 'guard') {
      // カラッポンが出ない対戦では、おまもりの代わりにほかのカプセルを渡す
      const hasPest = state.opts.pest !== 'off' && state.players.length > 1;
      if (hasPest) capsules.give(playerIndex, 'charm', 'local');
      else capsules.draw(playerIndex, 'local');
    }
  }

  // ご当地の出来事：その県・国に、その年はじめて止まったときに、決まった割合で起きる。
  // まだ1つも起きていない年の後半（9月〜3月）は、必ず起きる
  function localEvent(playerIndex, townId) {
    const { area } = board.towns[townId];
    const player = state.players[playerIndex];
    const event = (mapData.events || []).find((entry) => entry.area === area);
    if (!event || player.local[area] === state.year) return;
    const hasSeenThisYear = Object.values(player.local).includes(state.year);
    const isLateInYear = state.month >= 9 || state.month <= 3;
    const isCertain = !hasSeenThisYear && isLateInYear;
    if (!isCertain && nextRandom(state) > LOCAL.chance) return;
    player.local[area] = state.year;
    player.n.local++;
    const isInSeason = !!event.m?.includes(state.month);
    emit('local', { p: playerIndex, area, town: townId, hot: isInSeason });
    applyLocalEffect(playerIndex, event.do, isInSeason);
  }

  // まちに止まったときに、順に調べる。town は board.towns の1つ
  function visit(playerIndex, town, isFirstVisit) {
    festival(playerIndex, town);
    if (isFirstVisit) visitTrio(playerIndex, town.id);
    visitExpo(playerIndex, town.id);
    localEvent(playerIndex, town.id);
  }

  return { visit };
}
