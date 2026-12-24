// 効果音。その場で作る音と、録音（sound.js の playSound）を組み合わせる。
// 録音をまだ読んでいないときや、読めなかったときは、作った音だけで鳴らす
import { output } from './output.js';
import { playSound } from './sound.js';

const SILENCE = 0.0008; // 指数で下げるときの行き先。0 は指定できない

// 決まった高さの音を鳴らす。delay は今から鳴り始めるまで、duration は長さ（秒）。endFrequency を渡すと、高さがそこまで変わる
function playTone(frequency, delay, duration, { type = 'triangle', gain = 0.25, endFrequency = null } = {}) {
  const { context, effects } = output;
  if (!context) return;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  const start = context.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(gain, start + 0.008);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, start + duration);
  oscillator.connect(envelope);
  envelope.connect(effects);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

// 音を interval 秒おきに順に鳴らす
function playNotes(frequencies, interval, duration, { delay = 0, ...options } = {}) {
  frequencies.forEach((frequency, i) => playTone(frequency, delay + i * interval, duration, options));
}

// 雑音を鳴らす。frequency のまわりの高さだけを通し、q が大きいほど幅がせまい
function playNoise(delay, duration, { gain, frequency, q = 1 }) {
  const { context, effects } = output;
  if (!context) return;
  const length = Math.ceil(context.sampleRate * duration);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const source = context.createBufferSource();
  const bandpass = context.createBiquadFilter();
  const level = context.createGain();
  source.buffer = buffer;
  bandpass.type = 'bandpass';
  bandpass.frequency.value = frequency;
  bandpass.Q.value = q;
  level.gain.value = gain;
  source.connect(bandpass);
  bandpass.connect(level);
  level.connect(effects);
  source.start(context.currentTime + delay);
}

// ---------- 出発の音 ----------

// 旅のきっぷで取りかえた出発の音（save/tickets.js の品物の id）。空文字なら汽笛
let hornId = '';
export const setHorn = (id) => {
  hornId = id || '';
};

const HORNS = {
  'h-horn': () => {
    const notes = [
      [523, 0, 0.16],
      [659, 0.16, 0.16],
      [784, 0.32, 0.5],
    ];
    for (const [frequency, delay, duration] of notes) {
      playTone(frequency, delay, duration, { type: 'sawtooth', gain: 0.07 });
      playTone(frequency * 1.5, delay, duration, { type: 'square', gain: 0.03 });
    }
  },
  'h-bell': () => {
    for (let i = 0; i < 6; i++) playTone(1760 + (i % 2) * 220, i * 0.09, 0.32, { type: 'sine', gain: 0.13 });
  },
  'h-song': () => playNotes([784, 659, 784, 1047, 988, 1047], 0.13, 0.26, { gain: 0.17 }),
};

// 汽笛。3つの音の和音を、短く、長くの順に鳴らす
function playSteamWhistle() {
  const chord = [
    [740, 0.1],
    [932, 0.09],
    [1109, 0.06],
  ];
  for (const [frequency, gain] of chord) {
    playTone(frequency, 0, 0.2, { type: 'square', gain: gain * 0.6 });
    playTone(frequency, 0.26, 0.45, { type: 'square', gain: gain * 0.6 });
  }
}

// ---------- 効果音の一覧 ----------

// ドから、1オクターブ半上のソまで（Hz）
const MAJOR_SCALE = [523, 587, 659, 698, 784, 880, 988, 1047, 1175, 1319, 1397, 1568];

export const sfx = {
  // ボタン
  tap() {
    if (!playSound('ui_tap', { gain: 0.5 })) playTone(700, 0, 0.06);
  },
  ok() {
    if (!playSound('ui_ok', { gain: 0.6 })) playTone(880, 0, 0.1);
  },
  back() {
    if (!playSound('ui_back', { gain: 0.5 })) playTone(440, 0, 0.1);
  },
  toggle() {
    if (!playSound('ui_toggle', { gain: 0.5 })) playTone(600, 0, 0.06);
  },
  pop() {
    playTone(620, 0, 0.09, { endFrequency: 1200, gain: 0.16 });
  },

  // さいころと移動
  dice() {
    for (let i = 0; i < 9; i++) {
      const delay = i * 0.075 + Math.random() * 0.02;
      playNoise(delay, 0.05, { gain: 0.32, frequency: 1500 + Math.random() * 1700, q: 3 });
    }
  },
  diceHit() {
    playNoise(0, 0.12, { gain: 0.5, frequency: 700 });
    playSound('just', { gain: 0.45 });
  },
  // 1マス進むごとに1音ずつ上がるので、何マス進んだかが音でも分かる
  step(stepIndex) {
    playTone(MAJOR_SCALE[stepIndex % MAJOR_SCALE.length], 0, 0.11, { gain: 0.13 });
    playNoise(0, 0.05, { gain: 0.1, frequency: 1500 });
  },
  whistle() {
    const playHorn = HORNS[hornId] || playSteamWhistle;
    playHorn();
  },
  fly() {
    playSound('ui_swoosh', { gain: 0.7 });
    playTone(220, 0, 1.1, { type: 'sawtooth', gain: 0.05, endFrequency: 520 });
  },
  arrive() {
    playSound('fever_start', { gain: 0.7 });
    playSound('point_jingle', { gain: 0.6 });
  },

  // お金と店
  coin(count = 3) {
    for (let i = 0; i < count; i++) {
      playTone(1319 + i * 90, i * 0.07, 0.1, { type: 'square', gain: 0.06 });
      playTone(1760 + i * 90, i * 0.07 + 0.035, 0.18, { type: 'square', gain: 0.06 });
    }
  },
  lose() {
    playTone(420, 0, 0.18, { endFrequency: 300, gain: 0.2 });
    playTone(300, 0.17, 0.32, { endFrequency: 170, gain: 0.2 });
  },
  build() {
    for (const delay of [0, 0.11, 0.22]) playNoise(delay, 0.06, { gain: 0.4, frequency: 900, q: 2 });
    playNotes([659, 880, 1319], 0.07, 0.2, { delay: 0.3, gain: 0.17 });
  },
  sold() {
    playTone(988, 0, 0.1, { gain: 0.12 });
    playTone(784, 0.09, 0.16, { gain: 0.12 });
  },

  // クイズ
  right() {
    playNotes([784, 988, 1175, 1568], 0.085, 0.24, { gain: 0.2 });
  },
  wrong() {
    playTone(230, 0, 0.18, { type: 'sawtooth', gain: 0.09 });
    playTone(190, 0.2, 0.34, { type: 'sawtooth', gain: 0.09 });
  },

  // カプセル
  capsule() {
    playSound('capsule_crank', { gain: 0.7 });
  },
  open() {
    if (!playSound('capsule_open', { gain: 0.7 })) sfx.right();
  },
  shield() {
    playSound('just', { gain: 0.6 });
    playTone(1047, 0, 0.4, { gain: 0.14 });
  },

  // カラッポン
  pest() {
    playNotes([392, 370, 349, 262], 0.13, 0.2, { type: 'square', gain: 0.09 });
  },
  giga() {
    playSound('boss_siren', { gain: 0.5 });
  },
  bite() {
    playNoise(0, 0.07, { gain: 0.6, frequency: 420 });
    playNoise(0.24, 0.09, { gain: 0.6, frequency: 380 });
    playTone(160, 0.24, 0.16, { type: 'square', gain: 0.12, endFrequency: 90 });
  },
  touch() {
    playTone(500, 0, 0.12, { endFrequency: 1300, gain: 0.22 });
    playNoise(0.1, 0.1, { gain: 0.4, frequency: 1100 });
  },

  // 月ごとの出来事
  month() {
    playTone(988, 0, 0.12, { gain: 0.1 });
    playTone(1319, 0.1, 0.2, { gain: 0.1 });
  },
  news() {
    playNotes([784, 784, 1047], 0.14, 0.18, { type: 'square', gain: 0.06 });
  },
  fest() {
    for (const delay of [0, 0.18, 0.36, 0.45, 0.54]) {
      playNoise(delay, 0.12, { gain: 0.6, frequency: 170, q: 2 });
      playTone(120, delay, 0.14, { gain: 0.3, endFrequency: 70 });
    }
  },
  wind() {
    for (let i = 0; i < 6; i++) playNoise(i * 0.16, 0.5, { gain: 0.16, frequency: 380 + (i % 3) * 180, q: 0.7 });
  },
  rainbow() {
    playNotes([523, 659, 784, 988, 1175, 1319, 1568], 0.07, 0.3, { gain: 0.12 });
  },
  friend() {
    playNotes([659, 784, 1047, 784, 1319], 0.1, 0.2, { gain: 0.17 });
  },

  // お祝いと演出
  star() {
    if (!playSound('fever_bonus', { gain: 0.6 })) sfx.right();
  },
  special() {
    if (!playSound('tower_up', { gain: 0.6 })) sfx.right();
  },
  // 目的地を選ぶルーレット。isLast は、止まるときの音
  spin(tickIndex, isLast) {
    if (isLast) playTone(1319, 0, 0.4, { gain: 0.2 });
    else playTone(880 + (tickIndex % 2) * 110, 0, 0.05, { type: 'square', gain: 0.05 });
  },
};
