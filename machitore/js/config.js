// まちトレ！の 調整用の 数字（ルール・お金・時間・見た目）。ここを 変えたら `node tools/machitore/balance.mjs` で 確かめる
// お金の 単位は「万円」。1000 ＝ 1000万円、10000 ＝ 1億円
export const CONFIG = {
  title: 'まちトレ！', sub: 'めぐって そだてる たびすごろく',
  start: { money: 1000, month: 4 },                // はじめの 持ち金・はじまる 月（4月＝年度の はじめ）
  years: [1, 3, 5, 10],                            // えらべる 長さ（年）
  // マス：駅と 駅の 間に いくつ 入れるか（1マス ＝ perKm km。min〜max に おさめる）
  spacing: { japan: { perKm: 52, min: 1, max: 5 }, world: { perKm: 1500, min: 1, max: 5 } }, // 数は「駅から 駅まで 何歩」
  // マスの ならび（線路ごとに 決まった 順で くり返す）。plus もらう・minus 出ていく・capsule カプセル・quiz クイズ・happen ハプニング
  tiles: ['plus', 'capsule', 'plus', 'minus', 'quiz', 'plus', 'happen', 'plus', 'capsule', 'minus', 'plus', 'quiz'],
  // もらえる・出ていく お金（万円）。月ごとの 倍率：夏は たくさん もらえる・冬は 出ていきやすい（季節を おぼえる）
  plus: { base: 180, perYear: 140, month: [0.6, 0.7, 1.0, 1.2, 1.4, 1.6, 2.0, 2.0, 1.5, 1.2, 1.0, 0.8] },
  minus: { base: 110, perYear: 90, month: [1.8, 1.6, 1.1, 0.8, 0.7, 0.6, 0.5, 0.5, 0.7, 0.9, 1.1, 1.5] },
  // お店：大きさ 1〜6 の ねだん（万円）と、1年の もうけ（ねだんの 何倍か）。1つの まちの 中で 少しずつ ずらす
  shop: {
    price: [0, 100, 300, 1000, 3000, 10000, 40000],
    rate: [0, 0.6, 0.45, 0.3, 0.22, 0.17, 0.14],
    maxLevel: 3, growCost: 1, growGain: 1.15,      // 育てる ねだん（元の 何倍）・もうけの ふえかた（元の 何倍ずつ）
    fullTown: 2,                                    // まちの お店を ぜんぶ 持つと もうけ 2倍（まちの スター）
    harvest: 0.5,                                   // 旬の 月の「しゅうかく」：1年の もうけの 何倍を その場で もらうか（旬の 月の 数で 分ける）
  },
  leader: { perTown: 260, perYear: 140 },           // ちほうの リーダー賞（けっさん）：まちの 数 × これ
  // もくてきち：着いた 人が もらう お金
  goal: { base: 1500, perStep: 70, perYear: 700, exact: 0.3, riddle: 0.4 }, // exact：ぴったり着くと ＋30%・riddle：ヒントが 少ない うちに 着くと ＋（のこりの ヒント 1つ ごとに）
  riddleHints: 3,                                   // なぞなぞの ヒントの 数（1か月に 1つ ふえる。ぜんぶ 出たら 場所が 光る）
  quiz: { right: 260, perYear: 160, wrong: 40 },    // クイズ マス：せいかい・ざんねん賞
  debtRate: 0.1,                                    // お金が マイナスの ときの りし（けっさんで 1わり）
  bag: 6,                                           // カプセルを 持てる 数
  // カラッポン（おじゃまキャラ）：もくてきちから いちばん 遠い 人に くっつく。すれちがうと うつる
  pest: {
    grow: [3, 8],                                   // いたずらを 何回 ふせげないと ふつう・ギガに 育つか
    gigaTurns: 3,                                   // ギガで いる 月（すぎると つかれて チビに もどる）
    eat: { chibi: 0.05, normal: 0.12, giga: 0.25 }, // 食べる お金：持ち金の わり
    base: { chibi: 60, normal: 250, giga: 900 },    // ＋ きまった 分（年で ふえる）
    perYear: 1,
    guard: 1,                                       // うつした すぐ あとは、同じ 人に もどらない 月
  },
  cheer: { months: [7, 10, 1], base: 450, perYear: 450 }, // おうえん：この 月に、びりの 人へ この お金（中くらいの 人は 少なめ・1位は なし）
  catchup: { capsule: 0.35 },                       // びりの 人の カプセルは いい物が 出やすい（いい物の 重みに ＋）
  // CPU の 強さ（3だんかい）：plan 目的地への 進み方の うまさ・buy 買いものの うまさ・quiz クイズの 正かい率・item カプセルを 使う わり
  cpu: {
    easy: { plan: 0.72, buy: 0.45, quiz: 0.45, item: 0.35 },
    normal: { plan: 0.92, buy: 0.75, quiz: 0.62, item: 0.65 },
    hard: { plan: 1, buy: 1, quiz: 0.8, item: 0.95 },
  },
};

// 月の 名まえ・季節（画面と クイズで 使う）
export const SEASON = [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3]; // 1月 → 冬（3）… 0 春・1 夏・2 秋・3 冬
export const SEASON_NAME = ['{春|はる}', '夏', '秋', '冬'];

// お金の 書きかた：12345 → 「1億2345万円」。unit：false なら「円」を つけない
export function yen(v, unit = true) {
  const s = v < 0 ? '−' : '', n = Math.abs(Math.round(v)), oku = Math.floor(n / 10000), man = n % 10000;
  if (oku >= 10000) { const cho = Math.floor(oku / 10000), r = oku % 10000; return `${s}${cho}兆${r ? `${r}億` : ''}${unit ? '円' : ''}`; }
  return `${s}${oku ? `${oku}億` : ''}${man || !oku ? `${man}万` : ''}${unit ? '円' : ''}`;
}
