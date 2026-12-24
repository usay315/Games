// 楽譜（tunes.js）を、くり返し流せる音の波形にする。
// 地方の曲を初めて流すときに1回だけ書き出すので、遊んでいる間の負担にならない
import { composeTune } from './tunes.js';

const SAMPLE_RATE = 32000;
const TAIL_SECONDS = 1.2; // 曲の終わりのあとまで続く響きの長さ
// 録音の BGM（二乗平均で 0.07〜0.08）と同じ大きさにそろえる。最大の振幅は 0.92 まで
const TARGET_LOUDNESS = 0.07;
const MAX_PEAK = 0.92;
const SILENCE = 0.0006; // 指数で下げるときの行き先。0 は指定できない

// AudioBuffer を返す
export async function renderTune(tuneId) {
  const { len, notes } = composeTune(tuneId);
  const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const context = new OfflineContext(1, Math.ceil((len + TAIL_SECONDS) * SAMPLE_RATE), SAMPLE_RATE);
  const instruments = createInstruments(createSynthesizer(context, createOutput(context)));
  for (const note of notes) {
    const frequency = 440 * 2 ** ((note.m - 69) / 12);
    instruments[note.k](frequency, note.t, note.d, note.v);
  }
  const rendered = await startRendering(context);
  const loop = wrapTail(context, rendered, Math.floor(len * SAMPLE_RATE));
  matchLoudness(loop.getChannelData(0));
  return loop;
}

// 古い Safari の startRendering は Promise を返さず、oncomplete だけで知らせる
function startRendering(context) {
  return new Promise((resolve, reject) => {
    context.oncomplete = (event) => resolve(event.renderedBuffer);
    context.startRendering()?.then?.(resolve, reject);
  });
}

function createOutput(context) {
  const output = context.createGain();
  output.gain.value = 0.55;
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5200;
  output.connect(lowpass);
  lowpass.connect(context.destination);
  return output;
}

// 楽器のもとになる、2つの鳴らし方
function createSynthesizer(context, output) {
  const noise = createNoise(context);

  // 決まった高さの音。sustain が 0 なら鳴らしてすぐ弱まり、0 でなければその割合まで弱めながらのばす
  function playTone(type, frequency, start, duration, volume, { attack, endFrequency = null, sustain = 0 }) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    if (sustain) {
      envelope.gain.setValueAtTime(volume * sustain, start + Math.max(attack, duration * 0.7));
      envelope.gain.linearRampToValueAtTime(0, start + duration);
    } else {
      envelope.gain.exponentialRampToValueAtTime(SILENCE, start + duration);
    }
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  // 雑音を短く切った音。frequency のまわりだけを通す
  function playNoise(start, duration, frequency, volume, q = 1) {
    const source = context.createBufferSource();
    const bandpass = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    bandpass.type = 'bandpass';
    bandpass.frequency.value = frequency;
    bandpass.Q.value = q;
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + duration);
    source.connect(bandpass);
    bandpass.connect(envelope);
    envelope.connect(output);
    source.start(start);
    source.stop(start + duration);
  }

  return { playTone, playNoise };
}

// 楽器ごとの、音を1つ鳴らす関数。引数は (高さ Hz, 始まり 秒, 長さ 秒, 強さ)
function createInstruments({ playTone, playNoise }) {
  return {
    flute(frequency, start, duration, volume) {
      playTone('sine', frequency, start, duration, 0.2 * volume, { attack: 0.05, sustain: 0.9 });
      playTone('triangle', frequency * 2, start, duration, 0.03 * volume, { attack: 0.06, sustain: 0.8 });
    },
    reed(frequency, start, duration, volume) {
      playTone('triangle', frequency, start, duration, 0.16 * volume, { attack: 0.03, sustain: 0.9 });
      playTone('sine', frequency * 3, start, duration, 0.025 * volume, { attack: 0.03, sustain: 0.9 });
    },
    koto(frequency, start, duration, volume) {
      playTone('triangle', frequency, start, Math.max(duration, 0.9), 0.22 * volume, { attack: 0.004 });
      playTone('sine', frequency * 2, start, 0.5, 0.07 * volume, { attack: 0.004 });
    },
    // 三味線
    shami(frequency, start, duration, volume) {
      playTone('triangle', frequency, start, Math.max(duration * 0.8, 0.4), 0.22 * volume, { attack: 0.003 });
      playTone('square', frequency, start, 0.12, 0.03 * volume, { attack: 0.003 });
      playNoise(start, 0.03, 2600, 0.1 * volume);
    },
    pluck(frequency, start, duration, volume) {
      playTone('triangle', frequency, start, Math.max(duration, 0.6), 0.22 * volume, { attack: 0.004 });
      playTone('sine', frequency * 3, start, 0.2, 0.04 * volume, { attack: 0.004 });
    },
    bell(frequency, start, duration, volume) {
      playTone('sine', frequency, start, Math.max(duration, 0.8), 0.2 * volume, { attack: 0.003 });
      playTone('sine', frequency * 4, start, 0.25, 0.04 * volume, { attack: 0.003 });
    },
    // 伴奏の和音と低音
    comp: (frequency, start, duration, volume) =>
      playTone('triangle', frequency, start, duration, 0.18 * volume, { attack: 0.008 }),
    bass: (frequency, start, duration, volume) =>
      playTone('sine', frequency, start, duration, 0.3 * volume, { attack: 0.01 }),
    // 打楽器。高さと長さは決まっているので、frequency と duration は使わない
    don: (frequency, start, duration, volume) =>
      playTone('sine', 120, start, 0.22, 0.3 * volume, { attack: 0.004, endFrequency: 62 }),
    pon: (frequency, start, duration, volume) =>
      playTone('sine', 260, start, 0.13, 0.14 * volume, { attack: 0.003, endFrequency: 190 }),
    tick: (frequency, start, duration, volume) => playNoise(start, 0.05, 5200, 0.07 * volume, 2),
    clap: (frequency, start, duration, volume) => playNoise(start, 0.09, 1500, 0.2 * volume, 1.2),
  };
}

// 0.2秒の雑音
function createNoise(context) {
  const buffer = context.createBuffer(1, SAMPLE_RATE * 0.2, SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

// 曲の終わりのあとの響きを、曲の頭に重ねる。くり返しのつなぎ目で音が切れなくなる
function wrapTail(context, rendered, length) {
  const source = rendered.getChannelData(0);
  const loop = context.createBuffer(1, length, SAMPLE_RATE);
  const samples = loop.getChannelData(0);
  samples.set(source.subarray(0, length));
  for (let i = length; i < source.length; i++) samples[i - length] += source[i];
  return loop;
}

function matchLoudness(samples) {
  let squareSum = 0;
  let peak = 0;
  for (const sample of samples) {
    squareSum += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const loudness = Math.sqrt(squareSum / samples.length);
  const gain = Math.min(TARGET_LOUDNESS / loudness, MAX_PEAK / peak);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}
