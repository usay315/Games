// はやさのせっていのテスト：はじめの値・まえの版の保存（cpuSpeed）が読める・ランドマークの記録
import test from 'node:test';
import assert from 'node:assert/strict';
import { storage } from './fake-storage.mjs';
import { settings, setSetting, zukan, addLandmark, addTown } from '../../../machitore/js/save/profile.js';

test('はやさ：はじめは「ふつう」・CPUは 早おくり・えんしゅつ ぜんぶ', () => {
  const s = settings();
  assert.equal(s.pace, 1);
  assert.equal(s.cpu, 'fast');
  assert.equal(s.scene, 'full');
});
test('まえの 版の cpuSpeed を 読みかえる', () => {
  for (const [old, pace, cpu] of [
    [1, 1, 'same'],
    [2, 1, 'fast'],
    [4, 1.6, 'fast'],
    [12, 1, 'skip'],
  ]) {
    storage['machitore.settings'] = JSON.stringify({ cpuSpeed: old, guide: 'on' });
    const s = settings();
    assert.deepEqual([s.pace, s.cpu, s.guide], [pace, cpu, 'on'], `cpuSpeed ${old}`);
  }
});
test('かえた はやさは、まえの 値に もどらない', () => {
  storage['machitore.settings'] = JSON.stringify({ cpuSpeed: 4 });
  setSetting('pace', 0.7);
  setSetting('cpu', 'same');
  const s = settings();
  assert.equal(s.pace, 0.7);
  assert.equal(s.cpu, 'same');
});
test('ランドマークの 写真は 1回目だけ「はじめて」・まえの 版の ずかんも 読める', () => {
  storage['machitore.zukan'] = JSON.stringify({ towns: { 'japan:himeji': 2 }, shops: {}, wins: 1, plays: 3 });
  assert.deepEqual(zukan().marks, {});
  assert.equal(addLandmark('japan', 'himeji'), true);
  assert.equal(addLandmark('japan', 'himeji'), false);
  addTown('japan', 'himeji');
  assert.equal(zukan().marks['japan:himeji'], 1);
  assert.equal(zukan().towns['japan:himeji'], 3);
});
