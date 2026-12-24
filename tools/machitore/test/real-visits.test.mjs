// 本当に行ったまちに付ける印「本当に行った！」のテスト
import { countRealVisits, realVisitDate, setRealVisit } from '../../../machitore/js/save/real-visits.js';
import { clearStorage, storage } from './fake-storage.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const firstDay = new Date(2026, 7, 3);

beforeEach(clearStorage);

test('印を付けた日付が残り、付けなおしても最初の日付のまま。印は取り消せる', () => {
  setRealVisit('japan', 'aomori', true, firstDay);
  assert.equal(realVisitDate('japan', 'aomori'), '2026/8/3');
  setRealVisit('japan', 'aomori', true, new Date(2027, 0, 1));
  assert.equal(realVisitDate('japan', 'aomori'), '2026/8/3');
  setRealVisit('japan', 'aomori', false);
  assert.equal(countRealVisits(), 0);
});

test('印の数は、全部でも地図ごとでも数えられる。端末に残す項目は1つだけ', () => {
  setRealVisit('japan', 'aomori', true, firstDay);
  setRealVisit('world', 'paris', true, firstDay);
  assert.equal(countRealVisits(), 2);
  assert.equal(countRealVisits('japan:'), 1);
  assert.deepEqual(Object.keys(storage), ['machitore.real']);
});
