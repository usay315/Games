// 遊んでいる間の曲。カラッポンの大きさ、残りの月数、手番のプレイヤーがいる地方と季節で変わる
import { settings } from '../save/settings.js';
import { playBgm } from '../sound/sound.js';
import { seasonOf } from '../sound/tunes.js';

// 残りがこの月数になると、最後の追いこみの曲に変わる
export const LAST_SPURT_MONTHS = 6;

// 3月の決算まで、今月を入れて何か月あるか
export const monthsUntilSettle = (month) => ((3 - month + 12) % 12) + 1;

export function createPlayMusic(game) {
  const { state } = game;
  let region = null; // 曲に使っている地方。CPU の手番では変えない

  function chooseTune() {
    if (state.pest.on >= 0 && game.pestForm() === 'giga') return 'giga';
    const monthsLeft = (state.opts.years - state.year) * 12 + monthsUntilSettle(state.month);
    if (monthsLeft <= LAST_SPURT_MONTHS) return 'last';
    if (settings().tune !== 'area') return 'play';
    const player = state.players[state.turn];
    if (player.human || !region) region = game.regionOf(player.at);
    return `area:${region}:${seasonOf(state.month)}`;
  }

  return { play: () => playBgm(chooseTune()) };
}
