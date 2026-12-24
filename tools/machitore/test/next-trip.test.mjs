// 終わった対戦から、次の対戦の設定を作るテスト
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sameTripOptions, worldTripOptions } from '../../../machitore/js/next-trip.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { MAPS } from '../lib/maps.mjs';

const playedGame = () => {
  const players = [
    { char: 'yu', name: 'ユウ', human: true, plus: 2 },
    { char: 'rin', name: 'リン' },
  ];
  const game = createGame(MAPS.japan, { players, seed: 5, years: 3 });
  game.apply({ type: 'start' });
  return game;
};

test('もう一度遊ぶときも、日本から世界へ行くときも、ハンデを引きつぐ', () => {
  const game = playedGame();
  assert.deepEqual(
    sameTripOptions(game).players.map(({ plus }) => plus),
    [2, undefined],
  );
  const nextGame = createGame(MAPS.world, { ...worldTripOptions(game), seed: 6 });
  assert.equal(nextGame.state.players[0].plus, 2);
});
