// 速さと演出の設定のテスト。始めの値と、古い版の設定の読みかえ
import { setSetting, settings } from '../../../machitore/js/save/settings.js';
import { clearStorage, storage } from './fake-storage.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const saveOldSettings = (values) => {
  storage['machitore.settings'] = JSON.stringify(values);
};

beforeEach(clearStorage);

test('始めの設定は、進む速さは「ふつう」、CPU の番は早送り、演出は全部', () => {
  const { pace, cpu, scene } = settings();
  assert.deepEqual({ pace, cpu, scene }, { pace: 1, cpu: 'fast', scene: 'full' });
});

test('古い版の速さの設定（cpuSpeed）は、いまの2つの設定に読みかえる。ほかの設定はそのまま残る', () => {
  for (const [cpuSpeed, expectedPace, expectedCpu] of [
    [1, 1, 'same'],
    [2, 1, 'fast'],
    [4, 1.6, 'fast'],
    [12, 1, 'skip'],
  ]) {
    saveOldSettings({ cpuSpeed, guide: 'on' });
    const { pace, cpu, guide } = settings();
    assert.deepEqual([pace, cpu, guide], [expectedPace, expectedCpu, 'on'], `cpuSpeed が ${cpuSpeed} のとき`);
  }
});

test('速さを変えたあとは、古い版の設定が残っていても、変えた値になる', () => {
  saveOldSettings({ cpuSpeed: 4 });
  setSetting('pace', 0.7);
  setSetting('cpu', 'same');
  const { pace, cpu } = settings();
  assert.deepEqual([pace, cpu], [0.7, 'same']);
});
