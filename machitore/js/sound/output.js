// 音の出口。Web Audio の準備と、曲、効果音それぞれの音量
import { store } from '../save/storage.js';

// context が null の間は、まだ音を出せない。ブラウザは、画面に触るまで音を出すのを許さないため
export const output = { context: null, music: null, effects: null };

// 設定の画面で選ぶ音量（0〜1）
const volumes = { music: 0.7, sfx: 1, ...store.get('volume', {}) };
export const volume = () => ({ ...volumes });

// kind は music か sfx。小さい音量でも違いが分かるように、2乗して使う
export function setVolume(kind, value) {
  volumes[kind] = value;
  store.set('volume', volumes);
  if (!output.context) return;
  output.music.gain.value = 0.5 * volumes.music ** 2;
  output.effects.gain.value = volumes.sfx ** 2;
}

// 音を出す準備をする。初めての呼び出しで準備できたら true を返す
export function openOutput() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (output.context || !AudioContext) return false;
  const context = new AudioContext();
  // 音が重なっても割れないように、大きい音をおさえる
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 4;
  const master = context.createGain();
  master.gain.value = 0.9;
  master.connect(compressor);
  compressor.connect(context.destination);
  output.context = context;
  output.music = context.createGain();
  output.effects = context.createGain();
  output.music.connect(master);
  output.effects.connect(master);
  setVolume('music', volumes.music);
  document.addEventListener('visibilitychange', pauseWhileHidden);
  return true;
}

// 別のアプリやタブに移っている間は、音を止める
function pauseWhileHidden() {
  if (document.hidden) output.context.suspend();
  else output.context.resume();
}
