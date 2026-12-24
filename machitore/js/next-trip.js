// 終わった対戦をもとに、次の対戦の設定を作る
import { CONFIG } from './config.js';
import { myTowns } from './save/my-towns.js';

const MAX_CARRIED_ITEMS = 4;

// 同じプレイヤーと同じ決まりで、もう一度遊ぶ
export const sameTripOptions = ({ state }) => ({
  ...state.opts,
  regions: state.regions,
  custom: state.custom,
  players: state.players.map(({ char, name, human, level, quizLv, weak, skin, plus }) => ({
    char,
    name,
    human,
    level,
    quizLv,
    weak,
    skin,
    plus,
  })),
});

// 日本の続きで世界へ行く。総資産の一部とカプセルを持っていく
export function worldTripOptions(game) {
  const { players } = game.state;
  const { rate, max } = CONFIG.carry;
  const carriedMoney = (player) => {
    const roundedToTen = Math.round((game.worth(player.i) * rate) / 10) * 10;
    return Math.min(max, Math.max(0, roundedToTen));
  };
  return {
    ...sameTripOptions(game),
    regions: null,
    custom: myTowns().filter((town) => town.map === 'world'),
    leg: { map: 'japan', worth: players.map((player) => game.worth(player.i)) },
    carry: players.map((player) => ({
      money: carriedMoney(player),
      items: player.items.slice(0, MAX_CARRIED_ITEMS),
    })),
  };
}
