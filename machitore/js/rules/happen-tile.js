// ハプニングのマス：でたらめに選んだ出来事が1つ起きる。季節や、店を持っているかで候補が変わる
import { distancesFrom } from './board.js';
import { roundToTen } from './context.js';
import { pickOne } from './random.js';

// もらえる・落とすお金（万円）。年ごとに GROWTH_PER_YEAR の割合でふえる
const GROWTH_PER_YEAR = 0.5;
const FOUND_MONEY = 250;
const FESTIVAL_PRIZE = 300;
const PARTY_MONEY = 150;
// 落とすお金：持ち金に対する割合と、必ず足す額、上限
const LOST = { rate: 0.1, base: 60, limit: 400 };
// テレビに出た店がもらうお金：1年のもうけに対する割合と、下限
const TV = { rate: 0.6, lowest: 50 };

export function createHappenTile(context) {
  const { state, board, emit, yearsPassed, changeMoney } = context;

  const grown = (amount) => amount * (1 + GROWTH_PER_YEAR * yearsPassed());

  // いま起こりうる出来事の id。同じものが並ぶ数だけ、選ばれやすい
  function candidates(playerIndex) {
    const { month } = state;
    const ids = ['wind', 'find', 'gift', 'sale', 'lost', 'fog', 'balloon'];
    if (state.players.length > 1) ids.push('party');
    if (context.shops.shopsOf(playerIndex).length) ids.push('tv', 'tv');
    if (month === 12 || month <= 2) ids.push('snow', 'snow');
    if (month === 7 || month === 8) ids.push('beach', 'beach');
    return ids;
  }

  // 気球で、少し離れた目的地以外のまちへ運ばれる
  function flyByBalloon(playerIndex) {
    const distance = distancesFrom(board, state.players[playerIndex].at);
    const nearby = board.townIds
      .map((town) => board.towns[town].node)
      .filter((node) => distance[node] >= 3 && distance[node] <= 10 && node !== state.goal);
    const node = pickOne(state, nearby.length ? nearby : [board.towns[board.townIds[0]].node]);
    emit('happen', { p: playerIndex, id: 'balloon', to: node });
    context.movement.fly(playerIndex, node, 'balloon');
  }

  // お金を落とす。近くのマスにちらばり、だれでも拾える
  function loseMoney(playerIndex) {
    const { money, at } = state.players[playerIndex];
    const amount = roundToTen(Math.min(Math.max(0, money) * LOST.rate + LOST.base, grown(LOST.limit)));
    const distance = distancesFrom(board, at);
    const spots = context.drops.scatter(
      3,
      (count) => Math.max(10, roundToTen(amount / count)),
      (node) => distance[node] > 0 && distance[node] <= 5,
    );
    emit('happen', { p: playerIndex, id: 'lost', spots });
    changeMoney(playerIndex, -amount, 'lost');
  }

  function appearOnTelevision(playerIndex) {
    const shop = pickOne(state, context.shops.shopsOf(playerIndex));
    emit('happen', { p: playerIndex, id: 'tv', shop });
    changeMoney(playerIndex, Math.max(TV.lowest, roundToTen(context.shops.income(shop) * TV.rate)), 'happen');
  }

  // 知らせたあとに、お金や効果を渡すだけの出来事
  function applySimple(playerIndex, id) {
    const effects = state.players[playerIndex].fx;
    emit('happen', { p: playerIndex, id });
    switch (id) {
      case 'wind':
        effects.dice = (effects.dice || 0) + 1;
        break;
      case 'find':
        changeMoney(playerIndex, roundToTen(grown(FOUND_MONEY)), 'happen');
        break;
      case 'snow':
      case 'beach':
        changeMoney(playerIndex, roundToTen(grown(FESTIVAL_PRIZE)), 'happen');
        break;
      case 'gift':
        context.capsules.draw(playerIndex, 'happen');
        break;
      case 'sale':
        effects.sale = 1;
        break;
      case 'fog':
        effects.slow = 1;
        break;
      case 'party':
        for (const { i } of state.players) changeMoney(i, roundToTen(grown(PARTY_MONEY)), 'happen');
        break;
    }
  }

  // 出来事を1つ起こす。別のまちへ運ばれたら true（呼んだ側が、着いたまちで止まる処理をする）
  function trigger(playerIndex) {
    const id = pickOne(state, candidates(playerIndex));
    if (id === 'balloon') {
      flyByBalloon(playerIndex);
      return true;
    }
    if (id === 'lost') loseMoney(playerIndex);
    else if (id === 'tv') appearOnTelevision(playerIndex);
    else applySimple(playerIndex, id);
    return false;
  }

  return { trigger };
}
