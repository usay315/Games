// 地図のデータ（data/）と、データが使う絵のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CHARACTERS } from '../../../machitore/js/characters.js';
import { checkMap } from '../lib/check-map.mjs';
import { GAME, readGame } from '../lib/files.mjs';
import { MAPS } from '../lib/maps.mjs';

const { japan, world } = MAPS;
const hasFile = (file) => fs.existsSync(path.join(GAME, file));
const readGeo = (mapId) => JSON.parse(readGame(`data/geo-${mapId}.json`));

test('日本と世界のデータが決まりに合う（線路のつながり、ふりがな、旬の月、重なり）', () => {
  for (const mapData of Object.values(MAPS)) assert.deepEqual(checkMap(mapData).errors, [], mapData.id);
});

test('地図の形、国旗、キャラの顔の絵が全部ある', () => {
  for (const mapId of Object.keys(MAPS)) assert.ok(JSON.stringify(readGeo(mapId)).length > 10000, mapId);
  for (const area of world.areas) assert.ok(hasFile(`img/flags/${area.iso2}.svg`), `国旗：${area.id}`);
  for (const id of Object.keys(CHARACTERS)) assert.ok(hasFile(`img/face_${id}.webp`), `顔：${id}`);
});

test('白地図にかく形が、47都道府県と全部の国にある', () => {
  // 形のデータがないほど小さい国。白地図では丸でかく
  const tooSmall = ['singapore', 'palau'];
  for (const mapData of Object.values(MAPS)) {
    const { areas: shapes } = readGeo(mapData.id);
    for (const area of mapData.areas) {
      assert.ok(shapes[area.geo]?.length || tooSmall.includes(area.id), `${mapData.id} ${area.id}`);
    }
  }
  assert.equal(japan.areas.length, 47);
});
