// まちのなかまと、三大めぐりのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../lib/maps.mjs';
import { playToEnd } from './helpers.mjs';

test('まちの店を全部買うと、そのまちのなかまが加わる。同じなかまが2人に付くことはない', () => {
  let friendCount = 0;
  for (const seed of [1, 2, 3]) {
    const { game } = playToEnd(MAPS.japan, { seed, years: 3 }, (current, events) => {
      for (const event of events) {
        if (event.type !== 'friend') continue;
        friendCount++;
        assert.ok(current.isTownStar(event.town, event.p));
      }
    });
    const friends = game.state.players.flatMap((player) => player.friends);
    assert.equal(new Set(friends).size, friends.length, '同じなかまが2人に付いている');
  }
  assert.ok(friendCount > 3, `なかまの数が少ない：${friendCount}`);
});

test('三大めぐりの3つがそろうのは、1人につき1回だけ', () => {
  const completed = [];
  for (let seed = 1; seed <= 8; seed++) {
    const { events } = playToEnd(MAPS.japan, { seed, years: 5 });
    for (const event of events) {
      if (event.type === 'trio' && event.n === 3) completed.push(`${seed}:${event.p}:${event.id}`);
    }
  }
  assert.ok(completed.length > 0);
  assert.equal(new Set(completed).size, completed.length);
});
