// 天気の予報と嵐のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../lib/maps.mjs';
import { eventsOfType, playToEnd } from './helpers.mjs';

test('予報の数が大きいほど嵐がよく来る。備えた人はお金が減らずに増える', () => {
  const countsByOdds = {}; // 予報の数（10回のうち何回来るか）ごとの、嵐が来た回数と来なかった回数
  for (let seed = 1; seed <= 40; seed++) {
    const { events } = playToEnd(seed % 2 ? MAPS.japan : MAPS.world, { seed });
    for (const storm of eventsOfType(events, 'storm')) {
      countsByOdds[storm.odds] ??= { hit: 0, missed: 0 };
      countsByOdds[storm.odds][storm.hit ? 'hit' : 'missed']++;
      for (const row of storm.rows) assert.equal(row.d > 0, Boolean(row.by));
      if (!storm.hit) continue;
      for (const playerIndex of storm.safe) assert.ok(storm.rows.find((row) => row.p === playerIndex).d > 0);
    }
  }
  const odds = Object.keys(countsByOdds)
    .map(Number)
    .sort((a, b) => a - b);
  const hitRate = (key) => countsByOdds[key].hit / (countsByOdds[key].hit + countsByOdds[key].missed);
  assert.ok(odds.length >= 2);
  assert.ok(hitRate(odds.at(-1)) > hitRate(odds[0]), JSON.stringify(countsByOdds));
});
