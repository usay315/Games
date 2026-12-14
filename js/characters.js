// キャラクター12人の表（キャラ選び・ステータス・ひっさつ・見た目）
// ・案と決まったことは docs/characters-10.md・ドラゴン（タツ）と おばけ（フワリ）・ひっさつ12種は docs/specials-12.md
// ・type：パワー・スピード・テクニック・バランス・トリッキー・ディフェンス（カードの色は TYPE_COLOR）
// ・stats：1〜5（3 がふつう）。合計 15（キングだけ 17）
//   12/13：レックス（テク 1→2・リーチ 4→3）・タツ（パワー 4→3・テク 2→3）を 少し つよく、キング（パワー 5→4）を 少し よわく（docs/plan.md の バランス調整）
//     power＝球の速さ、speed＝足の速さ、tech＝ジャストの取りやすさ・コースの正確さ、curve＝スライス・ドロップの曲がり、reach＝ラケットが届く・飛びこめる距離
//   カードに出すのは power・speed・tech の3つの星と「とくい」（good）の1行。curve・reach は中だけで使う
// ・special：ひっさつの型（1人1つ：zigzag・heavy・sonic・feather・clone・meteor・warp・charge・pinpoint・giant・tornado・phase。
//   数字は js/config.js の specialKinds、飛び方は js/specials.js）と名前。color は軌跡の色（なければ型の色）
// ・modelId：assets/pipeline.json の id（model・mixamo は、読みこんだモデルを main.js が入れる場所）。GLB がまだないキャラは、手づくりの仮の見た目（下の色・小物 extras）
// ・wip：作りなおし中。キャラ選び・おまかせに出さず、モデルも読まない（?wip で出す）。できたら消す
//   12/5：ピコ（うちゅうじん）・ミケ（ねこ）は「人の形にすると違和感が強い」→ ルイ（マジシャン）・ミオ（めいたんてい）に変えた
// ・rarity：なかまカプセル（js/capsule.js）の レア度 1〜3（★ ノーマル・★★ レア・★★★ スーパーレア）。出かたの はでさ だけで、強さは 同じ
// ・pose：キャラ選び・勝ったときの決めポーズ（js/avatar.js の POSES）
// ・entrance：キャラ選び・ずかんの 台座への 登場の 型（js/entrance.js・数字は config.js の entrance）。lines：つつくと 言う ひとこと（じゅんばんに）
// ・call：審判のコール（英語の読み上げ）で呼ぶ名前。ミオは「マイオ」と読まれないように Meeo、ルイは Louie
// ・見た目（手づくり）：skin 肌・hair 髪（hairStyle：spiky・ponytail・bob・short・none …）・eye 目の色・shirt / accent 服・bottoms・skirt・shoes・racket・band リストバンド
//   extras：小物（js/avatar.js の addExtras）。faceSkin：顔のまわりだけ別の色（ゴリラの顔など）。face：'cat'（ひげ・ねこの口）・'screen'（ロボの画面の顔）
export const CHARACTERS = {
  yu: {
    call: 'Yu', name: 'ユウ', type: 'バランス', good: '何でも できる', tagline: 'バランスの いい オールラウンダー',
    stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 }, special: { kind: 'zigzag', name: 'サンダーショット' },
    modelId: 'char.yu', rarity: 1, pose: 'balance',
    entrance: 'jumpIn', lines: ['いっしょに がんばろう！', 'テニスって 楽しいね！', 'サンダーショット、見せてあげる！'],
    build: 1.0, height: 1.0, voice: 1.0,
    skin: 0xffd9b8, hair: 0x5a3a22, hairStyle: 'short', eye: 0x4a2f1c,
    shirt: 0xff7a3d, accent: 0xffd23f, bottoms: 0x2f3e5c, skirt: false,
    shoes: 0xffffff, shoeAccent: 0xff7a3d, racket: 0xffb020, band: 0xffd23f,
  },
  gaku: {
    call: 'Gaku', name: 'ガク', type: 'パワー', good: 'ボールが 速い', tagline: 'パワーで おしきる！',
    stats: { power: 5, speed: 2, tech: 2, curve: 3, reach: 3 }, special: { kind: 'heavy', name: 'ファイアショット' },
    modelId: 'char.gaku', rarity: 1, pose: 'power',
    entrance: 'drop', lines: ['パワーなら 負けないぞ！', 'ドカンと 行くぜ！', '毎日 きたえてるんだ！'],
    build: 1.2, height: 1.06, voice: 0.75,
    skin: 0xe4ae86, hair: 0x26262c, hairStyle: 'spiky', eye: 0x3a2618, headband: 0xffffff,
    shirt: 0xe23b3b, accent: 0x26262c, bottoms: 0x26262c, skirt: false,
    shoes: 0x26262c, shoeAccent: 0xe23b3b, racket: 0xe23b3b, band: 0xffffff,
  },
  haru: {
    call: 'Haru', name: 'ハル', type: 'スピード', good: '足が 速い', tagline: 'どこでも 追いつく！',
    stats: { power: 2, speed: 5, tech: 2, curve: 3, reach: 3 }, special: { kind: 'sonic', name: 'ソニックドライブ' },
    modelId: 'char.haru', rarity: 1, pose: 'speed',
    entrance: 'dash', lines: ['走るの 大すき！', 'どこでも 追いつくよ！', 'よーい、ドン！'],
    build: 0.9, height: 1.0, voice: 1.3,
    skin: 0xf6cfae, hair: 0xf2c14e, hairStyle: 'ponytail', eye: 0x2d5a8a,
    shirt: 0x7b5cff, accent: 0x4dd6ff, bottoms: 0xffffff, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x7b5cff, racket: 0x4dd6ff, band: 0x4dd6ff,
  },
  rin: {
    call: 'Rin', name: 'リン', type: 'テクニック', good: 'ジャストが かんたん', tagline: 'ていねいな ショットで 勝負',
    stats: { power: 2, speed: 2, tech: 5, curve: 3, reach: 3 }, special: { kind: 'feather', name: 'フェザードロップ' },
    modelId: 'char.rin', rarity: 1, pose: 'tech',
    entrance: 'twirl', lines: ['ていねいに 行こうね', 'ジャスト、とくいなの', 'ふわっと 落とすよ'],
    build: 0.94, height: 0.96, voice: 1.2,
    skin: 0xffe0c7, hair: 0x23395b, hairStyle: 'bob', eye: 0x1f6b5c, visor: 0xffffff,
    shirt: 0x17a2a2, accent: 0xffffff, bottoms: 0x23395b, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x17a2a2, racket: 0xffffff, band: 0x17a2a2,
  },
  kage: {
    call: 'Shinobu', name: 'シノブ', type: 'スピード', good: 'すばやく 切り返す', tagline: '速さと 切り返し なら 負けない！',
    stats: { power: 1, speed: 5, tech: 3, curve: 3, reach: 3 }, special: { kind: 'clone', name: '分身ショット', color: 0x9b5cff },
    modelId: 'char.kage', rarity: 1, pose: 'speed',
    entrance: 'smoke', lines: ['ニンニン！', '分身の じゅつ！', 'しゅぎょう中で ござる'],
    build: 0.92, height: 0.98, voice: 1.1,
    skin: 0xf3c9a5, hair: 0x1b1b24, hairStyle: 'spiky', eye: 0x5a3aa8, eyeShape: 'tsuri', boldBrow: true,
    headband: 0x23305e, scarf: 0x6a3fd0, extras: ['bandTails', 'scarf'],
    shirt: 0x2a3f8f, accent: 0x9b5cff, bottoms: 0x15151c, skirt: false,
    shoes: 0x15151c, shoeAccent: 0x9b5cff, racket: 0x9b5cff, band: 0x9b5cff,
  },
  rex: {
    call: 'Rex', name: 'レックス', type: 'パワー', good: 'ドカンと 強い', tagline: 'ドカンと 強い ボール！',
    stats: { power: 5, speed: 2, tech: 2, curve: 3, reach: 3 }, special: { kind: 'meteor', name: 'メテオファイア', color: 0xff5a1f },
    modelId: 'char.rex', rarity: 2, pose: 'power',
    entrance: 'bigDrop', lines: ['ガオー！', 'メテオ 行くぞー！', 'しっぽも 強いんだぞ！'],
    build: 1.15, height: 1.0, voice: 0.8,
    skin: 0xff8a3d, hair: 0xffc24a, hairStyle: 'none', eye: 0x3a2a14, eyeShape: 'round', grin: true, ears: false,
    headband: 0xe23b3b, spikes: 0xffc24a, tail: { color: 0xff8a3d, len: 0.42, r: 0.11, up: -0.35 }, extras: ['backSpikes', 'tail'],
    shirt: 0xffffff, accent: 0xe23b3b, bottoms: 0x2f3e5c, skirt: false,
    shoes: 0xe23b3b, shoeAccent: 0xffffff, racket: 0xe23b3b, band: 0xe23b3b,
  },
  rui: {
    call: 'Louie', name: 'ルイ', type: 'トリッキー', good: 'よく 曲がる', tagline: 'タネも しかけも ない まきゅう！',
    stats: { power: 2, speed: 3, tech: 3, curve: 5, reach: 2 }, special: { kind: 'warp', name: '消える まきゅう', color: 0xff5fd2 },
    modelId: 'char.rui', rarity: 2, pose: 'tech',
    entrance: 'magic', lines: ['タネも しかけも ないよ', '次は 何が 出るかな？', 'ワン・ツー・スリー！'],
    build: 0.9, height: 0.96, voice: 1.2,
    skin: 0xf6cfae, hair: 0x3a2a22, hairStyle: 'short', eye: 0x5a3aa8, grin: true,
    shirt: 0x6a3fd0, accent: 0xe23b3b, bottoms: 0x23233a, skirt: false,
    shoes: 0x23233a, shoeAccent: 0xe23b3b, racket: 0xff5fd2, band: 0xffffff,
  },
  robo: {
    call: 'Robomaru', name: 'ロボマル', type: 'ディフェンス', good: 'とどく はんいが 広い', tagline: 'どんな ボールも とどく！',
    stats: { power: 3, speed: 2, tech: 2, curve: 3, reach: 5 }, special: { kind: 'charge', name: 'レーザービーム', color: 0x4de8ff },
    modelId: 'char.robo', rarity: 2, pose: 'balance',
    entrance: 'rise', lines: ['ピピッ。こんにちはロボ', 'どんな ボールも とどくロボ', '練習、つきあうロボ'], // ④ ふきだしと 同じ「…ロボ」
    build: 1.1, height: 1.0, voice: 0.9,
    skin: 0xeef3f8, hair: 0x3a9bff, hairStyle: 'none', eye: 0x5ff0ff, face: 'screen', ears: false, nose: false,
    extras: ['robotHead'],
    shirt: 0xf4f7fb, accent: 0x3a9bff, bottoms: 0x3a4a6a, skirt: false,
    shoes: 0x3a9bff, shoeAccent: 0xffffff, racket: 0x3a9bff, band: 0x3a9bff,
  },
  mio: {
    call: 'Meeo', name: 'ミオ', type: 'テクニック', good: 'すみを ねらい打ち', tagline: 'コースを 読みきって ねらい打ち！',
    stats: { power: 2, speed: 3, tech: 5, curve: 3, reach: 2 }, special: { kind: 'pinpoint', name: 'ズバリショット', color: 0xffc23a },
    modelId: 'char.mio', rarity: 1, pose: 'tech',
    entrance: 'search', lines: ['なぞは 全て とけた！', 'コースは お見通しだよ', 'じーっと 見てるよ'],
    build: 0.9, height: 0.94, voice: 1.3,
    skin: 0xffe0c7, hair: 0xa8673a, hairStyle: 'bob', eye: 0x2d6a8a,
    shirt: 0xfff4e0, accent: 0x8a5a3a, bottoms: 0x8a5a3a, skirt: true,
    shoes: 0x6a4028, shoeAccent: 0xffc23a, racket: 0xffc23a, band: 0x8a5a3a,
  },
  king: {
    call: 'King', name: 'キング', type: 'パワー', good: '全部 強い', tagline: 'さいきょうの チャンピオン',
    stats: { power: 4, speed: 3, tech: 3, curve: 3, reach: 4 }, special: { kind: 'giant', name: 'ジャイアントスマッシュ', color: 0xffd23f },
    modelId: 'char.king', rarity: 3, pose: 'power',
    entrance: 'roar', lines: ['わしが チャンピオンじゃ！', 'かかって 来なさい！', 'ガッハッハ！'],
    build: 1.32, height: 1.08, voice: 0.65,
    skin: 0x4a4450, faceSkin: 0xc9a68c, hair: 0x2a2630, hairStyle: 'none', eye: 0x3a2618, boldBrow: true, grin: true,
    visor: 0xffc21a, extras: ['chestStar'],
    shirt: 0xff8a1f, accent: 0xffd23f, bottoms: 0xf4f4f4, skirt: false,
    shoes: 0x1c1c22, shoeAccent: 0xffd23f, racket: 0xffd23f, band: 0xffffff,
  },
  // タツ：ドラゴン。レックス（オレンジ・ずんぐり・まるい頭）・キング（ゴリラ）と見分けがつくよう、青い うろこ・背が高く 肩はばの広い 筋肉の体・角と つばさ
  //   12/6：子どもの声「もっと つよそうで 大きく たくましく」→ 作りなおし（大きさ 1.1・パワー 4）
  dragon: {
    call: 'Tatsu', name: 'タツ', type: 'バランス', good: 'とびつきが すごい', tagline: '強くて たくましい ドラゴン！',
    stats: { power: 3, speed: 3, tech: 3, curve: 2, reach: 4 }, special: { kind: 'tornado', name: 'ドラゴントルネード', color: 0x6fe3ff },
    modelId: 'char.dragon', rarity: 3, pose: 'power',
    entrance: 'fly', lines: ['空から 見てたよ！', 'つばさで ひとっとび！', 'トルネード、行くよ！'],
    build: 1.25, height: 1.1, voice: 0.75,
    skin: 0x6fb8e8, hair: 0xf2c14e, hairStyle: 'none', eye: 0xffb020, eyeShape: 'tsuri', grin: true, ears: false,
    tail: { color: 0x6fb8e8, len: 0.42, r: 0.08, up: -0.3 }, extras: ['tail'],
    shirt: 0x23305e, accent: 0xf2c14e, bottoms: 0xffffff, skirt: false,
    shoes: 0x23305e, shoeAccent: 0xf2c14e, racket: 0x4dd6ff, band: 0xf2c14e,
  },
  // フワリ：おばけ。足が なく、宙に ういている（体は Tripo の動かない形・うでと手は 手づくり。js/avatar.js の ghost）
  ghost: {
    call: 'Fuwari', name: 'フワリ', type: 'トリッキー', good: 'ふわふわ よく 曲がる', tagline: 'ネットも すりぬけちゃう！',
    stats: { power: 2, speed: 3, tech: 3, curve: 4, reach: 3 }, special: { kind: 'phase', name: 'すりぬけボール', color: 0xb89cff },
    modelId: 'char.ghost', body: 'ghost', rarity: 3, pose: 'tech',
    entrance: 'float', lines: ['ふわ〜', 'ネットも すりぬけちゃう', 'こわくないよ〜'],
    build: 0.95, height: 0.95, voice: 1.35,
    skin: 0xf1ecff, hair: 0xf1ecff, hairStyle: 'none', eye: 0x2a2440, ears: false, nose: false,
    shirt: 0xf1ecff, accent: 0x7fe0c4, bottoms: 0xf1ecff, skirt: false,
    shoes: 0xf1ecff, shoeAccent: 0xf1ecff, racket: 0xff8a3d, band: 0xff8a3d,
  },
};

// タイプの色（カード・VS の名前の下）
export const TYPE_COLOR = { パワー: '#e23b3b', スピード: '#7b5cff', テクニック: '#17a2a2', バランス: '#ff7a3d', トリッキー: '#3fbf4a', ディフェンス: '#2f8cff' };

// はじめから いる なかま（いちばん はじめの 4人）。のこりは なかまカプセルで 出る（docs/gacha-events.md の 3）
export const START = ['yu', 'gaku', 'haru', 'rin'];
