// 効果音
// ・打つ音・バウンド・ネット・シューズ・スイング・観客は、Freesound の CC0 の録音（assets/sfx、出典は assets/sfx/CREDITS.md）
//   毎回少しずつ高さ・大きさを変え、場所（左右・遠さ）で聞こえ方を変える
// ・録音を読みこむまで・読みこめないときは、その場で作る音で鳴らす
// ・審判のコールは、ブラウザの読み上げ（英語の声）
// ・合図の音（ジャスト・チャンスなど）は、その場で作る音のまま
// ・ElevenLabs で作った音（assets/audio。一覧は assets/audio/manifest.json：tools/pipeline が書く）
//   special_charge（ひっさつチャンス）・special_hit（ひっさつショット）・point_jingle（得点）・ui_tap（ボタン）
//   BGM（menu・victory）は、ファイルがあれば鳴らす（いまは ElevenLabs の有料プランが要るので、まだない）
let ctx = null, sfxBus = null, crowdBus = null, uiBus = null, bgmBus = null;
const B = {};                 // 種類 → 録音（AudioBuffer）の配列
const last = {};              // 同じ録音が続かないように
const GAIN = new WeakMap();   // 録音ごとの音量のそろえ（ElevenLabs の音は、通りごとに大きさがちがう）
let amb = null;               // 観客のざわめき（くり返し）
let bgm = null;               // 鳴っている BGM { name, s, g }
let bgmWant = null;           // 鳴らしたい BGM（読みこみが終わったら鳴らす）
const VER = new URL(import.meta.url).search || '?v=20261207a';
const LISTEN_Z = 18;          // 聞いている位置（自分のうしろのカメラ）
const SFX = (f) => new URL(`../assets/sfx/${f}`, import.meta.url).href; // ゲームでも tools のページでも同じ場所
const AUD = (f) => new URL(`../assets/audio/${f}`, import.meta.url).href;
const BGM_KEYS = new Set(['menu', 'victory']);

export function initSound() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); // 大きな音が重なっても割れないように
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.25;
    const master = ctx.createGain(); master.gain.value = 0.95;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    crowdBus = ctx.createGain(); crowdBus.gain.value = 0.75; crowdBus.connect(master);
    uiBus = ctx.createGain(); uiBus.gain.value = 0.8; uiBus.connect(master);
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0.45; bgmBus.connect(master);
    load();
    loadAudio();
  }
  if (ctx.state === 'suspended') ctx.resume();
  primeSpeech();
}

async function load() {
  try {
    const m = await (await fetch(SFX('manifest.json') + VER)).json();
    await Promise.all(Object.entries(m).flatMap(([k, files]) => [].concat(files).map((f) =>
      fetch(SFX(f) + VER).then((r) => r.arrayBuffer())
        .then((ab) => new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)))
        .then((b) => { (B[k] = B[k] || []).push(b); })
        .catch(() => {}))));
    startAmbience();
  } catch (e) { /* 録音がなくても遊べる */ }
}

// ElevenLabs の音：assets/audio/manifest.json → B[キー]。効果音は「平均の大きさ」をそろえる
const decode = (url) => fetch(url + VER).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
  .then((ab) => new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)));
function levelGain(b, target = 0.13) {
  const d = b.getChannelData(0);
  let sum = 0, peak = 0;
  for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); sum += v * v; if (v > peak) peak = v; }
  const rms = Math.sqrt(sum / d.length) || 1e-4;
  return Math.max(0.3, Math.min(3, target / rms, 1.6 / (peak || 1))); // 少し超えても、まとめの圧縮（コンプレッサー）がおさえる
}
async function loadAudio() {
  try {
    const m = await (await fetch(AUD('manifest.json') + VER)).json();
    await Promise.all(Object.entries(m).flatMap(([k, files]) => [].concat(files).map((f) => decode(AUD(f))
      .then((b) => { if (!BGM_KEYS.has(k)) GAIN.set(b, levelGain(b)); (B[k] = B[k] || []).push(b); })
      .catch(() => {}))));
    if (bgmWant) sfx.bgm(bgmWant);
  } catch (e) { /* 音がなくても遊べる */ }
}

function pick(k) {
  const a = B[k];
  if (!a || !a.length) return null;
  let i = Math.floor(Math.random() * a.length);
  if (a.length > 1 && i === last[k]) i = (i + 1) % a.length;
  last[k] = i;
  return a[i];
}

// 録音を鳴らす。鳴らせたら true
function play(k, { vol = 1, rate = 1, pan = 0, lp = 0, hp = 0, delay = 0, bus = null } = {}) {
  if (!ctx) return false;
  const b = pick(k);
  if (!b) return false;
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.playbackRate.value = rate;
  let node = s;
  for (const [type, f] of [['lowpass', lp], ['highpass', hp]]) {
    if (!f) continue;
    const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f;
    node.connect(q); node = q;
  }
  const g = ctx.createGain(); g.gain.value = vol * (GAIN.get(b) || 1);
  node.connect(g); node = g;
  if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
  node.connect(bus || sfxBus);
  s.start(ctx.currentTime + delay);
  return true;
}

// 場所 → 大きさ・こもり方・左右（コートの向こう側ほど小さく、高い音が少なくなる）
function where(pos) {
  if (!pos) return { g: 1, lp: 0, pan: 0 };
  const d = Math.hypot(pos.x, pos.z - LISTEN_Z);
  return {
    g: Math.max(0.42, Math.min(1, 11 / (d + 5))),
    lp: d > 14 ? 17000 - Math.min(1, (d - 14) / 18) * 11500 : 0,
    pan: Math.max(-0.75, Math.min(0.75, pos.x / 8)),
  };
}
const jitter = (a) => 1 + (Math.random() * 2 - 1) * a;

// ---------- その場で作る音（録音がないときと、合図の音） ----------
function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, bus = uiBus) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus || uiBus);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, f0, f1, q = 1, type = 'bandpass', delay = 0, bus = sfxBus) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t); s.stop(t + dur + 0.02);
}

// ---------- 観客のざわめき ----------
function startAmbience() {
  if (amb || !B.ambience) return;
  const s = ctx.createBufferSource(); s.buffer = B.ambience[0]; s.loop = true;
  const g = ctx.createGain(); g.gain.value = 0.0001;
  s.connect(g); g.connect(crowdBus); s.start();
  amb = { s, g, level: 0.55 };
  g.gain.setTargetAtTime(amb.level, ctx.currentTime, 1.5);
}
function ambTo(level, tc = 0.6) {
  if (!amb) return;
  amb.level = level;
  amb.g.gain.setTargetAtTime(level, ctx.currentTime, tc);
}

// ---------- 審判のコール（英語の読み上げ） ----------
let voice = null, primed = false;
function pickVoice() {
  const vs = window.speechSynthesis.getVoices();
  voice = vs.find((v) => /en[-_]GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
function primeSpeech() {
  if (!('speechSynthesis' in window) || primed) return;
  primed = true;
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
  try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch (e) { /* 読み上げなし */ } // iPhone・iPad は最初の1回をタップの中で
}

export const sfx = {
  // 打つ音。o = { pos（ボールの位置）, kind（球種）, hard（スマッシュ・強打） }
  //   o.speed：来た球の速さ（m/s）。速い球ほど少し高く・大きく（毎回少しずつランダムに）
  hit(power = 0.5, o = {}) {
    const w = where(o.pos);
    const hard = o.hard || power >= 0.85;
    const sp = o.speed === undefined ? 0.5 : Math.max(0, Math.min(1, (o.speed - 8) / 26));
    const rate = (o.kind === 'slice' ? 0.94 : o.kind === 'drop' ? 0.9 : o.kind === 'lob' ? 0.96 : 1) * (0.97 + power * 0.07) * (0.96 + sp * 0.08) * jitter(0.04);
    const vol = (0.42 + 0.58 * power) * (0.85 + sp * 0.25) * jitter(0.06) * w.g * (o.kind === 'drop' ? 0.55 : 1);
    const lp = w.lp || (o.kind === 'slice' || o.kind === 'drop' ? 6000 : 0);   // 切る球は、こすれたやわらかい音
    const ok = play(hard ? 'hitHard' : 'hit', { vol, rate, pan: w.pan, lp });
    if (ok && hard) play('hit', { vol: vol * 0.55, rate: rate * 0.9, pan: w.pan, lp: w.lp });   // 芯の音を重ねて厚みを出す
    if (!ok) { tone(420 + power * 260, 0.08, 'triangle', 0.35 * w.g, -200, sfxBus); tone(1600, 0.03, 'square', 0.06 * w.g, 0, sfxBus); }
  },
  // ラケットを振る「シュッ」
  swing(power = 0.5, pos) {
    const w = where(pos);
    play('swing', { vol: (0.18 + 0.3 * power) * w.g, rate: (0.92 + power * 0.18) * jitter(0.05), pan: w.pan, lp: w.lp });
  },
  // バウンド。speed：ぶつかった速さ（上下）
  bounce(pos, speed = 6) {
    const w = where(pos);
    const soft = speed < 3.2;
    const vol = Math.max(0.1, Math.min(1, speed / 11)) * w.g;
    if (!play(soft ? 'bounceSoft' : 'bounce', { vol, rate: jitter(0.04) * (soft ? 1 : 0.96 + Math.min(1, speed / 14) * 0.08), pan: w.pan, lp: w.lp })) tone(150, 0.12, 'sine', 0.25 * vol, -60, sfxBus);
  },
  // ネットに当たる（白帯にかすったときは軽く）
  net(pos, cord = false) {
    const w = where(pos);
    if (!play('net', { vol: (cord ? 0.5 : 0.9) * w.g, rate: (cord ? 1.1 : 0.72) * jitter(0.04), pan: w.pan, lp: cord ? 3500 : 1600 })) tone(110, 0.25, 'sawtooth', 0.12, -40, sfxBus);
    if (!cord) noise(0.18, 0.12 * w.g, 900, 300, 0.7, 'lowpass');   // ネットのゆれ
  },
  step: (vol = 1) => noise(0.05, 0.035 * vol, 900, 350, 0.8, 'lowpass'),
  squeak(pos) {
    const w = where(pos);
    if (!play('squeak', { vol: 0.32 * w.g, rate: 0.82 + Math.random() * 0.4, pan: w.pan, lp: w.lp })) { tone(2300, 0.08, 'sine', 0.05, 800, sfxBus); tone(3100, 0.05, 'sine', 0.025, -600, sfxBus); }
  },
  // 掛け声「ハッ！」（pitch：キャラごとの声の高さ）
  voice: (pitch = 1) => { noise(0.17, 0.12, 1100 * pitch, 700 * pitch, 4); tone(230 * pitch, 0.13, 'sawtooth', 0.04, -70 * pitch, sfxBus); },
  dive: () => { noise(0.35, 0.16, 1200, 250, 0.6, 'lowpass'); tone(220, 0.22, 'sawtooth', 0.06, -140, sfxBus); },
  // ---------- 観客 ----------
  // ポイントが決まったとき（level：0.8 ふつう ／ 1.2 ゲーム ／ 1.4 以上 必殺・試合）
  crowd(level = 1) {
    ambTo(0.55, 1.2);
    const big = level >= 1.2;
    if (!play(big ? 'cheer' : 'applause', { vol: Math.min(1.2, 0.55 + level * 0.35), rate: jitter(0.03), bus: crowdBus })) {
      noise(1.2 * level + 0.4, 0.06 * level, 1500, 900, 0.5, 'bandpass', 0, crowdBus);
      for (let i = 0; i < 26 * level; i++) noise(0.03, 0.05, 2400, 1800, 2, 'bandpass', Math.random() * (0.9 + level * 0.5), crowdBus);
    }
    if (big) play('applause', { vol: 0.5, rate: jitter(0.03), delay: 0.25, bus: crowdBus });
  },
  ooh: (vol = 1) => play('ooh', { vol: 0.85 * vol, rate: jitter(0.03), bus: crowdBus }),   // 「おぉー」（いい球・ぎりぎり）
  gasp: (vol = 1) => play('gasp', { vol: 0.8 * vol, rate: jitter(0.03), bus: crowdBus }),  // どよめき（ネットにかすった・飛びこみ）
  // ラリー中は観客が静かになる（true）。ポイントの合間はざわざわ（false）
  hush(on) { ambTo(on ? 0.16 : 0.55, on ? 0.35 : 1.2); },
  // 審判のコール（英語）。delay 秒あとに読み上げる
  call(text, delay = 0) {
    if (!('speechSynthesis' in window) || !text) return;
    setTimeout(() => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = voice ? voice.lang : 'en-GB';
        if (voice) u.voice = voice;
        u.rate = 0.95; u.pitch = 0.9; u.volume = 0.95;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch (e) { /* 読み上げなし */ }
    }, delay * 1000);
  },
  // ---------- 合図の音 ----------
  // 得点：短いジングル（ElevenLabs）。ないときは2つの音
  win: () => { if (!play('point_jingle', { vol: 0.55, bus: uiBus })) { tone(660, 0.15, 'triangle', 0.22); setTimeout(() => tone(990, 0.25, 'triangle', 0.22), 110); } },
  lose: () => { tone(330, 0.2, 'triangle', 0.18); setTimeout(() => tone(247, 0.3, 'triangle', 0.18), 150); },
  perfect: () => tone(1320, 0.12, 'sine', 0.15),
  chance: () => { tone(988, 0.1, 'triangle', 0.2); setTimeout(() => tone(1319, 0.16, 'triangle', 0.22), 90); },
  tick: () => tone(880, 0.05, 'sine', 0.18),
  pon: () => { tone(1320, 0.14, 'sine', 0.26); tone(660, 0.14, 'triangle', 0.11); },
  // ひっさつショット：強い打球＋きらきら（ElevenLabs）。ないときは作る音
  special: () => { if (!play('special_hit', { vol: 0.9 })) { tone(300, 0.5, 'sawtooth', 0.12, 1200); tone(1500, 0.4, 'triangle', 0.2, -600); } },
  // ひっさつチャンス：力がたまる音（ElevenLabs）。ないときは chance と同じ
  charge: () => { if (!play('special_charge', { vol: 0.6, bus: uiBus })) sfx.chance(); },
  // ボタン：ぽん（ElevenLabs）。ないときは小さな音
  tap: () => { if (!play('ui_tap', { vol: 0.5, rate: jitter(0.03), bus: uiBus })) tone(1100, 0.04, 'sine', 0.08); },
  // BGM：name（'menu'・'victory'）を、なめらかに切りかえて鳴らす。null で止める。ファイルがなければ何もしない
  bgm(name, { loop = name !== 'victory', vol = 1 } = {}) {
    bgmWant = name;
    if (!ctx) return;
    if (bgm && bgm.name === name) return;
    if (bgm) { const old = bgm; old.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => { try { old.s.stop(); } catch (e) { /* もう止まっている */ } }, 2000); bgm = null; }
    const b = name && B[name] && B[name][0];
    if (!b) return;
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = loop;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    s.connect(g); g.connect(bgmBus); s.start();
    g.gain.setTargetAtTime(vol, ctx.currentTime, 0.5);
    bgm = { name, s, g };
    s.onended = () => { if (bgm && bgm.s === s) bgm = null; };
  },
};
