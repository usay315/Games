import { TUNES, renderTune } from './tunes.js';
// 音：テニスゲームの録音（../assets/audio）を使う分だけ読む＋その場で作る音（汽車・コイン・せいかいなど）
const V = new URL(import.meta.url).search;
const AUD = (f) => new URL(`../../../assets/audio/${f}`, import.meta.url).href + V;
const KEYS = [
  'ui_tap',
  'ui_ok',
  'ui_back',
  'ui_toggle',
  'ui_text',
  'ui_swoosh',
  'capsule_crank',
  'capsule_drop',
  'capsule_open',
  'just',
  'point_jingle',
  'tower_up',
  'boss_siren',
  'boss_down',
  'boss_hurt',
  'fever_start',
  'fever_bonus',
  'miracle',
  'special_charge',
];
const BGM = {
  menu: 'bgm/menu.mp3',
  play: 'bgm/match.mp3',
  last: 'bgm/matchpoint.mp3',
  giga: 'bgm/boss.mp3',
  win: 'bgm/victory.mp3',
};
let ctx = null;
let out;
let music;
let fx;
let man = null;
let bgm = null;
let want = null;
const B = {};
const buf = {};
const vol = (() => {
  try {
    return { music: 0.7, sfx: 1, ...JSON.parse(localStorage.getItem('machitore.volume') || '{}') };
  } catch {
    return { music: 0.7, sfx: 1 };
  }
})();
export const volume = () => ({ ...vol });
export function setVolume(k, v) {
  vol[k] = v;
  try {
    localStorage.setItem('machitore.volume', JSON.stringify(vol));
  } catch {}
  if (music) {
    music.gain.value = 0.5 * vol.music ** 2;
    fx.gain.value = vol.sfx ** 2;
  }
}
export function initSound() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = -14;
    c.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(c);
    c.connect(ctx.destination);
    music = ctx.createGain();
    fx = ctx.createGain();
    music.connect(out);
    fx.connect(out);
    setVolume('music', vol.music);
    (async () => {
      try {
        man = await (await fetch(AUD('manifest.json'))).json();
        await Promise.all(
          KEYS.filter((k) => man[k]).map(async (k) => {
            B[k] = (await Promise.all([].concat(man[k]).slice(0, 2).map(load))).filter(Boolean);
          }),
        );
      } catch {
        man = {};
      }
    })();
    if (want) playBgm(want);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
const load = async (f) => {
  try {
    const r = await fetch(AUD(f));
    if (!r.ok) return null;
    const ab = await r.arrayBuffer();
    return await new Promise((ok) => ctx.decodeAudioData(ab, ok, () => ok(null)));
  } catch {
    return null;
  }
};
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume();
});
export function playSound(k, { gain = 0.7, rate = 1 } = {}) {
  const l = B[k];
  if (!ctx || !l?.length) return false;
  const i = Math.floor(Math.random() * l.length);
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = l[i];
  s.playbackRate.value = rate * (0.98 + Math.random() * 0.04);
  g.gain.value = gain;
  s.connect(g);
  g.connect(fx);
  s.start();
  return true;
}
export async function playBgm(name) {
  if (want === name && bgm?.name === name) return;
  want = name;
  if (!ctx) return;
  const old = bgm;
  if (old) {
    bgm = null;
    old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => {
      try {
        old.s.stop();
      } catch {}
    }, 900);
  }
  if (!name) return;
  for (const k of Object.keys(buf)) {
    if (k !== name && k !== 'play' && !(k.startsWith('area:') && Object.keys(buf).length < 6)) delete buf[k];
  } // 曲は大きいので、使わない曲は手ばなす
  const area = name.startsWith('area:') && name.slice(5);
  if (area && !TUNES[area.split(':')[0]]) return;
  try {
    buf[name] ||= area ? await renderTune(area) : await load(BGM[name]);
  } catch {
    return;
  }
  if (want !== name || !buf[name] || bgm?.name === name) return;
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = buf[name];
  s.loop = name !== 'win';
  g.gain.value = 0;
  g.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
  s.connect(g);
  g.connect(music);
  s.start();
  bgm = { name, s, g };
}
// ---------- その場で作る音 ----------
function tone(f, t = 0, d = 0.14, { type = 'triangle', g = 0.25, to = null } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const a = ctx.createGain();
  const s = ctx.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f, s);
  if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
  a.gain.setValueAtTime(0, s);
  a.gain.linearRampToValueAtTime(g, s + 0.008);
  a.gain.exponentialRampToValueAtTime(0.0008, s + d);
  o.connect(a);
  a.connect(fx);
  o.start(s);
  o.stop(s + d + 0.02);
}
function noise(t = 0, d = 0.08, { g = 0.2, f = 2400, q = 1 } = {}) {
  if (!ctx) return;
  const n = Math.ceil(ctx.sampleRate * d);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const c = b.getChannelData(0);
  for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource();
  const fl = ctx.createBiquadFilter();
  const a = ctx.createGain();
  s.buffer = b;
  fl.type = 'bandpass';
  fl.frequency.value = f;
  fl.Q.value = q;
  a.gain.value = g;
  s.connect(fl);
  fl.connect(a);
  a.connect(fx);
  s.start(ctx.currentTime + t);
}
const DO = [523, 587, 659, 698, 784, 880, 988, 1047, 1175, 1319, 1397, 1568];
let horn = '';
export const setHorn = (id) => {
  horn = id || '';
};
export const sfx = {
  tap: () => playSound('ui_tap', { gain: 0.5 }) || tone(700, 0, 0.06),
  ok: () => playSound('ui_ok', { gain: 0.6 }) || tone(880, 0, 0.1),
  back: () => playSound('ui_back', { gain: 0.5 }) || tone(440, 0, 0.1),
  toggle: () => playSound('ui_toggle', { gain: 0.5 }) || tone(600, 0, 0.06),
  step: (i) => {
    tone(DO[i % DO.length], 0, 0.11, { g: 0.13 });
    noise(0, 0.05, { g: 0.1, f: 1500 });
  }, // 進むたびにドレミ（何マス進んだか音でも分かる）
  whistle: () => {
    if (horn === 'h-horn') {
      [
        [523, 0, 0.16],
        [659, 0.16, 0.16],
        [784, 0.32, 0.5],
      ].forEach(([f, t, d]) => {
        tone(f, t, d, { type: 'sawtooth', g: 0.07 });
        tone(f * 1.5, t, d, { type: 'square', g: 0.03 });
      });
      return;
    }
    if (horn === 'h-bell') {
      for (let i = 0; i < 6; i++) tone(1760 + (i % 2) * 220, i * 0.09, 0.32, { type: 'sine', g: 0.13 });
      return;
    }
    if (horn === 'h-song') {
      [784, 659, 784, 1047, 988, 1047].forEach((f, i) => tone(f, i * 0.13, 0.26, { g: 0.17 }));
      return;
    }
    for (const [f, g] of [
      [740, 0.1],
      [932, 0.09],
      [1109, 0.06],
    ]) {
      tone(f, 0, 0.2, { type: 'square', g: g * 0.6 });
      tone(f, 0.26, 0.45, { type: 'square', g: g * 0.6 });
    }
  },
  dice: () => {
    for (let i = 0; i < 9; i++) {
      noise(i * 0.075 + Math.random() * 0.02, 0.05, { g: 0.32, f: 1500 + Math.random() * 1700, q: 3 });
    }
  },
  diceHit: () => {
    noise(0, 0.12, { g: 0.5, f: 700 });
    playSound('just', { gain: 0.45 });
  },
  coin: (n = 3) => {
    for (let i = 0; i < n; i++) {
      tone(1319 + i * 90, i * 0.07, 0.1, { type: 'square', g: 0.06 });
      tone(1760 + i * 90, i * 0.07 + 0.035, 0.18, { type: 'square', g: 0.06 });
    }
  },
  lose: () => {
    tone(420, 0, 0.18, { to: 300, g: 0.2 });
    tone(300, 0.17, 0.32, { to: 170, g: 0.2 });
  },
  right: () => {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.085, 0.24, { g: 0.2 }));
  },
  wrong: () => {
    tone(230, 0, 0.18, { type: 'sawtooth', g: 0.09 });
    tone(190, 0.2, 0.34, { type: 'sawtooth', g: 0.09 });
  },
  build: () => {
    [0, 0.11, 0.22].forEach((t) => noise(t, 0.06, { g: 0.4, f: 900, q: 2 }));
    [659, 880, 1319].forEach((f, i) => tone(f, 0.3 + i * 0.07, 0.2, { g: 0.17 }));
  },
  star: () => {
    playSound('fever_bonus', { gain: 0.6 }) || sfx.right();
  },
  arrive: () => {
    playSound('fever_start', { gain: 0.7 });
    playSound('point_jingle', { gain: 0.6 });
  },
  capsule: () => {
    playSound('capsule_crank', { gain: 0.7 });
  },
  open: () => {
    playSound('capsule_open', { gain: 0.7 }) || sfx.right();
  },
  bite: () => {
    noise(0, 0.07, { g: 0.6, f: 420 });
    noise(0.24, 0.09, { g: 0.6, f: 380 });
    tone(160, 0.24, 0.16, { type: 'square', g: 0.12, to: 90 });
  },
  pest: () => {
    [392, 370, 349, 262].forEach((f, i) => tone(f, i * 0.13, 0.2, { type: 'square', g: 0.09 }));
  },
  giga: () => {
    playSound('boss_siren', { gain: 0.5 });
  },
  touch: () => {
    tone(500, 0, 0.12, { to: 1300, g: 0.22 });
    noise(0.1, 0.1, { g: 0.4, f: 1100 });
  },
  shield: () => {
    playSound('just', { gain: 0.6 });
    tone(1047, 0, 0.4, { g: 0.14 });
  },
  sold: () => {
    tone(988, 0, 0.1, { g: 0.12 });
    tone(784, 0.09, 0.16, { g: 0.12 });
  },
  rainbow: () => {
    [523, 659, 784, 988, 1175, 1319, 1568].forEach((f, i) => tone(f, i * 0.07, 0.3, { g: 0.12 }));
  },
  friend: () => {
    [659, 784, 1047, 784, 1319].forEach((f, i) => tone(f, i * 0.1, 0.2, { g: 0.17 }));
  },
  wind: () => {
    for (let i = 0; i < 6; i++) noise(i * 0.16, 0.5, { g: 0.16, f: 380 + (i % 3) * 180, q: 0.7 });
  },
  spin: (i, last) =>
    last ? tone(1319, 0, 0.4, { g: 0.2 }) : tone(880 + (i % 2) * 110, 0, 0.05, { type: 'square', g: 0.05 }),
  pop: () => {
    tone(620, 0, 0.09, { to: 1200, g: 0.16 });
  },
  news: () => {
    [784, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.18, { type: 'square', g: 0.06 }));
  },
  fly: () => {
    playSound('ui_swoosh', { gain: 0.7 });
    tone(220, 0, 1.1, { type: 'sawtooth', g: 0.05, to: 520 });
  },
  month: () => {
    tone(988, 0, 0.12, { g: 0.1 });
    tone(1319, 0.1, 0.2, { g: 0.1 });
  },
  count: () => tone(1200, 0, 0.04, { type: 'square', g: 0.04 }),
  fest: () => {
    [0, 0.18, 0.36, 0.45, 0.54].forEach((t) => {
      noise(t, 0.12, { g: 0.6, f: 170, q: 2 });
      tone(120, t, 0.14, { g: 0.3, to: 70 });
    });
  },
  special: () => playSound('tower_up', { gain: 0.6 }) || sfx.right(),
};
