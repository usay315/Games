// machitore/index.html の版（?v=）を新しくし、importmap を js/ と data/ のファイルに合わせて書きなおす
// 版を変えないと、ブラウザに残った古いファイルと新しいファイルが混ざって動かなくなる
//
// 使い方：node tools/machitore/version.mjs [版]
//   版  例：20261224a。省略すると、いまの版のまま importmap だけを合わせる（ファイルを足したとき）
import fs from 'node:fs';
import path from 'node:path';
import { GAME, importmapLines, readGame } from './lib/files.mjs';

const html = readGame('index.html');
const version = process.argv[2] ?? html.match(/\?v=([\w-]+)/)[1];
if (!/^[\w-]+$/.test(version)) throw new Error(`版に使えない文字：${version}`);

const lines = importmapLines(version);
// importmap の three/addons/ の行より後ろを、ゲームのファイルの一覧で置きかえる
const gameEntries = /( {2}"three\/addons\/": "[^"]+",\n)[\s\S]*?(\n\} \})/;
const updated = html.replace(gameEntries, `$1${lines.join(',\n')}$2`).replace(/\?v=[\w-]+/g, `?v=${version}`);
fs.writeFileSync(path.join(GAME, 'index.html'), updated);
console.log(`✔ ?v=${version}（${lines.length}ファイル）`);
