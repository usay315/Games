// 盤の形のテスト。マスの間隔、途中で開通する線路、ランドマークの置き場所
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard } from '../../../machitore/js/rules/board.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { distancesFrom } from '../../../machitore/js/rules/paths.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, playUntil, saveAndLoad } from './helpers.mjs';

const radians = (degrees) => (degrees * Math.PI) / 180;

test('となりどうしのマスは、重ならない間隔で並ぶ。まち以外のマスは300より多い', () => {
  // 日本の盤の長さの単位に直すため、経度と緯度の1度に掛ける値
  const [unitsPerLon, unitsPerLat] = [8.99, 11.1];
  const { board } = createGame(MAPS.japan, { players: createPlayers(2) });
  for (const edge of board.edges) {
    // 両はしのまちとの間は除く
    for (let i = 1; i + 2 < edge.path.length; i++) {
      const node = board.nodes[edge.path[i]];
      const next = board.nodes[edge.path[i + 1]];
      const distance = Math.hypot((node.lon - next.lon) * unitsPerLon, (node.lat - next.lat) * unitsPerLat);
      assert.ok(distance > 1.6, `${edge.a} - ${edge.b} の間隔が ${distance}`);
    }
  }
  assert.ok(board.nodes.filter((node) => node.kind !== 'town').length > 300);
});

test('計画中の線路は開通するまで通れず、開通すると近道になる。保存して再開しても開通したまま', () => {
  for (const mapData of Object.values(MAPS)) {
    const game = createGame(mapData, { seed: 1, years: 3, players: createPlayers(2) });
    const { board } = game;
    assert.ok(board.plans.length >= 3);
    const isOpen = (link) => board.nodes[link.n].plan == null;
    assert.ok(
      board.nodes.every((node) => node.to.every(isOpen)),
      '開通前の線路につながっている',
    );
    const [plan] = board.plans;
    const distanceBefore = distancesFrom(board, plan.a)[plan.b];
    playUntil(game, ({ state }) => state.lines > 0);
    const distanceAfter = distancesFrom(board, plan.a)[plan.b];
    assert.ok(distanceAfter < distanceBefore, `${distanceBefore} → ${distanceAfter}`);
    const resumed = createGame(mapData, saveAndLoad(game.state));
    assert.equal(distancesFrom(resumed.board, plan.a)[plan.b], distanceAfter);
  }
});

// まちを原点にして、経度と緯度を盤の長さの単位の [x, y] に直す関数を返す。ランドマークの off と同じ座標になる
function createLocalProjection(mapData, town) {
  const isGlobe = mapData.id === 'world';
  const unitsPerDegree = isGlobe ? radians(62) / 0.62 : 11.1;
  const lonScale = isGlobe ? Math.cos(radians(town.lat)) : 0.81;
  return ({ lon, lat }) => {
    let lonDifference = lon - town.lon;
    if (lonDifference > 180) lonDifference -= 360;
    if (lonDifference < -180) lonDifference += 360;
    return [lonDifference * lonScale * unitsPerDegree, (lat - town.lat) * unitsPerDegree];
  };
}

// 点と線分の距離
function distanceToSegment([x, y], [startX, startY], [endX, endY]) {
  const [dx, dy] = [endX - startX, endY - startY];
  const ratio = ((x - startX) * dx + (y - startY) * dy) / (dx * dx + dy * dy || 1);
  const clamped = Math.max(0, Math.min(1, ratio));
  return Math.hypot(x - startX - dx * clamped, y - startY - dy * clamped);
}

function assertLandmarkIsClear(board, project, landmark) {
  const radius = (landmark.size || 1) * 0.7;
  const [x, y] = landmark.off;
  for (const node of board.nodes) {
    const [nodeX, nodeY] = project(node);
    assert.ok(Math.hypot(nodeX - x, nodeY - y) > radius + 0.45, `${landmark.town} がマスに重なる`);
  }
  for (const edge of board.edges) {
    if (edge.type === 'air') continue;
    const points = edge.path.map((nodeIndex) => project(board.nodes[nodeIndex]));
    for (let i = 1; i < points.length; i++) {
      const [start, end] = [points[i - 1], points[i]];
      // 世界の地図の裏側をまたぐ線は、平らに直すと正しい位置にならない
      if (Math.hypot(end[0] - start[0], end[1] - start[1]) > 40) continue;
      const distance = distanceToSegment([x, y], start, end);
      assert.ok(distance > radius - 0.05, `${landmark.town} が線路に重なる：${distance.toFixed(2)}`);
    }
  }
}

test('ランドマークは、目的地までの遠さのどの設定の盤でも、マスと線路に重ならない', () => {
  for (const mapData of Object.values(MAPS)) {
    const boards = ['near', 'normal', 'far'].map((far) => buildBoard(mapData, { far }));
    for (const landmark of mapData.landmarks) {
      const town = mapData.towns.find(({ id }) => id === landmark.town);
      const project = createLocalProjection(mapData, town);
      for (const board of boards) assertLandmarkIsClear(board, project, landmark);
    }
  }
});
