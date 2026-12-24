// 地図のデータ（machitore/data/）を検査して、間違いと注意を表示する。間違いがあれば終了コードは1
//
// 使い方：node tools/machitore/check-data.mjs [japan] [world]
//   地図の名前を書かなければ、両方を調べる
// ✗ は直さないと遊べない間違い、・ は文の長さなどの注意
import { checkMap } from './lib/check-map.mjs';
import { MAPS, mapById } from './lib/maps.mjs';

const mapIds = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MAPS);
let errorCount = 0;
for (const mapId of mapIds) {
  const { errors, warnings, counts } = checkMap(mapById(mapId));
  console.log(`${errors.length ? '✗' : '✓'} ${mapId}`, JSON.stringify(counts));
  for (const message of errors) console.log('  ✗', message);
  for (const message of warnings) console.log('  ・', message);
  errorCount += errors.length;
}
process.exit(errorCount ? 1 : 0);
