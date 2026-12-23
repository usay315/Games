// なかまカプセルの抽選と、なかま・チケット・色ちがいの持ち物の計算
//
// 画面は js/ui/capsule-screen.js、3Dのマシンは js/machine.js。
// 引数の C は CONFIG.capsule、rec は端末に保存する記録（record）で、関数が直接書きかえる。コインの出し入れは呼ぶ側で行う。
// rng は0以上1未満の数を返す関数で、テストで結果を固定するときに渡す。
//
// ふつうのカプセルは、レア度を選んでから、そのレア度のキャラを1人選ぶ。
// 新しいなかまが出なかったときはスタンプが1つたまり、決めた数になると、次は必ず新しいなかまが出る。
// 同じキャラが出ると、なかよしレベルが1つ上がる。上限のときは、代わりにコインの一部がもどる。
// おまけとして、へんしんチケットと特別なギアがつくことがある。
//
// 記録の項目
//   owned    なかまのキャラの一覧
//   lv       なかよしレベル。{ キャラ: 1〜 }
//   stamps   スタンプの数
//   pulls    回した回数
//   tickets  へんしんチケット。{ 'gold.rin': 2 } のように、へんしんとキャラの組ごとの枚数
//   skins    持っている色ちがい。['gold.rin', …]
//   skinOn   使っている色ちがい。{ rin: 'gold' } のように持ち、ふつうの色のキャラは入れない
import { CHARACTERS, START } from './characters.js';
import { pick } from './util.js';

const KEYS = Object.keys(CHARACTERS);
const owns = (rec, k) => (rec.owned || []).includes(k);
// なかよしレベル。なかまでないキャラは0
export const lvOf = (rec, k) => (owns(rec, k) ? Math.max(1, rec.lv?.[k] || 1) : 0);

// 記録の足りない項目を補い、壊れた値を直す。最初からいるなかまは START の4人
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
  for (const [key, n] of Object.entries(tk)) {
    const c = Math.floor(n) || 0;
    if (c > 0 && CHARACTERS[tkSplit(key).k]) rec.tickets[key] = c;
  }
  // 色ちがい。持っていない色は、使う色から外す
  rec.skins = [
    ...new Set(
      (Array.isArray(rec.skins) ? rec.skins : []).filter((s) => {
        const { v, k } = tkSplit(s);
        return typeof s === 'string' && v && KEYS.includes(k);
      }),
    ),
  ];
  const on = rec.skinOn && typeof rec.skinOn === 'object' ? rec.skinOn : {};
  rec.skinOn = {};
  for (const [k, v] of Object.entries(on)) if (rec.skins.includes(tkKey(v, k))) rec.skinOn[k] = v;
  return rec;
}

// へんしんチケットと色ちがいは 'gold.rin'（種類とキャラ）の形のキーで表す。
// tkList は order の種類順、同じ種類の中ではキャラの一覧順に並べる。
const tkKey = (v, k) => `${v}.${k}`;
export const tkSplit = (key) => {
  const [v, k] = String(key).split('.');
  return { v, k };
};
export function tkList(rec, order = []) {
  const at = (v) => {
    const i = order.indexOf(v);
    return i < 0 ? 99 : i;
  };
  return Object.entries(rec.tickets || {})
    .filter(([, n]) => n > 0)
    .map(([key, n]) => ({ key, n, ...tkSplit(key) }))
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
// 重みの表（{ gold: 15, … }）から1つ選ぶ
function pickW(w, rng) {
  const ks = Object.keys(w);
  const sum = ks.reduce((s, k) => s + w[k], 0);
  let r = rng() * sum;
  for (const k of ks) {
    if ((r -= w[k]) < 0) return k;
  }
  return ks[ks.length - 1];
}
// おまけのチケットを0〜2枚引く。drop は [1枚目が出る%, 1枚目が出たときに2枚目も出る%]。
// まだなかまになっていないキャラのチケットも出る。
function drawTickets(C, tier, rng) {
  const T = C.tickets;
  const [p1, p2] = T?.drop?.[tier] || [0, 0];
  const out = [];
  if (!(rng() * 100 < p1)) return out;
  const n = 1 + (rng() * 100 < p2 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    out.push(tkKey(pickW(T.kinds, rng), KEYS[Math.min(KEYS.length - 1, Math.floor(rng() * KEYS.length))]));
  }
  return out;
}

export const byTier = (t) => KEYS.filter((k) => (CHARACTERS[k].rarity || 1) === t);

// もう出るものがないか。全員のなかよしレベルが上限で、特別なギアも出しきったら true
export const capsuleDone = (rec, C, gearLeft = []) => KEYS.every((k) => lvOf(rec, k) >= C.lv.max) && !gearLeft.length;
// 全員がなかまになったか
export const capsuleAll = (rec) => KEYS.every((k) => owns(rec, k));

// レア度を rates の割合で選ぶ。ok に合うキャラが1人もいないレア度は除く
function pickTier(C, rng, ok = () => true) {
  const tiers = Object.keys(C.rates)
    .map(Number)
    .filter((t) => byTier(t).some(ok));
  const sum = tiers.reduce((s, t) => s + C.rates[t], 0);
  let r = rng() * sum;
  for (const t of tiers) {
    if ((r -= C.rates[t]) < 0) return t;
  }
  return tiers[tiers.length - 1];
}

// キャラを1人もらい、結果を out に書く。kind は new（なかまになった）、up（レベルが上がった）、max（上限なのでコインがもどる）。
// stamp が false ならスタンプの数を変えない。
function take(rec, C, key, out, stamp = true) {
  if (!owns(rec, key)) {
    rec.owned.push(key);
    rec.lv[key] = 1;
    if (stamp) rec.stamps = 0;
    Object.assign(out, { kind: 'new', lv: 1 });
  } else {
    if (stamp) rec.stamps = Math.min(C.stamp.need, rec.stamps + 1);
    if (rec.lv[key] < C.lv.max) {
      rec.lv[key]++;
      Object.assign(out, { kind: 'up', lv: rec.lv[key] });
    } else Object.assign(out, { kind: 'max', lv: rec.lv[key], refund: Math.floor(C.cost * C.lv.refund) });
  }
  out.stamps = rec.stamps;
}
// おまけを引いて out に書く。チケットはここで rec に加えるが、ギアは選ぶだけで、渡すのは呼ぶ側
function bonus(rec, C, tier, rng, gearLeft, out) {
  out.tickets = drawTickets(C, tier, rng);
  for (const t of out.tickets) tkGive(rec, t);
  out.gear = gearLeft.length && rng() * 100 < (C.gear?.[tier] || 0) ? pick(gearLeft, rng) : null;
}

// 1回引く。戻り値は { key, tier, kind, lv, refund, stamps, pity, tickets, gear }。
//   pity     スタンプがたまっていて、必ず新しいなかまが出る回だったか
//   refund   もどるコインの数
//   tickets  おまけのチケット。もう rec に加えてある
//   gear     おまけの特別なギア（'racket.dragon' など）。なければ null
// gearLeft は、まだ持っていない特別なギアの一覧。空ならギアの抽選をせず、乱数も使わない。
// min は出すレア度の下限。スタンプがたまっていても、下限以上に新しいなかまが残っていなければ、スタンプは次の回まで残す。
export function capsuleDraw(rec, C, rng = Math.random, gearLeft = [], min = 1) {
  capsuleInit(rec);
  const fresh = (k) => !owns(rec, k);
  const high = (k) => (CHARACTERS[k].rarity || 1) >= min;
  const pity = rec.stamps >= C.stamp.need && KEYS.some((k) => fresh(k) && high(k));
  const ok = pity ? (k) => fresh(k) && high(k) : high;
  const tier = pickTier(C, rng, ok);
  const key = pick(byTier(tier).filter(ok), rng);
  const out = { key, tier, pity, refund: 0 };
  rec.pulls++;
  take(rec, C, key, out);
  bonus(rec, C, tier, rng, gearLeft, out);
  return out;
}

// 10連。1回ずつは capsuleDraw と同じで、最後の1回だけレア度の下限が minLast になる。同じギアは2回出さない
export function capsuleMulti(rec, C, rng = Math.random, gearLeft = []) {
  const M = C.multi;
  const left = gearLeft.slice();
  const out = [];
  for (let i = 0; i < M.n; i++) {
    const d = capsuleDraw(rec, C, rng, left, i === M.n - 1 ? M.minLast : 1);
    if (d.gear) left.splice(left.indexOf(d.gear), 1);
    out.push(d);
  }
  return out;
}

// 色ちがい。skinLeft はまだ持っていないもの、skinOf は使っている色（ふつうの色なら null）。
// skinSet は使う色を変える。v が null ならふつうの色にもどす。
export const skinLeft = (rec, C) =>
  C.special.skins.flatMap((v) => KEYS.map((k) => tkKey(v, k))).filter((s) => !(rec.skins || []).includes(s));
export const skinOf = (rec, k) => {
  const v = rec.skinOn?.[k];
  return v && (rec.skins || []).includes(tkKey(v, k)) ? v : null;
};
export function skinSet(rec, k, v) {
  rec.skinOn = rec.skinOn || {};
  if (v && (rec.skins || []).includes(tkKey(v, k))) rec.skinOn[k] = v;
  else delete rec.skinOn[k];
}
// スペシャルカプセルからもう出るものがないか。対象のレア度の全員が上限のレベルで、色ちがいもそろったら true
export const specialDone = (rec, C) =>
  !skinLeft(rec, C).length && byTier(C.special.tier).every((k) => lvOf(rec, k) >= C.lv.max);

// スペシャルカプセル。最高のレア度のキャラが必ず出て、色ちがいも1つもらえる。スタンプは増えも減りもしない。
// キャラは、まだなかまでない人、なかよしレベルが上がる人の順に優先する。
// 戻り値は capsuleDraw の形に special と skin を足したもの。skin は 'gold.rin' の形で、もう rec に加えてある。
// 色ちがいがそろっていれば null。色ちがいは見た目だけで、強さは変わらない。
export function capsuleSpecial(rec, C, rng = Math.random, gearLeft = []) {
  capsuleInit(rec);
  const S = C.special;
  const all = byTier(S.tier);
  const fresh = all.filter((k) => !owns(rec, k));
  const grow = all.filter((k) => lvOf(rec, k) < C.lv.max);
  const key = pick(fresh.length ? fresh : grow.length ? grow : all, rng);
  const out = { key, tier: S.tier, pity: false, refund: 0, special: true };
  rec.pulls++;
  take(rec, C, key, out, false);
  const left = skinLeft(rec, C);
  out.skin = left.length ? pick(left, rng) : null;
  if (out.skin) rec.skins.push(out.skin);
  bonus(rec, C, S.tier, rng, gearLeft, out);
  return out;
}

// なかよしレベルの分だけ、キャラのタイプに合う能力の★を増やす。自分のキャラだけに使う
export function lvStats(stats, type, lv, C) {
  const keys = C.boost[type] || [];
  const n = Math.max(0, (lv || 1) - 1) * C.lv.star;
  if (!n || !keys.length) return stats;
  const out = { ...stats };
  for (const s of keys) out[s] = (out[s] ?? 3) + n / keys.length;
  return out;
}
