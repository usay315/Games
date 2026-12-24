// 録音の読みこみと再生、BGM の切りかえ。録音はテニスのゲームの assets/audio を使う。
// その場で作る音は、効果音が effects.js、地方の曲が tunes.js と tune-render.js
import { output, openOutput } from './output.js';
import { renderTune } from './tune-render.js';
import { TUNES } from './tunes.js';

export { sfx, setHorn } from './effects.js';
export { volume, setVolume } from './output.js';

// このファイルに付いた ?v= を音のファイルにも付け、古い音が使い回されるのを防ぐ
const VERSION_QUERY = new URL(import.meta.url).search;
const audioUrl = (file) => new URL(`../../../assets/audio/${file}`, import.meta.url).href + VERSION_QUERY;

// 使う録音の名前。tools/machitore/pack.mjs が、この KEYS と BGM の書き方を読んで音のファイルを集める
const KEYS = [
  'ui_tap',
  'ui_ok',
  'ui_back',
  'ui_toggle',
  'ui_swoosh',
  'capsule_crank',
  'capsule_open',
  'just',
  'point_jingle',
  'tower_up',
  'boss_siren',
  'fever_start',
  'fever_bonus',
];
const BGM = {
  menu: 'bgm/menu.mp3',
  play: 'bgm/match.mp3',
  last: 'bgm/matchpoint.mp3',
  giga: 'bgm/boss.mp3',
  win: 'bgm/victory.mp3',
};
const VARIANTS_PER_KEY = 2; // 1つの名前に録音がいくつもあるとき、読む数

// 画面に触ったときに呼ぶ。何度呼んでもよい
export function initSound() {
  if (openOutput()) {
    loadRecordings();
    if (wantedBgm) playBgm(wantedBgm);
  }
  if (output.context?.state === 'suspended') output.context.resume();
}

// ---------- 録音 ----------

const recordings = {}; // 名前から AudioBuffer の配列を引く表

async function loadRecordings() {
  try {
    const manifest = await (await fetch(audioUrl('manifest.json'))).json();
    const keys = KEYS.filter((key) => manifest[key]);
    await Promise.all(
      keys.map(async (key) => {
        const files = [manifest[key]].flat().slice(0, VARIANTS_PER_KEY);
        const buffers = await Promise.all(files.map((file) => loadAudio(file)));
        recordings[key] = buffers.filter(Boolean);
      }),
    );
  } catch {
    // 読めなかった録音は鳴らさない。作った音だけで遊べる
  }
}

// 読めなければ null を返す
async function loadAudio(file) {
  try {
    const response = await fetch(audioUrl(file));
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    return await new Promise((resolve) => {
      output.context.decodeAudioData(data, resolve, () => resolve(null));
    });
  } catch {
    return null;
  }
}

// 録音を鳴らす。まだ読んでいなければ、鳴らさずに false を返す
export function playSound(key, { gain = 0.7 } = {}) {
  const { context, effects } = output;
  const variants = recordings[key];
  if (!context || !variants?.length) return false;
  const variant = variants[Math.floor(Math.random() * variants.length)];
  const source = context.createBufferSource();
  const level = context.createGain();
  source.buffer = variant;
  // 同じ音が続いても単調にならないように、高さを少しずらす
  source.playbackRate.value = 0.98 + Math.random() * 0.04;
  level.gain.value = gain;
  source.connect(level);
  level.connect(effects);
  source.start();
  return true;
}

// ---------- BGM ----------

const AREA_PREFIX = 'area:';
const FADE_OUT_MS = 900;
const TUNES_KEPT = 5; // 書き出した地方の曲を残しておく数のめやす

let wantedBgm = null; // 流したい曲。読んでいる間に変わることがある
let playing = null; // 流れている曲。{ name, source, level }
const bgmBuffers = {}; // 読んだ曲、書き出した曲の AudioBuffer

// name は BGM の名前か、「area:地方の id:季節」。null なら止める
export async function playBgm(name) {
  if (wantedBgm === name && playing?.name === name) return;
  wantedBgm = name;
  if (!output.context) return;
  fadeOutBgm();
  if (!name) return;
  releaseBgmBuffers(name);
  const tuneId = name.startsWith(AREA_PREFIX) ? name.slice(AREA_PREFIX.length) : null;
  if (tuneId && !TUNES[tuneId.split(':')[0]]) return;
  try {
    bgmBuffers[name] ||= await (tuneId ? renderTune(tuneId) : loadAudio(BGM[name]));
  } catch {
    return;
  }
  // 読んでいる間に、別の曲が選ばれたか、同じ曲がもう流れ始めた
  if (wantedBgm !== name || !bgmBuffers[name] || playing?.name === name) return;
  startBgm(name);
}

function startBgm(name) {
  const { context, music } = output;
  const source = context.createBufferSource();
  const level = context.createGain();
  source.buffer = bgmBuffers[name];
  source.loop = name !== 'win';
  level.gain.value = 0;
  level.gain.setTargetAtTime(1, context.currentTime, 0.4);
  source.connect(level);
  level.connect(music);
  source.start();
  playing = { name, source, level };
}

function fadeOutBgm() {
  if (!playing) return;
  const { source, level } = playing;
  playing = null;
  level.gain.setTargetAtTime(0, output.context.currentTime, 0.25);
  setTimeout(() => {
    try {
      source.stop();
    } catch {
      // もう止まっている
    }
  }, FADE_OUT_MS);
}

// 曲のデータは大きいので、使わない曲を手放す。よく流す play と、地方の曲は少しだけ残す
function releaseBgmBuffers(nextName) {
  for (const name of Object.keys(bgmBuffers)) {
    if (name === nextName || name === 'play') continue;
    const mayKeep = name.startsWith(AREA_PREFIX) && Object.keys(bgmBuffers).length <= TUNES_KEPT;
    if (!mayKeep) delete bgmBuffers[name];
  }
}
