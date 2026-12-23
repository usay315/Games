// 遊んだ結果からもらえるコインの計算。数字は CONFIG.coins
//
// matchCoins、practiceCoins、extraCoins は、結果の画面に出す内訳を [{ label, n }] の形で返す。
// 保存は js/game/profile.js、表示は js/ui/coins-view.js。
import { clamp } from './util.js';

// 試合の結果からもらえるコイン。r の項目は次のとおり。
//   mode    'free'、'tower'、'cup'、'surv'
//   won     勝ったか
//   floor   タワーの階
//   boss    タワーのボスの階か、サバイバルのボスとの試合
//   final   タワーの最上階か、トーナメントの決勝
//   champ   トーナメントで優勝した
//   happen  ハプニングのあった試合。勝つと C.happen が増える
//   mult    勝ったときにコインを増やす倍率（ゴールドのへんしんチケット）。増えた分は「ゴールド」として別に出す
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
    const T = C.tower;
    const out = [{ label: `${r.floor}階 しょうり`, n: T.base + T.perFloor * r.floor }];
    if (r.boss) out.push({ label: 'ボス', n: T.boss });
    if (r.final) out.push({ label: 'てっぺん', n: T.final });
    return out;
  }
  if (r.mode === 'cup') {
    return [r.champ ? { label: 'ゆうしょう', n: C.cup.champ } : { label: 'しょうり', n: C.cup.win }];
  }
  if (r.mode === 'surv') {
    const out = [{ label: '勝ちぬき', n: C.surv.win }];
    if (r.boss) out.push({ label: 'ボス', n: C.surv.boss });
    return out;
  }
  return [{ label: 'しょうり', n: C.free }];
}

// 練習でもらえるコイン。v はマト当て（target）なら点数、ラリー（rally）なら回数。
// first は「はじめての練習」（tut）を初めて終えたとき true。
export function practiceCoins(C, kind, v = 0, first = false) {
  const P = C.practice;
  if (kind === 'tut') return [{ label: 'はじめての 練習', n: first ? P.tut : P.tutAgain }];
  const p = P[kind];
  if (!p) return [];
  return [{ label: kind === 'target' ? 'マト当て' : 'ラリー', n: clamp(Math.floor(v / p.per), p.min, p.max) }];
}

// おまけのコイン。tiers は新しく取れたトロフィーの等級の一覧、combos は初めて見つけた合体ワザの数
export function extraCoins(C, tiers = [], combos = 0) {
  const out = [];
  const t = tiers.reduce((s, k) => s + (C.trophy[k] || 0), 0);
  if (t) out.push({ label: 'トロフィー', n: t });
  if (combos) out.push({ label: '合体ワザ', n: C.combo * combos });
  return out;
}

// コインの機能がなかったころの勝ち数に応じたおまけ。一度だけ渡す
export const bonusCoins = (C, wins = 0) => clamp(Math.floor(wins) * C.bonus.perWin, 0, C.bonus.max);

export const sumCoins = (items) => items.reduce((s, x) => s + x.n, 0);
