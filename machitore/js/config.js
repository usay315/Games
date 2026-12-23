// まちトレ！の調整用の数字（ルール・お金・時間・見た目）。ここを変えたら `node tools/machitore/balance.mjs` で確かめる
// お金の単位は「万円」。1000 ＝ 1000万円、10000 ＝ 1億円
export const CONFIG = {
  title: 'まちトレ！',
  sub: 'めぐって そだてる たびすごろく',
  start: { money: 1000, month: 4, plus: [1, 3, 6] }, // plus：ハンデ（なし・すこし・たくさん）ではじめのお金が何倍か。カプセルも 1つずつふえる
  // はじめの持ち金・はじまる月（4月＝年度のはじめ）
  years: [1, 3, 5, 10], // えらべる長さ（年）
  // マス：駅と駅の間にいくつ入れるか（1マス＝ perKm km。min〜max におさめる）
  // 数は「駅から駅まで何歩」（perKm：何kmで 1マスか）。near はみじかい道（まえの版のつづきもこれ）・wide はふつうの道（目的地が遠い）・long は長い道（「とおい」と、地方だけのせまい地図）
  spacing: {
    japan: {
      near: { perKm: 52, min: 1, max: 5 },
      wide: { perKm: 26, min: 1, max: 9 },
      long: { perKm: 19, min: 2, max: 12 },
    },
    world: {
      near: { perKm: 1500, min: 1, max: 5 },
      wide: { perKm: 500, min: 1, max: 10 },
      long: { perKm: 340, min: 2, max: 14 },
    },
  },
  // マスのならび（線路ごとに決まった順でくり返す）。plus もらう・minus 出ていく・capsule カプセル・quiz クイズ・happen ハプニング
  tiles: ['plus', 'capsule', 'plus', 'minus', 'quiz', 'plus', 'happen', 'plus', 'capsule', 'minus', 'plus', 'quiz'],
  // もらえる・出ていくお金（万円）。月ごとの倍率：夏はたくさんもらえる・冬は出ていきやすい（季節をおぼえる）
  plus: { base: 180, perYear: 140, month: [0.6, 0.7, 1.0, 1.2, 1.4, 1.6, 2.0, 2.0, 1.5, 1.2, 1.0, 0.8] },
  minus: { base: 110, perYear: 90, month: [1.8, 1.6, 1.1, 0.8, 0.7, 0.6, 0.5, 0.5, 0.7, 0.9, 1.1, 1.5] },
  // お店：大きさ 1〜6 のねだん（万円）と、1年のもうけ（ねだんの何倍か）。1つのまちの中で少しずつずらす
  shop: {
    price: [0, 100, 300, 1000, 3000, 10000, 40000],
    rate: [0, 0.6, 0.45, 0.3, 0.22, 0.17, 0.14],
    maxLevel: 3,
    growCost: 1,
    growGain: 1.15, // 育てるねだん（元の何倍）・もうけのふえかた（元の何倍ずつ）
    fullTown: 2, // まちのお店をぜんぶ持つともうけ 2倍（まちのスター）
    dreamRate: 0.12, // ゆめのタワー：1年のもうけ（ねだんの何倍か）
    harvest: 0.5, // 旬の月の「しゅうかく」：1年のもうけの何倍をその場でもらうか（旬の月の数で分ける）
  },
  leader: { perTown: 180, perYear: 70 }, // ちほうのリーダー賞（けっさん）：まちの数×これ
  // もくてきち：着いた人がもらうお金
  // from〜to：着いた人から目的地までのマスの数・any：だれからもこれより遠く。遠いほど着く回数がへるので、1回のごほうびを大きくする
  goal: {
    exact: 0.3,
    riddle: 0.4, // exact：ぴったり着くと＋30%・riddle：ヒントが少ないうちに着くと＋（のこりのヒント 1つごとに）
    first: 0.65, // はじめの目的地は少し近く（ルールをおぼえるため）
    share: 0.5,
    shareFrom: 0.3, // ちかくまで来ていた人ももらえる「おしい！賞」：ごほうび× share ×すすんだわり（shareFrom よりすすんでいた人だけ）
    range: {
      near: { from: 9, to: 20, any: 5, base: 1500, perStep: 70, perYear: 2000 },
      normal: { from: 18, to: 34, any: 12, base: 3500, perStep: 100, perYear: 4500 },
      far: { from: 26, to: 50, any: 18, base: 5000, perStep: 120, perYear: 6500 },
    },
  },
  riddleHints: 3, // なぞなぞのヒントの数（1か月に 1つふえる。ぜんぶ出たら場所が光る）
  quiz: { right: 260, perYear: 160, wrong: 40 }, // クイズマス：せいかい・ざんねん賞
  debtRate: 0.1, // お金がマイナスのときのりし（けっさんで 1わり）
  bag: 6, // カプセルを持てる数
  // カラッポン（おじゃまキャラ）：もくてきちからいちばん遠い人にくっつく。すれちがうとうつる
  pest: {
    grow: [3, 8], // いたずらを何回ふせげないとふつう・ギガに育つか
    gigaTurns: 3, // ギガでいる月（すぎるとつかれてチビにもどる）
    eat: { chibi: 0.05, normal: 0.12, giga: 0.25 }, // 食べるお金：持ち金のわり
    base: { chibi: 60, normal: 250, giga: 900 }, // ＋きまった分（年でふえる）
    perYear: 1,
    guard: 1, // うつしたすぐあとは、同じ人にもどらない月
  },
  cheer: { months: [7, 10, 1], base: 450, perYear: 2000 }, // おうえん：この月に、びりの人へこのお金（中くらいの人は少なめ・1位はなし）
  catchup: { capsule: 0.35 }, // びりの人のカプセルはいい物が出やすい（いい物の重みに＋）
  // ---- 版2〜5で足した遊び ----
  // 新しい遊びは少しずつ：この順で、はじめの 1年は 2つ・2年目に 5つめまで・3年目にぜんぶ（まえに遊んだ分ははじめから出る）
  // store カプセル屋・mission よりみち・janken じゃんけん・rainbow にじいろ列車・nori ノリノリ・rock ふしぎな石・cat 店の種類の出来事・news ニュース・weather 天気・line 新しい線路
  features: ['store', 'mission', 'janken', 'rainbow', 'nori', 'rock', 'cat', 'news', 'weather', 'line'],
  newByYear: [2, 5, 10],
  calm: 3, // はじめて遊ぶ人のさいしょの何か月か：さいころ・行き先・お店だけ（ミッションも出さない）
  store: { from: 7, stock: 4, max: 2, perYear: 0.3, sell: 0.5 }, // カプセル屋：1年目は 7月から・ならぶ数・1回に買える数・年ごとのねあがり・売るねだん
  cat: { months: { 5: ['fish', 'sight'], 11: ['farm', 'food'], 3: ['make', 'tech'] }, rate: 0.25, min: 150 }, // お店の種類ごとの出来事
  storm: { warn: [8, 1], odds: [5, 7, 9], cost: 0.1, loss: 0.3, prize: 100 }, // 天気のよほう→つぎの月に来る（10回に何回）・そなえ・こわれたぶん
  rainbow: { months: [6, 12], stay: 3, step: 2, money: 500, perYear: 300, last: 1.5 }, // にじいろ列車
  local: { p: 0.5, money: 220, perYear: 130, season: 2 }, // ごとうち出来事（その県にその年はじめて止まったとき）
  friend: { shop: 0.25, quiz: 0.5, goal: 0.15, every: 3, guard: 6 }, // まちのなかまの力
  trio: { stamp: 150, all: 2500, perYear: 1200, wish: [8, 4] }, // 三大めぐり：1つ・3つそろった
  dream: { price: { 1: 5000, 3: 18000, 5: 60000, 10: 250000 }, plus: 1.2 }, // ゆめのタワー：長さでかわるねだん・みんなの青のマス
  news: { boom: 1.5, expo: 900, expoYear: 400, star: 200, sale: 0.9 }, // 年のニュース
  coop: { base: { 1: 26000, 3: 185000, 5: 560000, 10: 2400000 }, level: [0, 0.7, 1, 1.25] }, // みんなで：1人あたりのめあて×人数×むずかしさ
  // 長い旅のとちゅうの楽しみ：よりみちミッション（ms）・県や国のスタンプ（areaEvery こごと）・半分こえた賞
  trip: {
    ms: 450,
    msYear: 350,
    last: 1.5,
    capsule: 2,
    expire: 8,
    cheap: 1000,
    sprint: 8, // last：びりの人は 1.5倍・capsule：2つめごとにカプセルも・expire：8か月でとりかえ
    areaEvery: 5,
    area: 400,
    areaYear: 300,
    half: 0.08,
    halfMin: 8,
  },
  // 家族でもりあがる：じゃんけん（every：同じ 2人はなんか月あけるか）・12月のクイズ大会・ノリノリ（gap：1位の何わりいかでなるか）・大きなバッグ [数, ねだん]・ふしぎな石・けっせん
  party: {
    jan: { win: 300, winYear: 250, lose: 80, loseYear: 60, tie: 150, tieYear: 120, every: 3, ties: 3 },
    cup: { right: 500, rightYear: 400, wrong: 100, all: 300, allYear: 200 },
    nori: { gap: 0.8, months: 3, plus: 2 },
    bag: [
      [8, 600],
      [10, 1800],
    ],
    sellShop: 0.8,
    rock: { from: 7, to: 16, dice: 1, prize: 1500, perYear: 1100 },
    duel: { shops: 5, value: 3200, money: 3000, items: 3 },
  },
  spots: { sleep: 2, fly: 100, perKm: { japan: 0.3, world: 0.035 } }, // 温泉：カラッポンがねむる月・空港：きほんのねだん＋ 1km ごと（万円）
  why: { quiz: 0.3 }, // お店の「なぜここ？」：話を聞いていれば、クイズの何わりをそこから出すか
  speed: { good: 50, ok: 30 }, // はやさしらべ：1びょうに何回絵をかけたら◎・○か
  watch: { goal: [1.8, 5], first: 40, pest: 0.5, read: 2.5, quick: 1.5, skip: 0.6 }, // 遊びのようす：もくてきちまでの月（はんい）・さいしょの 3手の秒・カラッポンつきのわり・「なぜここ？」を読む秒・すぐとじた・せつめいをとばしたわり
  named: 2, // 名所・なかま・三大めぐりのまちは、もくてきちになりやすい（何ばい）
  carry: { rate: 0.05, max: 3000 }, // 日本→世界へ：もっていけるお金
  // CPU の強さ（3だんかい）：plan 目的地への進み方のうまさ・buy 買いもののうまさ・quiz クイズの正かい率・item カプセルを使うわり
  cpu: {
    easy: { plan: 0.72, buy: 0.45, quiz: 0.45, item: 0.35 },
    normal: { plan: 0.92, buy: 0.75, quiz: 0.62, item: 0.65 },
    hard: { plan: 1, buy: 1, quiz: 0.8, item: 0.95 },
  },
};

export const valueForYears = (t, y) =>
  t[y] ??
  (() => {
    const k = Object.keys(t)
      .map(Number)
      .sort((a, b) => a - b);
    if (y <= k[0]) return t[k[0]];
    for (let i = 1; i < k.length; i++) {
      if (y <= k[i]) {
        const u = (y - k[i - 1]) / (k[i] - k[i - 1]);
        return Math.round((t[k[i - 1]] + (t[k[i]] - t[k[i - 1]]) * u) / 1000) * 1000;
      }
    }
    return t[k.at(-1)];
  })();
export const CATEGORY_NAME = {
  farm: '{畑|はたけ}・{牧場|ぼくじょう}',
  fish: '海の お店',
  food: '食べもの',
  make: 'もの作り',
  sight: '{観光|かんこう}',
  tech: '{科学|かがく}・のりもの',
};
export const CATEGORY_ICON = { farm: '🌾', fish: '🐟', food: '🍙', make: '🏭', sight: '🎡', tech: '🚀' };

// 月の名まえ・季節（画面とクイズで使う）
export const SEASON_OF_MONTH = [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3]; // 1月→冬（3）… 0 春・1 夏・2 秋・3 冬
export const SEASON_NAME = ['{春|はる}', '夏', '秋', '冬'];

// お金の書きかた：12345 →「1億2345万円」。unit：false なら「円」をつけない
export function formatMoney(v, unit = true) {
  const s = v < 0 ? '−' : '';
  const n = Math.abs(Math.round(v));
  const oku = Math.floor(n / 10000);
  const man = n % 10000;
  if (oku >= 10000) {
    const cho = Math.floor(oku / 10000);
    const r = oku % 10000;
    return `${s}${cho}兆${r ? `${r}億` : ''}${unit ? '円' : ''}`;
  }
  return `${s}${oku ? `${oku}億` : ''}${man || !oku ? `${man}万` : ''}${unit ? '円' : ''}`;
}
