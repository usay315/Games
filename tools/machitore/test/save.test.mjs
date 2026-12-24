// 端末に残す記録（js/save/）のテスト。つづき、最高記録、メダル、ずかん
import { MEDALS, checkMedals, unlockedSkins } from '../../../machitore/js/save/medals.js';
import { addResult, records } from '../../../machitore/js/save/records.js';
import { deleteSave, freeSlot, saveGame, savedGames } from '../../../machitore/js/save/saves.js';
import { addLandmark, addPlay, addTown, zukan } from '../../../machitore/js/save/zukan.js';
import { readGame, scriptFiles } from '../lib/files.mjs';
import { MAPS } from '../lib/maps.mjs';
import { clearStorage, storage } from './fake-storage.mjs';
import { createPlayers, playToEnd } from './helpers.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { game } = playToEnd(MAPS.japan, { players: createPlayers(3, { human: true }) });

beforeEach(clearStorage);

test('つづきは3つまで残せて、消した場所はまた使える', () => {
  const inProgress = { ...game.state, phase: 'roll' };
  assert.deepEqual(savedGames(), [null, null, null]);
  saveGame(0, inProgress);
  saveGame(2, inProgress);
  assert.equal(freeSlot(), 1);
  assert.equal(savedGames()[2].slot, 2);
  deleteSave(0);
  assert.equal(freeSlot(), 0);
});

test('前より多い総資産だけが新しい最高記録になる。遊んだ記録は新しい10回分だけ残る', () => {
  assert.ok(addResult(game).includes('best'));
  assert.ok(!addResult(game).includes('best'), '同じ額は新しい記録ではない');
  assert.equal(records().log.length, 2);
  for (let i = 0; i < 12; i++) addResult(game);
  assert.equal(records().log.length, 10);
});

test('遊んで勝つとメダルがもらえるのは1回だけ。メダルが増えると、選べる汽車の色も増える', () => {
  assert.equal(new Set(MEDALS.map((medal) => medal.id)).size, MEDALS.length);
  assert.equal(unlockedSkins().length, 1);
  addPlay(true);
  const newMedals = checkMedals().map((medal) => medal.id);
  assert.ok(newMedals.includes('play1') && newMedals.includes('win1'));
  assert.deepEqual(checkMedals(), []);
  assert.ok(unlockedSkins().length > 1);
});

test('メダルの条件に使う回数は、ゲームのどこかで数えている', () => {
  const code = scriptFiles('js').map(readGame).join('\n');
  const usedCounts = [...readGame('js/save/medals.js').matchAll(/records\(\)\.(\w+)/g)].map(([, name]) => name);
  assert.ok(usedCounts.length);
  for (const name of usedCounts) {
    const isCounted = code.includes(`countUp('${name}')`) || new RegExp(`saved\\.${name}(\\+\\+| \\+=)`).test(code);
    assert.ok(isCounted, name);
  }
});

test('名所の写真は、最初の1回だけ「初めて」になる。写真の項目がない古いずかんも読める', () => {
  storage['machitore.zukan'] = JSON.stringify({ towns: { 'japan:himeji': 2 }, shops: {}, wins: 1, plays: 3 });
  assert.deepEqual(zukan().marks, {});
  assert.equal(addLandmark('japan', 'himeji'), true);
  assert.equal(addLandmark('japan', 'himeji'), false);
  addTown('japan', 'himeji');
  assert.equal(zukan().marks['japan:himeji'], 1);
  assert.equal(zukan().towns['japan:himeji'], 3);
});
