// 練習。九州だけの小さな地図で、さいころ、行き先、店、カプセル、目的地を1つずつ覚える。
// ルールは対戦と同じで、次にすることを画面に出すだけ。途中の保存はしない
import { CONFIG } from '../config.js';

export const LESSON = {
  map: 'japan',
  opts: {
    regions: ['kyushu'],
    years: 1,
    seed: 7,
    pest: 'off',
    tricks: false,
    cheer: false,
    feat: -2, // 1年目に出る2種類（CONFIG.newByYear）も出さない
    party: false,
    far: 'normal',
    players: [
      { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
      { char: 'gaku', name: 'ガク', human: false, level: 'easy' },
    ],
  },
};
// 目的地に着かなくても、この月数で練習を終える
export const LESSON_MONTHS = 6;

// 助言を出す部品。months は助言を出す月数で、練習をせずに始めた人には最初の数か月だけ出す
export function createCoach(game, { months = Infinity } = {}) {
  const { state } = game;
  const shown = new Set();
  let ending = null;

  // 同じ助言は1回だけ返す。2回目からは null
  function once(key, text) {
    if (shown.has(key)) return null;
    shown.add(key);
    return text;
  }

  // 目的地まで6マス以内のときの助言
  function nearTip(distance) {
    let roll = `${distance} いじょうの 目が 出たら`;
    if (distance <= 1) roll = 'どの 目が 出ても';
    if (distance === 6) roll = '6の 目が 出たら';
    return once('near', `あと <b>${distance}マス</b>！ ${roll} {着|つ}くよ`);
  }

  function rollTip() {
    const player = state.players[state.turn];
    const distance = game.distance(state.goal, player.at);
    const hasDiceItem = player.items.some((item) => /^dice/.test(item));
    return (
      once('roll', '下の <b>さいころ</b>を おして みよう。出た 数だけ すすめるよ') ||
      (hasDiceItem && once('bag', '<b>🎒カプセル</b>を おすと、さいころを ふやせるよ。つかって みよう')) ||
      once('goal', `上の 赤い ところが <b>もくてきち</b>。あと <b>${distance}マス</b>だね。一番のりを めざそう`) ||
      (distance <= 6 ? nearTip(distance) : null)
    );
  }

  function moveTip() {
    if (game.options().to.has(state.goal)) {
      return once('win', '🚩 もくてきちに {着|つ}ける！ <b>🚩の まち</b>を えらぼう');
    }
    return (
      once('move', '光って いる マスが、行ける ところ。1つ タップして「<b>行く</b>」を おそう') ||
      (shown.has('shop')
        ? null
        : once('stop', 'まちには、とちゅうでも おりられるよ。<b>🏪の まち</b>を えらんで みよう'))
    );
  }

  function shopTip() {
    return (
      once('shop', 'まちに {着|つ}いた！ お店を <b>買う</b>と、3月の {終|お}わりに もうけが 入るよ') ||
      once('grow', `同じ まちの お店を ぜんぶ 買うと、もうけが ${CONFIG.shop.fullTown}{倍|ばい}に なるよ`)
    );
  }

  const quizTip = () => once('quiz', 'せいかいすると お金が もらえる。まちがえても だいじょうぶ！');

  const TIPS = { roll: rollTip, move: moveTip, shop: shopTip, quiz: quizTip };

  return {
    // この場面で出す助言。なければ null
    tip(phase) {
      if (state.round >= months) return null;
      return TIPS[phase]?.() ?? null;
    },
    // これまでの出来事から、練習が終わったかを調べる。'goal' は目的地に着いた、'time' は月数が過ぎた、null はまだ途中
    watch(events) {
      const hasArrived = events.some((event) => event.type === 'arrive' && state.players[event.p].human);
      if (hasArrived) ending = 'goal';
      else if (state.round >= LESSON_MONTHS && state.phase === 'roll') ending ||= 'time';
      return ending;
    },
  };
}
