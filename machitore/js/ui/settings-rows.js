// 設定の行。タイトルの「せってい」と、対戦中のメニューの両方で使う
// {漢字|かな} のまま返すので、画面に出す所で ruby() か htmlToElement() を通す
import { setSetting } from '../save/settings.js';
import { sfx } from '../sound/effects.js';
import { volume, setVolume } from '../sound/output.js';
import { VOICE, canSpeak, speak, hush } from '../sound/voice.js';
import { segmentButtons } from './segment-buttons.js';

// ---------- 選べる値 ----------
// コマと演出の速さ（倍率）
export const SPEED_OPTIONS = [
  [0.7, 'ゆっくり'],
  [1, 'ふつう'],
  [1.6, 'はやい'],
  [2.6, 'ビュン！'],
];
const CPU_SPEED_OPTIONS = [
  ['same', '見る'],
  ['fast', '早おくり'],
  ['skip', 'とばす'],
];
// CPU の番では、上の速さにこの倍率を掛ける
export const CPU_SPEED_RATE = { same: 1, fast: 2, skip: 12 };
const SCENE_OPTIONS = [
  ['full', 'ぜんぶ'],
  ['short', 'みじかく'],
];
const GUIDE_OPTIONS = [
  ['auto', 'おまかせ'],
  ['on', '出す'],
  ['off', '出さない'],
];
const TUNE_OPTIONS = [
  ['area', 'ちほうの {曲|きょく}'],
  ['usual', 'いつもの {曲|きょく}'],
];
const GRAPHICS_OPTIONS = [
  ['auto', 'おまかせ'],
  ['light', 'かるい'],
];
const VOLUME_OPTIONS = [
  [0, 'なし'],
  [0.4, '小'],
  [0.7, '中'],
  [1, '大'],
];

// ---------- 行の HTML ----------
export function optionRow(label, note, buttons) {
  const noteHTML = note ? `<small>${note}</small>` : '';
  return `<div class="opt"><span>${label}${noteHTML}</span>${buttons}</div>`;
}

// 引数の settings は save/profile.js の settings() の値
export const paceRows = (settings) =>
  [
    optionRow(
      'すすむ はやさ',
      'コマ・文字・えんしゅつの はやさ。{遊|あそ}びながら ⏩でも かえられる',
      segmentButtons('pace', SPEED_OPTIONS, settings.pace),
    ),
    optionRow('CPUの 番', 'とばす：けっかだけ 見る', segmentButtons('cpu', CPU_SPEED_OPTIONS, settings.cpu)),
    optionRow(
      'えんしゅつ',
      'みじかく：せつめいや お{祝|いわ}いを すばやく',
      segmentButtons('scene', SCENE_OPTIONS, settings.scene),
    ),
  ].join('');

// 保存される値は、選ぶまでは false で、「おまかせ」と同じ意味。true は「出す」と同じ
const GUIDE_FROM_BOOLEAN = { true: 'on', false: 'auto' };
export const guideRow = ({ guide }) =>
  optionRow(
    '道あんない',
    'もくてきちに 近づく 道に ⭐を 出す',
    segmentButtons('guide', GUIDE_OPTIONS, GUIDE_FROM_BOOLEAN[guide] ?? guide),
  );

export const voiceRow = (settings) =>
  optionRow(
    'よみ上げ',
    canSpeak() ? '文を 声で 読む。この きかいに 入って いる 声を {使|つか}う' : 'この きかいでは つかえない',
    segmentButtons('voice', VOICE, settings.voice),
  );

export const tuneRow = (settings) =>
  optionRow(
    '{遊|あそ}びの {曲|きょく}',
    'ちほうの {曲|きょく}：まわる {場所|ばしょ}で {曲|きょく}が かわる',
    segmentButtons('tune', TUNE_OPTIONS, settings.tune),
  );

export const graphicsRow = (settings) =>
  optionRow(
    '{画質|がしつ}',
    'おまかせ：おそい ときは じどうで かるく する',
    segmentButtons('gfx', GRAPHICS_OPTIONS, settings.gfx),
  );

export function volumeRows() {
  const { music, sfx: effects } = volume();
  return [
    optionRow('おんがく', '', segmentButtons('music', VOLUME_OPTIONS, nearestVolume(music))),
    optionRow('こうかおん', '', segmentButtons('sfx', VOLUME_OPTIONS, nearestVolume(effects))),
  ].join('');
}

// 音量は選択肢にない値でも保存されていることがあるので、いちばん近い選択肢に印を付ける
const nearestVolume = (value) =>
  VOLUME_OPTIONS.map(([option]) => option).reduce((nearest, option) =>
    Math.abs(option - value) < Math.abs(nearest - value) ? option : nearest,
  );

// ---------- 保存 ----------
// 音量の行なら変えて true を返す。効果音は、変えた大きさで1つ鳴らす
export function changeVolume(key, value) {
  if (key !== 'music' && key !== 'sfx') return false;
  setVolume(key, Number(value));
  if (key === 'sfx') sfx.coin(2);
  return true;
}

// 音量のほかの行を保存する。読み上げは、選んだ声で例を読む
export function saveOption(key, value) {
  setSetting(key, key === 'pace' ? Number(value) : value);
  if (key !== 'voice') return;
  if (value === 'off') hush();
  else speak('こんな ふうに 読むよ', value);
}
