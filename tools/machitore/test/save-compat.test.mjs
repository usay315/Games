// つづきの読みこみのテスト。途中の保存から同じように再開できるか、項目が足りない古いつづきも読めるか
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard } from '../../../machitore/js/rules/board.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { tripRecord } from '../../../machitore/js/save/trips.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, finishGame, playToEnd, playUntil, saveAndLoad, seededRandom } from './helpers.mjs';

const { japan, world } = MAPS;

function removeKeys(object, keys) {
  for (const key of keys) delete object[key];
}

test('途中で保存して再開しても、続きは同じになる', () => {
  const game = createGame(japan, { seed: 3, years: 1, players: createPlayers(3) });
  const random = seededRandom(4);
  for (let i = 0; i < 90; i++) game.apply(chooseAction(game, random));
  const resumed = createGame(japan, saveAndLoad(game.state));
  const randomForGame = seededRandom(8);
  const randomForResumed = seededRandom(8);
  for (let i = 0; i < 90 && game.state.phase !== 'over'; i++) {
    game.apply(chooseAction(game, randomForGame));
    resumed.apply(chooseAction(resumed, randomForResumed));
  }
  assert.deepEqual(saveAndLoad(resumed.state), saveAndLoad(game.state));
});

test('クイズ大会とじゃんけんの途中で保存しても、同じ人の番から続けられる', () => {
  let resumedCount = 0;
  playToEnd(japan, { seed: 4, years: 3 }, (game) => {
    if (!['cup', 'janken'].includes(game.state.phase)) return;
    resumedCount++;
    const resumed = createGame(japan, saveAndLoad(game.state));
    assert.equal(resumed.state.phase, game.state.phase);
    assert.equal(resumed.actor(), game.actor());
    resumed.apply(chooseAction(resumed, seededRandom(1)));
  });
  assert.ok(resumedCount > 6, `調べた回数が少ない：${resumedCount}`);
});

test('にじいろ列車、天気の予報、ニュース、なかまの項目がない古いつづきも、最後まで遊べる', () => {
  const game = playUntil(
    createGame(japan, { seed: 4, years: 3, players: createPlayers(3) }),
    ({ state }) => state.month === 8 && state.phase === 'roll',
  );
  const oldState = saveAndLoad(game.state);
  removeKeys(oldState, ['rb', 'fc', 'news', 'newsUsed', 'lines', 'custom', 'leg']);
  removeKeys(oldState.opts, ['feat', 'coop']);
  for (const player of oldState.players) removeKeys(player, ['friends', 'local', 'bank', 'n', 'skin']);
  const resumed = createGame(japan, oldState);
  finishGame(resumed);
  assert.equal(resumed.state.over.ranking.length, 3);
});

test('じゃんけん、クイズ大会、バッグ、ふしぎな石の項目がない古いつづきも、最後まで遊べる', () => {
  const game = playUntil(
    createGame(japan, { seed: 6, years: 1, players: createPlayers(3) }),
    ({ state }) => state.month === 6 && state.phase === 'roll',
  );
  const oldState = saveAndLoad(game.state);
  removeKeys(oldState, ['jan', 'cup']);
  removeKeys(oldState.opts, ['party']);
  for (const player of oldState.players) {
    removeKeys(player, ['bag', 'rock']);
    removeKeys(player.n, ['jan', 'rock']);
  }
  const resumed = createGame(japan, oldState);
  finishGame(resumed);
  assert.ok(resumed.state.over);
});

test('通った道と店の話の記録がない古いつづきも読めて、旅のしおりを作れる', () => {
  const { state } = createGame(japan, { seed: 4, players: createPlayers(2) });
  const oldState = saveAndLoad(state);
  for (const player of oldState.players) removeKeys(player, ['trail', 'won', 'why']);
  const resumed = createGame(japan, oldState);
  for (const player of resumed.state.players) assert.deepEqual([player.trail, player.won, player.why], [[], [], []]);
  assert.ok(tripRecord(resumed).p[0].t);
});

test('盤の版（map）の項目がない古いつづきは、まちも温泉も増える前の盤で開く。新しく始めると広い盤になる', () => {
  for (const { mapData, oldTownCount, newTownCount } of [
    { mapData: japan, oldTownCount: 104, newTownCount: 155 },
    { mapData: world, oldTownCount: 92, newTownCount: 126 },
  ]) {
    const oldBoard = buildBoard(mapData, { version: 1 });
    assert.equal(Object.keys(oldBoard.towns).length, oldTownCount);
    assert.equal(Object.keys(buildBoard(mapData, {}).towns).length, newTownCount);
    assert.ok(!oldBoard.nodes.some((node) => node.kind === 'onsen' || node.kind === 'airport'));

    const oldState = saveAndLoad(createGame(mapData, { map: 1, players: createPlayers(2) }).state);
    delete oldState.opts.map;
    const resumed = createGame(mapData, oldState);
    assert.equal(resumed.state.opts.map, 1);
    assert.deepEqual(
      resumed.board.nodes.map((node) => node.kind),
      oldBoard.nodes.map((node) => node.kind),
    );
    assert.equal(createGame(mapData, { players: createPlayers(2) }).state.opts.map, 2);
  }
});

test('目的地までの遠さ（far）の項目がない古いつづきは、「近い」の盤で開く', () => {
  const oldState = saveAndLoad(createGame(japan, { far: 'near', map: 1, players: createPlayers(2) }).state);
  removeKeys(oldState.opts, ['far', 'map']);
  const resumed = createGame(japan, oldState);
  assert.equal(resumed.board.nodes.length, 252);
  assert.equal(resumed.state.opts.far, 'near');
});
