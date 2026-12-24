// 負けている人を助けるノリノリと、宝物に変わるふしぎな石のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, eventsOfType, playToEnd } from './helpers.mjs';

const trips = Object.values(MAPS).flatMap((mapData) =>
  [1, 2, 3, 4, 5, 6].map((seed) => playToEnd(mapData, { seed, years: 3 })),
);

test('ノリノリの人は、さいころの目が増え、赤いマスでお金が減らない', () => {
  let boostedRolls = 0;
  let guardedTiles = 0;
  for (const { events } of trips) {
    events.forEach((event, i) => {
      if (event.type === 'roll' && event.plus > 0) {
        boostedRolls++;
        assert.ok(event.n >= 1);
      }
      if (event.type === 'noriguard') {
        guardedTiles++;
        const next = events[i + 1];
        assert.ok(!(next?.type === 'money' && next.why === 'minus' && next.p === event.p));
      }
    });
  }
  const noriCount = trips.reduce((count, { events }) => count + eventsOfType(events, 'nori').length, 0);
  assert.ok(noriCount > 5, `ノリノリの回数が少ない：${noriCount}`);
  assert.ok(boostedRolls > 5, `目が増えた回数が少ない：${boostedRolls}`);
  assert.ok(guardedTiles > 0);
});

test('1人で遊ぶときは、ノリノリもじゃんけんも出ない', () => {
  const { events } = playToEnd(MAPS.japan, { seed: 2, years: 3, players: createPlayers(1) });
  for (const type of ['nori', 'janken']) assert.equal(eventsOfType(events, type).length, 0, type);
});

test('ふしぎな石は、言われたまちに運ぶと宝物に変わり、お金がもらえる', () => {
  let rockCount = 0;
  let treasureCount = 0;
  for (const { events } of trips) {
    const destinations = {};
    events.forEach((event, i) => {
      if (event.type === 'rock') {
        rockCount++;
        destinations[event.p] = event.town;
      }
      if (event.type !== 'treasure') return;
      treasureCount++;
      assert.equal(event.town, destinations[event.p]);
      const isReward = (next) => next.type === 'money' && next.why === 'rock' && next.d > 0;
      assert.ok(events.slice(i, i + 4).some(isReward));
    });
  }
  assert.ok(rockCount > 3, `石をもらった回数が少ない：${rockCount}`);
  assert.ok(treasureCount > 1, `宝物になった回数が少ない：${treasureCount}`);
});
