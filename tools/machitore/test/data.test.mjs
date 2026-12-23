// データと 文の テスト：マップの 決まり・画面の 文の 漢字・ファイルの つながり・?v= の そろい
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkMap } from '../check-data.mjs';
import { GAME, importmapLines, readGame, scriptFiles, stripComments } from '../lib/files.mjs';
import { KANJI_G1, KANJI_G2 } from '../../pipeline/lib/kanji.mjs';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { CHARS } from '../../../machitore/js/characters.js';

test('日本・世界の データが 決まりに 合う（つながり・ふりがな・旬・重なり）', () => {
  for (const D of [japan, world]) assert.deepEqual(checkMap(D).err, [], D.id);
});

test('地図の 形・国旗・顔の 絵が、ぜんぶ ある', () => {
  for (const D of [japan, world]) {
    const geo = JSON.stringify(JSON.parse(readGame(`data/geo-${D.id}.json`)));
    assert.ok(geo.length > 10000);
  }
  for (const a of world.areas) assert.ok(fs.existsSync(path.join(GAME, `img/flags/${a.iso2}.svg`)), `国旗：${a.id}`);
  for (const c of Object.keys(CHARS)) assert.ok(fs.existsSync(path.join(GAME, `img/face_${c}.webp`)), `顔：${c}`);
});

// 画面の 文：1・2年生の 漢字だけ そのまま。ほかは {漢字|かな}（大人むけの 文 ADULT と、数の 億・兆は のぞく）
test('画面の 文に、ふりがなの ない むずかしい 漢字が ない', () => {
  const ok = new Set([...KANJI_G1, ...KANJI_G2, ...'億兆']);
  const ng = [];
  for (const f of ['js/config.js', 'js/characters.js', 'js/main.js', 'js/rules', 'js/play', 'js/ui', 'js/save']) {
    for (const file of f.endsWith('.js') ? [f] : scriptFiles(f)) {
      if (file === 'js/play/play-log.js') continue; // 大人向けの文だけ
      stripComments(readGame(file))
        .replace(/<p class="adult">.*?<\/p>/g, '')
        .replace(/const ADULT =[\s\S]*?;\n/, (t) => t.replace(/[^\n]/g, ''))
        .split('\n')
        .forEach((line, i) => {
          const text = line
            .replace(/\/\[[^\]]*\]\$\//g, '')
            .replace(/\{[^|{}`'$]+\|[^|{}`'$]+\}/g, '')
            .replace(/<ruby>.*?<\/ruby>/g, '')
            .replace(/new Error\(.*/, '')
            .replace(/吉/g, '') // おみくじ。画面では cards.js がふりがなを付ける
            .replace('国旗：flag-icons', '');
          for (const c of text) if (/[\u4e00-\u9fff]/.test(c) && !ok.has(c)) ng.push(`${file}:${i + 1} ${c}`);
        });
    }
  }
  assert.deepEqual(ng, []);
});

test('?v= が そろって いる・よび出す ファイルが ある', () => {
  const html = readGame('index.html');
  const v = [...html.matchAll(/\?v=([\w-]+)/g)].map((m) => m[1]);
  assert.ok(v.length >= 2);
  assert.equal(new Set(v).size, 1, v.join());
  assert.ok(
    html.includes(importmapLines(v[0]).join(',\n')),
    'node tools/machitore/version.mjs で importmap を合わせる',
  );
  for (const f of [...scriptFiles('js'), ...scriptFiles('data')]) {
    for (const m of readGame(f).matchAll(/from '(\.[^']+)'/g)) {
      assert.ok(fs.existsSync(path.join(GAME, path.dirname(f), m[1])), `${f} → ${m[1]}`);
    }
  }
});
