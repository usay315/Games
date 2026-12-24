// 記録室。最高記録と、最近の対戦の結果（保存の rec）。
//
//   best     総資産の最高記録。'地図:長さ（年）' から { w 総資産, name, char, d 日付 } を引く表。地方だけの盤は入れない
//   top      1回の対戦での最高記録。種類（RUN_SCORES の名前）から { v 値, name, char, d } を引く表
//   log      最近の対戦の結果（新しい順に10まで）。形は logEntry を参照
//   km, ms   これまでに進んだ距離の合計（km）と、成功したミッションの数の合計
//   coop     「みんなで」の目標に届いた回数
//   abroad   日本から世界へ続けて遊んだ回数
//   rainbow, safe, dream, star, perfect
//            にじいろ列車に追いついた、嵐から店を守った、ゆめのタワーを建てた、
//            まちの店を全部買った、クイズとっくんで全問正解した回数
import { formatDay, store } from './storage.js';

const LOG_KEPT = 10;
const createRecords = () => ({
  best: {},
  top: {},
  log: [],
  coop: 0,
  abroad: 0,
  rainbow: 0,
  safe: 0,
  dream: 0,
  star: 0,
  perfect: 0,
});

export const records = () => ({ ...createRecords(), ...store.get('rec', {}) });

export function countUp(kind, amount = 1) {
  const saved = records();
  saved[kind] = (saved[kind] || 0) + amount;
  store.set('rec', saved);
}

// 1回の対戦での、プレイヤーごとの成績
const RUN_SCORES = {
  arrived: (player) => player.arrived,
  shops: (player, game) => game.shopsOf(player.i).length,
  towns: (player) => Object.keys(player.visited).length,
  quiz: (player) => player.quizOk,
  friends: (player) => player.friends.length,
  km: (player) => Math.round(player.km),
  areas: (player) => Object.keys(player.areas).length,
  ms: (player) => player.n.ms,
};

// 終わった対戦の結果を記録する。人が操作したプレイヤーだけを対象にする。
// 新しい記録になった種類の名前（best と、RUN_SCORES の名前）の配列を返す
export function addResult(game, day = new Date()) {
  const { state } = game;
  const humans = state.players.filter((player) => player.human);
  if (!humans.length) return [];
  const saved = records();
  const date = formatDay(day);
  const news = [];
  if (!state.regions && updateBest(saved, game, humans, date)) news.push('best');
  news.push(...updateTop(saved, game, humans, date));
  saved.km = (saved.km || 0) + Math.round(humans.reduce((sum, player) => sum + player.km, 0));
  saved.ms = (saved.ms || 0) + humans.reduce((sum, player) => sum + player.n.ms, 0);
  saved.log = [logEntry(state, date), ...saved.log].slice(0, LOG_KEPT);
  if (state.over.team?.ok) saved.coop++;
  if (state.leg) saved.abroad++;
  store.set('rec', saved);
  return news;
}

// 値がいちばん大きいプレイヤー。同じ値なら、番号の小さいほう
const highest = (players, scoreOf) =>
  players.map((player) => ({ player, score: scoreOf(player) })).sort((a, b) => b.score - a.score)[0];

function updateBest(saved, game, humans, date) {
  const { state } = game;
  const { player, score } = highest(humans, (p) => game.worth(p.i));
  const key = `${state.map}:${state.opts.years}`;
  if (saved.best[key] && score <= saved.best[key].w) return false;
  saved.best[key] = { w: score, name: player.name, char: player.char, d: date };
  return true;
}

function updateTop(saved, game, humans, date) {
  const news = [];
  for (const [kind, scoreOf] of Object.entries(RUN_SCORES)) {
    const { player, score } = highest(humans, (p) => scoreOf(p, game));
    if (score <= (saved.top[kind]?.v || 0)) continue;
    saved.top[kind] = { v: score, name: player.name, char: player.char, d: date };
    // 1つだけでは、新しい記録として知らせない
    if (score > 1) news.push(kind);
  }
  return news;
}

// part は地方だけの盤か、ok は「みんなで」の目標に届いたか
// rank は順位の順で、c キャラ、n 名前、w 総資産、h 人が操作したか
function logEntry(state, date) {
  return {
    d: date,
    map: state.map,
    years: state.opts.years,
    part: !!state.regions,
    coop: state.opts.coop || 0,
    ok: state.over.team?.ok,
    rank: state.over.ranking.map(({ p: playerIndex, worth }) => {
      const player = state.players[playerIndex];
      return { c: player.char, n: player.name, w: worth, h: player.human };
    }),
  };
}
