// データと 文の テスト：マップの 決まり・画面の 文の 漢字・ファイルの つながり・?v= の そろい
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMap } from '../check-data.mjs';
import { KANJI_G1, KANJI_G2 } from '../../pipeline/lib/kanji.mjs';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { CHARS } from '../../../machitore/js/chars.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const M = path.join(ROOT, 'machitore');
const read = (f) => fs.readFileSync(path.join(M, f), 'utf8');

test('日本・世界の データが 決まりに 合う（つながり・ふりがな・旬・重なり）', () => {
  for (const D of [japan, world]) assert.deepEqual(checkMap(D).err, [], D.id);
});

test('地図の 形・国旗・顔の 絵が、ぜんぶ ある', () => {
  for (const D of [japan, world]) {
    const geo = JSON.stringify(JSON.parse(read(`data/geo-${D.id}.json`)));
    assert.ok(geo.length > 10000);
  }
  for (const a of world.areas) assert.ok(fs.existsSync(path.join(M, `img/flags/${a.iso2}.svg`)), `国旗：${a.id}`);
  for (const c of Object.keys(CHARS)) assert.ok(fs.existsSync(path.join(M, `img/face_${c}.webp`)), `顔：${c}`);
});

// 画面の 文：1・2年生の 漢字だけ そのまま。ほかは {漢字|かな}（大人むけの 文 ADULT と、数の 億・兆は のぞく）
test('画面の 文に、ふりがなの ない むずかしい 漢字が ない', () => {
  const ok = new Set([...KANJI_G1, ...KANJI_G2, ...'億兆']);
  const ng = [];
  for (const f of ['config', 'items', 'chars', 'quiz', 'panels', 'play', 'screens', 'ui', 'main']) {
    read(`js/${f}.js`)
      .split('\n')
      .forEach((l, i) => {
        if (/^\s*\/\//.test(l) || l.startsWith('const ADULT')) return;
        const t = l
          .replace(/(^|[;{}\])\s,])\s*\/\/.*$/, '')
          .replace(/\/\*.*?\*\//g, '')
          .replace(/\/\[[^\]]*\]\$\//g, '')
          .replace(/\{[^|{}`'$]+\|[^|{}`'$]+\}/g, '')
          .replace("'<ruby>賞<rt>", '')
          .replace('国旗：flag-icons', '');
        for (const c of t) if (/[\u4e00-\u9fff]/.test(c) && !ok.has(c)) ng.push(`${f}.js:${i + 1} ${c}`);
      });
  }
  assert.deepEqual(ng, []);
});

test('?v= が そろって いる・よび出す ファイルが ある', () => {
  const html = read('index.html');
  const v = [...html.matchAll(/\?v=([\w-]+)/g)].map((m) => m[1]);
  assert.ok(v.length >= 2);
  assert.equal(new Set(v).size, 1, v.join());
  for (const f of fs.readdirSync(path.join(M, 'js'))) {
    for (const m of read(`js/${f}`).matchAll(/from '(\.\/[^']+)'/g)) {
      assert.ok(fs.existsSync(path.join(M, 'js', m[1])), `${f} → ${m[1]}`);
      assert.ok(html.includes(m[1].slice(2)), `index.html の importmap に ない：${m[1]}`);
    }
  }
});
