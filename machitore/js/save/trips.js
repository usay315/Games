// 旅のしおりのもとになる、最近の対戦の記録（保存の trips）。紙に書き出すのは ui/trip-sheet.js と ui/study-note.js
import { formatDay, store } from './storage.js';

export const TRIPS_KEPT = 5;
const SHOPS_KEPT = 12;

export const recentTrips = () => store.get('trips', []);

// 1回の対戦の記録を作る。空きを節約するため、項目の名前を短くしている
//   v 形の版, id 保存した時刻（ミリ秒）, d 日付, map 地図, years 長さ, part 盤に入れた地方（なければ null）, coop「みんなで」か,
//   rank 順位の順に並べたプレイヤーの番号, custom 使ったじぶんのえき, p プレイヤーごとの記録（playerRecord）
export function tripRecord(game, day = new Date()) {
  const { state } = game;
  const ranking = state.over?.ranking || state.players.map((player) => ({ p: player.i }));
  return {
    v: 1,
    id: Number(day),
    d: formatDay(day),
    map: state.map,
    years: state.opts.years,
    part: state.regions || null,
    coop: !!state.opts.coop,
    rank: ranking.map((row) => row.p),
    custom: (state.custom || [])
      .filter((town) => town.map === state.map)
      .map(({ id, name, area, lon, lat }) => ({ id, name, kana: name, area, lon, lat })),
    p: state.players.map((player) => playerRecord(game, player)),
  };
}

// c キャラ, n 名前, h 人が操作したか, w 総資産, t 通ったまち（飛んで着いたまちは先頭に ~ が付く）,
// won 着いた目的地, a 通った都道府県（国）, v 止まったまちの数, km 進んだ距離, q クイズの正解の数,
// s 値段の高い店 [絵文字, 名前], sn 持っている店の数, y 聞いた店の話の key
function playerRecord(game, player) {
  const { shops, dream } = game.board;
  const ownShops = game.shopsOf(player.i);
  return {
    c: player.char,
    n: player.name,
    h: !!player.human,
    w: Math.round(game.worth(player.i)),
    t: player.trail || [],
    won: player.won || [],
    a: Object.keys(player.areas),
    v: Object.keys(player.visited).length,
    km: Math.round(player.km),
    q: player.quizOk,
    s: ownShops
      .filter((i) => i !== dream)
      .sort((a, b) => shops[b].price - shops[a].price)
      .slice(0, SHOPS_KEPT)
      .map((i) => [shops[i].icon, shops[i].name]),
    sn: ownShops.length,
    y: player.why || [],
  };
}

// 対戦が終わったときに記録を1つ足す。空きが足りないときは、入りきるまで古い物から減らす
export function addTrip(game, day) {
  const added = tripRecord(game, day);
  const trips = [added, ...recentTrips()].slice(0, TRIPS_KEPT);
  while (!store.set('trips', trips) && trips.length > 1) trips.pop();
  return added;
}
