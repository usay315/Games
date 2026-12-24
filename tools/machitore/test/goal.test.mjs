// 目的地の選び方と、近づいたときのごほうびのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { MAPS } from '../lib/maps.mjs';
import { average, eventsOfType, playToEnd } from './helpers.mjs';

const { japan, world } = MAPS;

test('目的地は、設定の「近い、ふつう、遠い」の順に遠くなる。ふつうと遠いでは、だれからも5マス以上離れている', () => {
  for (const mapData of [japan, world]) {
    const averageDistance = {};
    for (const far of ['near', 'normal', 'far']) {
      const distances = [];
      let arrivalCount = 0;
      for (const seed of [1, 2, 3, 4]) {
        playToEnd(mapData, { seed, far, years: 3 }, (game, events) => {
          arrivalCount += eventsOfType(events, 'arrive').length;
          for (const goal of eventsOfType(events, 'goal')) {
            distances.push(goal.dist);
            if (far === 'near') continue;
            for (const player of game.state.players) {
              const distance = game.distance(goal.node, player.at);
              assert.ok(distance >= 5, `${mapData.id} の ${far} で ${distance}マス`);
            }
          }
        });
      }
      averageDistance[far] = average(distances);
      const arrivalsPerYear = arrivalCount / 12; // 3年の旅を4回
      if (far !== 'near') assert.ok(arrivalsPerYear < 6, `着く回数が多すぎる：1年に ${arrivalsPerYear}回`);
    }
    assert.ok(averageDistance.normal > averageDistance.near * 1.5, JSON.stringify(averageDistance));
    assert.ok(averageDistance.far > averageDistance.normal, JSON.stringify(averageDistance));
  }
});

test('狭い地方だけの盤でも、目的地は平均で5マスより遠い', () => {
  for (const regions of [['kyushu'], ['hokkaido'], ['shikoku', 'chugoku']]) {
    const distances = [1, 2, 3, 4].flatMap((seed) =>
      eventsOfType(playToEnd(japan, { seed, regions }).events, 'goal').map((goal) => goal.dist),
    );
    assert.ok(average(distances) > 5, `${regions.join()} は平均 ${average(distances)}マス`);
  }
});

test('目的地の近くまで来ていた人がもらう「おしい！賞」は、近い人ほど多い', () => {
  let prizeCount = 0;
  for (const seed of [1, 2, 3]) {
    for (const { rows } of eventsOfType(playToEnd(japan, { seed }).events, 'close')) {
      prizeCount++;
      const nearestFirst = [...rows].sort((a, b) => a.left - b.left);
      for (let i = 1; i < nearestFirst.length; i++) assert.ok(nearestFirst[i].d <= nearestFirst[i - 1].d);
      assert.ok(rows.every((row) => row.d > 0));
    }
  }
  assert.ok(prizeCount > 0);
});

test('「半分こえた」は、本当に半分より近づいたときに、1つの目的地につき1人1回だけ出る', () => {
  const { events } = playToEnd(japan, { seed: 11, years: 3 });
  let notified = new Set();
  for (const event of events) {
    if (event.type === 'goal') notified = new Set();
    if (event.type !== 'half') continue;
    assert.ok(!notified.has(event.p));
    notified.add(event.p);
    assert.ok(event.left > 0 && event.left * 2 <= event.from && event.from >= CONFIG.trip.halfMin);
  }
  assert.ok(eventsOfType(events, 'half').length > 10);
});
