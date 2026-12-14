// コイン（docs/gacha-events.md の 2）：遊んだ けっか → もらえる コインの 内わけ。数は CONFIG.coins
// ・ここは 計算だけ（画面・保存は js/main.js）。どれも [{ label, n }] を かえす（けっかの 画面に 小さく 出す 内わけ）
// ・ゲームの 中だけの コイン。本物の お金・広告は ない

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// しあいの けっか
//   r.mode：'free'・'tower'・'cup'・'surv'
//   r.won：勝った か
//   tower：r.floor（階）・r.boss（ボスの 階）・r.final（10階）
//   cup：r.final（決勝）・r.champ（ゆうしょう した）
//   surv：r.boss（ボスに 勝った）
//   r.happen：ハプニング（イベント球）の しあい だった（どの 遊びでも。勝つと C.happen を たす）
//   r.mult：勝った ときの コインを 何ばいに するか（へんしんチケットの ゴールド。ふえた ぶんを「ゴールド」として たす）
export function matchCoins(C, r) {
  const out = baseCoins(C, r);
  if (r.won && r.happen && C.happen) out.push({ label: 'ハプニング', n: C.happen });
  if (r.won && r.mult > 1) out.push({ label: 'ゴールド', n: Math.round(sumCoins(out) * (r.mult - 1)) });
  return out;
}
function baseCoins(C, r) {
  if (!r.won) {
    if (r.mode === 'cup' && r.final) return [{ label: 'じゅんゆうしょう', n: C.cup.runnerUp }];
    return [{ label: 'がんばった', n: C.lose }];
  }
  if (r.mode === 'tower') {
    const T = C.tower, out = [{ label: `${r.floor}階 しょうり`, n: T.base + T.perFloor * r.floor }];
    if (r.boss) out.push({ label: 'ボス', n: T.boss });
    if (r.final) out.push({ label: 'てっぺん', n: T.final });
    return out;
  }
  if (r.mode === 'cup') return [r.champ ? { label: 'ゆうしょう', n: C.cup.champ } : { label: 'しょうり', n: C.cup.win }];
  if (r.mode === 'surv') {
    const out = [{ label: '勝ちぬき', n: C.surv.win }];
    if (r.boss) out.push({ label: 'ボス', n: C.surv.boss });
    return out;
  }
  return [{ label: 'しょうり', n: C.free }];
}

// 練習：kind 'target'（v ＝ 点）・'rally'（v ＝ 回）・'tut'（first：はじめて 終えた）
export function practiceCoins(C, kind, v = 0, first = false) {
  const P = C.practice;
  if (kind === 'tut') return [{ label: 'はじめての 練習', n: first ? P.tut : P.tutAgain }];
  const p = P[kind];
  if (!p) return [];
  return [{ label: kind === 'target' ? 'マト当て' : 'ラリー', n: clamp(Math.floor(v / p.per), p.min, p.max) }];
}

// おまけ：トロフィー（tiers：とった トロフィーの tier の ならび）・合体ワザ（combos：はじめて 見つけた 数）
export function extraCoins(C, tiers = [], combos = 0) {
  const out = [];
  const t = tiers.reduce((s, k) => s + (C.trophy[k] || 0), 0);
  if (t) out.push({ label: 'トロフィー', n: t });
  if (combos) out.push({ label: '合体ワザ', n: C.combo * combos });
  return out;
}

// コインが できる 前の しょうりの おまけ（いちど だけ）
export const bonusCoins = (C, wins = 0) => clamp(Math.floor(wins) * C.bonus.perWin, 0, C.bonus.max);

export const sumCoins = (items) => items.reduce((s, x) => s + x.n, 0);
