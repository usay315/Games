// 旅の途中の楽しみのテスト。よりみちミッション、県と国のスタンプ、走った距離
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { kmText } from '../../../machitore/js/rules/trail.js';
import { MISSIONS } from '../../../machitore/js/rules/trip.js';
import { MAPS } from '../lib/maps.mjs';
import { average, eventsOfType, playToEnd } from './helpers.mjs';

const { japan, world } = MAPS;

test('よりみちミッションは、全部の種類が出て、どれも達成できる。同じ種類が続けて出ることはない', () => {
  const given = new Set();
  const completed = new Set();
  for (const mapData of [japan, world]) {
    for (let seed = 1; seed <= 8; seed++) {
      const { events } = playToEnd(mapData, { seed, years: 3 });
      const lastKind = {};
      for (const { p: playerIndex, m: mission } of eventsOfType(events, 'mission')) {
        given.add(mission.k);
        assert.notEqual(lastKind[playerIndex], mission.k);
        lastKind[playerIndex] = mission.k;
        assert.equal(mission.t, MISSIONS[mission.k].t);
        assert.equal(mission.n, 0);
      }
      for (const { m: mission } of eventsOfType(events, 'msdone')) {
        completed.add(mission.k);
        assert.ok(mission.n >= mission.t);
      }
    }
  }
  for (const kind of Object.keys(MISSIONS)) {
    assert.ok(given.has(kind), `一度も出ない：${kind}`);
    assert.ok(completed.has(kind), `一度も達成できない：${kind}`);
  }
});

test('よりみちミッションは期限までに入れかわり、達成するとお金がもらえる', () => {
  const { game, events } = playToEnd(japan, { seed: 5, years: 5 }, ({ state }) => {
    for (const { ms: mission } of state.players) {
      if (mission) assert.ok(state.round - mission.since <= CONFIG.trip.expire + 1);
    }
  });
  events.forEach((event, i) => {
    if (event.type !== 'msdone') return;
    const reward = events.slice(i + 1).find((next) => next.type === 'money');
    assert.equal(reward.why, 'mission');
    assert.equal(reward.p, event.p);
    assert.ok(reward.d > 0);
  });
  for (const player of game.state.players) {
    const completed = eventsOfType(events, 'msdone').filter((event) => event.p === player.i);
    assert.equal(player.n.ms, completed.length);
  }
});

test('県と国のスタンプは、通るだけで1つ押される。同じ所では2回押されず、ごほうびは決まった数ごとに出る', () => {
  for (const mapData of [japan, world]) {
    const { game, events } = playToEnd(mapData, { seed: 8, years: 3 });
    for (const player of game.state.players) {
      const stamps = eventsOfType(events, 'newarea').filter((event) => event.p === player.i);
      assert.equal(new Set(stamps.map((event) => event.area)).size, stamps.length);
      assert.equal(stamps.length + 1, Object.keys(player.areas).length, '出発した所は、始めから押してある');
      const rewards = eventsOfType(events, 'areas').filter((event) => event.p === player.i);
      assert.ok(rewards.every((event) => event.n % CONFIG.trip.areaEvery === 0));
    }
  }
});

test('1年に走る距離は、日本で1000〜9000km、世界ではその5倍以上になる', () => {
  const averageKm = (mapData) =>
    average([1, 2, 3, 4].flatMap((seed) => playToEnd(mapData, { seed }).game.state.players.map((player) => player.km)));
  const japanKm = averageKm(japan);
  const worldKm = averageKm(world);
  assert.ok(japanKm > 1000 && japanKm < 9000, `日本は ${japanKm}km`);
  assert.ok(worldKm > japanKm * 5, `世界は ${worldKm}km`);
});

test('走った距離のたとえは、短いときは出さず、長いときは地球を何周したかで言う', () => {
  assert.equal(kmText(100), '');
  assert.match(kmText(1300), /3回分/);
  assert.match(kmText(60000), /1\.5しゅう/);
});
