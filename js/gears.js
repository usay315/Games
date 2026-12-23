// ギア（ラケット・シューズ。12/14。docs/gear.md）：表は CONFIG.gear。ここは もって いる か・そうび・効き目の 計算
// ・保存（tennis.record）：gear＝{ racket, shoes }（そうび。全員の キャラで 同じ）・gearOwn＝{ racket: [...], shoes: [...] }（もって いる もの）
//   はじめは どちらも「いつもの」だけ。おうちの人の「ぜんぶ かいほう」なら ぜんぶ
//   gearNew＝[ 'racket.big', … ]（新しく 手に 入れて まだ 見て いない もの。おみせ・ギアの まどで NEW）
// ・手に 入れる（G-2）：おみせで 買う（gearBuy）・ごほうび（gearRewards：トロフィー・うちゅうで 勝つ）・なかまカプセルの おまけ（gearLeft → js/capsule.js）
// ・効き目：ステータス（statMods の 数）に かける・足す もの（gearMods）と、場面で かわる もの（main.js が gearFx を 見て つかう）
//   走る：gearMove（前・後ろ・走りだし・止まり・コート・フィーバー）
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
// 手に 入れ方：'std'（はじめから）・'shop'（おみせ）・'reward'（ごほうび）・'capsule'（なかまカプセル）
export const gearHow = (slot, id) => {
  const d = gearDef(slot, id);
  return id === 'std' ? 'std' : d.shop ? 'shop' : d.capsule ? 'capsule' : d.reward ? 'reward' : 'std';
};

// 保存の 形を そろえる（はじめて・こわれた 保存）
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
// そうびの 画面に ならべる もの（もって いる もの だけ。表の 順）
export const gearList = (rec, slot, all = false) => gearIds(slot).filter((id) => gearHas(rec, slot, id, all));
// そうび して いる もの（もって いない ものは「いつもの」）
export const gearOn = (rec, slot, all = false) => (gearHas(rec, slot, rec.gear?.[slot], all) ? rec.gear[slot] : 'std');
// もらう（おみせ・ごほうび・カプセル）。もう もって いれば false。fresh：NEW の しるしを つける
export function gearGive(rec, slot, id, fresh = true) {
  if (!GC[slot][id] || rec.gearOwn[slot].includes(id)) return false;
  rec.gearOwn[slot].push(id);
  if (fresh) rec.gearNew.push(gearKey(slot, id));
  return true;
}
// NEW を 見た（keys を わたさない ときは ぜんぶ）
export function gearSeen(rec, keys = null) {
  const n = rec.gearNew.length;
  rec.gearNew = keys ? rec.gearNew.filter((k) => !keys.includes(k)) : [];
  return rec.gearNew.length !== n;
}
// おみせで 買う：コインが たりて、まだ もって いない おみせの ギア。買えたら true（コインを へらして もつ。いま 見て いる ので NEW は つけない）
export function gearBuy(rec, slot, id) {
  const d = GC[slot][id];
  if (!d?.shop || rec.gearOwn[slot].includes(id) || (rec.coins || 0) < d.shop) return false;
  rec.coins -= d.shop;
  return gearGive(rec, slot, id, false);
}
// ごほうび：とれた トロフィー（earned：id の Set）・うちゅうコートで 勝った（rec.courts.space）。新しく もらえた もの（[ 'racket.big', … ]）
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
// なかまカプセルの おまけで まだ 出る とくべつな ギア（もって いない もの）
export const gearLeft = (rec) =>
  GEAR_SLOTS.flatMap((s) =>
    gearIds(s)
      .filter((id) => GC[s][id].capsule && !rec.gearOwn[s].includes(id))
      .map((id) => gearKey(s, id)),
  );
// もって いる 数・ぜんぶの 数（「いつもの」を のぞく）
export const gearCount = (rec, all = false) => {
  const ids = GEAR_SLOTS.flatMap((s) =>
    gearIds(s)
      .filter((id) => id !== 'std')
      .map((id) => [s, id]),
  );
  return { own: ids.filter(([s, id]) => gearHas(rec, s, id, all)).length, total: ids.length };
};

// ステータスに かける・足す（setChar で 1回）。g＝{ racket, shoes }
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
// CPU の ギア（G-2b）：キャラに にあう ギア（CONFIG.gear.cpuFav）から slots 枠（0 なし・1 ラケット・2 ラケットと くつ）。なければ null
//   racket・shoes を 直に わたすと その 枠だけ（サバイバル：ラケットだけ・両方）
export function cpuGear(key, slots) {
  const fav = GC.cpuFav[key];
  if (!fav || !slots) return null;
  const g = { racket: slots >= 1 && fav[0] ? fav[0] : 'std', shoes: slots >= 2 && fav[1] ? fav[1] : 'std' };
  return g.racket === 'std' && g.shoes === 'std' ? null : g;
}
// 場面で かわる 効き目（なければ {}）
export const gearFx = (g, slot) => (g ? gearDef(slot, g[slot]).fx : {});

// 走る：速さ と 走りだし・止まりに かける 数。S：シューズの fx・side：自分の コートの がわ（自分 ＋1・CPU −1）
//   wish：行きたい 向き（長さ 0〜1）・vel：いまの 速さ・ctx＝{ court, fever（0・1・2）, wet（雨・かみなり）}
export function gearMove(S, side, wish, vel, ctx) {
  let speed = 1;
  let accel = 1;
  if (!S) return { speed, accel };
  const wl = Math.hypot(wish.x, wish.z);
  if (wl > 0.01 && (S.fwd || S.back)) {
    const along = (-wish.z * side) / wl; // ＋：ネットへ（前）・−：後ろへ
    speed *= 1 + ((along > 0 ? (S.fwd ?? 1) : (S.back ?? 1)) - 1) * Math.abs(along);
  }
  if (S.grass && ctx.court === 'grass') speed *= S.grass;
  if (S.fever || S.calm) speed *= ctx.fever >= 1 ? (S.fever ?? 1) : (S.calm ?? 1);
  if (S.clayAcc && ctx.court === 'clay' && !ctx.wet) accel *= S.clayAcc;
  if (S.space && ctx.court === 'space') accel *= S.space;
  if (S.start || S.stop) {
    // 速く なる 向き（行きたい 向きに 走って いる・止まって いる 所から）＝走りだし、おそく なる 向き＝止まり
    const gain = wish.x * vel.x + wish.z * vel.z >= 0 && wl > 0.01;
    accel *= gain ? (S.start ?? 1) : (S.stop ?? 1);
  }
  return { speed, accel };
}
