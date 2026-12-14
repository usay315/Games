// なかまカプセル の くじ（docs/gacha-events.md の 3）。画面・3D は ここに 書かない（js/main.js・js/machine.js）
// ・レア度（js/characters.js の rarity）を rates の わりあいで えらぶ → その レア度の キャラから 1人
// ・スタンプ：新しい なかまが 出なかった ときに 1こ。need こ たまると、つぎは かならず 新しい なかま（その レア度は rates の わりあいで）
// ・同じ キャラ：なかよし Lv が 1つ 上がる。Lv が max なら コインが refund の わりあい もどる
// ・保存（record）：owned（いる なかま）・lv（なかよし Lv）・stamps（スタンプ）・pulls（まわした 回数）
// ・数字は config.js の capsule。rng は 0〜1 の 数を かえす 関数（ためしやすいように わたせる）
// ・へんしんチケット（12/14）：カプセルの おまけ。レア度ごとの わりあい（tickets.drop）で 1〜2まい。1まい ＝ へんしん（ゴールド・ダーク・きょだい・ぼうそう）× キャラ 1人
//   タワー・トーナメント・サバイバルで 1回 つかえる（フリーたいせん・れんしゅうは なし。つかう 所は js/main.js）。まだ なかまに なって いない キャラの チケットも 出る
//   保存は record.tickets（{ 'gold.rin': 2 } ＝ へんしん.キャラ: まい数）
// ・とくべつな ギア（G-2・12/14）：カプセルの おまけ。レア度ごとの わりあい（gear）で、まだ もって いない もの（gearLeft：'racket.dragon' など。js/gears.js）から 1つ
//   ここでは えらぶ だけ（もたせるのは 呼ぶ 方）。gearLeft を わたさない ときは 何も しない（乱数も つかわない）
import { CHARACTERS, START } from './characters.js';

const KEYS = Object.keys(CHARACTERS);
const owns = (rec, k) => (rec.owned || []).includes(k);
export const lvOf = (rec, k) => (owns(rec, k) ? Math.max(1, rec.lv?.[k] || 1) : 0);

// 保存の 形を そろえる（はじめて・こわれた 保存）。はじめは START の 4人
export function capsuleInit(rec) {
  if (!Array.isArray(rec.owned)) rec.owned = START.slice();
  rec.owned = [...new Set(rec.owned.filter((k) => CHARACTERS[k]))];
  for (const k of START) if (!rec.owned.includes(k)) rec.owned.push(k);
  if (!rec.lv || typeof rec.lv !== 'object') rec.lv = {};
  for (const k of rec.owned) rec.lv[k] = Math.max(1, Math.floor(rec.lv[k]) || 1);
  rec.stamps = Math.max(0, Math.floor(rec.stamps) || 0);
  rec.pulls = Math.max(0, Math.floor(rec.pulls) || 0);
  const tk = rec.tickets && typeof rec.tickets === 'object' ? rec.tickets : {};
  rec.tickets = {};
  for (const [key, n] of Object.entries(tk)) { const c = Math.floor(n) || 0; if (c > 0 && CHARACTERS[tkSplit(key).k]) rec.tickets[key] = c; }
  return rec;
}

// へんしんチケット：名前（'gold.rin'）・分ける・もって いる もの（へんしんの じゅん → キャラの じゅん）・1まい ふやす／つかう
export const tkKey = (v, k) => `${v}.${k}`;
export const tkSplit = (key) => { const [v, k] = String(key).split('.'); return { v, k }; };
export function tkList(rec, order = []) {
  const at = (v) => { const i = order.indexOf(v); return i < 0 ? 99 : i; };
  return Object.entries(rec.tickets || {}).filter(([, n]) => n > 0).map(([key, n]) => ({ key, n, ...tkSplit(key) }))
    .sort((a, b) => at(a.v) - at(b.v) || KEYS.indexOf(a.k) - KEYS.indexOf(b.k));
}
export const tkCount = (rec) => Object.values(rec.tickets || {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
export function tkGive(rec, key, n = 1) {
  rec.tickets = rec.tickets || {};
  rec.tickets[key] = (rec.tickets[key] || 0) + n;
}
export function tkUse(rec, key) {
  if (!(rec.tickets?.[key] > 0)) return false;
  if (--rec.tickets[key] <= 0) delete rec.tickets[key];
  return true;
}
// わりあいの 表（{ gold: 15, ... }）から 1つ
function pickW(w, rng) {
  const ks = Object.keys(w), sum = ks.reduce((s, k) => s + w[k], 0);
  let r = rng() * sum;
  for (const k of ks) { if ((r -= w[k]) < 0) return k; }
  return ks[ks.length - 1];
}
// カプセルの おまけ：レア度 tier の わりあいで 0〜2まい（[1まいめ が 出る %, 2まいめ も 出る %]）
function drawTickets(C, tier, rng) {
  const T = C.tickets, [p1, p2] = T?.drop?.[tier] || [0, 0], out = [];
  if (!(rng() * 100 < p1)) return out;
  const n = 1 + (rng() * 100 < p2 ? 1 : 0);
  for (let i = 0; i < n; i++) out.push(tkKey(pickW(T.kinds, rng), KEYS[Math.min(KEYS.length - 1, Math.floor(rng() * KEYS.length))]));
  return out;
}

// レア度ごとの キャラ
export const byTier = (t) => KEYS.filter((k) => (CHARACTERS[k].rarity || 1) === t);

// まだ 出す ものが あるか（全員 いて、全員 Lv が max で、とくべつな ギアも ぜんぶ 出たら おしまい）
export const capsuleDone = (rec, C, gearLeft = []) => KEYS.every((k) => lvOf(rec, k) >= C.lv.max) && !gearLeft.length;
// 全員 そろった か（トロフィー「なかま コンプリート」）
export const capsuleAll = (rec) => KEYS.every((k) => owns(rec, k));

// レア度を rates の わりあいで（pool に 1人も いない レア度は のぞく）
function pickTier(C, rng, ok = () => true) {
  const tiers = Object.keys(C.rates).map(Number).filter((t) => byTier(t).some(ok));
  const sum = tiers.reduce((s, t) => s + C.rates[t], 0);
  let r = rng() * sum;
  for (const t of tiers) { if ((r -= C.rates[t]) < 0) return t; }
  return tiers[tiers.length - 1];
}

// 1回 まわす：{ key, tier, kind: 'new' | 'up' | 'max', lv, refund, stamps, pity, tickets }。rec を 書きかえる（コインは 呼ぶ 方で）
//   pity：スタンプが たまって かならず 新しい なかま だった・tickets：おまけの へんしんチケット（['gold.rin', …]。もう rec に 足して ある）
//   gear：おまけの とくべつな ギア（'racket.dragon' など。なければ null。もたせるのは 呼ぶ 方）
export function capsuleDraw(rec, C, rng = Math.random, gearLeft = []) {
  capsuleInit(rec);
  const fresh = (k) => !owns(rec, k);
  const pity = rec.stamps >= C.stamp.need && KEYS.some(fresh);
  const ok = pity ? fresh : () => true;
  const tier = pickTier(C, rng, ok);
  const pool = byTier(tier).filter(ok);
  const key = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  const out = { key, tier, pity, refund: 0 };
  rec.pulls++;
  if (fresh(key)) {
    rec.owned.push(key); rec.lv[key] = 1; rec.stamps = 0;
    Object.assign(out, { kind: 'new', lv: 1 });
  } else {
    rec.stamps = Math.min(C.stamp.need, rec.stamps + 1);
    if (rec.lv[key] < C.lv.max) { rec.lv[key]++; Object.assign(out, { kind: 'up', lv: rec.lv[key] }); }
    else Object.assign(out, { kind: 'max', lv: rec.lv[key], refund: Math.floor(C.cost * C.lv.refund) });
  }
  out.stamps = rec.stamps;
  out.tickets = drawTickets(C, tier, rng);
  for (const t of out.tickets) tkGive(rec, t);
  out.gear = gearLeft.length && rng() * 100 < (C.gear?.[tier] || 0) ? gearLeft[Math.min(gearLeft.length - 1, Math.floor(rng() * gearLeft.length))] : null;
  return out;
}

// なかよし Lv で とくいの ★を 足した ステータス（自分の キャラだけに 使う）。lv 1 は そのまま
export function lvStats(stats, type, lv, C) {
  const keys = C.boost[type] || [], n = Math.max(0, (lv || 1) - 1) * C.lv.star;
  if (!n || !keys.length) return stats;
  const out = { ...stats };
  for (const s of keys) out[s] = (out[s] ?? 3) + n / keys.length;
  return out;
}
