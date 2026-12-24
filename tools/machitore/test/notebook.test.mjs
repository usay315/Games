// 自由研究ノート（js/ui/print/study-note.js）のテスト。旅のしおりをまとめて、印刷する紙を作る
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { tripRecord } from '../../../machitore/js/save/profile.js';
import { notebookPages, questionSeeds, visitedMap } from '../../../machitore/js/ui/print/study-note.js';
import { readGame } from '../lib/files.mjs';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, finishGame, seededRandom } from './helpers.mjs';

const geo = Object.fromEntries(Object.keys(MAPS).map((id) => [id, JSON.parse(readGame(`data/geo-${id}.json`))]));

// 1年の旅を最後まで遊んだ記録。人の2人は、店を買うたびに「なぜここ？」の話を聞く
function playTrip(mapId, seed, playerCount = 2) {
  const players = createPlayers(playerCount).map((player, i) => ({ ...player, human: i < 2 }));
  const game = createGame(MAPS[mapId], { seed, years: 1, players });
  finishGame(game, seededRandom(seed), (_, events) => {
    for (const event of events) if (event.type === 'buy' && event.p < 2) game.hear(event.p, event.shop);
  });
  return tripRecord(game, new Date(2026, 7, 1));
}

const trips = [
  playTrip('japan', 1),
  playTrip('world', 2, 4),
  playTrip('japan', 3),
  playTrip('world', 4),
  playTrip('japan', 5),
];

test('5回の旅と2つの白地図で9ページになり、ページの番号が合う。1回の旅だけなら3ページ', () => {
  const pages = notebookPages(trips, MAPS, geo, { maps: ['japan', 'world'] });
  assert.equal(pages.length, 9);
  pages.forEach((html, i) => {
    assert.match(html, /^<div class="paper/);
    assert.ok(html.includes(`${i + 1}／9ページ`), `${i + 1}ページ目`);
  });
  assert.match(pages[0], /もくじ/);
  assert.match(pages[8], /本当だった/);
  assert.equal(notebookPages(trips.slice(0, 1), MAPS, geo).length, 3);
});

test('調べる問いは4つで、まちが重ならず、理由の種類が3つ以上ある', () => {
  const questions = questionSeeds(trips, MAPS);
  assert.equal(questions.length, 4);
  assert.equal(new Set(questions.map((question) => question.town)).size, 4);
  assert.ok(new Set(questions.map((question) => question.kind)).size >= 3);
});

test('白地図の数は、人のプレイヤーが行った県の数と、全部の県の数に合う', () => {
  const japanTrips = trips.filter((trip) => trip.map === 'japan');
  const humans = japanTrips.flatMap((trip) => trip.p.filter((player) => player.h));
  const visitedAreas = new Set(humans.flatMap((player) => player.a));
  const map = visitedMap(MAPS.japan, geo.japan, japanTrips);
  assert.equal(map.n, visitedAreas.size);
  assert.equal(map.all, 47);
});

test('店の話を1つも聞いていないときは、聞き方を説明する文が出る', () => {
  const trip = structuredClone(trips[0]);
  for (const player of trip.p) player.y = [];
  assert.match(notebookPages([trip], MAPS, geo).at(-1), /「なぜ ここ？」を おすと/);
});
