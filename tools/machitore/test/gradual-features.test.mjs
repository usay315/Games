// 新しい遊びを少しずつ出すしくみのテスト。初めて遊ぶ人に、一度に多くの説明を出さないため
import { CONFIG } from '../../../machitore/js/config.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { knownFeatures, learnFeature } from '../../../machitore/js/save/features.js';
import { addPlay } from '../../../machitore/js/save/zukan.js';
import { MAPS } from '../lib/maps.mjs';
import { clearStorage } from './fake-storage.mjs';
import { createPlayers, playToEnd } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const FEATURES = CONFIG.features;

test('初めて遊ぶ人の1年目には、ニュースや天気の予報などは出ない。全部知っている人には1年目から出る', () => {
  const featuresSeen = (feat) => {
    const seen = new Set();
    playToEnd(MAPS.japan, { feat }, (game, events) => {
      for (const { type } of events) if (['rainbow', 'catday', 'news', 'warn', 'line'].includes(type)) seen.add(type);
      if (game.state.phase === 'shop' && game.options().store) seen.add('store');
    });
    return seen;
  };
  const beginner = featuresSeen(0);
  for (const type of ['catday', 'news', 'warn', 'line']) assert.ok(!beginner.has(type), type);
  assert.ok(beginner.has('store') || beginner.has('rainbow'));
  const experienced = featuresSeen('all');
  for (const type of ['store', 'catday', 'news', 'warn', 'line']) assert.ok(experienced.has(type), type);
});

test('遊びの数は、1年目に2つ、2年目に5つ、3年目に全部と増える', () => {
  const featuresIn = (feat, year) => {
    const game = createGame(MAPS.japan, { seed: 1, feat, players: createPlayers(2) });
    game.state.year = year;
    return FEATURES.filter((feature) => game.happenings.has(feature));
  };
  assert.deepEqual(featuresIn(0, 1), FEATURES.slice(0, 2));
  assert.deepEqual(featuresIn(0, 2), FEATURES.slice(0, 5));
  assert.deepEqual(featuresIn(0, 3), FEATURES);
  assert.deepEqual(featuresIn('all', 1), FEATURES);
});

test('知っている遊びの数は、覚えた分だけ増える。前から遊んでいる人は、あとから足した4つも知っていることにする', () => {
  clearStorage();
  assert.equal(knownFeatures(), 0);
  assert.equal(learnFeature(FEATURES[0]), true);
  assert.equal(learnFeature(FEATURES[0]), false, '2回目は、もう知っている');
  assert.equal(knownFeatures(), 1);

  clearStorage();
  for (const feature of ['store', 'rainbow', 'cat']) learnFeature(feature);
  addPlay(false);
  assert.equal(knownFeatures(), FEATURES.indexOf('news'));
});
