// その場で作る曲と、読み上げの文のテスト
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SEASON_STYLES, TUNES, composeTune, seasonOf } from '../../../machitore/js/sound/tunes.js';
import { toSpeechText } from '../../../machitore/js/sound/voice.js';
import { MAPS } from '../lib/maps.mjs';

// 音の始まりが曲の長さに収まり、高さ（MIDI の番号）が楽器で出せる範囲にあるか。高さのない音は打楽器
const isPlayable = (note, length) => note.t >= 0 && note.t < length && (!note.m || (note.m >= 24 && note.m <= 100));

test('日本の地方と世界の州の全部に曲があり、どれも15〜60秒で、音が曲の長さに収まる', () => {
  for (const mapData of Object.values(MAPS)) {
    for (const region of mapData.regions) assert.ok(TUNES[region.id], region.id);
  }
  for (const id of Object.keys(TUNES)) {
    const { len: length, notes } = composeTune(id);
    assert.ok(length > 15 && length < 60, `${id} は ${length}秒`);
    assert.ok(notes.length > 60);
    assert.ok(
      notes.every((note) => isPlayable(note, length)),
      id,
    );
  }
});

test('どの曲も、4つの季節ごとに音が足されて、長さはほとんど変わらない', () => {
  assert.deepEqual([3, 6, 9, 12].map(seasonOf), ['spring', 'summer', 'autumn', 'winter']);
  for (const id of Object.keys(TUNES)) {
    const base = composeTune(id);
    for (const season of Object.keys(SEASON_STYLES)) {
      const { len: length, notes } = composeTune(`${id}:${season}`);
      assert.ok(notes.length > base.notes.length, `${id} ${season}`);
      assert.ok(length > 14 && length < 62, `${id} ${season} は ${length}秒`);
      assert.ok(
        notes.every((note) => isPlayable(note, length)),
        `${id} ${season}`,
      );
    }
  }
});

test('読み上げでは、ふりがなの付いた漢字をかなで読み、絵文字とタグを読まない', () => {
  assert.equal(toSpeechText('{次|つぎ}の さいころ 🎲'), 'つぎのさいころ');
  assert.equal(toSpeechText('<b>青</b>の マス'), '青、のマス');
  assert.doesNotMatch(toSpeechText('<ruby>県<rt>けん</rt></ruby>の {名物|めいぶつ}<br>りんご'), /[<>{}|]/);
});
