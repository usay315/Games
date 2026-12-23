// 効果音・BGM・審判のコール
//
// 音の出どころは3つある。
//   assets/sfx      打つ音・バウンド・観客などの録音（Freesound の CC0。出典は assets/sfx/CREDITS.md）
//   assets/audio    ElevenLabs で作った効果音・声・BGM。一覧の manifest.json は tools/pipeline が書く
//   tone と noise   その場で作る音。合図の音と、録音がないときの代わりに使う
// 審判のコールは、ブラウザの読み上げを使う。
//
// BGM は mp3 のまま持ち、鳴らすときだけ音に戻す。1分の曲を戻すと 20MB ほどになり、古い iPad ではメモリが足りなくなるため。
// 地面・天気・掛け声の音は、選ばれたときに初めて読む（lazyLoad）。
// 音量は「おんがく」と「こうかおん」の2つ。打つ音や観客の声が鳴る間は、BGM を少し下げる（duck）。
// 数字は CONFIG.sound。
import { CONFIG } from './config.js';
import { clamp01 } from './util.js';
import { query } from './url-params.js';
const SND = CONFIG.sound;
// 音の通り道。つなぎ方は initSound にある
// fxOut と musicOut が「こうかおん」と「おんがく」の音量、duckBus は BGM を一時的に下げるための音量。
let ctx = null;
let sfxBus = null;
let crowdBus = null;
let uiBus = null;
let bgmBus = null;
let musicOut = null;
let fxOut = null;
let duckBus = null;
// キー（'hit' など）ごとの録音（AudioBuffer）の配列
const B = {};
// キーごとの、直前に鳴らした番号。同じ録音が続かないようにする
const last = {};
// 録音ごとの音量の補正。ElevenLabs の音は1本ごとに大きさが違うのでそろえる
const GAIN = new WeakMap();
// 足音とバウンドの録音のうち、鳴らす部分 [始まり, 長さ]（秒）。1本に何回分も入っている録音があり、最初の1回だけを使う
const CUT = new WeakMap();
// 観客の録音で、声が大きくなる位置（秒）。ここから鳴らすと、得点の瞬間にすぐ歓声が来る
const ONSET = new WeakMap();
// ONSET を調べるキー
const ATTACK = new Set(['cheer', 'applause', 'ooh']);
// 観客のざわめき { s（音源）, g（音量）, b（録音）, level（大きさ） }
let amb = null;
// 選ばれたときに初めて読む音。ファイル名は lazyFiles に入れておく
const LAZY = new Set(['waves', 'rain', 'wind', 'thunder']);
// 地面ごとの音のキーの頭。bnc_ はバウンド、step_ は足音、dive_ は飛びこみで、後ろに地面の名前がつく（bnc_clay など）
const GROUND_KIND = ['bnc_', 'step_', 'dive_'];
// cv_〈キャラ〉は掛け声。これも選んだキャラの分だけ読む
const isLazy = (k) => LAZY.has(k) || k.startsWith('cv_') || GROUND_KIND.some((p) => k.startsWith(p));
// 今の地面（js/stages.js の groundOf）と、その音のキー
let ground = 'hard';
let groundKeys = [];
// 読みたい音のキー。音の準備ができる前に頼まれた分も、あとで読む
const lazyWant = new Set();
const lazyFiles = {};
const lazyLoading = {};
// くり返す環境の音（波・雨・風）。loops は鳴っているもの { s, g }、loopWant は鳴らしたい大きさで、0 なら止める
const loops = {};
const loopWant = {};
// 鳴っている BGM { name, s, g, vol }
let bgm = null;
// 鳴らしたい BGM と、そのときの設定。読みこみが終わったら鳴らす
let bgmWant = null;
let bgmWantOpt = {};
// BGM の速さの倍率。フィーバータイムで少し速くする
let bgmRate = 1;
// 観客の手拍子 { s, g }
let clap = null;
// 曲ごとの mp3 のデータ
const bgmBytes = {};
// 音に戻した BGM。鳴っている曲と、BGM_PAIR の相手だけを残す
const bgmBuf = {};
const bgmDecoding = {};
// すぐ切りかえられるように、いっしょに音に戻しておく曲
const BGM_PAIR = { match: 'matchpoint', matchpoint: 'match' };
// BGM を下げている間の、終わる時刻と大きさ
const duckState = { until: 0, depth: 1 };
// 音量の設定（0〜1）。耳で感じる大きさに近づけるため、2乗して使う（curve）
const VOL_KEY = 'tennis.volume';
const in01 = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
const vol = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(VOL_KEY) || '{}') || {};
    return { music: in01(v.music, 1), sfx: in01(v.sfx, 1) };
  } catch {
    return { music: 1, sfx: 1 };
  }
})();
const curve = (v) => v * v;
// 音のファイルの URL にも、このファイルと同じ ?v= をつける
const VER = new URL(import.meta.url).search || '?v=20261207a';
// 聞いている位置の z（m）。手前のコートの後ろにあるカメラのあたり
const LISTEN_Z = 18;
// URL はこのファイルの位置から決める。tools/ のページからも同じファイルを読めるようにするため
const SFX = (f) => new URL(`../assets/sfx/${f}`, import.meta.url).href;
const AUD = (f) => new URL(`../assets/audio/${f}`, import.meta.url).href;
const BGM_KEYS = new Set(['menu', 'victory', 'match', 'matchpoint', 'boss']);
// 観客のざわめきは2本あり、CONFIG.sound.crowd の番号の1本だけを読む。?crowd=1 で切りかえて聞ける
const crowdPick = () => {
  const q = query.get('crowd');
  return q !== null && q !== '' && !isNaN(+q) ? +q : SND.crowd;
};

// 音を使えるようにする。何度呼んでもよい
// iPad の Safari は、タップの処理の中で呼ばないと音が出ない。
export function initSound() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // 大きな音が重なっても割れないように圧縮する
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    comp.attack.value = 0.002;
    comp.release.value = 0.25;
    const master = ctx.createGain();
    master.gain.value = 0.95;
    master.connect(comp);
    comp.connect(ctx.destination);
    fxOut = ctx.createGain();
    fxOut.gain.value = curve(vol.sfx);
    fxOut.connect(master);
    musicOut = ctx.createGain();
    musicOut.gain.value = curve(vol.music);
    musicOut.connect(master);
    duckBus = ctx.createGain();
    duckBus.connect(musicOut);
    sfxBus = ctx.createGain();
    sfxBus.connect(fxOut);
    crowdBus = ctx.createGain();
    crowdBus.gain.value = 0.75;
    crowdBus.connect(fxOut);
    uiBus = ctx.createGain();
    uiBus.gain.value = 0.8;
    uiBus.connect(fxOut);
    bgmBus = ctx.createGain();
    bgmBus.gain.value = 0.45;
    bgmBus.connect(duckBus);
    load();
    loadAudio();
  }
  if (ctx.state === 'suspended') ctx.resume();
  primeSpeech();
}

// assets/sfx の録音を読む
async function load() {
  try {
    const m = await (await fetch(SFX('manifest.json') + VER)).json();
    await Promise.all(
      Object.entries(m).flatMap(([k, files]) =>
        [].concat(files).map((f) =>
          fetch(SFX(f) + VER)
            .then((r) => r.arrayBuffer())
            .then((ab) => new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)))
            .then((b) => {
              if (ATTACK.has(k)) ONSET.set(b, onset(b));
              (B[k] = B[k] || []).push(b);
            })
            .catch(() => {}),
        ),
      ),
    );
    startAmbience();
  } catch {
    /* 録音がなくても遊べる */
  }
}

// assets/audio のファイルを取ってくる。decode は、さらに音に戻す
const bytes = (url) =>
  fetch(url + VER).then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.arrayBuffer();
  });
const decode = (url) => bytes(url).then((ab) => new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)));
// 録音の平均の大きさを target にそろえるための倍率。cut は調べる範囲 [始まり, 長さ]（秒）で、null なら全体
function levelGain(b, target = 0.13, cut = null) {
  const d = b.getChannelData(0);
  const a = cut ? Math.floor(cut[0] * b.sampleRate) : 0;
  const z = cut ? Math.min(d.length, a + Math.ceil(cut[1] * b.sampleRate)) : d.length;
  let sum = 0;
  let peak = 0;
  for (let i = a; i < z; i++) {
    const v = Math.abs(d[i]);
    sum += v * v;
    if (v > peak) peak = v;
  }
  const rms = Math.sqrt(sum / Math.max(1, z - a)) || 1e-4;
  // 瞬間の最大値は 1.6 まで許す。1 を少し超えても、出口の圧縮で抑えられる
  return Math.max(0.3, Math.min(3, target / rms, 1.6 / (peak || 1)));
}
// 出だしの静かな部分の長さ（秒）。10ミリ秒ごとに大きさを見て、最大の半分に届く少し前の位置を返す
function onset(b) {
  const d = b.getChannelData(0);
  const W = Math.max(1, Math.round(b.sampleRate * 0.01));
  const r = [];
  for (let i = 0; i + W <= d.length; i += W) {
    let s = 0;
    for (let j = i; j < i + W; j++) s += d[j] * d[j];
    r.push(s);
  }
  const pk = Math.max(...r);
  // r は大きさの2乗なので、0.25 が半分にあたる
  const i = r.findIndex((x) => x >= pk * 0.25);
  return clamp01(i * 0.01 - 0.03);
}
// 録音の最初の1回分 [始まり, 長さ]（秒）を探す。max 秒より長くはしない
// 10ミリ秒ごとに大きさを見て、最大より 14dB 小さい線を超えたら始まり。
// 24dB 下まで下がったあとで、また 14dB の線を超えたら2回目とみなし、その手前で切る。
// 2回目がなければ、30dB 下に落ちるまでを使う。
function firstHit(b, max) {
  const d = b.getChannelData(0);
  const W = Math.max(1, Math.round(b.sampleRate * 0.01));
  const r = [];
  for (let i = 0; i + W <= d.length; i += W) {
    let s = 0;
    for (let j = i; j < i + W; j++) s += d[j] * d[j];
    r.push(s);
  }
  if (!r.length) return [0, max];
  const pk = Math.max(...r) || 1e-9;
  const over = (db) => (x) => x > pk * 10 ** (db / 10);
  const p0 = Math.max(0, r.findIndex(over(-14)));
  const from = Math.max(0, p0 - 2);
  const dip = r.findIndex((x, i) => i > p0 && x < pk * 10 ** -2.4);
  const nx = dip < 0 ? -1 : r.findIndex((x, i) => i > dip && over(-14)(x));
  const end = nx > 0 ? nx - 2 : r.length - [...r].reverse().findIndex(over(-30));
  return [from * 0.01, Math.max(0.06, Math.min(max, (end - from) * 0.01))];
}
// assets/audio の音を読む。選ばれてから読む音はファイル名だけを覚え、BGM は mp3 のまま持つ
async function loadAudio() {
  try {
    const m = await (await fetch(AUD('manifest.json') + VER)).json();
    await Promise.all(
      Object.entries(m).flatMap(([k, files]) => {
        let list = [].concat(files);
        if (isLazy(k)) {
          lazyFiles[k] = list;
          return [];
        }
        if (k === 'crowd_bed') list = [list[Math.max(0, Math.min(list.length - 1, crowdPick()))]];
        return list.map((f) =>
          (BGM_KEYS.has(k)
            ? bytes(AUD(f)).then((ab) => {
                bgmBytes[k] = ab;
              })
            : decode(AUD(f)).then((b) => {
                // ざわめきと手拍子は、録音を作るときに大きさをそろえてある
                if (k !== 'crowd_bed' && k !== 'fever_clap') GAIN.set(b, levelGain(b));
                if (ATTACK.has(k)) ONSET.set(b, onset(b));
                (B[k] = B[k] || []).push(b);
              })
          ).catch(() => {}),
        );
      }),
    );
    startAmbience();
    for (const k of lazyWant) lazyLoad(k);
    if (bgmWant) sfx.bgm(bgmWant, bgmWantOpt);
    for (const k in loopWant) if (loopWant[k]) setLoop(k, loopWant[k]);
  } catch {
    /* 音がなくても遊べる */
  }
}

// 選ばれてから読む音を、キーごとに1回だけ読む。ファイルがなければ null になる
function lazyLoad(k) {
  if (B[k]) return Promise.resolve(B[k]);
  if (!lazyFiles[k] || !ctx) return Promise.resolve(null);
  return (lazyLoading[k] ||= Promise.all(lazyFiles[k].map((f) => decode(AUD(f))))
    .then((a) => {
      // 読んでいる間に地面が変わったら捨てる
      if (GROUND_KIND.some((p) => k.startsWith(p)) && !groundKeys.includes(k)) {
        delete lazyLoading[k];
        return null;
      }
      // 足音とバウンドは、最初の1回分だけを使う
      const cut = SND.groundCut[k.split('_')[0]];
      if (cut) a.forEach((b) => CUT.set(b, firstHit(b, cut)));
      // 掛け声と地面の音は、1本ごとの大きさをそろえる
      if (!LAZY.has(k)) a.forEach((b) => GAIN.set(b, levelGain(b, 0.13, CUT.get(b))));
      return (B[k] = a);
    })
    .catch(() => {
      delete lazyLoading[k];
      return null;
    }));
}
// くり返す環境の音（波・雨・風）を level の大きさで鳴らす。0 で止める。大きさはなめらかに変える
async function setLoop(k, level) {
  loopWant[k] = level || 0;
  if (!ctx) return;
  const cur = loops[k];
  if (!level) {
    if (cur) {
      delete loops[k];
      cur.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
      setTimeout(() => {
        try {
          cur.s.stop();
        } catch {
          /* もう止まっている */
        }
      }, 3000);
    }
    return;
  }
  if (cur) {
    cur.g.gain.setTargetAtTime(level, ctx.currentTime, 0.8);
    return;
  }
  const a = await lazyLoad(k);
  if (!a || !loopWant[k] || loops[k]) return;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  g.connect(crowdBus);
  loops[k] = { s: loopSource(a[0], g), g };
  g.gain.setTargetAtTime(loopWant[k], ctx.currentTime, 1.2);
}

// 録音を1本選ぶ。直前と同じものは避ける
function pick(k) {
  const a = B[k];
  if (!a || !a.length) return null;
  let i = Math.floor(Math.random() * a.length);
  if (a.length > 1 && i === last[k]) i = (i + 1) % a.length;
  last[k] = i;
  return a[i];
}

// 録音を鳴らす。鳴らせたら true を返す
// vol は大きさ、rate は速さ（高さも変わる）、pan は左右（-1〜1）、delay は秒。
// lp はそれより高い音、hp はそれより低い音を削る周波数（Hz）で、0 なら削らない。
// attack は出だしの静かな部分を飛ばすか（ONSET）。
function play(k, { vol = 1, rate = 1, pan = 0, lp = 0, hp = 0, delay = 0, bus = null, attack = false } = {}) {
  if (!ctx) return false;
  const b = pick(k);
  if (!b) return false;
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.playbackRate.value = rate;
  let node = s;
  for (const [type, f] of [
    ['lowpass', lp],
    ['highpass', hp],
  ]) {
    if (!f) continue;
    const q = ctx.createBiquadFilter();
    q.type = type;
    q.frequency.value = f;
    node.connect(q);
    node = q;
  }
  const t = ctx.currentTime + delay;
  const v = vol * (GAIN.get(b) || 1);
  const cut = CUT.get(b);
  const off = cut ? cut[0] : attack ? ONSET.get(b) || 0 : 0;
  const g = ctx.createGain();
  g.gain.value = v;
  // 途中から鳴らすときは、プチッと鳴らないように音量を短い時間で上げる
  if (off) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + (cut ? 0.006 : 0.015));
  }
  // 切った終わりも、同じように短い時間で消す
  if (cut) {
    const e = t + cut[1] / rate;
    const f = Math.min(0.05, cut[1] * 0.3) / rate;
    g.gain.setValueAtTime(v, e - f);
    g.gain.linearRampToValueAtTime(0, e);
  }
  node.connect(g);
  node = g;
  if (ctx.createStereoPanner && pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    node = p;
  }
  node.connect(bus || sfxBus);
  if (cut) s.start(t, off, cut[1] + 0.01);
  else s.start(t, off);
  return true;
}

// 音のした場所から、大きさ g、高い音を削る周波数 lp、左右 pan を決める。遠いほど小さく、こもった音になる
function where(pos) {
  if (!pos) return { g: 1, lp: 0, pan: 0 };
  const d = Math.hypot(pos.x, pos.z - LISTEN_Z);
  return {
    g: Math.max(0.42, Math.min(1, 11 / (d + 5))),
    lp: d > 14 ? 17000 - Math.min(1, (d - 14) / 18) * 11500 : 0,
    pan: Math.max(-0.75, Math.min(0.75, pos.x / 8)),
  };
}
// 1 を中心に ±a の幅でばらつく倍率。同じ音のくり返しに聞こえないようにする
const jitter = (a) => 1 + (Math.random() * 2 - 1) * a;
// 今の地面での、音ごとの大きさ
const groundMix = () => SND.ground[ground] || SND.ground.hard;

// ---------- その場で作る音 ----------
// 1つの高さの音。slide は鳴り終わるまでに変わる高さ（Hz）
function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, bus = uiBus, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(bus || uiBus);
  o.start(t);
  o.stop(t + dur + 0.02);
}
// 雑音。フィルターの周波数を f0 から f1（Hz）へ動かして音色を変える。q が大きいほど、通す高さの範囲がせまい
// @
// ---------- 観客 ----------
// 得点が決まったときの反応。level が 1.2 以上なら歓声と拍手、それより小さければ拍手だけにする
// 得点の瞬間に聞こえるように、録音の出だしの静かな部分を飛ばす。
function noise(dur, vol, f0, f1, q = 1, type = 'bandpass', delay = 0, bus = sfxBus) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(bus);
  s.start(t);
  s.stop(t + dur + 0.02);
}

// くり返しに使う範囲（秒）。mp3 の前後には、変換の都合で無音のすき間が残ることがあるので飛ばす。残り方はブラウザで違う
function loopRange(b) {
  const d = b.getChannelData(0);
  const n = d.length;
  const lim = Math.min(n >> 2, 8192);
  const th = 1e-4;
  let a = 0;
  while (a < lim && Math.abs(d[a]) < th) a++;
  let z = n;
  while (z > n - lim && Math.abs(d[z - 1]) < th) z--;
  if (a >= lim) a = 0;
  if (z <= n - lim) z = n;
  return { start: a / b.sampleRate, end: z / b.sampleRate };
}
function loopSource(b, out) {
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = true;
  const r = loopRange(b);
  s.loopStart = r.start;
  s.loopEnd = r.end;
  s.connect(out);
  s.start(0, r.start);
  return s;
}

// ---------- 観客のざわめき ----------
// assets/audio の crowd_bed を使い、なければ assets/sfx の ambience を使う。ambience のあとで crowd_bed が届いたら、なめらかに入れかえる
function startAmbience() {
  const b = (B.crowd_bed && B.crowd_bed[0]) || (B.ambience && B.ambience[0]);
  if (!b || !ctx || (amb && amb.b === b)) return;
  const old = amb;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  g.connect(crowdBus);
  const s = loopSource(b, g);
  amb = { s, g, b, level: old ? old.level : 0.55 };
  g.gain.setTargetAtTime(amb.level, ctx.currentTime, 1.5);
  if (old) {
    old.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.8);
    setTimeout(() => {
      try {
        old.s.stop();
      } catch {
        /* もう止まっている */
      }
    }, 4000);
  }
}
// 打つ音・観客の声・審判のコールが聞こえやすいように、BGM を少し下げる
// depth は下げた大きさ（1 ならそのまま）、hold は下げておく秒。下げている間に重なったら、小さいほうの depth を使う。
function duck(depth, hold) {
  if (!ctx || !duckBus) return;
  const t = ctx.currentTime;
  const gg = duckBus.gain;
  if (t < duckState.until) depth = Math.min(depth, duckState.depth);
  duckState.depth = depth;
  duckState.until = Math.max(duckState.until, t + hold);
  if (gg.cancelAndHoldAtTime) gg.cancelAndHoldAtTime(t);
  else gg.cancelScheduledValues(t);
  gg.setTargetAtTime(depth, t, 0.03);
  gg.setTargetAtTime(1, duckState.until, 0.3);
}
// BGM の mp3 を音に戻す
function bgmBuffer(name) {
  if (bgmBuf[name]) return Promise.resolve(bgmBuf[name]);
  const ab = bgmBytes[name];
  if (!ab || !ctx) return Promise.resolve(null);
  if (!bgmDecoding[name]) {
    bgmDecoding[name] = new Promise((ok, ng) => ctx.decodeAudioData(ab.slice(0), ok, ng))
      .then(
        (b) => {
          bgmBuf[name] = b;
          return b;
        },
        () => null,
      )
      .then((b) => {
        delete bgmDecoding[name];
        return b;
      });
  }
  return bgmDecoding[name];
}

// 画面の「おんがく」「こうかおん」の音量（0〜1）
export function getVolume() {
  return { ...vol };
}
// kind は 'music'（おんがく）か 'sfx'（こうかおん）、v は 0〜1
export function setVolume(kind, v) {
  if (!(kind in vol)) return;
  vol[kind] = clamp01(v);
  try {
    localStorage.setItem(VOL_KEY, JSON.stringify(vol));
  } catch {
    /* 保存できなくても遊べる */
  }
  const node = kind === 'music' ? musicOut : fxOut;
  if (node) node.gain.setTargetAtTime(curve(vol[kind]), ctx.currentTime, 0.05);
}
// ざわめきの大きさを変える。tc は変わる速さ（秒）
function ambTo(level, tc = 0.6) {
  if (!amb) return;
  amb.level = level;
  amb.g.gain.setTargetAtTime(level, ctx.currentTime, tc);
}

// ---------- 審判のコール（英語の読み上げ） ----------
let voice = null;
let primed = false;
function pickVoice() {
  const vs = window.speechSynthesis.getVoices();
  voice = vs.find((v) => /en[-_]GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
// iPhone と iPad は、最初の読み上げをタップの処理の中で行わないと、あとで声が出ない。空白を読ませておく
function primeSpeech() {
  if (!('speechSynthesis' in window) || primed) return;
  primed = true;
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
  try {
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  } catch {
    /* 読み上げなし */
  }
}

export const sfx = {
  // 打つ音。power は打つ強さ（0〜1）
  // o = { pos（ボールの位置）, kind（球種）, hard（強打・スマッシュ）, smash（スマッシュ）, speed（来た球の速さ m/s） }
  // 来た球が速いほど、少し高く大きい音にする。
  hit(power = 0.5, o = {}) {
    const w = where(o.pos);
    const hard = o.hard || power >= 0.85;
    const sp = o.speed === undefined ? 0.5 : clamp01((o.speed - 8) / 26);
    const rate =
      (o.kind === 'slice' ? 0.94 : o.kind === 'drop' ? 0.9 : o.kind === 'lob' ? 0.96 : 1) *
      (0.97 + power * 0.07) *
      (0.96 + sp * 0.08) *
      jitter(0.04);
    const vol = (0.42 + 0.58 * power) * (0.85 + sp * 0.25) * jitter(0.06) * w.g * (o.kind === 'drop' ? 0.55 : 1);
    // こする球は、やわらかい音にする
    const lp = w.lp || (o.kind === 'slice' || o.kind === 'drop' ? 6000 : 0);
    const ok = play(hard ? 'hitHard' : 'hit', { vol, rate, pan: w.pan, lp });
    // 芯で打った音を重ねて厚みを出す
    if (ok && hard) play('hit', { vol: vol * 0.55, rate: rate * 0.9, pan: w.pan, lp: w.lp });
    if (!ok) {
      tone(420 + power * 260, 0.08, 'triangle', 0.35 * w.g, -200, sfxBus);
      tone(1600, 0.03, 'square', 0.06 * w.g, 0, sfxBus);
    }
    // スマッシュ・スライス・ロブ・ドロップには、専用の録音を重ねる
    const layer = o.smash ? 'smash' : o.kind === 'slice' || o.kind === 'lob' || o.kind === 'drop' ? o.kind : null;
    if (layer && SND.hitLayer[layer]) {
      play(`hit_${layer}`, { vol: vol * SND.hitLayer[layer], rate: jitter(0.04), pan: w.pan, lp: w.lp });
    }
    duck(SND.duckHit, SND.duckHitHold);
  },
  // 強く打ったときの低い「ドン」。vol は 0〜1
  // 低い音だけではタブレットの小さいスピーカーで聞こえないので、少し高い三角波も重ねる。
  thump(vol = 0.3, pos) {
    const w = where(pos);
    const v = vol * w.g;
    if (v <= 0.005) return;
    tone(150, 0.14, 'triangle', v * 0.8, -80, sfxBus);
    tone(70, 0.22, 'sine', v * 0.7, -25, sfxBus);
    noise(0.07, v * 0.45, 1600, 260, 0.7, 'lowpass');
  },
  // ラケットを振る音
  swing(power = 0.5, pos) {
    const w = where(pos);
    play('swing', {
      vol: (0.18 + 0.3 * power) * w.g,
      rate: (0.92 + power * 0.18) * jitter(0.05),
      pan: w.pan,
      lp: w.lp,
    });
  },
  // バウンドの音。speed はぶつかった上下の速さ（m/s）、k は音の高さの倍率
  // 地面の録音（bnc_〈地面〉）があれば重ね、ボールの録音は CONFIG.sound.ground の ball の大きさに下げる。
  // k が 1 より小さいとき（ハプニングの「でかボール」）は、下がっていく低い音も足す。
  bounce(pos, speed = 6, k = 1) {
    const w = where(pos);
    const soft = speed < 3.2;
    const vol = Math.max(0.1, Math.min(1, speed / 11)) * w.g;
    const gd = groundMix();
    const gk = `bnc_${ground}`;
    const layer = gd.bnc > 0 && !!B[gk];
    let ok =
      (layer ? gd.ball : 1) > 0 &&
      play(soft ? 'bounceSoft' : 'bounce', {
        vol: vol * (layer ? gd.ball : 1),
        rate: k * jitter(0.04) * (soft ? 1 : 0.96 + Math.min(1, speed / 14) * 0.08),
        pan: w.pan,
        lp: w.lp,
      });
    if (layer) {
      ok = play(gk, { vol: vol * gd.bnc * (soft ? 0.75 : 1), rate: k * jitter(0.05), pan: w.pan, lp: w.lp }) || ok;
    }
    if (!ok) tone(150 * k, 0.12, 'sine', 0.25 * vol, -60, sfxBus);
    if (k < 1) tone(170 * k, 0.22, 'sine', 0.3 * vol, -70, sfxBus);
  },
  // ネットに当たった音。cord は白帯にかすっただけのとき
  net(pos, cord = false) {
    const w = where(pos);
    if (
      !play('net', {
        vol: (cord ? 0.5 : 0.9) * w.g,
        rate: (cord ? 1.1 : 0.72) * jitter(0.04),
        pan: w.pan,
        lp: cord ? 3500 : 1600,
      })
    ) {
      tone(110, 0.25, 'sawtooth', 0.12, -40, sfxBus);
    }
    // 網がゆれる音
    if (!cord) noise(0.18, 0.12 * w.g, 900, 300, 0.7, 'lowpass');
  },
  // 足音。地面の録音（step_〈地面〉）がなければ、その場で作る。vol は自分が 1 で、CPU は小さくする
  step(vol = 1, pos = null) {
    const w = where(pos);
    if (play(`step_${ground}`, { vol: groundMix().step * vol * w.g, rate: jitter(0.06), pan: w.pan, lp: w.lp })) return;
    noise(0.05, 0.035 * vol, 900, 350, 0.8, 'lowpass');
  },
  // シューズの「キュッ」。滑りやすい地面ではほとんど鳴らさない（CONFIG.sound.ground の squeak）
  squeak(pos) {
    const w = where(pos);
    const sq = groundMix().squeak;
    if (sq <= 0) return;
    if (!play('squeak', { vol: SND.squeak * sq * w.g, rate: 0.82 + Math.random() * 0.4, pan: w.pan, lp: w.lp })) {
      tone(2300, 0.08, 'sine', 0.05 * sq, 800, sfxBus);
      tone(3100, 0.05, 'sine', 0.025 * sq, -600, sfxBus);
    }
  },
  // 地面を切りかえる。g は js/stages.js の groundOf の値（hard・clay・grass・sand・space・wet）
  // 今の地面の音だけを読み、前の地面の音は捨てる。
  ground(g) {
    if (!SND.ground[g]) g = 'hard';
    if (g === ground && groundKeys.length) return;
    ground = g;
    // うちゅうコート用の飛びこみの録音はないので、ハードの音を使う
    const keys = [`bnc_${g}`, `step_${g}`, `dive_${g === 'space' ? 'hard' : g}`];
    for (const k of groundKeys) {
      if (!keys.includes(k)) {
        lazyWant.delete(k);
        delete B[k];
        delete lazyLoading[k];
      }
    }
    groundKeys = keys;
    for (const k of keys) sfx.prepare(k);
  },
  // 掛け声。key はキャラで、録音 cv_〈キャラ〉を鳴らす。pos はキャラの位置
  // 録音がまだ読めていないときは、その場で作った声を鳴らす。pitch はその声の高さの倍率。
  voice(pitch = 1, key = null, pos = null) {
    const k = key ? `cv_${key}` : null;
    if (k && B[k]) {
      const w = where(pos);
      if (play(k, { vol: SND.voice * w.g, rate: jitter(0.03), pan: w.pan, lp: w.lp })) return;
    }
    if (k) lazyLoad(k);
    noise(0.17, 0.12, 1100 * pitch, 700 * pitch, 4);
    tone(230 * pitch, 0.13, 'sawtooth', 0.04, -70 * pitch, sfxBus);
  },
  // 飛びこんだ音。地面の録音（dive_〈地面〉）がなければ、その場で作る
  dive(pos = null) {
    const w = where(pos);
    if (
      play(`dive_${ground === 'space' ? 'hard' : ground}`, {
        vol: groundMix().dive * w.g,
        rate: jitter(0.04),
        pan: w.pan,
        lp: w.lp,
      })
    ) {
      return;
    }
    noise(0.35, 0.16, 1200, 250, 0.6, 'lowpass');
    tone(220, 0.22, 'sawtooth', 0.06, -140, sfxBus);
  },
  // ---------- 観客 ----------
  // 得点が決まったときの歓声。level が 1.2 以上なら歓声と拍手、それより小さければ拍手だけにする
  // 得点の瞬間に聞こえるように、録音の出だしの静かな部分を飛ばす。
  crowd(level = 1) {
    const big = level >= 1.2;
    ambTo(SND.amb.between, big ? 0.12 : 0.35);
    if (
      !play(big ? 'cheer' : 'applause', {
        vol: Math.min(1.2, 0.55 + level * 0.35),
        rate: jitter(0.03),
        bus: crowdBus,
        attack: true,
      })
    ) {
      noise(1.2 * level + 0.4, 0.06 * level, 1500, 900, 0.5, 'bandpass', 0, crowdBus);
      for (let i = 0; i < 26 * level; i++) {
        noise(0.03, 0.05, 2400, 1800, 2, 'bandpass', Math.random() * (0.9 + level * 0.5), crowdBus);
      }
    }
    if (big) play('applause', { vol: 0.5, rate: jitter(0.03), delay: 0.25, bus: crowdBus });
    duck(SND.duckCrowd, SND.duckCrowdHold * (big ? 1.3 : 1));
  },
  // 「おぉー」という声。際どいアウトのとき
  ooh: (v = 1) => {
    duck(SND.duckCrowd, SND.duckCrowdHold * 0.6);
    return play('ooh', { vol: 0.85 * v, rate: jitter(0.03), bus: crowdBus, attack: true });
  },
  // どよめき。白帯にかすったときと、飛びこんだとき
  gasp: (v = 1) => {
    duck(SND.duckCrowd, SND.duckCrowdHold * 0.6);
    return play('gasp', { vol: 0.8 * v, rate: jitter(0.03), bus: crowdBus });
  },
  // 観客のざわめきの大きさを変える。true はラリー中で小さく、false はポイントの合間で大きく、'toss' はトスの間でほぼ無音
  // 'toss' のときは、BGM も hold 秒だけ少し下げる。
  hush(on, hold = 1) {
    if (on === 'toss') {
      ambTo(SND.amb.toss, 0.18);
      if (SND.tossMusic < 1) duck(SND.tossMusic, hold);
      return;
    }
    ambTo(on ? SND.amb.rally : SND.amb.between, on ? 0.35 : 1.2);
  },
  // ビーチコートの波の音
  waves: (on) => setLoop('waves', on ? CONFIG.beach.waves : 0),
  // 雨と風の音。k は 'rain' か 'wind'、level は大きさで 0 なら止める
  ambLoop: (k, level) => setLoop(k, level),
  // 雷の音。delay 秒あとに鳴らす
  thunder(delay = 0, v = 1) {
    lazyLoad('thunder').then((a) => {
      if (a) play('thunder', { vol: CONFIG.weather.storm.thunderVol * v, rate: jitter(0.06), delay, bus: crowdBus });
    });
  },
  // 選ばれてから読む音を、使う前に読んでおく
  prepare: (k) => {
    lazyWant.add(k);
    lazyLoad(k);
  },
  // 審判のコール。delay 秒あとに英語で読み上げる。「こうかおん」が 0 のときは読まない
  call(text, delay = 0) {
    if (!('speechSynthesis' in window) || !text || vol.sfx <= 0) return;
    setTimeout(() => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = voice ? voice.lang : 'en-GB';
        if (voice) u.voice = voice;
        u.rate = 0.95;
        u.pitch = 0.9;
        u.volume = 0.95 * curve(vol.sfx);
        duck(SND.duckCrowd, SND.duckCrowdHold);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch {
        /* 読み上げなし */
      }
    }, delay * 1000);
  },
  // ---------- 合図の音 ----------
  // 自分の得点
  win: () => {
    if (!play('point_jingle', { vol: 0.55, bus: uiBus })) {
      tone(660, 0.15, 'triangle', 0.22);
      setTimeout(() => tone(990, 0.25, 'triangle', 0.22), 110);
    }
  },
  // CPU の得点
  lose: () => {
    tone(330, 0.2, 'triangle', 0.18);
    setTimeout(() => tone(247, 0.3, 'triangle', 0.18), 150);
  },
  // ジャストの「きらっ」
  perfect: () => {
    if (!play('just', { vol: SND.just, rate: jitter(0.02), bus: uiBus })) tone(1320, 0.12, 'sine', 0.15);
  },
  // ジャストが続くと上がっていく音。n は続いた回数
  // CONFIG.sound.rally の音階を1つずつ上がり、top で止まる。chord 回からは、下に2つ足して和音にする。
  justNote(n = 1) {
    if (!ctx) return;
    const R = SND.rally;
    const L = R.scale.length;
    const k = Math.min(n - 1, R.top);
    const f = (i) => R.base * 2 ** (R.scale[((i % L) + L) % L] / 12 + Math.floor(i / L));
    const bell = (fr, v, d) => {
      tone(fr, 0.5, 'sine', v, 0, uiBus, d);
      tone(fr * 2, 0.16, 'triangle', v * 0.3, 0, uiBus, d);
      tone(fr * 4.02, 0.05, 'sine', v * 0.15, 0, uiBus, d);
    };
    bell(f(k), R.vol, 0.02);
    // 和音の下の2つは、少し遅らせて重ねる
    if (n >= R.chord) {
      bell(f(k - 2), R.vol * 0.55, 0.05);
      bell(f(k - 4), R.vol * 0.45, 0.08);
    }
  },
  chance: () => {
    tone(988, 0.1, 'triangle', 0.2);
    setTimeout(() => tone(1319, 0.16, 'triangle', 0.22), 90);
  },
  // 打つタイミングの合図。tick は近づいている間、pon は打つ瞬間に鳴らす
  tick: () => tone(880, 0.05, 'sine', 0.18),
  pon: () => {
    tone(1320, 0.14, 'sine', 0.26);
    tone(660, 0.14, 'triangle', 0.11);
  },
  // ナビのふきだしが出る音。kind は 'robo'（ロボマル）か 'kid'（代わりのキャラ）
  // voice はロボマルの声の録音（navi_〈voice〉）。声がないときは短い音を鳴らし、mood で高さを変える。
  navi(kind = 'robo', mood = 'normal', voice = null) {
    if (voice && kind === 'robo' && B[`navi_${voice}`]) {
      duck(SND.duckCrowd, SND.duckCrowdHold);
      if (play(`navi_${voice}`, { vol: SND.navi, bus: uiBus })) return;
    }
    const up = mood === 'happy' ? 1.12 : mood === 'sad' ? 0.84 : 1;
    if (kind === 'robo') {
      tone(1760 * up, 0.05, 'square', 0.05);
      tone((mood === 'surprised' ? 2640 : 2350) * up, 0.07, 'square', 0.05, mood === 'sad' ? -500 : 0, uiBus, 0.08);
    } else {
      tone(880 * up, 0.12, 'triangle', 0.16);
      tone(1175 * up, 0.16, 'triangle', 0.14, 0, uiBus, 0.09);
    }
  },
  // 必殺ショットを打った音
  special: () => {
    duck(SND.duckCrowd, SND.duckCrowdHold);
    if (!play('special_hit', { vol: 0.9 })) {
      tone(300, 0.5, 'sawtooth', 0.12, 1200);
      tone(1500, 0.4, 'triangle', 0.2, -600);
    }
  },
  // 力がたまる音。必殺ショットのチャンスなどで鳴らす
  charge: () => {
    if (!play('special_charge', { vol: 0.6, bus: uiBus })) sfx.chance();
  },
  // タワーのボスが乱入するときのサイレン。こわくならないように、明るい音で短くする
  siren: () => {
    duck(0.5, 1.6);
    if (!play('boss_siren', { vol: 0.7, bus: uiBus })) {
      for (let i = 0; i < 2; i++) setTimeout(() => tone(700, 0.3, 'square', 0.08, 500), i * 380);
    }
  },
  // ボスが乱入するときの「チャレンジャー！」の声
  bossVoice: () => {
    duck(0.5, 1.2);
    play('boss_voice', { vol: 0.9, bus: uiBus });
  },
  // タワーのボスの声。順に、ダメージを受けたとき、怒ったとき、倒れたとき
  bossHurt: () => {
    duck(0.6, 0.8);
    if (!play('boss_hurt', { vol: 0.85, bus: uiBus })) tone(220, 0.18, 'sawtooth', 0.07, 140);
  },
  bossRage: () => {
    duck(0.5, 1.4);
    if (!play('boss_rage', { vol: 0.9, bus: uiBus })) tone(110, 0.5, 'sawtooth', 0.09, 70);
  },
  bossDown: () => {
    duck(0.5, 1.6);
    if (!play('boss_down', { vol: 0.9, bus: uiBus })) tone(440, 0.6, 'triangle', 0.08, 120);
  },
  // 地図で次の相手へ進む音。タワー・トーナメント・サバイバルで使う
  towerUp: () => {
    if (!play('tower_up', { vol: 0.6, bus: uiBus })) {
      sfx.chance();
      setTimeout(sfx.chance, 160);
    }
  },
  // ---------- 画面のつなぎ ----------
  // wipe は画面を横切るボール、swoosh はカメラの移動、vsSlash は VS 画面の帯が切りこむ音、vsShatter は VS 画面が割れる音
  wipe: () => {
    if (!play('ui_wipe', { vol: 0.5, rate: jitter(0.03), bus: uiBus })) sfx.spx('whoosh', 0.7);
  },
  swoosh: () => {
    if (!play('ui_swoosh', { vol: 0.35, rate: jitter(0.04), bus: uiBus })) sfx.spx('whoosh', 0.45);
  },
  vsSlash: () => {
    if (!play('vs_slash', { vol: 0.6, bus: uiBus })) sfx.chance();
  },
  vsShatter: () => {
    duck(0.6, 0.8);
    if (!play('vs_shatter', { vol: 0.65, bus: uiBus })) {
      sfx.spx('zap', 0.8);
      sfx.spx('sparkle', 0.7);
    }
  },
  // ラリー・フィーバー。順に、ヒートアップ、フィーバータイムの始まり、光の輪を通したとき（js/fever.js）
  feverHeat: () => {
    if (!play('fever_heat', { vol: 0.55, bus: uiBus })) sfx.spx('charge', 0.7);
  },
  feverStart: () => {
    duck(0.55, 1.6);
    if (!play('fever_start', { vol: 0.6, bus: uiBus })) {
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'square', 0.1, 0, uiBus, i * 0.09));
    }
    play('fever_voice', { vol: 0.85, bus: uiBus, delay: 0.35 });
  },
  feverBonus: () => {
    if (!play('fever_bonus', { vol: 0.6, rate: jitter(0.03), bus: uiBus })) sfx.spx('sparkle', 0.9);
  },
  // ミラクルカウンター。時間が止まる音と「ミラクルカウンター！」の声
  miracle: () => {
    duck(0.5, 1.4);
    if (!play('miracle', { vol: 0.8, bus: uiBus })) {
      tone(1800, 0.35, 'triangle', 0.14, -1200);
      tone(220, 0.45, 'sawtooth', 0.12, 600, uiBus, 0.2);
      sfx.spx('sparkle', 0.9);
    }
    play('miracle_voice', { vol: 0.9, bus: uiBus, delay: 0.3 });
  },
  // 夜のコートで、照明塔が1本ずつ点く音。k は 0 から数えた塔の番号で、少しずつ低くする
  lampOn: (k = 0) => {
    if (!play('lamp_on', { vol: 0.55, rate: 1 - k * 0.03 + jitter(0.02), bus: uiBus })) sfx.spx('zap', 0.4);
  },
  // 観客の手拍子。on で少しずつ大きくなり、off で小さくなって止まる。録音がなければ何もしない
  clap(on, vol = 0.5) {
    if (!ctx) return;
    if (on) {
      if (!clap) {
        const b = B.fever_clap && B.fever_clap[0];
        if (!b) return;
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        g.connect(crowdBus);
        clap = { s: loopSource(b, g), g };
      }
      clap.g.gain.setTargetAtTime(vol, ctx.currentTime, 0.25);
    } else if (clap) {
      const c = clap;
      clap = null;
      c.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
      setTimeout(() => {
        try {
          c.s.stop();
        } catch {
          /* もう止まっている */
        }
      }, 2000);
    }
  },
  // BGM の速さの倍率。速くすると音も高くなる
  // フィーバータイムを盛り上げるために使う。別の曲を重ねると拍がずれるので、速さだけを変える。
  bgmRate(r = 1, time = 0.6) {
    bgmRate = r;
    if (ctx && bgm) bgm.s.playbackRate.setTargetAtTime(r, ctx.currentTime, time / 3);
  },
  // ボタンの音。どれを鳴らすかは js/uifx.js の soundOf が決める
  tap: () => {
    if (!play('ui_tap', { vol: 0.5, rate: jitter(0.03), bus: uiBus })) tone(1100, 0.04, 'sine', 0.08);
  },
  ok: () => {
    if (!play('ui_ok', { vol: SND.ui.ok, rate: jitter(0.03), bus: uiBus })) sfx.tap();
  },
  back: () => {
    if (!play('ui_back', { vol: SND.ui.back, rate: jitter(0.03), bus: uiBus })) sfx.tap();
  },
  toggle: () => {
    if (!play('ui_toggle', { vol: SND.ui.toggle, rate: jitter(0.04), bus: uiBus })) sfx.tap();
  },
  // 大きな文字が出る音
  text: (delay = 0) => {
    if (!play('ui_text', { vol: SND.ui.text, delay, bus: uiBus })) {
      tone(1600, 0.3, 'triangle', 0.06, 1200, uiBus, delay);
    }
  },
  // コインの数が増えていく間の音。k は何回目かで、少しずつ高くする
  coinTick: (k = 0) => {
    if (ctx) tone(2350 * 2 ** (Math.min(k, 12) / 48), 0.05, 'square', 0.025, 0, uiBus);
  },
  // コインの数が増え終わったときの音
  coin: () => {
    if (!ctx) return;
    tone(1975, 0.09, 'square', 0.05, 0, uiBus);
    tone(2637, 0.35, 'square', 0.05, 0, uiBus, 0.08);
    tone(5274, 0.25, 'sine', 0.03, 0, uiBus, 0.08);
    tone(3951, 0.4, 'sine', 0.025, 0, uiBus, 0.16);
  },
  // カプセルを出す演出の音。crank はハンドル（k は何回目かで、少しずつ高くする）、pop は出てくる音、roll は転がる音
  // 録音 capsule_drop には転がる音まで入っているので、録音があるとき roll は鳴らさない。
  crank: (k = 0) => {
    if (!ctx) return;
    if (play('capsule_crank', { vol: SND.capsule.crank, rate: (1 + (k % 8) * SND.capsule.crankRise) * jitter(0.02) })) {
      return;
    }
    noise(0.04, 0.35, 2600 + (k % 8) * 120, 1800, 4);
    tone(900 + (k % 8) * 40, 0.035, 'square', 0.04, -200, sfxBus);
  },
  pop: () => {
    if (!ctx || play('capsule_drop', { vol: SND.capsule.drop, rate: jitter(0.03) })) return;
    tone(320, 0.16, 'sine', 0.35, 420, sfxBus);
    noise(0.08, 0.3, 1800, 600, 1.2);
  },
  roll: () => {
    if (!ctx || B.capsule_drop?.length) return;
    for (let i = 0; i < 5; i++) noise(0.05, 0.22 - i * 0.03, 900 - i * 60, 500, 2, 'bandpass', i * 0.11);
  },
  // カプセルが開く音。tier はレア度（★の数）で、★★からは上がっていく音階ときらきらを足す
  // big はスペシャルカプセルのときで、音階を高く長くする。
  open(tier = 1, big = false) {
    if (!ctx) return;
    const rec = play('capsule_open', { vol: SND.capsule.open, rate: big ? 1.25 : 1 });
    if (!rec) {
      tone(520, 0.12, 'square', 0.12, 700, sfxBus);
      noise(0.12, 0.4, 3000, 900, 1);
    }
    // ★は録音の音だけにする
    if (rec && tier < 2) return;
    const notes = big
      ? [0, 4, 7, 12, 16, 19, 24, 28, 31, 36]
      : tier >= 3
        ? [0, 4, 7, 12, 16, 19, 24]
        : tier === 2
          ? [0, 4, 7, 12, 16]
          : [0, 4, 7, 12];
    const base = big ? 880 : 784;
    const len = big ? 0.8 : 0.5;
    notes.forEach((st, i) => {
      const f = base * 2 ** (st / 12);
      tone(f, len, 'triangle', 0.12, 0, uiBus, 0.12 + i * 0.075);
      tone(f * 2, len / 2, 'sine', 0.05, 0, uiBus, 0.12 + i * 0.075);
    });
    if (tier >= 2) sfx.spx('sparkle', tier >= 3 ? 0.9 : 0.6);
    if (big) setTimeout(() => sfx.spx('sparkle', 1), 650);
  },
  // ロゴの文字をつつくと鳴る、木琴に近い音。k は文字の番号で、ドから順に上がる
  note(k) {
    if (!ctx) return;
    const f = SND.ui.noteBase * 2 ** (SND.ui.scale[k % SND.ui.scale.length] / 12 + Math.floor(k / SND.ui.scale.length));
    tone(f, 0.55, 'sine', 0.22);
    tone(f * 2, 0.18, 'triangle', 0.07);
    tone(f * 4.02, 0.06, 'sine', 0.04);
  },
  // ロゴの文字を全部つついたときの音
  fanfare() {
    if (!ctx) return;
    [0, 4, 7, 12, 16].forEach((st, i) => {
      const f = SND.ui.noteBase * 2 ** (st / 12);
      tone(f, 0.5, 'sine', 0.2, 0, uiBus, i * 0.09);
      tone(f * 2, 0.2, 'triangle', 0.06, 0, uiBus, i * 0.09);
    });
  },
  // BGM をなめらかに切りかえる。name は menu・match・matchpoint・victory・boss で、null なら止める
  // vol は大きさ（メニューの曲が 1）、fade は切りかえにかける秒。曲をまだ読めていなければ、読めたときに鳴らす。
  bgm(name, { loop = name !== 'victory', vol: v = 1, fade = 1.2 } = {}) {
    bgmWant = name;
    bgmWantOpt = { loop, vol: v, fade };
    if (!ctx) return;
    if (bgm && bgm.name === name) {
      if (bgm.vol !== v) {
        bgm.vol = v;
        bgm.g.gain.setTargetAtTime(v, ctx.currentTime, fade / 3);
      }
      return;
    }
    if (bgm) {
      const old = bgm;
      old.g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 3);
      setTimeout(
        () => {
          try {
            old.s.stop();
          } catch {
            /* もう止まっている */
          }
        },
        fade * 1000 + 1500,
      );
      bgm = null;
    }
    if (!name) return;
    bgmBuffer(name).then((b) => {
      if (!b || bgmWant !== name || (bgm && bgm.name === name)) return;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.connect(bgmBus);
      let s;
      if (loop) s = loopSource(b, g);
      else {
        s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(g);
        s.start();
      }
      s.playbackRate.value = bgmRate;
      g.gain.setTargetAtTime(v, ctx.currentTime, fade / 3);
      bgm = { name, s, g, vol: v };
      s.onended = () => {
        if (bgm && bgm.s === s) bgm = null;
      };
      // ほかの曲は音のデータを捨てて、メモリを空ける。mp3 は残っている
      for (const k of Object.keys(bgmBuf)) if (k !== name && k !== BGM_PAIR[name]) delete bgmBuf[k];
      // 次に使う曲を音に戻しておく。マッチポイントですぐ切りかえるため
      if (BGM_PAIR[name]) bgmBuffer(BGM_PAIR[name]);
    });
  },
  // 必殺ショットの途中や、キャラの登場などで鳴らす短い音。すべてその場で作る。k は大きさ（0〜1）
  spx(name, k = 1) {
    if (!ctx) return;
    const S = sfxBus;
    if (name === 'zap') {
      noise(0.16, 0.5 * k, 5000, 1800, 1.2, 'highpass');
      tone(1200, 0.14, 'square', 0.12 * k, -950, S);
    } else if (name === 'boom') {
      noise(0.7, 0.95 * k, 420, 60, 0.7, 'lowpass');
      tone(95, 0.55, 'sine', 0.6 * k, -55, S);
    } else if (name === 'whoosh') noise(0.38, 0.45 * k, 500, 3200, 1.4);
    else if (name === 'poof') {
      noise(0.26, 0.4 * k, 1400, 300, 0.9);
      tone(620, 0.2, 'sine', 0.14 * k, -300, S);
    } else if (name === 'charge') {
      tone(180, 0.55, 'sawtooth', 0.09 * k, 900, S);
      tone(360, 0.55, 'sine', 0.12 * k, 1500, S);
    } else if (name === 'laser') {
      tone(1600, 0.28, 'square', 0.14 * k, -1350, S);
      noise(0.2, 0.35 * k, 3000, 800, 1);
    } else if (name === 'sparkle') {
      [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13 * k, 0, S, i * 0.06));
    } else if (name === 'wind') noise(0.6, 0.4 * k, 300, 1400, 2.2);
    else if (name === 'ghost') {
      tone(540, 0.6, 'triangle', 0.14 * k, -180, S);
      tone(810, 0.5, 'sine', 0.07 * k, -260, S, 0.05);
    } else if (name === 'thud') {
      noise(0.22, 0.6 * k, 380, 80, 0.8, 'lowpass');
      tone(130, 0.2, 'sine', 0.4 * k, -60, S);
    }
  },
  // 動作確認用。鳴っている BGM や、読みこんだ音の状態を返す
  state: () => ({
    bgm: bgm ? bgm.name : null,
    decoded: Object.keys(bgmBuf),
    amb: amb ? (amb.b === (B.crowd_bed && B.crowd_bed[0]) ? 'crowd_bed' : 'ambience') : null,
    ambLevel: amb ? amb.level : null,
    voices: Object.keys(B).filter((k) => k.startsWith('cv_')),
    crowd: crowdPick(),
    waves: !!loops.waves,
    loops: Object.keys(loops),
    clap: !!clap,
    rate: bgmRate,
    vol: { ...vol },
    duck: duckBus ? +duckBus.gain.value.toFixed(2) : null,
  }),
};
