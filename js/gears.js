// ギア（ラケットとくつ）の持ち物、装着、効果の計算。一覧と数字は CONFIG.gear
//
// rec は端末に保存する記録（record）で、関数が直接書きかえる。装着はキャラごとではなく、全員で同じものを使う。
//   gear     着けているギア { racket, shoes }
//   gearOwn  持っているギア { racket: [...], shoes: [...] }。最初は「いつもの」（std）だけ
//   gearNew  手に入れてまだ見ていないギア。'racket.big' の形で、画面に NEW と出す
// 引数の all が true なら、全部持っているものとして扱う（「ぜんぶ かいほう」が ON のとき）。
//
// 効果は2つに分かれる。いつも効くものは gearMods がキャラの数値に掛けるか足し、
// 場面によって変わるものは、打つときや走るときに gearFx と gearMove で調べる。
import { CONFIG } from './config.js';

const GC = CONFIG.gear;
export const GEAR_SLOTS = ['racket', 'shoes'];
export const gearIds = (slot) => Object.keys(GC[slot]);
export const gearDef = (slot, id) => GC[slot][id] || GC[slot].std;
export const gearKey = (slot, id) => `${slot}.${id}`;
export const gearSplit = (key) => {
  const [slot, id] = String(key).split('.');
  return { slot, id };
};
const validKey = (key) => {
  const { slot, id } = gearSplit(key);
  return !!GC[slot]?.[id] && id !== 'std';
};
// 手に入れ方。std は最初から、shop はおみせ、reward はごほうび、capsule はなかまカプセル
export const gearHow = (slot, id) => {
  const d = gearDef(slot, id);
  return id === 'std' ? 'std' : d.shop ? 'shop' : d.capsule ? 'capsule' : d.reward ? 'reward' : 'std';
};

// 記録の足りない項目を補い、壊れた値を直す
export function gearInit(rec) {
  if (!rec.gearOwn || typeof rec.gearOwn !== 'object') rec.gearOwn = {};
  if (!rec.gear || typeof rec.gear !== 'object') rec.gear = {};
  for (const s of GEAR_SLOTS) {
    const own = Array.isArray(rec.gearOwn[s]) ? rec.gearOwn[s].filter((id) => GC[s][id]) : [];
    if (!own.includes('std')) own.unshift('std');
    rec.gearOwn[s] = own;
    if (!GC[s][rec.gear[s]]) rec.gear[s] = 'std';
  }
  const fresh = Array.isArray(rec.gearNew) ? rec.gearNew : [];
  rec.gearNew = [
    ...new Set(fresh.filter((k) => validKey(k) && rec.gearOwn[gearSplit(k).slot].includes(gearSplit(k).id))),
  ];
}
export const gearHas = (rec, slot, id, all = false) => !!GC[slot][id] && (all || rec.gearOwn?.[slot]?.includes(id));
// ギアを選ぶ画面に並べるもの。持っているものだけを、一覧の順に返す
export const gearList = (rec, slot, all = false) => gearIds(slot).filter((id) => gearHas(rec, slot, id, all));
// 着けているギア。持っていないものが記録されていたら「いつもの」を返す
export const gearOn = (rec, slot, all = false) => (gearHas(rec, slot, rec.gear?.[slot], all) ? rec.gear[slot] : 'std');
// ギアを渡す。もう持っていれば何もせず false を返す。fresh が true なら NEW の印をつける
export function gearGive(rec, slot, id, fresh = true) {
  if (!GC[slot][id] || rec.gearOwn[slot].includes(id)) return false;
  rec.gearOwn[slot].push(id);
  if (fresh) rec.gearNew.push(gearKey(slot, id));
  return true;
}
// NEW の印を外す。keys を省くと全部外す。変わったら true を返す
export function gearSeen(rec, keys = null) {
  const n = rec.gearNew.length;
  rec.gearNew = keys ? rec.gearNew.filter((k) => !keys.includes(k)) : [];
  return rec.gearNew.length !== n;
}
// おみせで買う。買えたら true。画面でもう見ているので、NEW の印はつけない
export function gearBuy(rec, slot, id) {
  const d = GC[slot][id];
  if (!d?.shop || rec.gearOwn[slot].includes(id) || (rec.coins || 0) < d.shop) return false;
  rec.coins -= d.shop;
  return gearGive(rec, slot, id, false);
}
// ごほうびのギアを渡し、新しく渡したものの一覧（['racket.big', …]）を返す。
// earned は取れているトロフィーの id の Set。うちゅうコートで勝つともらえるものもある。
export function gearRewards(rec, earned) {
  const out = [];
  for (const slot of GEAR_SLOTS) {
    for (const id of gearIds(slot)) {
      const r = GC[slot][id].reward;
      if (!r) continue;
      const ok = r === 'space' ? (rec.courts?.space || 0) >= 1 : earned.has(r);
      if (ok && gearGive(rec, slot, id)) out.push(gearKey(slot, id));
    }
  }
  return out;
}
// なかまカプセルのおまけで、まだ出る特別なギア
export const gearLeft = (rec) =>
  GEAR_SLOTS.flatMap((s) =>
    gearIds(s)
      .filter((id) => GC[s][id].capsule && !rec.gearOwn[s].includes(id))
      .map((id) => gearKey(s, id)),
  );
// 持っている数と全部の数。「いつもの」は数えない
export const gearCount = (rec, all = false) => {
  const ids = GEAR_SLOTS.flatMap((s) =>
    gearIds(s)
      .filter((id) => id !== 'std')
      .map((id) => [s, id]),
  );
  return { own: ids.filter(([s, id]) => gearHas(rec, s, id, all)).length, total: ids.length };
};

// いつも効く効果を、キャラの数値（mod）に反映する。g は { racket, shoes }。キャラを出すときに1回だけ呼ぶ
export function gearMods(mod, g) {
  const R = gearDef('racket', g.racket).fx;
  const S = gearDef('shoes', g.shoes).fx;
  if (R.shotT) mod.shotT *= R.shotT;
  if (R.justAdd) mod.justWin += R.justAdd;
  if (R.reach) mod.reach *= R.reach;
  if (R.curve) mod.curve += R.curve;
  if (R.specialT) mod.special *= R.specialT;
  if (S.speed) mod.speed *= S.speed;
  if (S.dive) mod.dive += S.dive;
}
// CPU が着けるギア。キャラに合うもの（CONFIG.gear.cpuFav）から、slots が1ならラケットだけ、2ならくつも選ぶ。
// 0のときと、合うギアがないときは null。
export function cpuGear(key, slots) {
  const fav = GC.cpuFav[key];
  if (!fav || !slots) return null;
  const g = { racket: slots >= 1 && fav[0] ? fav[0] : 'std', shoes: slots >= 2 && fav[1] ? fav[1] : 'std' };
  return g.racket === 'std' && g.shoes === 'std' ? null : g;
}
// 場面によって変わる効果の表。ギアを着けていなければ空
export const gearFx = (g, slot) => (g ? gearDef(slot, g[slot]).fx : {});

// くつの効果で、走る速さと加速（走りだしと止まり）に掛ける数を返す。S はくつの fx、side は自分なら +1、CPU なら -1。
// wish は行きたい向き（長さ0〜1）、vel は今の速度。
// ctx は { court, fever（0〜2の段階）, wet（コートがぬれているか） }。
export function gearMove(S, side, wish, vel, ctx) {
  let speed = 1;
  let accel = 1;
  if (!S) return { speed, accel };
  const wl = Math.hypot(wish.x, wish.z);
  if (wl > 0.01 && (S.fwd || S.back)) {
    // 正ならネットのほうへ、負なら後ろへ走っている
    const along = (-wish.z * side) / wl;
    speed *= 1 + ((along > 0 ? (S.fwd ?? 1) : (S.back ?? 1)) - 1) * Math.abs(along);
  }
  if (S.grass && ctx.court === 'grass') speed *= S.grass;
  if (S.fever || S.calm) speed *= ctx.fever >= 1 ? (S.fever ?? 1) : (S.calm ?? 1);
  if (S.clayAcc && ctx.court === 'clay' && !ctx.wet) accel *= S.clayAcc;
  if (S.space && ctx.court === 'space') accel *= S.space;
  if (S.start || S.stop) {
    // 今の速度と同じ向きへ走るか、止まった状態から走るときは走りだし、それ以外は止まりの数を使う
    const gain = wish.x * vel.x + wish.z * vel.z >= 0 && wl > 0.01;
    accel *= gain ? (S.start ?? 1) : (S.stop ?? 1);
  }
  return { speed, accel };
}
