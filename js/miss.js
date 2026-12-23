// ミス（アウト・ネット・サーブの フォルト）：打ち方と 来た球の きびしさで おきる。数字は config.js の miss
//   rateMe・rateServe・rateCpu：ミスする 確率 p と、わけ ごとの 大きさ t（{ late: 0.1, power: 0.02, … }）
//   rollMiss：ミスするか。するなら { type：'net'｜'long'｜'wide', cause：いちばん 大きい わけ }
//   missAim：アウトの ねらい（ぎりぎりが 多い）。ネットは ball.js の solveNetShot で 打つ（depth を わたす）
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { clamp01 } from './util.js';

const M = CONFIG.miss;
const SL = CONFIG.court.serviceLine;
const ramp = (x, a, b) => clamp01((x - a) / (b - a));
const total = (t) => Object.values(t).reduce((a, b) => a + b, 0);

// じぶんの ラリーの 球：o（res・q・power・aim・dive）・inSpeed：来た球の 速さ・shaky：キャラの 不安定さ（テクニック）
//   ジャストなら、強く ふった・ライン ぎりぎり・はやい球の ミスだけ（すこし）
export function rateMe(o, inSpeed = 0, shaky = 1) {
  const R = M.me;
  const k = o.res === 'just' ? R.justK : R.offK;
  const t = {};
  if (o.res === 'early' || o.res === 'late' || o.res === 'near') {
    t[o.res === 'early' ? 'early' : 'late'] =
      R.timing[0] + (R.timing[1] - R.timing[0]) * clamp01((1 - (o.q ?? 1)) / 0.8);
  }
  if (o.res === 'far' || o.dive) t.far = R.far;
  t.power = R.power * ramp(o.power ?? 0.45, 0.6, 1) * k;
  t.edge = R.edge * ramp(Math.abs(o.aim ?? o.lane ?? 0), 0.6, 1) * k;
  t.pace = R.pace * ramp(inSpeed, M.pace[0], M.pace[1]) * k;
  for (const key in t) t[key] *= shaky;
  return { p: Math.min(R.max, total(t)), t };
}

// じぶんの サーブ：q（トスの いちばん上との ずれ）・off（マイナス＝はやい）・just・power・second（セカンドサーブ）
export function rateServe({ q = 1, off = 0, just = true, power = 0.5, second = false }) {
  const R = M.serve;
  const t = { base: R.base, power: R.power * ramp(power, 0.5, 1) * (just ? R.justK : 1) };
  if (!just) t[off < 0 ? 'early' : 'late'] = R.timing * (1 - q);
  if (second) for (const key in t) t[key] *= R.second;
  return { p: Math.min(R.max, total(t)), t };
}

// CPU の ラリーの 球：stretch（くずされた 0〜1.4）・inSpeed・deep（さげられた 0〜1）・attack・rally・dive・special（ひっさつを かえした）
//   err：つよさと テクニック（cpu.mod.cpuErr。よわい 1.5・つよい 0.6 など）
export function rateCpu(c) {
  const R = M.cpu;
  const t = { base: R.base };
  t.stretch = R.stretch * Math.min(1.4, c.stretch || 0);
  t.pace = R.pace * ramp(c.inSpeed || 0, M.pace[0], M.pace[1]);
  t.deep = R.deep * clamp01(c.deep || 0);
  if (c.attack) t.attack = R.attack;
  t.rally = Math.min(R.rally[2], Math.max(0, (c.rally || 0) - R.rally[0]) * R.rally[1]);
  if (c.dive) t.dive = R.dive;
  if (c.special) t.special = R.special;
  for (const key in t) t[key] *= c.err ?? 1;
  return { p: Math.min(R.max, total(t)), t };
}

// ミスするか・どんな ミスか。kind：球種（ロブは ネットに かからない・ドロップは かかりやすい）・h：打点の 高さ
export function rollMiss(r, kind, h, rnd = Math.random) {
  if (!r || !(rnd() < r.p)) return null;
  const w = [0, 0, 0];
  let cause = 'base';
  let big = -1;
  for (const [k, v] of Object.entries(r.t)) {
    const ty = M.types[k] || M.types.base;
    for (let i = 0; i < 3; i++) w[i] += v * ty[i];
    if (v > big) {
      big = v;
      cause = k;
    }
  }
  if (kind === 'lob') w[0] = 0;
  else if (kind === 'drop') {
    w[0] *= 2;
    w[1] *= 0.2;
  }
  if (h !== undefined && kind !== 'lob') {
    if (h < 0.5) w[0] *= 1.8;
    else if (h > 1.6) w[1] *= 1.5;
  } // ひくい 打点は ネット・たかい 打点は ながく
  const x = rnd() * (w[0] + w[1] + w[2]);
  const type = x < w[0] ? 'net' : x < w[0] + w[1] ? 'long' : 'wide';
  return { type, cause };
}

// ミスの ねらい：side は 落ちる がわ（-1：CPU の コート・+1：じぶんの コート）。box：サーブの ボックス（x の はんい [小, 大]）
//   net → { tx, depth }（solveNetShot へ）・long／wide → { tx, tz }（ふつうに solveShot）
export function missAim(type, tx, tz, side, box = null, rnd = Math.random) {
  const out = (r) => r[0] + (r[1] - r[0]) * rnd() ** 1.6; // ぎりぎりの アウトが 多い（「おしい！」）
  if (type === 'net') {
    return {
      tx: Math.max(-HALF_W, Math.min(HALF_W, tx)),
      depth: M.netDepth[0] + (M.netDepth[1] - M.netDepth[0]) * rnd(),
    };
  }
  if (box) {
    if (type === 'long') return { tx, tz: side * (SL + out(M.long)) };
    const s = Math.sign(box[0] + box[1]) || 1; // ボックスの がわ（+1：右・-1：左）
    return Math.abs(tx) > HALF_W / 2 ? { tx: s * (HALF_W + out(M.wide)), tz } : { tx: -s * out(M.wide), tz }; // そとの サイドライン／まん中の 線の むこう
  }
  if (type === 'long') {
    return { tx: Math.max(-(HALF_W - 0.3), Math.min(HALF_W - 0.3, tx)), tz: side * (HALF_L + out(M.long)) };
  }
  const s = Math.abs(tx) > 0.3 ? Math.sign(tx) : rnd() < 0.5 ? -1 : 1;
  return { tx: s * (HALF_W + out(M.wide)), tz: side * Math.min(Math.abs(tz), HALF_L - 1) };
}
