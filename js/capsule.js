// なかまカプセル の くじ（docs/gacha-events.md の 3）。画面・3D は ここに 書かない（js/main.js・js/machine.js）
// ・レア度（js/characters.js の rarity）を rates の わりあいで えらぶ → その レア度の キャラから 1人
// ・スタンプ：新しい なかまが 出なかった ときに 1こ。need こ たまると、つぎは かならず 新しい なかま（その レア度は rates の わりあいで）
// ・同じ キャラ：なかよし Lv が 1つ 上がる。Lv が max なら コインが refund の わりあい もどる
// ・保存（record）：owned（いる なかま）・lv（なかよし Lv）・stamps（スタンプ）・pulls（まわした 回数）
// ・数字は config.js の capsule。rng は 0〜1 の 数を かえす 関数（ためしやすいように わたせる）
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
  return rec;
}

// レア度ごとの キャラ
export const byTier = (t) => KEYS.filter((k) => (CHARACTERS[k].rarity || 1) === t);

// まだ 出す ものが あるか（全員 いて、全員 Lv が max なら おしまい）
export const capsuleDone = (rec, C) => KEYS.every((k) => lvOf(rec, k) >= C.lv.max);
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

// 1回 まわす：{ key, tier, kind: 'new' | 'up' | 'max', lv, refund, stamps, pity }。rec を 書きかえる（コインは 呼ぶ 方で）
//   pity：スタンプが たまって かならず 新しい なかま だった
export function capsuleDraw(rec, C, rng = Math.random) {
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
