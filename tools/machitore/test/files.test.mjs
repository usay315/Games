// ゲームのファイルのテスト。画面の文の漢字と数、読みこむファイルのつながりと向き、?v= の値
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KANJI_G1, KANJI_G2 } from '../../pipeline/lib/kanji.mjs';
import { GAME, importmapLines, readGame, scriptFiles, stripComments } from '../lib/files.mjs';
import { MAPS } from '../lib/maps.mjs';

const { japan, world } = MAPS;
const SCREEN_TEXT_FILES = [
  'js/config.js',
  'js/characters.js',
  'js/main.js',
  ...['js/rules', 'js/play', 'js/ui', 'js/save'].flatMap((folder) => scriptFiles(folder)),
];
// 大人だけが読む文のファイル
const ADULT_ONLY_FILES = ['js/save/play-log.js'];

// 大人向けの文を消す。遊び方の画面の ADULT と、速さの計測の結果をコピーする文（speedText）。
// 行の番号が変わらないように、改行は残す
const blank = (text) => text.replace(/[^\n]/g, '');
const removeAdultText = (code) =>
  code
    .replace(/<p class="adult">.*?<\/p>/g, '')
    .replace(/const ADULT =[\s\S]*?;\n/, blank)
    .replace(/export function speedText\([\s\S]*?\n\}\n/, blank);

// ふりがなの付いた漢字と、画面に出ない文字を消す
const removeAllowedText = (line) =>
  line
    .replace(/\/\[[^\]]*\]\$\//g, '') // 漢字の範囲を書いた正規表現
    .replace(/\{[^|{}`'$]+\|[^|{}`'$]+\}/g, '')
    .replace(/<ruby>.*?<\/ruby>/g, '')
    .replace(/new Error\(.*/, '')
    .replace(/吉/g, '') // おみくじ。画面では cards.js がふりがなを付ける
    .replace('国旗：flag-icons', '');

test('画面の文で、ふりがなを付けずに使う漢字は、1・2年生で習う字と「億」「兆」だけ', () => {
  const allowed = new Set([...KANJI_G1, ...KANJI_G2, ...'億兆']);
  const problems = [];
  for (const file of SCREEN_TEXT_FILES) {
    if (ADULT_ONLY_FILES.includes(file)) continue;
    const lines = removeAdultText(stripComments(readGame(file))).split('\n');
    lines.forEach((line, i) => {
      for (const letter of removeAllowedText(line)) {
        if (/[\u4e00-\u9fff]/.test(letter) && !allowed.has(letter)) problems.push(`${file}:${i + 1} ${letter}`);
      }
    });
  }
  assert.deepEqual(problems, []);
});

test('画面の文に書いたまちと国の数は、データの数と同じ', () => {
  const screens = scriptFiles('js/ui').map(readGame).join('\n');
  assert.ok(screens.includes(`${japan.towns.length}の まち`));
  assert.ok(screens.includes(`${world.areas.length}の 国`));
  assert.ok(screens.includes(`${world.towns.length}の まち`));
});

test('index.html の ?v= は全部同じ値で、importmap にゲームのファイルが全部ある', () => {
  const html = readGame('index.html');
  const versions = [...html.matchAll(/\?v=([\w-]+)/g)].map(([, version]) => version);
  assert.ok(versions.length >= 2);
  assert.equal(new Set(versions).size, 1, versions.join());
  assert.ok(
    html.includes(importmapLines(versions[0]).join(',\n')),
    '「node tools/machitore/version.mjs」で importmap を合わせる',
  );
});

test('import で読むファイルが全部ある', () => {
  for (const file of [...scriptFiles('js'), ...scriptFiles('data')]) {
    for (const [, target] of readGame(file).matchAll(/from '(\.[^']+)'/g)) {
      assert.ok(fs.existsSync(path.join(GAME, path.dirname(file), target)), `${file} → ${target}`);
    }
  }
});

// フォルダごとの、読んではいけないフォルダ。理由は docs/machitore/architecture.md の「読む向き」
const FORBIDDEN_IMPORTS = {
  'js/rules': ['js/play/', 'js/scene/', 'js/ui/', 'js/sound/', 'js/save/', 'three'],
  'js/save': ['js/play/', 'js/scene/', 'js/ui/', 'js/sound/', 'three'],
  'js/sound': ['js/play/', 'js/scene/', 'js/ui/', 'js/rules/', 'three'],
  'js/scene': ['js/play/', 'js/ui/'],
  'js/ui': ['js/play/', 'js/scene/', 'three'],
};

test('フォルダの間の読む向きが守られている', () => {
  for (const [folder, forbidden] of Object.entries(FORBIDDEN_IMPORTS)) {
    for (const file of scriptFiles(folder)) {
      for (const [, target] of readGame(file).matchAll(/^(?:import|export)[^;]*? from '([^']+)'/gm)) {
        const resolved = target.startsWith('.') ? path.posix.join(path.posix.dirname(file), target) : target;
        const problem = forbidden.find((prefix) => resolved.startsWith(prefix));
        assert.equal(problem, undefined, `${file} → ${target}`);
      }
    }
  }
});
