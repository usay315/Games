// はやさの せっていの テスト：はじめの 値・まえの 版の 保存（cpuSpeed）が 読める・ランドマークの 記録
import test from 'node:test';
import assert from 'node:assert/strict';
const box = {};
globalThis.localStorage = {
  getItem: (k) => box[k] ?? null,
  setItem: (k, v) => {
    box[k] = String(v);
  },
  removeItem: (k) => {
    delete box[k];
  },
};
const { settings, setSetting, zukan, addMark, addTown } = await import('../../../machitore/js/profile.js');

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
    box['machitore.settings'] = JSON.stringify({ cpuSpeed: old, guide: 'on' });
    const s = settings();
    assert.deepEqual([s.pace, s.cpu, s.guide], [pace, cpu, 'on'], `cpuSpeed ${old}`);
  }
});
test('かえた はやさは、まえの 値に もどらない', () => {
  box['machitore.settings'] = JSON.stringify({ cpuSpeed: 4 });
  setSetting('pace', 0.7);
  setSetting('cpu', 'same');
  const s = settings();
  assert.equal(s.pace, 0.7);
  assert.equal(s.cpu, 'same');
});
test('ランドマークの 写真は 1回目だけ「はじめて」・まえの 版の ずかんも 読める', () => {
  box['machitore.zukan'] = JSON.stringify({ towns: { 'japan:himeji': 2 }, shops: {}, wins: 1, plays: 3 });
  assert.deepEqual(zukan().marks, {});
  assert.equal(addMark('japan', 'himeji'), true);
  assert.equal(addMark('japan', 'himeji'), false);
  addTown('japan', 'himeji');
  assert.equal(zukan().marks['japan:himeji'], 1);
  assert.equal(zukan().towns['japan:himeji'], 3);
});
