// 子どもの記録を端末の外に送らないことを、ゲームのコードの文字で確かめるテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { readGame, scriptFiles } from '../lib/files.mjs';

const SENDING_CODE = /sendBeacon|XMLHttpRequest|WebSocket|EventSource|geolocation|getUserMedia|method:\s*['"]POST/;

test('ゲームのコードに、外へ送る命令、位置を調べる命令、カメラとマイクを使う命令がない', () => {
  for (const file of scriptFiles('js')) assert.doesNotMatch(readGame(file), SENDING_CODE, file);
});

test('fetch で読むのは、ゲームと同じ場所にあるファイルだけ', () => {
  for (const file of scriptFiles('js')) {
    for (const [call, target] of readGame(file).matchAll(/fetch\(([^)]*)/g)) {
      assert.match(target, /import\.meta\.url|url|AUD\(/, `${file}: ${call}`);
      assert.doesNotMatch(target, /https?:/, `${file}: ${call}`);
    }
  }
});

test('遊びの記録、速さの計測、自由研究ノートのファイルは、通信する命令も外のアドレスも含まない', () => {
  for (const file of ['js/save/speed-results.js', 'js/save/play-log.js', 'js/ui/print/study-note.js']) {
    assert.doesNotMatch(readGame(file), /fetch\(|XMLHttp|sendBeacon|WebSocket|https?:/, file);
  }
});
