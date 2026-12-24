// 端末の速さの計測（js/scene/speed-test.js、js/save/speed-results.js）の計算のテスト。計測そのものは画面が要るので、ここでは動かさない
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { SPEED_PARTS, gradeOf, speedText, summarizeFrames } from '../../../machitore/js/save/speed-results.js';
import { walkPath } from '../../../machitore/js/scene/speed-test.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, sum } from './helpers.mjs';

const frames = (count, milliseconds) => Array(count).fill(milliseconds);
const smooth = summarizeFrames(frames(120, 1000 / 60));
const withStalls = summarizeFrames([...frames(95, 1000 / 60), ...frames(5, 100)]);

test('1フレームごとの時間から、平均の回数と、遅いときの回数を出す', () => {
  assert.deepEqual(smooth, { fps: 60, low: 60, n: 120 });
  assert.equal(withStalls.low, 10);
  assert.ok(withStalls.fps < 50);
  assert.deepEqual(summarizeFrames([]), { fps: 0, low: 0, n: 0 });
});

test('速さは3段階に分ける。平均がよくても、引っかかりがあれば一番よい評価にしない', () => {
  assert.equal(gradeOf(smooth), 'good');
  assert.equal(gradeOf(withStalls), 'ok');
  assert.equal(gradeOf(summarizeFrames(frames(50, 50))), 'slow');
});

test('計測は全部で10秒', () => {
  assert.equal(sum(SPEED_PARTS.map(([, , , milliseconds]) => milliseconds)), 10000);
});

test('移動の計測に使う道は、同じマスにもどらずに24マス以上続く', () => {
  for (const mapData of Object.values(MAPS)) {
    const game = createGame(mapData, { seed: 11, players: createPlayers(1) });
    game.apply({ type: 'start' });
    let current = game.state.players[0].at;
    const path = walkPath(game.board, current, 60);
    assert.ok(path.length >= 24, `${mapData.id} の道が短い：${path.length}マス`);
    assert.equal(new Set(path).size, path.length);
    for (const next of path) {
      assert.ok(game.board.nodes[current].to.some((link) => link.n === next));
      current = next;
    }
  }
});

test('結果の文には、回数と三角形の数が入り、ふりがなの記号は残らない', () => {
  const text = speedText({
    d: '2026-12-23',
    map: 'japan',
    res: { dice: smooth, go: withStalls, map: smooth },
    gfx: { dpr: 2, shadow: true },
    draw: [166, 514581],
    size: [1180, 820],
    dpr: 2,
  });
  assert.match(text, /移動：1びょうに \d+回・おそい とき 10回/);
  assert.match(text, /51万三角形/);
  assert.doesNotMatch(text, /[{|}]/);
});
