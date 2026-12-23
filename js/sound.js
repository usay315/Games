// 効果音
// ・打つ音・バウンド・ネット・シューズ・スイング・観客は、Freesound の CC0 の録音（assets/sfx、出典は assets/sfx/CREDITS.md）
//   毎回少しずつ高さ・大きさを変え、場所（左右・遠さ）で聞こえ方を変える
// ・録音を読みこむまで・読みこめないときは、その場で作る音で鳴らす
// ・審判のコールは、ブラウザの読み上げ（英語の声）
// ・合図の音（チャンスなど）は、その場で作る音のまま
// ・ElevenLabs で作った音（assets/audio。一覧は assets/audio/manifest.json：tools/pipeline が書く）
//   special_charge（ひっさつチャンス）・special_hit（ひっさつショット）・point_jingle（得点）・ui_tap（ボタン）
//   just（ジャストの「きらっ」）・hit_smash / hit_slice / hit_lob / hit_drop（球種ごとの打つ音。録音の打つ音に重ねる）
//   crowd_bed（観客のざわめき。2つのうち CONFIG.sound.crowd か ?crowd= の1つだけ読む。前の録音 ambience より先に使う）
//   boss_siren・boss_voice（タワーのボスの らんにゅう：サイレンと「チャレンジャー！」）・tower_up（タワーの地図で1つのぼる）
//   boss_hurt・boss_rage・boss_down（⑤ ボス HP バトル：ダメージ・いかりモード・たおれた）
//   ui_wipe・ui_swoosh・vs_slash・vs_shatter（画面のつなぎ：ボール・ワイプ、カメラの「シュッ」、VS の帯・われる）
//   fever_clap（観客の手拍子・くり返し）・fever_heat・fever_start・fever_voice・fever_bonus（ラリー・フィーバー）
//   miracle・miracle_voice（ミラクルカウンター）
//   lamp_on（よるの 照明塔が 点く「ガチャン」。画面ごとの場所）
//   ui_ok・ui_back・ui_toggle・ui_text（UI-3：決める・もどる・切りかえ・大きな 文字。js/uifx.js・main.js の ボタン）
//   BGM：menu・match（試合）・matchpoint（マッチポイント）・victory・boss（タワーのボス戦）
//   waves（ビーチの 波の音。ビーチを えらんだときだけ 読む・ながす：sfx.waves）
//   rain・wind・thunder（ハプニング天気：あめ・かぜの ループ、かみなりの ゴロゴロ。えらんだときだけ 読む：js/weather.js）
//   bnc_・step_・dive_〈地面〉（S-2 コートの 地面：はねる音・足音・飛びこみ。いまの 地面の ぶんだけ 読む：sfx.ground。CONFIG.sound.ground）
// ・BGM は mp3 のまま持っておき、鳴らすときだけ音に戻す（1分の曲で 20MB ほどになるので。古い iPad のメモリのため）
// ・音の大きさ：「おんがく」「こうかおん」（せってい。この端末に覚える）。打つ音・観客の声のときは BGM を少し下げる（ダッキング）
// ・数字は js/config.js の CONFIG.sound
import { CONFIG } from './config.js';
import { clamp01 } from './util.js';
import { query } from './url-params.js';
const SND = CONFIG.sound;
let ctx = null;
let sfxBus = null;
let crowdBus = null;
let uiBus = null;
let bgmBus = null;
let musicOut = null;
let fxOut = null;
let duckBus = null; // おんがく・こうかおん の大きさ、BGM を下げる所
const B = {}; // 種類 → 録音（AudioBuffer）の配列
const last = {}; // 同じ録音が続かないように
const GAIN = new WeakMap(); // 録音ごとの音量のそろえ（ElevenLabs の音は、通りごとに大きさがちがう）
const CUT = new WeakMap(); // 足音・はねる音の 録音：はじめの 1回の [はじまり, ながさ]（秒）
const ONSET = new WeakMap(); // 観客の 声の 録音：大きく なる ところ（秒）。そこから 鳴らすと「どっ」と すぐ 来る
const ATTACK = new Set(['cheer', 'applause', 'ooh']);
let amb = null; // 観客のざわめき（くり返し）
const LAZY = new Set(['waves', 'rain', 'wind', 'thunder']); // えらんだときだけ 読む音（キー → ファイルは lazyFiles）
const GROUND_KIND = ['bnc_', 'step_', 'dive_']; // S-2 地面の 音（bnc_clay など）
const isLazy = (k) => LAZY.has(k) || k.startsWith('cv_') || GROUND_KIND.some((p) => k.startsWith(p)); // キャラの 掛け声（cv_キャラ）も、えらんだ キャラだけ 読む
let ground = 'hard';
let groundKeys = []; // いまの 地面（js/stages.js の groundOf）と、その 音の キー
const lazyWant = new Set(); // 読みたい 音（音の しくみが はじまる 前に たのまれた ぶんも、あとで 読む）
const lazyFiles = {};
const lazyLoading = {};
const loops = {};
const loopWant = {}; // くり返す 環境の音（波・あめ・かぜ）：キー → { s, g }・ながしたい 大きさ（0 ＝ とめる）
let bgm = null; // 鳴っている BGM { name, s, g }
let bgmWant = null;
let bgmWantOpt = {}; // 鳴らしたい BGM（読みこみが終わったら鳴らす）
let bgmRate = 1; // BGM の速さ（ラリー・フィーバーで 少し速く。js/fever.js）
let clap = null; // 観客の手拍子（くり返し）{ s, g }
const bgmBytes = {}; // BGM の mp3（小さい）
const bgmBuf = {}; // 音に戻した BGM（鳴っている曲と、その組の曲だけ残す）
const bgmDecoding = {};
const BGM_PAIR = { match: 'matchpoint', matchpoint: 'match' }; // いっしょに用意しておく曲（すぐ切りかえるため）
const duckState = { until: 0, depth: 1 };
// 音の大きさ（0〜1）。耳で感じる大きさに近づけるため、2乗して使う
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
const VER = new URL(import.meta.url).search || '?v=20261207a';
const LISTEN_Z = 18; // 聞いている位置（自分のうしろのカメラ）
const SFX = (f) => new URL(`../assets/sfx/${f}`, import.meta.url).href; // ゲームでも tools のページでも同じ場所
const AUD = (f) => new URL(`../assets/audio/${f}`, import.meta.url).href;
const BGM_KEYS = new Set(['menu', 'victory', 'match', 'matchpoint', 'boss']);
// 観客のざわめき：2つのうちどちらか（?crowd=1 で もう1つ）
const crowdPick = () => {
  const q = query.get('crowd');
  return q !== null && q !== '' && !isNaN(+q) ? +q : SND.crowd;
};

export function initSound() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); // 大きな音が重なっても割れないように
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

// ElevenLabs の音：assets/audio/manifest.json → B[キー]。効果音は「平均の大きさ」をそろえる
const bytes = (url) =>
  fetch(url + VER).then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.arrayBuffer();
  });
const decode = (url) => bytes(url).then((ab) => new Promise((ok, ng) => ctx.decodeAudioData(ab, ok, ng)));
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
  return Math.max(0.3, Math.min(3, target / rms, 1.6 / (peak || 1))); // 少し超えても、まとめの圧縮（コンプレッサー）がおさえる
}
// 録音の 出だしの 静かな ところ（秒）：10ミリ秒ごとの 大きさが、いちばん 大きい ところの 半分に とどく 少し 前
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
  const i = r.findIndex((x) => x >= pk * 0.25); // 大きさの 2じょうで 0.25 ＝ 半分
  return clamp01(i * 0.01 - 0.03);
}
// 録音の はじめの 1回（秒）：[はじまり, ながさ]。10ミリ秒ごとの 大きさで、いちばん 大きい ところより 14dB 小さい 所を こえたら はじまり、
//   24dB 下まで さがって また こえたら 2回目（その 手前で 切る）。2回目が なければ 30dB 下まで。max 秒より 長く しない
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
                if (k !== 'crowd_bed' && k !== 'fever_clap') GAIN.set(b, levelGain(b));
                if (ATTACK.has(k)) ONSET.set(b, onset(b));
                (B[k] = B[k] || []).push(b);
              })
          ) // くり返しの音（ざわめき・手拍子）は、作るときに 大きさを そろえてある
            .catch(() => {}),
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

// えらんだときだけ 読む音：はじめて 使うときに 読む（1回だけ）
function lazyLoad(k) {
  if (B[k]) return Promise.resolve(B[k]);
  if (!lazyFiles[k] || !ctx) return Promise.resolve(null);
  return (lazyLoading[k] ||= Promise.all(lazyFiles[k].map((f) => decode(AUD(f))))
    .then((a) => {
      if (GROUND_KIND.some((p) => k.startsWith(p)) && !groundKeys.includes(k)) {
        delete lazyLoading[k];
        return null;
      } // 読んで いる うちに 地面が かわった
      const cut = SND.groundCut[k.split('_')[0]]; // 足音・はねる音：はじめの 1回だけ（CUT）
      if (cut) a.forEach((b) => CUT.set(b, firstHit(b, cut)));
      if (!LAZY.has(k)) a.forEach((b) => GAIN.set(b, levelGain(b, 0.13, CUT.get(b)))); // 掛け声・地面の 音：通りごとの 大きさを そろえる
      return (B[k] = a);
    })
    .catch(() => {
      delete lazyLoading[k];
      return null;
    }));
}
// くり返す 環境の音（ビーチの 波・あめ・かぜ）：level の 大きさで ながす（0 で とめる）。観客の ざわめきの 下で、ゆっくり 大きく・小さく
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

function pick(k) {
  const a = B[k];
  if (!a || !a.length) return null;
  let i = Math.floor(Math.random() * a.length);
  if (a.length > 1 && i === last[k]) i = (i + 1) % a.length;
  last[k] = i;
  return a[i];
}

// 録音を鳴らす。鳴らせたら true。attack：出だしの 静かな ところを とばす（観客の 声。ONSET）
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
  if (off) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + (cut ? 0.006 : 0.015));
  } // とばした ところから なめらかに（プチッと 鳴らない）
  if (cut) {
    const e = t + cut[1] / rate;
    const f = Math.min(0.05, cut[1] * 0.3) / rate;
    g.gain.setValueAtTime(v, e - f);
    g.gain.linearRampToValueAtTime(0, e);
  } // おわりも すっと 消す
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
const groundMix = () => SND.ground[ground] || SND.ground.hard; // S-2：いまの 地面の 音の 大きさ

// ---------- その場で作る音（録音がないときと、合図の音） ----------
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

// くり返す音：mp3 のはじめ・おわりの「音のないすきま」（エンコーダの都合。ブラウザによって残る）をとばしてくり返す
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
// ElevenLabs の crowd_bed があればそれ、なければ前の録音（ambience）。あとから crowd_bed が届いたら、なめらかに入れかえる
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
// BGM を少し下げる（打つ音・観客の声・審判のコールを聞きやすく）。depth：下げた大きさ（1 ＝ そのまま）、hold：下げておく秒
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
// BGM を音に戻す（鳴らすときだけ）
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

// 音の大きさ（せってい）。kind：'music'（おんがく）・'sfx'（こうかおん）、v：0〜1
export function getVolume() {
  return { ...vol };
}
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
function primeSpeech() {
  if (!('speechSynthesis' in window) || primed) return;
  primed = true;
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
  try {
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  } catch {
    /* 読み上げなし */
  } // iPhone・iPad は最初の1回をタップの中で
}

export const sfx = {
  // 打つ音。o = { pos（ボールの位置）, kind（球種）, hard（スマッシュ・強打） }
  //   o.speed：来た球の速さ（m/s）。速い球ほど少し高く・大きく（毎回少しずつランダムに）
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
    const lp = w.lp || (o.kind === 'slice' || o.kind === 'drop' ? 6000 : 0); // 切る球は、こすれたやわらかい音
    const ok = play(hard ? 'hitHard' : 'hit', { vol, rate, pan: w.pan, lp });
    if (ok && hard) play('hit', { vol: vol * 0.55, rate: rate * 0.9, pan: w.pan, lp: w.lp }); // 芯の音を重ねて厚みを出す
    if (!ok) {
      tone(420 + power * 260, 0.08, 'triangle', 0.35 * w.g, -200, sfxBus);
      tone(1600, 0.03, 'square', 0.06 * w.g, 0, sfxBus);
    }
    // 球種ごとの音（ElevenLabs）を重ねる：スマッシュ（o.smash）・スライス・ロブ・ドロップ
    const layer = o.smash ? 'smash' : o.kind === 'slice' || o.kind === 'lob' || o.kind === 'drop' ? o.kind : null;
    if (layer && SND.hitLayer[layer]) {
      play(`hit_${layer}`, { vol: vol * SND.hitLayer[layer], rate: jitter(0.04), pan: w.pan, lp: w.lp });
    }
    duck(SND.duckHit, SND.duckHitHold);
  },
  // 強く 打った ときの 低い「ドン」（VS-4a の 打った 感じ）：その場で 作る 低い 音と、こもった ノイズ。vol：0〜1
  //   タブレットの 小さい スピーカーでも 聞こえる ように、上の 音（三角波・150Hz から 下がる）を 重ねる
  thump(vol = 0.3, pos) {
    const w = where(pos);
    const v = vol * w.g;
    if (v <= 0.005) return;
    tone(150, 0.14, 'triangle', v * 0.8, -80, sfxBus);
    tone(70, 0.22, 'sine', v * 0.7, -25, sfxBus);
    noise(0.07, v * 0.45, 1600, 260, 0.7, 'lowpass');
  },
  // ラケットを振る「シュッ」
  swing(power = 0.5, pos) {
    const w = where(pos);
    play('swing', {
      vol: (0.18 + 0.3 * power) * w.g,
      rate: (0.92 + power * 0.18) * jitter(0.05),
      pan: w.pan,
      lp: w.lp,
    });
  },
  // バウンド。speed：ぶつかった速さ（上下）
  // k：音の 高さに かける（イベント球の でかボールは ひくい「ぼよん」：ゆるく 下がる ひくい 音も かさねる）
  //   S-2：地面の 音（bnc_〈地面〉）が あれば 重ねて、ボールの 録音は gd.ball の 大きさに（砂は ほぼ 地面の 音だけ）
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
  // ネットに当たる（白帯にかすったときは軽く）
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
    if (!cord) noise(0.18, 0.12 * w.g, 900, 300, 0.7, 'lowpass'); // ネットのゆれ
  },
  // 足音（S-2：地面の 録音 step_〈地面〉。ないときは その場で 作る 音）。vol：自分 1・あいて 小さく、pos：足の 場所
  step(vol = 1, pos = null) {
    const w = where(pos);
    if (play(`step_${ground}`, { vol: groundMix().step * vol * w.g, rate: jitter(0.06), pan: w.pan, lp: w.lp })) return;
    noise(0.05, 0.035 * vol, 900, 350, 0.8, 'lowpass');
  },
  // シューズの「キュッ」：すべる 地面（クレー・砂）では ほとんど 鳴らない（CONFIG.sound.ground の squeak）
  squeak(pos) {
    const w = where(pos);
    const sq = groundMix().squeak;
    if (sq <= 0) return;
    if (!play('squeak', { vol: SND.squeak * sq * w.g, rate: 0.82 + Math.random() * 0.4, pan: w.pan, lp: w.lp })) {
      tone(2300, 0.08, 'sine', 0.05 * sq, 800, sfxBus);
      tone(3100, 0.05, 'sine', 0.025 * sq, -600, sfxBus);
    }
  },
  // S-2：いまの 地面（js/stages.js の groundOf：hard・clay・grass・sand・space・wet）。その 地面の 音だけ 読んで、前の 地面の 音は すてる
  ground(g) {
    if (!SND.ground[g]) g = 'hard';
    if (g === ground && groundKeys.length) return;
    ground = g;
    const keys = [`bnc_${g}`, `step_${g}`, `dive_${g === 'space' ? 'hard' : g}`]; // うちゅうの 飛びこみは ハードの 音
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
  // 掛け声：key（キャラ）の 録音（ElevenLabs・3通り。assets/pipeline.json の sfx.cv_〜）。pos：キャラの 場所（向こうの コートは 小さく こもる）
  //   まだ 読めて いない・ないときは、いままでの その場で 作る「ハッ！」（pitch：キャラごとの 声の 高さ）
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
  // 飛びこみ（S-2：地面の 録音 dive_〈地面〉。ないときは その場で 作る 音）。pos：飛びこんだ キャラの 場所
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
  // ポイントが決まったとき（level：0.8 ふつう ／ 1.2 ゲーム ／ 1.4 以上 必殺・試合）
  //   S-1：決まった 瞬間に「どっ」。録音の 出だしを とばして すぐ 大きく・ざわめきも すぐ もどす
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
  ooh: (v = 1) => {
    duck(SND.duckCrowd, SND.duckCrowdHold * 0.6);
    return play('ooh', { vol: 0.85 * v, rate: jitter(0.03), bus: crowdBus, attack: true });
  }, // 「おぉー」（いい球・ぎりぎり）
  gasp: (v = 1) => {
    duck(SND.duckCrowd, SND.duckCrowdHold * 0.6);
    return play('gasp', { vol: 0.8 * v, rate: jitter(0.03), bus: crowdBus });
  }, // どよめき（ネットにかすった・飛びこみ）
  // ラリー中は観客が静かになる（true）。ポイントの合間はざわざわ（false）
  //   'toss'：S-1 トスの「しーん」。ざわめきを ほぼ 0 に・BGM を hold 秒 少し 下げる（打ったら hush(true) で ラリーの 大きさへ）
  hush(on, hold = 1) {
    if (on === 'toss') {
      ambTo(SND.amb.toss, 0.18);
      if (SND.tossMusic < 1) duck(SND.tossMusic, hold);
      return;
    }
    ambTo(on ? SND.amb.rally : SND.amb.between, on ? 0.35 : 1.2);
  },
  // ビーチの 波の音を ながす（true）・とめる（false）
  waves: (on) => setLoop('waves', on ? CONFIG.beach.waves : 0),
  // ハプニング天気：あめ・かぜの 音（level の 大きさ。0 で とめる）・かみなりの ゴロゴロ（delay 秒あと）・はじめに 読んでおく
  ambLoop: (k, level) => setLoop(k, level),
  thunder(delay = 0, v = 1) {
    lazyLoad('thunder').then((a) => {
      if (a) play('thunder', { vol: CONFIG.weather.storm.thunderVol * v, rate: jitter(0.06), delay, bus: crowdBus });
    });
  },
  prepare: (k) => {
    lazyWant.add(k);
    lazyLoad(k);
  },
  // 審判のコール（英語）。delay 秒あとに読み上げる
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
  // 得点：短いジングル（ElevenLabs）。ないときは2つの音
  win: () => {
    if (!play('point_jingle', { vol: 0.55, bus: uiBus })) {
      tone(660, 0.15, 'triangle', 0.22);
      setTimeout(() => tone(990, 0.25, 'triangle', 0.22), 110);
    }
  },
  lose: () => {
    tone(330, 0.2, 'triangle', 0.18);
    setTimeout(() => tone(247, 0.3, 'triangle', 0.18), 150);
  },
  // ジャスト：きらっ（ElevenLabs・3通り）。ないときは小さな音
  perfect: () => {
    if (!play('just', { vol: SND.just, rate: jitter(0.02), bus: uiBus })) tone(1320, 0.12, 'sine', 0.15);
  },
  // S-1 ジャストの 音階：n 回 続いた ジャスト → ド レ ミ ソ ラ を 1つずつ 上へ（いちばん 上で 止まる）。chord 回から 下に 2つ 足して 和音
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
    if (n >= R.chord) {
      bell(f(k - 2), R.vol * 0.55, 0.05);
      bell(f(k - 4), R.vol * 0.45, 0.08);
    } // ぱらっと 下から 重ねる
  },
  chance: () => {
    tone(988, 0.1, 'triangle', 0.2);
    setTimeout(() => tone(1319, 0.16, 'triangle', 0.22), 90);
  },
  tick: () => tone(880, 0.05, 'sine', 0.18),
  pon: () => {
    tone(1320, 0.14, 'sine', 0.26);
    tone(660, 0.14, 'triangle', 0.11);
  },
  // ④ ロボマルの ふきだし：出るときの「ピピッ」（ロボマル）・「ポロン」（かわりの 子）。mood で 音の 上がり下がり
  //   voice：ロボマルの 声（assets/audio/sfx/navi_<voice>.mp3。ElevenLabs で 読んで 道具で ロボットの 声に）。ロボマルが 話すときだけ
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
  // ひっさつショット：強い打球＋きらきら（ElevenLabs）。ないときは作る音
  special: () => {
    duck(SND.duckCrowd, SND.duckCrowdHold);
    if (!play('special_hit', { vol: 0.9 })) {
      tone(300, 0.5, 'sawtooth', 0.12, 1200);
      tone(1500, 0.4, 'triangle', 0.2, -600);
    }
  },
  // ひっさつチャンス：力がたまる音（ElevenLabs）。ないときは chance と同じ
  charge: () => {
    if (!play('special_charge', { vol: 0.6, bus: uiBus })) sfx.chance();
  },
  // タワー：ボスの らんにゅう（サイレン → 声）。こわくないよう、明るい音で短く。ないときは作る音
  siren: () => {
    duck(0.5, 1.6);
    if (!play('boss_siren', { vol: 0.7, bus: uiBus })) {
      for (let i = 0; i < 2; i++) setTimeout(() => tone(700, 0.3, 'square', 0.08, 500), i * 380);
    }
  },
  bossVoice: () => {
    duck(0.5, 1.2);
    play('boss_voice', { vol: 0.9, bus: uiBus });
  },
  // ⑤ ボス HP バトル：ダメージ「いたっ！」・いかりモード「グワーッ！」・たおれた「うわぁ〜」（なければ その場の 音）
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
  // タワー：地図で1つ上の階へ
  towerUp: () => {
    if (!play('tower_up', { vol: 0.6, bus: uiBus })) {
      sfx.chance();
      setTimeout(sfx.chance, 160);
    }
  },
  // 画面のつなぎ（ElevenLabs。js/transitions.js・js/screens.js）。ないときは その場で作る音
  //   wipe：ボールが ころがって 横切る・swoosh：カメラが すーっと 動く・vsSlash：VS の ななめの帯が 切りこむ・vsShatter：VS が われる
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
  // ラリー・フィーバー（js/fever.js。ElevenLabs）。ないときは その場で作る音
  //   feverHeat：5ラリー・feverStart：10ラリー（ファンファーレ → 「フィーバータイム！」の声）・feverBonus：リングを通った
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
  // ミラクルカウンター（②）：時間が 止まる「キュイーン → ドン」と「ミラクル カウンター！」の声。ないときは その場で作る音
  miracle: () => {
    duck(0.5, 1.4);
    if (!play('miracle', { vol: 0.8, bus: uiBus })) {
      tone(1800, 0.35, 'triangle', 0.14, -1200);
      tone(220, 0.45, 'sawtooth', 0.12, 600, uiBus, 0.2);
      sfx.spx('sparkle', 0.9);
    }
    play('miracle_voice', { vol: 0.9, bus: uiBus, delay: 0.3 });
  },
  // 画面ごとの場所（js/showcase.js・stadium.js）：よるの 照明塔が 1本ずつ 点く「ガチャン」（k：何本め。少しずつ 音の高さを 変える）
  lampOn: (k = 0) => {
    if (!play('lamp_on', { vol: 0.55, rate: 1 - k * 0.03 + jitter(0.02), bus: uiBus })) sfx.spx('zap', 0.4);
  },
  // 観客の手拍子（くり返し）：on で だんだん大きく、off で だんだん小さく。ないときは 何もしない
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
  // BGM の速さ（1 ＝ ふつう）。フィーバーで 少し速く・高く（曲を重ねると 拍が ずれるので、速さで もりあげる）
  bgmRate(r = 1, time = 0.6) {
    bgmRate = r;
    if (ctx && bgm) bgm.s.playbackRate.setTargetAtTime(r, ctx.currentTime, time / 3);
  },
  // ボタン：ぽん（ElevenLabs）。ないときは小さな音
  tap: () => {
    if (!play('ui_tap', { vol: 0.5, rate: jitter(0.03), bus: uiBus })) tone(1100, 0.04, 'sine', 0.08);
  },
  // UI-3：ボタンの 音を 分ける（ElevenLabs）。決める「ポンッ」・もどる「ポフッ」・切りかえ「カチッ」・大きな 文字「シャキーン」。ないときは tap
  ok: () => {
    if (!play('ui_ok', { vol: SND.ui.ok, rate: jitter(0.03), bus: uiBus })) sfx.tap();
  },
  back: () => {
    if (!play('ui_back', { vol: SND.ui.back, rate: jitter(0.03), bus: uiBus })) sfx.tap();
  },
  toggle: () => {
    if (!play('ui_toggle', { vol: SND.ui.toggle, rate: jitter(0.04), bus: uiBus })) sfx.tap();
  },
  text: (delay = 0) => {
    if (!play('ui_text', { vol: SND.ui.text, delay, bus: uiBus })) {
      tone(1600, 0.3, 'triangle', 0.06, 1200, uiBus, delay);
    }
  },
  // コイン（docs/gacha-events.md の 2）：数が ふえる 間の 小さな 音（k ＝ 何回め：少しずつ 高く）・さいごの 「チャリーン」。その場で 作る 音
  coinTick: (k = 0) => {
    if (ctx) tone(2350 * 2 ** (Math.min(k, 12) / 48), 0.05, 'square', 0.025, 0, uiBus);
  },
  coin: () => {
    if (!ctx) return;
    tone(1975, 0.09, 'square', 0.05, 0, uiBus);
    tone(2637, 0.35, 'square', 0.05, 0, uiBus, 0.08);
    tone(5274, 0.25, 'sine', 0.03, 0, uiBus, 0.08);
    tone(3951, 0.4, 'sine', 0.025, 0, uiBus, 0.16);
  },
  // なかまカプセル（docs/gacha-events.md の 3）：ElevenLabs の 録音（capsule_crank・capsule_drop・capsule_open。各 3案から ランダム）。ないときは その場で 作る 音
  //   crank：ハンドルの カチッ（k ＝ 何回め：少しずつ 高く）・pop：カプセルが ころん と 出る（録音は ころころ まで 入っている）・roll：ころころ
  //   open：パカッ → 光の 音（tier：レア度。★★ から 音階の かけあがりと キラキラを 足す。高いほど 長く 高く）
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
  // big：スペシャルカプセル（K-1）。同じ 音を 高く・長く（かけあがりを 2オクターブ・キラキラ 2回）
  open(tier = 1, big = false) {
    if (!ctx) return;
    const rec = play('capsule_open', { vol: SND.capsule.open, rate: big ? 1.25 : 1 });
    if (!rec) {
      tone(520, 0.12, 'square', 0.12, 700, sfxBus);
      noise(0.12, 0.4, 3000, 900, 1);
    } // パカッ
    if (rec && tier < 2) return; // ★ は 録音の キラッ だけ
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
  // 音階の ロゴ（UI-3）：k ばんめの 音（ド・レ・ミ…）。木琴のような 音を その場で 作る（もとの 音＋2ばいの 音を すぐ 小さく）
  note(k) {
    if (!ctx) return;
    const f = SND.ui.noteBase * 2 ** (SND.ui.scale[k % SND.ui.scale.length] / 12 + Math.floor(k / SND.ui.scale.length));
    tone(f, 0.55, 'sine', 0.22);
    tone(f * 2, 0.18, 'triangle', 0.07);
    tone(f * 4.02, 0.06, 'sine', 0.04);
  },
  // 音階の ロゴを ぜんぶ つついた：ドミソド の かけあがり
  fanfare() {
    if (!ctx) return;
    [0, 4, 7, 12, 16].forEach((st, i) => {
      const f = SND.ui.noteBase * 2 ** (st / 12);
      tone(f, 0.5, 'sine', 0.2, 0, uiBus, i * 0.09);
      tone(f * 2, 0.2, 'triangle', 0.06, 0, uiBus, i * 0.09);
    });
  },
  // BGM：name（'menu'・'match'・'matchpoint'・'victory'・'boss'）を、なめらかに切りかえて鳴らす。null で止める。ファイルがなければ何もしない
  //   vol：大きさ（1 ＝ メニューの BGM と同じ）、fade：切りかえの秒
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
      for (const k of Object.keys(bgmBuf)) if (k !== name && k !== BGM_PAIR[name]) delete bgmBuf[k]; // ほかの曲は mp3 にもどしておく
      if (BGM_PAIR[name]) bgmBuffer(BGM_PAIR[name]); // 組の曲も用意（マッチポイントですぐ切りかえる）
    });
  },
  // ひっさつ12種の とちゅうの音（その場で作る音。js/specials.js）。k：大きさ（0〜1）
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
  // 動作確認用：いま鳴っている BGM と、音に戻してある曲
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
