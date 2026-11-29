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

export const sfx = {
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
