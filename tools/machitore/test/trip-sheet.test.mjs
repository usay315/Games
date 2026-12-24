// 旅のしおりのテスト。通った道の記録と、地図にかく線
import { clearStorage } from './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { trailLines } from '../../../machitore/js/rules/trip.js';
import { TRIPS_KEPT, addTrip, recentTrips } from '../../../machitore/js/save/profile.js';
import { MAPS } from '../lib/maps.mjs';
import { playToEnd } from './helpers.mjs';

// 記録の中の「~」は、線路を通らずに着いたまちの印
const townIdOf = (stop) => stop.replace('~', '');

test('旅が終わると、全員の通った道と着いた目的地が残る。残すのは新しいほうから決まった数だけ', () => {
  clearStorage();
  const { game } = playToEnd(MAPS.world, { seed: 5, years: 3 });
  for (const player of game.state.players) {
    assert.ok(player.trail.length > 20);
    assert.equal(player.won.length, player.arrived);
    for (const stop of player.trail) assert.ok(game.board.towns[townIdOf(stop)], stop);
  }
  const day = new Date(2026, 11, 22);
  const trip = addTrip(game, day);
  assert.equal(trip.d, '2026/12/22');
  assert.equal(trip.p.length, 4);
  assert.ok(JSON.stringify(trip).length < 40000, '端末の保存の上限に近づかない大きさ');
  for (let i = 0; i < 7; i++) addTrip(game, day);
  assert.equal(recentTrips().length, TRIPS_KEPT);
});

test('地図の線は、線路の道と空の道に分かれ、地図の左右の端をまたぐ所で切れる', () => {
  const towns = {
    a: { lon: 170, lat: 0 },
    b: { lon: -170, lat: 0 },
    c: { lon: -40, lat: 10 },
    d: { lon: -20, lat: 10 },
  };
  // 世界の地図は西経30度で切るので、それより西は右の端に続ける
  const toMap = ({ lon, lat }) => [lon < -30 ? lon + 360 : lon, -lat];
  const lineCount = (path) => (path.match(/M/g) || []).length;
  assert.equal(lineCount(trailLines(['a', 'b'], towns, toMap, 360).land), 1);
  assert.equal(lineCount(trailLines(['c', 'd'], towns, toMap, 360).land), 2, 'c は右の端、d は左の端にある');

  const isFlight = (from, to) => from === 'b' && to === 'a';
  const lines = trailLines(['a', '~b', 'a'], towns, toMap, 360, 0, isFlight);
  assert.equal(lineCount(lines.air), 2);
  assert.equal(lines.land, '');
});

test('線路の道になるのは、線路で直接つながったまちの間だけ。飛んだときと、場所を入れかえたときは空の道になる', () => {
  for (const mapData of Object.values(MAPS)) {
    for (const seed of [5, 6, 7]) {
      const { game } = playToEnd(mapData, { seed, years: 3 });
      const { edges, nodes } = game.board;
      const connected = new Set(
        edges.flatMap(({ a, b }) => {
          const [from, to] = [nodes[a].town, nodes[b].town];
          return [`${from} ${to}`, `${to} ${from}`];
        }),
      );
      for (const { trail } of game.state.players) {
        for (let i = 1; i < trail.length; i++) {
          const from = townIdOf(trail[i - 1]);
          const to = trail[i];
          const isAllowed = to.startsWith('~') || from === to || connected.has(`${from} ${to}`);
          assert.ok(isAllowed, `${mapData.id}、種 ${seed}：${from} → ${to}`);
        }
      }
    }
  }
});
