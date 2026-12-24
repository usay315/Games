// 録音した効果音の読みこみと再生
import { output } from './output.js';

export const VARIANTS_PER_KEY = 2; // 1つの名前に録音がいくつもあるとき、読む数
const recordings = {}; // 名前から AudioBuffer の配列を引く表

// audioUrl は、assets/audio の中のファイル名を URL にする関数。manifest.json は、名前からファイル名を引く表
export async function loadRecordings(keys, audioUrl) {
  try {
    const url = audioUrl('manifest.json');
    const manifest = await (await fetch(url)).json();
    await Promise.all(
      keys
        .filter((key) => manifest[key])
        .map(async (key) => {
          const files = [manifest[key]].flat().slice(0, VARIANTS_PER_KEY);
          const buffers = await Promise.all(files.map((file) => loadAudio(audioUrl(file))));
          recordings[key] = buffers.filter(Boolean);
        }),
    );
  } catch {
    // 読めなかった録音は鳴らさない。作った音だけで遊べる
  }
}

// 読めなければ null を返す
export async function loadAudio(url) {
  try {
    const response = await fetch(url);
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
