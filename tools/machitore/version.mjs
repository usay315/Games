// index.html の版（?v=）を新しくし、importmap を js/ と data/ の中身に合わせて書きなおす
//   node tools/machitore/version.mjs 20261224a
//   版を書かないと、今の版のまま importmap だけを合わせる（ファイルを足したとき）
import fs from 'node:fs';
import path from 'node:path';
import { GAME, importmapLines, readGame } from './lib/files.mjs';

const html = readGame('index.html');
const version = process.argv[2] ?? html.match(/\?v=([\w-]+)/)[1];
if (!/^[\w-]+$/.test(version)) throw new Error(`版に使えない文字：${version}`);
const next = html
  .replace(/( {2}"three\/addons\/": "[^"]+",\n)[\s\S]*?(\n\} \})/, `$1${importmapLines(version).join(',\n')}$2`)
  .replace(/\?v=[\w-]+/g, `?v=${version}`);
fs.writeFileSync(path.join(GAME, 'index.html'), next);
console.log(`✔ ?v=${version}（${importmapLines(version).length}ファイル）`);
