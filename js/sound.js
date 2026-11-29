// 効果音（素材ファイルは使わず、その場で音を作る）
let ctx = null;

export function initSound() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

// ノイズ（シャッ・ザーッという音）を、フィルターで色づけして鳴らす
let noiseBuf = null;
function noise(dur, vol, f0, f1, q = 1, type = 'bandpass', delay = 0) {
  if (!ctx) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t, Math.random() * 0.5); src.stop(t + dur);
}

export const sfx = {
  step: (vol = 1) => noise(0.06, 0.05 * vol, 700, 300, 0.8, 'lowpass'),
  squeak: () => { tone(2300, 0.08, 'sine', 0.05, 800); tone(3100, 0.05, 'sine', 0.025, -600); },
  // 掛け声「ハッ！」（pitch：キャラごとの声の高さ）
  voice: (pitch = 1) => { noise(0.17, 0.16, 1100 * pitch, 700 * pitch, 4); tone(230 * pitch, 0.13, 'sawtooth', 0.05, -70 * pitch); },
  // 観客：拍手と歓声
  crowd: (level = 1) => {
    noise(1.2 * level + 0.4, 0.06 * level, 1500, 900, 0.5);
    for (let i = 0; i < 26 * level; i++) noise(0.03, 0.05, 2400, 1800, 2, 'bandpass', Math.random() * (0.9 + level * 0.5));
  },
  hit: (power = 0.5) => { tone(420 + power * 260, 0.08, 'triangle', 0.35, -200); tone(1600, 0.03, 'square', 0.06); },
  bounce: () => tone(150, 0.12, 'sine', 0.25, -60),
  net: () => tone(110, 0.25, 'sawtooth', 0.12, -40),
  win: () => { tone(660, 0.15, 'triangle', 0.25); setTimeout(() => tone(990, 0.25, 'triangle', 0.25), 110); },
  lose: () => { tone(330, 0.2, 'triangle', 0.2); setTimeout(() => tone(247, 0.3, 'triangle', 0.2), 150); },
  perfect: () => tone(1320, 0.12, 'sine', 0.15),
  chance: () => { tone(988, 0.1, 'triangle', 0.2); setTimeout(() => tone(1319, 0.16, 'triangle', 0.22), 90); },
  dive: () => tone(220, 0.22, 'sawtooth', 0.1, -140),
  tick: () => tone(880, 0.05, 'sine', 0.2),
  pon: () => { tone(1320, 0.14, 'sine', 0.28); tone(660, 0.14, 'triangle', 0.12); },
  special: () => { tone(300, 0.5, 'sawtooth', 0.12, 1200); tone(1500, 0.4, 'triangle', 0.2, -600); },
};
