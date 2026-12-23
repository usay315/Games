// まちトレ！の 調整用の 数字（ルール・お金・時間・見た目）。ここを 変えたら `node tools/machitore/balance.mjs` で 確かめる
// お金の 単位は「万円」。1000 ＝ 1000万円、10000 ＝ 1億円
export const CONFIG = {
  title: 'まちトレ！', sub: 'めぐって そだてる たびすごろく',
  start: { money: 1000, month: 4, plus: [1, 3, 6] }, // plus：ハンデ（なし・すこし・たくさん）で はじめの お金が 何倍か。カプセルも 1つずつ ふえる
  // はじめの 持ち金・はじまる 月（4月＝年度の はじめ）
  years: [1, 3, 5, 10],                            // えらべる 長さ（年）
  // マス：駅と 駅の 間に いくつ 入れるか（1マス ＝ perKm km。min〜max に おさめる）
  // 数は「駅から 駅まで 何歩」（perKm：何kmで 1マスか）。near は みじかい 道（まえの 版の つづきも これ）・wide は ふつうの 道（目的地が 遠い）・long は 長い 道（「とおい」と、地方だけの せまい 地図）
  spacing: {
    japan: { near: { perKm: 52, min: 1, max: 5 }, wide: { perKm: 26, min: 1, max: 9 }, long: { perKm: 19, min: 2, max: 12 } },
    world: { near: { perKm: 1500, min: 1, max: 5 }, wide: { perKm: 500, min: 1, max: 10 }, long: { perKm: 340, min: 2, max: 14 } },
  },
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
    dreamRate: 0.12,                                // ゆめの タワー：1年の もうけ（ねだんの 何倍か）
    harvest: 0.5,                                   // 旬の 月の「しゅうかく」：1年の もうけの 何倍を その場で もらうか（旬の 月の 数で 分ける）
  },
  leader: { perTown: 180, perYear: 70 },           // ちほうの リーダー賞（けっさん）：まちの 数 × これ
  // もくてきち：着いた 人が もらう お金
  // from〜to：着いた 人から 目的地までの マスの 数・any：だれからも これより 遠く。遠い ほど 着く 回数が へるので、1回の ごほうびを 大きく する
  goal: {
    exact: 0.3, riddle: 0.4, // exact：ぴったり着くと ＋30%・riddle：ヒントが 少ない うちに 着くと ＋（のこりの ヒント 1つ ごとに）
    first: 0.65,             // はじめの 目的地は 少し 近く（ルールを おぼえる ため）
    share: 0.5, shareFrom: 0.3, // ちかくまで 来て いた 人も もらえる「おしい！賞」：ごほうび × share × すすんだ わり（shareFrom より すすんで いた 人だけ）
    range: {
      near: { from: 9, to: 20, any: 5, base: 1500, perStep: 70, perYear: 2000 },
      normal: { from: 18, to: 34, any: 12, base: 3500, perStep: 100, perYear: 4500 },
      far: { from: 26, to: 50, any: 18, base: 5000, perStep: 120, perYear: 6500 },
    },
  },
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
  cheer: { months: [7, 10, 1], base: 450, perYear: 2000 }, // おうえん：この 月に、びりの 人へ この お金（中くらいの 人は 少なめ・1位は なし）
  catchup: { capsule: 0.35 },                       // びりの 人の カプセルは いい物が 出やすい（いい物の 重みに ＋）
  // ---- 版2〜5で 足した 遊び ----
  // 新しい 遊びは 少しずつ：この 順で、はじめの 1年は 2つ・2年目に 5つめまで・3年目に ぜんぶ（まえに 遊んだ 分は はじめから 出る）
  // store カプセル屋・mission よりみち・janken じゃんけん・rainbow にじいろ列車・nori ノリノリ・rock ふしぎな 石・cat 店の 種類の 出来事・news ニュース・weather 天気・line 新しい 線路
  features: ['store', 'mission', 'janken', 'rainbow', 'nori', 'rock', 'cat', 'news', 'weather', 'line'], newByYear: [2, 5, 10],
  calm: 3, // はじめて 遊ぶ 人の さいしょの 何か月か：さいころ・行き先・お店だけ（ミッションも 出さない）
  store: { from: 7, stock: 4, max: 2, perYear: 0.3, sell: 0.5 },            // カプセル屋：1年目は 7月から・ならぶ 数・1回に 買える 数・年ごとの ねあがり・売る ねだん
  cat: { months: { 5: ['fish', 'sight'], 11: ['farm', 'food'], 3: ['make', 'tech'] }, rate: 0.25, min: 150 }, // お店の 種類ごとの 出来事
  storm: { warn: [8, 1], odds: [5, 7, 9], cost: 0.1, loss: 0.3, prize: 100 },  // 天気の よほう → つぎの 月に 来る（10回に 何回）・そなえ・こわれた ぶん
  rainbow: { months: [6, 12], stay: 3, step: 2, money: 500, perYear: 300, last: 1.5 },    // にじいろ列車
  local: { p: 0.5, money: 220, perYear: 130, season: 2 },                    // ごとうち出来事（その 県に その年 はじめて 止まった とき）
  friend: { shop: 0.25, quiz: 0.5, goal: 0.15, every: 3, guard: 6 },         // まちの なかまの 力
  trio: { stamp: 150, all: 2500, perYear: 1200, wish: [8, 4] },                          // 三大めぐり：1つ・3つ そろった
  dream: { price: { 1: 5000, 3: 18000, 5: 60000, 10: 250000 }, plus: 1.2 },  // ゆめの タワー：長さで かわる ねだん・みんなの 青の マス
  news: { boom: 1.5, expo: 900, expoYear: 400, star: 200, sale: 0.9 },       // 年の ニュース
  coop: { base: { 1: 26000, 3: 185000, 5: 560000, 10: 2400000 }, level: [0, 0.7, 1, 1.25] }, // みんなで：1人 あたりの めあて × 人数 × むずかしさ
  // 長い 旅の とちゅうの 楽しみ：よりみちミッション（ms）・県や 国の スタンプ（areaEvery こごと）・半分 こえた賞
  trip: {
    ms: 450, msYear: 350, last: 1.5, capsule: 2, expire: 8, cheap: 1000, sprint: 8, // last：びりの 人は 1.5倍・capsule：2つめごとに カプセルも・expire：8か月で とりかえ
    areaEvery: 5, area: 400, areaYear: 300, half: 0.08, halfMin: 8,
  },
  // 家族で もりあがる：じゃんけん（every：同じ 2人は なんか月 あけるか）・12月の クイズ大会・ノリノリ（gap：1位の 何わり いか で なるか）・大きな バッグ [数, ねだん]・ふしぎな 石・けっせん
  party: {
    jan: { win: 300, winYear: 250, lose: 80, loseYear: 60, tie: 150, tieYear: 120, every: 3, ties: 3 },
    cup: { right: 500, rightYear: 400, wrong: 100, all: 300, allYear: 200 },
    nori: { gap: 0.8, months: 3, plus: 2 }, bag: [[8, 600], [10, 1800]], sellShop: 0.8,
    rock: { from: 7, to: 16, dice: 1, prize: 1500, perYear: 1100 }, duel: { shops: 5, value: 3200, money: 3000, items: 3 },
  },
  spots: { sleep: 2, fly: 100, perKm: { japan: 0.3, world: 0.035 } },         // 温泉：カラッポンが ねむる 月・空港：きほんの ねだん ＋ 1km ごと（万円）
  why: { quiz: 0.3 },                                                        // お店の「なぜ ここ？」：話を 聞いて いれば、クイズの 何わりを そこから 出すか
  speed: { good: 50, ok: 30 },                                                // はやさ しらべ：1びょうに 何回 絵を かけたら ◎・○ か
  watch: { goal: [1.8, 5], first: 40, pest: 0.5, read: 2.5, quick: 1.5, skip: 0.6 }, // 遊びの ようす：もくてきちまでの 月（はんい）・さいしょの 3手の 秒・カラッポンつきの わり・「なぜ ここ？」を 読む 秒・すぐ とじた・せつめいを とばした わり
  named: 2,                                                                    // 名所・なかま・三大めぐりの まちは、もくてきちに なりやすい（何ばい）
  carry: { rate: 0.05, max: 3000 },                                          // 日本 → 世界へ：もっていける お金
  // CPU の 強さ（3だんかい）：plan 目的地への 進み方の うまさ・buy 買いものの うまさ・quiz クイズの 正かい率・item カプセルを 使う わり
  cpu: {
    easy: { plan: 0.72, buy: 0.45, quiz: 0.45, item: 0.35 },
    normal: { plan: 0.92, buy: 0.75, quiz: 0.62, item: 0.65 },
    hard: { plan: 1, buy: 1, quiz: 0.8, item: 0.95 },
  },
};

export const byYears = (t, y) => t[y] ?? (() => { const k = Object.keys(t).map(Number).sort((a, b) => a - b); if (y <= k[0]) return t[k[0]]; for (let i = 1; i < k.length; i++) if (y <= k[i]) { const u = (y - k[i - 1]) / (k[i] - k[i - 1]); return Math.round((t[k[i - 1]] + (t[k[i]] - t[k[i - 1]]) * u) / 1000) * 1000; } return t[k.at(-1)]; })();
export const CAT_NAME = { farm: '{畑|はたけ}・{牧場|ぼくじょう}', fish: '海の お店', food: '食べもの', make: 'もの作り', sight: '{観光|かんこう}', tech: '{科学|かがく}・のりもの' };
export const CAT_ICON = { farm: '🌾', fish: '🐟', food: '🍙', make: '🏭', sight: '🎡', tech: '🚀' };

// 月の 名まえ・季節（画面と クイズで 使う）
export const SEASON = [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3]; // 1月 → 冬（3）… 0 春・1 夏・2 秋・3 冬
export const SEASON_NAME = ['{春|はる}', '夏', '秋', '冬'];

// お金の 書きかた：12345 → 「1億2345万円」。unit：false なら「円」を つけない
export function yen(v, unit = true) {
  const s = v < 0 ? '−' : '', n = Math.abs(Math.round(v)), oku = Math.floor(n / 10000), man = n % 10000;
  if (oku >= 10000) { const cho = Math.floor(oku / 10000), r = oku % 10000; return `${s}${cho}兆${r ? `${r}億` : ''}${unit ? '円' : ''}`; }
  return `${s}${oku ? `${oku}億` : ''}${man || !oku ? `${man}万` : ''}${unit ? '円' : ''}`;
}
