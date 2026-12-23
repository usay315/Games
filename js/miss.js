// ミス（ネット、アウト、サーブのフォルト）を起こす確率と、ミスした球の狙い。数字は CONFIG.miss。
//
// rateMe・rateServe・rateCpu は { p, t } を返す。p はミスする確率、t は原因ごとの大きさ（{ late: 0.1, power: 0.02, … }）。
// rollMiss がそれをもとに、ミスするかと、ネット・長いアウト・横のアウトのどれかを決める。
// missAim は、そのミスの球の狙いを返す
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { clamp01 } from './util.js';

const MISS = CONFIG.miss;
const SERVICE_LINE = CONFIG.court.serviceLine;
// x が a から b へ増えるあいだに、0 から 1 へ上がる値
const ramp = (x, a, b) => clamp01((x - a) / (b - a));
const total = (t) => Object.values(t).reduce((a, b) => a + b, 0);

// 自分のラリーの球。o は判定の結果（res・q）と打ち方（power・aim・dive）、inSpeed は来た球の速さ（m/s）、
// shaky はキャラのテクニックで決まる不安定さ。
// ジャストで打てば、強打・ライン際・速い球によるミスがわずかに残るだけになる。
// 「近すぎ」（near）は「遅い」に数える
export function rateMe(o, inSpeed = 0, shaky = 1) {
  const R = MISS.me;
  const k = o.res === 'just' ? R.justK : R.offK;
  const t = {};
  if (o.res === 'early' || o.res === 'late' || o.res === 'near') {
    t[o.res === 'early' ? 'early' : 'late'] =
      R.timing[0] + (R.timing[1] - R.timing[0]) * clamp01((1 - (o.q ?? 1)) / 0.8);
  }
  if (o.res === 'far' || o.dive) t.far = R.far;
  t.power = R.power * ramp(o.power ?? 0.45, 0.6, 1) * k;
  t.edge = R.edge * ramp(Math.abs(o.aim ?? o.lane ?? 0), 0.6, 1) * k;
  t.pace = R.pace * ramp(inSpeed, MISS.pace[0], MISS.pace[1]) * k;
  for (const key in t) t[key] *= shaky;
  return { p: Math.min(R.max, total(t)), t };
}

// 自分のサーブ。off はトスの最高点からのずれ（秒。マイナスなら早い）、q はそのタイミングの良さ（0〜1）、second はセカンドサーブか
export function rateServe({ q = 1, off = 0, just = true, power = 0.5, second = false }) {
  const R = MISS.serve;
  const t = { base: R.base, power: R.power * ramp(power, 0.5, 1) * (just ? R.justK : 1) };
  if (!just) t[off < 0 ? 'early' : 'late'] = R.timing * (1 - q);
  if (second) for (const key in t) t[key] *= R.second;
  return { p: Math.min(R.max, total(t)), t };
}

// CPU のラリーの球。stretch は体勢をくずされた度合い（0〜1.4）、deep はベースラインの後ろへ下げられた度合い（0〜1）、
// special は必殺ショットかミラクルカウンターを返したか、err は CPU の強さとテクニックで決まる倍率
export function rateCpu(c) {
  const R = MISS.cpu;
  const t = { base: R.base };
  t.stretch = R.stretch * Math.min(1.4, c.stretch || 0);
  t.pace = R.pace * ramp(c.inSpeed || 0, MISS.pace[0], MISS.pace[1]);
  t.deep = R.deep * clamp01(c.deep || 0);
  if (c.attack) t.attack = R.attack;
  t.rally = Math.min(R.rally[2], Math.max(0, (c.rally || 0) - R.rally[0]) * R.rally[1]);
  if (c.dive) t.dive = R.dive;
  if (c.special) t.special = R.special;
  for (const key in t) t[key] *= c.err ?? 1;
  return { p: Math.min(R.max, total(t)), t };
}

// ミスするかと、その種類を決める。ミスしなければ null。kind は球種、h は打点の高さ（m）。
// 原因ごとの傾向（CONFIG.miss.types）を重みにする。ロブはネットにかからず、ドロップはかかりやすい。
// 返す cause は、いちばん大きい原因
export function rollMiss(r, kind, h, rnd = Math.random) {
  if (!r || !(rnd() < r.p)) return null;
  const w = [0, 0, 0];
  let cause = 'base';
  let big = -1;
  for (const [k, v] of Object.entries(r.t)) {
    const ty = MISS.types[k] || MISS.types.base;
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
  // 低い打点はネットに、高い打点は長いアウトになりやすい
  if (h !== undefined && kind !== 'lob') {
    if (h < 0.5) w[0] *= 1.8;
    else if (h > 1.6) w[1] *= 1.5;
  }
  const x = rnd() * (w[0] + w[1] + w[2]);
  const type = x < w[0] ? 'net' : x < w[0] + w[1] ? 'long' : 'wide';
  return { type, cause };
}

// ミスした球の狙い。side は落ちる側（-1 は CPU のコート、1 は自分のコート）、box はサーブを入れる範囲の x（[小, 大]）。
// net は solveNetShot に渡す { tx, depth }、long と wide は solveShot に渡す { tx, tz } を返す
export function missAim(type, tx, tz, side, box = null, rnd = Math.random) {
  // ラインから外へ出る距離。小さい値が出やすいようにして、惜しいアウトを多くする
  const out = (r) => r[0] + (r[1] - r[0]) * rnd() ** 1.6;
  if (type === 'net') {
    return {
      tx: Math.max(-HALF_W, Math.min(HALF_W, tx)),
      depth: MISS.netDepth[0] + (MISS.netDepth[1] - MISS.netDepth[0]) * rnd(),
    };
  }
  if (box) {
    if (type === 'long') return { tx, tz: side * (SERVICE_LINE + out(MISS.long)) };
    const s = Math.sign(box[0] + box[1]) || 1; // ボックスの側（1 は右、-1 は左）
    // 狙いが外寄りならサイドラインの外へ、内寄りならセンターラインの向こうへ外す
    return Math.abs(tx) > HALF_W / 2 ? { tx: s * (HALF_W + out(MISS.wide)), tz } : { tx: -s * out(MISS.wide), tz };
  }
  if (type === 'long') {
    return { tx: Math.max(-(HALF_W - 0.3), Math.min(HALF_W - 0.3, tx)), tz: side * (HALF_L + out(MISS.long)) };
  }
  const s = Math.abs(tx) > 0.3 ? Math.sign(tx) : rnd() < 0.5 ? -1 : 1;
  return { tx: s * (HALF_W + out(MISS.wide)), tz: side * Math.min(Math.abs(tz), HALF_L - 1) };
}
