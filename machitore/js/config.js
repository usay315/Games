// まちトレ！の調整用の数字（ルール、お金、時間、CPU の強さ）。変えたら `node tools/machitore/balance.mjs` で確かめる。
//
// 単位は、とくに書かなければ次のとおり。
//   お金：万円（1000 は 1000万円、10000 は 1億円）
//   期間：ゲームの中の月（1か月に、全員が1回ずつ動く）
//   割合：0〜1
// perYear（または 〜PerYear、〜Year）の付く値は、2年目から毎年足す額。1年目は base（または組になる値）だけを使う。
export const CONFIG = {
  title: 'まちトレ！',
  sub: 'めぐって そだてる たびすごろく',
  start: {
    money: 1000,
    month: 4,
    // ハンデ（なし、すこし、たくさん）ごとの、最初の持ち金の倍率。最初のカプセルも、段階の数だけ増える
    handicapRates: [1, 3, 6],
  },
  // 選べる遊びの長さ（年）
  years: [1, 3, 5, 10],

  // ---------- 盤 ----------
  // 駅と駅の間を何歩にするか。歩数は「距離 ÷ perKm」を min〜max に収めた数。perKm は1歩あたりの km
  // near は設定の「ちかい」と、この設定がなかったころの保存データ。wide は「ふつう」。long は「とおい」と、地方だけの狭い盤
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
  // マスの種類の並び。全部の線路を通して、この順でくり返す
  // plus はお金をもらう、minus はお金が出ていく、capsule はカプセル、quiz はクイズ、happen はハプニング
  tiles: ['plus', 'capsule', 'plus', 'minus', 'quiz', 'plus', 'happen', 'plus', 'capsule', 'minus', 'plus', 'quiz'],
  // お金のマスの額。month は1月から12月までの倍率で、夏は多くもらえ、冬は多く出ていく
  plus: { base: 180, perYear: 140, month: [0.6, 0.7, 1.0, 1.2, 1.4, 1.6, 2.0, 2.0, 1.5, 1.2, 1.0, 0.8] },
  minus: { base: 110, perYear: 90, month: [1.8, 1.6, 1.1, 0.8, 0.7, 0.6, 0.5, 0.5, 0.7, 0.9, 1.1, 1.5] },
  spots: {
    sleep: 2, // 温泉でカラッポンが眠る月数
    // 空港の料金は fly ＋ 距離(km) × perKm
    fly: 100,
    perKm: { japan: 0.3, world: 0.035 },
  },

  // ---------- 店 ----------
  shop: {
    // 大きさ1〜6ごとの値段と、1年のもうけ（値段に対する割合）。先頭の0は番号を合わせるための空き
    price: [0, 100, 300, 1000, 3000, 10000, 40000],
    rate: [0, 0.6, 0.45, 0.3, 0.22, 0.17, 0.14],
    maxLevel: 3,
    growCost: 1, // 1段階育てる費用（値段の何倍か）
    growGain: 1.15, // 1段階ごとに増えるもうけ（元のもうけの何倍か）
    fullTown: 2, // まちの店を全部持ったときの、もうけの倍率
    dreamRate: 0.12, // ゆめのタワーの1年のもうけ（値段に対する割合）
    harvest: 0.5, // 旬の月にもらう額（1年のもうけに対する割合）。旬が何か月もあれば等分する
  },
  // 地方のリーダー賞。決算のとき、いちばん多く店を持つ地方の「まちの数 × 0.12」にこの額を掛ける
  leader: { perTown: 180, perYear: 70 },

  // ---------- 目的地 ----------
  goal: {
    exact: 0.3, // ちょうどの目で着いたときの増額（割合）
    riddle: 0.4, // なぞなぞの目的地に早く着いたときの増額（まだ出ていないヒント1つあたりの割合）
    first: 0.65, // 最初の目的地までの距離の倍率。ルールを覚える間は近くにする
    // 近くまで来ていたプレイヤーの「おしい！賞」。賞金 × share × 進んだ割合。shareFrom 以上進んでいたときだけ
    share: 0.5,
    shareFrom: 0.3,
    // from〜to は、着いたプレイヤーから次の目的地までの歩数。any は、どのプレイヤーからも最低これだけ離す歩数
    // 賞金は base ＋ perYear × 年 ＋ perStep × 歩数。遠いほど着く回数が減るので、1回の賞金を大きくする
    range: {
      near: { from: 9, to: 20, any: 5, base: 1500, perStep: 70, perYear: 2000 },
      normal: { from: 18, to: 34, any: 12, base: 3500, perStep: 100, perYear: 4500 },
      far: { from: 26, to: 50, any: 18, base: 5000, perStep: 120, perYear: 6500 },
    },
  },
  riddleHints: 3, // なぞなぞの目的地のヒントの数。1か月に1つ増え、出つくすと場所が分かる
  famousTownRate: 2, // 名所、まちのなかま、三大めぐりのまちが目的地に選ばれる重み（ほかのまちは1）

  // ---------- カラッポンと、負けているプレイヤーへの手助け ----------
  // 目的地からいちばん遠いプレイヤーに付く。すれちがうと、ほかのプレイヤーに移る
  pest: {
    grow: [3, 8], // いたずらを何回防げないと、ふつう、ギガに育つか（合計の回数）
    gigaTurns: 3, // ギガでいる回数。過ぎるとチビに戻る
    // 食べる額は「持ち金 × eat ＋ base」。base は年ごとに perYear 倍ずつ増える（1なら2年目は2倍、3年目は3倍）
    eat: { chibi: 0.05, normal: 0.12, giga: 0.25 },
    base: { chibi: 60, normal: 250, giga: 900 },
    perYear: 1,
    guard: 1, // 移した直後に、同じプレイヤーへ戻らない月数
  },
  // 応援金。決まった月に、最下位ほど多くもらう（1位はなし、最下位が満額）
  cheer: { months: [7, 10, 1], base: 450, perYear: 2000 },
  // 最下位のプレイヤーが引くカプセルで、よい物の重みを増やす強さ。重みは「1 ＋ good × これ」倍になる
  catchup: { capsule: 1.4 },
  debtRate: 0.1, // 持ち金がマイナスのとき、決算で取られる利子の割合

  // ---------- クイズ、店の話、カプセル ----------
  quiz: { right: 260, perYear: 160, wrong: 40 }, // クイズのマス。wrong は不正解でももらえる額
  story: { quizChance: 0.3 }, // 店の話（なぜここ？）を聞いているとき、その話からクイズを出す割合
  bag: 6, // カプセルを持てる数
  // カプセル屋。初めて遊ぶ端末の1年目は、from の月から開く。stock は並べる数、max は1回に買える数
  // 値段は年ごとに perYear の割合で上がる。sell は売るときの値段（買う値段に対する割合）
  store: { from: 7, stock: 4, max: 2, perYear: 0.3, sell: 0.5 },

  // ---------- 遊びの種類を少しずつ増やす ----------
  // この順で出す。端末で一度出会った遊びは、次からは最初から出る。名前は保存データにも入るので変えない
  // store カプセル屋、mission よりみちミッション、janken じゃんけん、rainbow にじいろ列車、nori ノリノリ、
  // rock ふしぎな石、cat 店の種類ごとの出来事、news 年のニュース、weather 天気予報と嵐、line 新しい線路
  features: ['store', 'mission', 'janken', 'rainbow', 'nori', 'rock', 'cat', 'news', 'weather', 'line'],
  newByYear: [2, 5, 10], // 1年目、2年目、3年目以降に、新しく出してよい種類の数（合計）
  calm: 3, // 初めて遊ぶとき、さいころ、行き先、店だけにする最初の月数

  // ---------- 月や年で決まる出来事 ----------
  // 店の種類ごとの出来事。months の月に、どれかの種類の店の持ち主が「1年のもうけ × rate」をもらう
  // min は下限の額で、毎年、同じ額ずつ上がる
  shopEvent: { months: { 5: ['fish', 'sight'], 11: ['farm', 'food'], 3: ['make', 'tech'] }, rate: 0.25, min: 150 },
  // 天気予報と嵐。予報を出す月は rules/weather.js の STORMS にあり、嵐は次の月に来る
  storm: {
    odds: [5, 7, 9], // 予報で出す確率の候補（10回に何回来るか）
    cost: 0.1, // 備える費用（その地方の店の1年のもうけに対する割合）
    loss: 0.3, // 備えなかったときに減る額（同じく、もうけに対する割合）
    prize: 100, // 備えて守れたときにもらう額
  },
  // にじいろ列車。months の月に現れ、stay か月いる。1か月に step マス動く
  // lastPlaceRate は、最下位のプレイヤーが追いついたときの賞金の倍率
  rainbow: { months: [6, 12], stay: 3, step: 2, money: 500, perYear: 300, lastPlaceRate: 1.5 },
  // 年のニュース
  news: {
    boom: 1.5, // 流行した種類の店のもうけの倍率
    expo: 900, // 博覧会のまちに止まるともらう額
    expoYear: 400,
    star: 200, // 流れ星が落ちたマスでもらう額
    sale: 0.9, // 大安売りの年の、店の値段の倍率
  },

  // ---------- まちに止まったときの楽しみ ----------
  // ご当地の出来事。その都道府県（国）に、その年に初めて止まったときに起きる
  local: {
    chance: 0.5, // 起きる確率
    money: 220,
    perYear: 130,
    season: 2, // 旬の月の、もらう額の倍率
  },
  // まちのなかまの力。shop は店のもうけ、quiz はクイズの賞金、goal は目的地の賞金の増額（なかま1人あたりの割合）
  // every は、さいころを増やすなかまが助けてくれる間隔（月）。guard は、いたずらを防いだなかまが休む月数
  friend: { shop: 0.25, quiz: 0.5, goal: 0.15, every: 3, guard: 6 },
  // 三大めぐり。stamp は1つ目と2つ目、all は3つそろったときにもらう額
  // wish は、残りのまちが目的地に選ばれる重み（残り1つのとき、残り2つのとき）
  trio: { stamp: 150, all: 2500, perYear: 1200, wish: [8, 4] },
  // ゆめのタワー。price は遊びの長さ（年）ごとの値段で、valueForYears で読む
  // plus は、建ったあとの、お金をもらうマスの額の倍率（全員）
  dream: { price: { 1: 5000, 3: 18000, 5: 60000, 10: 250000 }, plus: 1.2 },
  // みんなで（協力）の目標。1人あたりの額（長さごと）× 人数 × むずかしさ1〜3の倍率
  coop: { base: { 1: 26000, 3: 185000, 5: 560000, 10: 2400000 }, level: [0, 0.7, 1, 1.25] },

  // ---------- 長い旅の途中の楽しみ ----------
  trip: {
    // よりみちミッション
    missionReward: 450,
    missionRewardPerYear: 350,
    lastPlaceRate: 1.5, // 最下位のプレイヤーの賞金の倍率
    capsuleEvery: 2, // 何回成功するごとに、カプセルももらえるか
    expire: 8, // この月数を過ぎたら、別のミッションに替える
    cheap: 1000, // 「安い店を買う」の対象になる値段の上限
    sprint: 8, // 「1回でたくさん進む」の歩数
    // 都道府県（国）のスタンプ。areaEvery こ集めるごとに area の額をもらう
    areaEvery: 5,
    area: 400,
    areaYear: 300,
    // 目的地までの道のりが半分を切ったときの賞。もともと halfMin 歩以上あったときだけ
    half: 0.08, // 目的地の賞金に対する割合
    halfMin: 8,
  },

  // ---------- 集まって盛り上がる遊び ----------
  party: {
    // 同じマスに止まったときのじゃんけん。負けや、あいこ続きでももらえる
    // every は同じ2人が次にできるまでの月数、ties はあいこで終わる回数
    janken: { win: 300, winYear: 250, lose: 80, loseYear: 60, tie: 150, tieYear: 120, every: 3, ties: 3 },
    // 12月のクイズ大会。all は、全員が正解したときに全員へ足す額
    cup: { right: 500, rightYear: 400, wrong: 100, all: 300, allYear: 200 },
    // ノリノリ。最下位の総資産が1位の gap 以下になると、months か月の間、さいころの合計に plus を足す
    nori: { gap: 0.8, months: 3, plus: 2 },
    // カプセル屋で買える大きなバッグ。[持てる数, 値段]
    bag: [
      [8, 600],
      [10, 1800],
    ],
    sellShop: 0.8, // 店を売るときの額（買った値段と育てた費用に対する割合）
    // ふしぎな石。運び先は from〜to 歩のまち。持っている間は、さいころの合計が dice 減る
    rock: { from: 7, to: 16, dice: 1, prize: 1500, perYear: 1100 },
    // けっせん（1年だけの勝負）。最初に持つ店の数、その値段の合計のめやす、持ち金、カプセルの数
    duel: { shops: 5, value: 3200, money: 3000, items: 3 },
  },

  // ---------- 日本から世界へ続けるとき ----------
  carry: { rate: 0.05, max: 3000 }, // 総資産のうち、次の地図へ持っていける割合と上限

  // ---------- CPU ----------
  // plan は、いちばん良い行き先を選ぶ割合（外れると2〜4番目から選ぶ）。buy は買い物のうまさで、高いほどお金を残さずに店を買う
  // quiz はクイズの正解率、item はカプセルを使う割合
  cpu: {
    easy: { plan: 0.72, buy: 0.45, quiz: 0.45, item: 0.35 },
    normal: { plan: 0.92, buy: 0.75, quiz: 0.62, item: 0.65 },
    hard: { plan: 1, buy: 1, quiz: 0.8, item: 0.95 },
  },

  // ---------- 大人向けの記録と計測 ----------
  speedTest: { good: 50, ok: 30 }, // 速さの計測の判定（fps）
  // 遊びの記録から、設定の変更を勧めるかどうかの境目
  playLog: {
    goal: [1.8, 5], // 目的地に着くまでの月数の、ちょうどよい範囲
    first: 40, // 最初の3回の手番にかかる時間の上限（秒）
    pest: 0.5, // カラッポンが付いていた手番の割合の上限
    read: 2.5, // 店の話を読む時間の下限（秒）
    quick: 1.5, // これより早く閉じた説明は、読まずに閉じたとみなす（秒）
    skip: 0.6, // 読まずに閉じた説明の割合の上限
  },
};

// 遊びの長さ（年）ごとの表から値を読む。表にない長さは、前後の値の間を直線で補い、1000万円単位に丸める
// 表の範囲より短い、または長いときは、端の値を使う
export function valueForYears(table, years) {
  if (table[years] !== undefined) return table[years];
  const listed = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  const next = listed.findIndex((y) => years <= y);
  if (next === 0) return table[listed[0]];
  if (next < 0) return table[listed.at(-1)];
  const from = listed[next - 1];
  const to = listed[next];
  const progress = (years - from) / (to - from);
  return Math.round((table[from] + (table[to] - table[from]) * progress) / 1000) * 1000;
}

// 店の種類の、画面での名前と絵文字
export const CATEGORY_NAME = {
  farm: '{畑|はたけ}・{牧場|ぼくじょう}',
  fish: '海の お店',
  food: '食べもの',
  make: 'もの作り',
  sight: '{観光|かんこう}',
  tech: '{科学|かがく}・のりもの',
};
export const CATEGORY_ICON = { farm: '🌾', fish: '🐟', food: '🍙', make: '🏭', sight: '🎡', tech: '🚀' };

// 1月から12月までの季節。値は SEASON_NAME の番号
export const SEASON_OF_MONTH = [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3];
export const SEASON_NAME = ['{春|はる}', '夏', '秋', '冬'];

// 金額を画面の書き方にする。12345 は「1億2345万円」。withYen が false なら「円」を付けない
export function formatMoney(amount, withYen = true) {
  const sign = amount < 0 ? '−' : '';
  const yen = withYen ? '円' : '';
  const rounded = Math.abs(Math.round(amount));
  const oku = Math.floor(rounded / 10000);
  const man = rounded % 10000;
  if (oku >= 10000) {
    const cho = Math.floor(oku / 10000);
    const restOku = oku % 10000;
    return `${sign}${cho}兆${restOku ? `${restOku}億` : ''}${yen}`;
  }
  const okuText = oku ? `${oku}億` : '';
  const manText = man || !oku ? `${man}万` : '';
  return `${sign}${okuText}${manText}${yen}`;
}
