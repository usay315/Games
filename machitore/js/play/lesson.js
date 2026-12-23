// はじめてのれんしゅう：九州だけの小さなたびで、さいころ→行き先→お店→カプセル→もくてきちを 1つずつ。
// ルールはいつもと同じ。することを 1つずつ言うだけ（ずるはしない）。ほぞんはしない
export const LESSON = {
  map: 'japan',
  opts: {
    lesson: true,
    regions: ['kyushu'],
    years: 1,
    seed: 7,
    pest: 'off',
    tricks: false,
    cheer: false,
    feat: -2,
    party: false,
    far: 'normal',
    players: [
      { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
      { char: 'gaku', name: 'ガク', human: false, level: 'easy' },
    ],
  },
};
export const LESSON_MONTHS = 6; // 6か月たったら、着いていなくてもおしまい

export function createCoach(game, { months = Infinity } = {}) {
  // months：れんしゅうをしないではじめた人にも、さいしょの何か月かは同じひとことを出す
  const { state } = game;
  const seen = new Set();
  const once = (k, t) => (seen.has(k) ? null : (seen.add(k), t));
  let end = null;
  return {
    tip(phase) {
      if (state.round >= months) return null;
      const p = state.players[state.turn];
      const d = game.dist(state.goal, p.at);
      if (phase === 'roll') {
        return (
          once('roll', '下の <b>さいころ</b>を おして みよう。出た 数だけ すすめるよ') ||
          (p.items.some((i) => /^dice/.test(i)) &&
            once('bag', '<b>🎒カプセル</b>を おすと、さいころを ふやせるよ。つかって みよう')) ||
          once('goal', `上の 赤い ところが <b>もくてきち</b>。あと <b>${d}マス</b>だね。一番のりを めざそう`) ||
          (d <= 6 ? once('near', `あと <b>${d}マス</b>！ ${d}より 大きい 目が 出たら {着|つ}くよ`) : null)
        );
      }
      if (phase === 'move') {
        const { to } = game.options();
        return to.has(state.goal)
          ? once('win', '🚩 もくてきちに {着|つ}ける！ <b>🚩の まち</b>を えらぼう')
          : once('move', '光って いる マスが、行ける ところ。1つ タップして「<b>行く</b>」を おそう') ||
              (seen.has('shop')
                ? null
                : once('stop', 'まちには、とちゅうでも おりられるよ。<b>🏪の まち</b>を えらんで みよう'));
      }
      if (phase === 'shop') {
        return (
          once('shop', 'まちに {着|つ}いた！ お店を <b>買う</b>と、3月の {終|お}わりに もうけが 入るよ') ||
          once('grow', '同じ まちの お店を ぜんぶ 買うと、もうけが 2{倍|ばい}に なるよ')
        );
      }
      if (phase === 'quiz') return once('quiz', 'せいかいすると お金が もらえる。まちがえても だいじょうぶ！');
      return null;
    },
    watch(ev) {
      if (ev.some((e) => e.type === 'arrive' && state.players[e.p].human)) end = 'goal';
      else if (state.round >= LESSON_MONTHS && state.phase === 'roll') end ||= 'time';
      return end;
    },
  };
}
