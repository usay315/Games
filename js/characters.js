// キャラクター10人の表（キャラ選び・ステータス・ひっさつ・見た目）
// ・案と決まったことは docs/characters-10.md
// ・type：パワー・スピード・テクニック・バランス・トリッキー・ディフェンス（カードの色は TYPE_COLOR）
// ・stats：1〜5（3 がふつう）。合計 15（キングだけ 18）
//     power＝球の速さ、speed＝足の速さ、tech＝ジャストの取りやすさ・コースの正確さ、curve＝スライス・ドロップの曲がり、reach＝ラケットが届く・飛びこめる距離
//   カードに出すのは power・speed・tech の3つの星と「とくい」（good）の1行。curve・reach は中だけで使う
// ・special：ひっさつの型（fire・drive・ghost・laser・star・thunder。数字は js/config.js の specialKinds）と名前。color は軌跡の色（なければ型の色）
// ・modelId：assets/pipeline.json の id（model・mixamo は、読みこんだモデルを main.js が入れる場所）。GLB がまだないキャラは、手づくりの仮の見た目（下の色・小物 extras）
// ・wip：Tripo のモデルがまだない（手づくりの仮の見た目）。モデルができるまで、キャラ選び・おまかせに出さない（?wip で出す）。モデルを入れたら消してよい
// ・unlockWins：解放に要る勝ち数（0 ＝ 始めから）
// ・pose：キャラ選び・勝ったときの決めポーズ（js/avatar.js の POSES）
// ・call：審判のコール（英語の読み上げ）で呼ぶ名前。ミケは「マイク」と読まれないように Meekay
// ・見た目（手づくり）：skin 肌・hair 髪（hairStyle：spiky・ponytail・bob・short・none …）・eye 目の色・shirt / accent 服・bottoms・skirt・shoes・racket・band リストバンド
//   extras：小物（js/avatar.js の addExtras）。faceSkin：顔のまわりだけ別の色（ゴリラの顔など）。face：'cat'（ひげ・ねこの口）・'screen'（ロボの画面の顔）
export const CHARACTERS = {
  yu: {
    call: 'Yu', name: 'ユウ', type: 'バランス', good: 'なんでも できる', tagline: 'バランスの いい オールラウンダー',
    stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 }, special: { kind: 'thunder', name: 'サンダーショット' },
    modelId: 'char.yu', unlockWins: 0, pose: 'balance',
    build: 1.0, height: 1.0, voice: 1.0,
    skin: 0xffd9b8, hair: 0x5a3a22, hairStyle: 'short', eye: 0x4a2f1c,
    shirt: 0xff7a3d, accent: 0xffd23f, bottoms: 0x2f3e5c, skirt: false,
    shoes: 0xffffff, shoeAccent: 0xff7a3d, racket: 0xffb020, band: 0xffd23f,
  },
  gaku: {
    call: 'Gaku', name: 'ガク', type: 'パワー', good: 'ボールが はやい', tagline: 'パワーで おしきる！',
    stats: { power: 5, speed: 2, tech: 2, curve: 3, reach: 3 }, special: { kind: 'fire', name: 'ファイアショット' },
    modelId: 'char.gaku', unlockWins: 0, pose: 'power',
    build: 1.2, height: 1.06, voice: 0.75,
    skin: 0xe4ae86, hair: 0x26262c, hairStyle: 'spiky', eye: 0x3a2618, headband: 0xffffff,
    shirt: 0xe23b3b, accent: 0x26262c, bottoms: 0x26262c, skirt: false,
    shoes: 0x26262c, shoeAccent: 0xe23b3b, racket: 0xe23b3b, band: 0xffffff,
  },
  haru: {
    call: 'Haru', name: 'ハル', type: 'スピード', good: 'あしが はやい', tagline: 'どこでも おいつく！',
    stats: { power: 2, speed: 5, tech: 2, curve: 3, reach: 3 }, special: { kind: 'drive', name: 'ソニックドライブ' },
    modelId: 'char.haru', unlockWins: 0, pose: 'speed',
    build: 0.9, height: 1.0, voice: 1.3,
    skin: 0xf6cfae, hair: 0xf2c14e, hairStyle: 'ponytail', eye: 0x2d5a8a,
    shirt: 0x7b5cff, accent: 0x4dd6ff, bottoms: 0xffffff, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x7b5cff, racket: 0x4dd6ff, band: 0x4dd6ff,
  },
  rin: {
    call: 'Rin', name: 'リン', type: 'テクニック', good: 'ジャストが かんたん', tagline: 'ていねいな ショットで しょうぶ',
    stats: { power: 2, speed: 2, tech: 5, curve: 3, reach: 3 }, special: { kind: 'star', name: 'フェザードロップ' },
    modelId: 'char.rin', unlockWins: 0, pose: 'tech',
    build: 0.94, height: 0.96, voice: 1.2,
    skin: 0xffe0c7, hair: 0x23395b, hairStyle: 'bob', eye: 0x1f6b5c, visor: 0xffffff,
    shirt: 0x17a2a2, accent: 0xffffff, bottoms: 0x23395b, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x17a2a2, racket: 0xffffff, band: 0x17a2a2,
  },
  kage: {
    call: 'Kage', name: 'カゲ', type: 'スピード', good: 'すばやく きりかえす', tagline: 'はやさと きりかえし なら まけない！',
    stats: { power: 1, speed: 5, tech: 3, curve: 3, reach: 3 }, special: { kind: 'drive', name: 'しゅりけんショット', color: 0x9b5cff },
    modelId: 'char.kage', wip: true, unlockWins: 0, pose: 'speed',
    build: 0.92, height: 0.98, voice: 1.1,
    skin: 0xf3c9a5, hair: 0x1b1b24, hairStyle: 'spiky', eye: 0x5a3aa8, eyeShape: 'tsuri', boldBrow: true,
    headband: 0x23305e, scarf: 0x6a3fd0, extras: ['bandTails', 'scarf'],
    shirt: 0x2a3f8f, accent: 0x9b5cff, bottoms: 0x15151c, skirt: false,
    shoes: 0x15151c, shoeAccent: 0x9b5cff, racket: 0x9b5cff, band: 0x9b5cff,
  },
  rex: {
    call: 'Rex', name: 'レックス', type: 'パワー', good: 'ドカンと つよい', tagline: 'ドカンと つよい ボール！',
    stats: { power: 5, speed: 2, tech: 1, curve: 3, reach: 4 }, special: { kind: 'fire', name: 'メテオファイア', color: 0xff5a1f },
    modelId: 'char.rex', wip: true, unlockWins: 0, pose: 'power',
    build: 1.15, height: 1.0, voice: 0.8,
    skin: 0xff8a3d, hair: 0xffc24a, hairStyle: 'none', eye: 0x3a2a14, eyeShape: 'round', grin: true, ears: false,
    headband: 0xe23b3b, spikes: 0xffc24a, tail: { color: 0xff8a3d, len: 0.42, r: 0.11, up: -0.35 }, extras: ['backSpikes', 'tail'],
    shirt: 0xffffff, accent: 0xe23b3b, bottoms: 0x2f3e5c, skirt: false,
    shoes: 0xe23b3b, shoeAccent: 0xffffff, racket: 0xe23b3b, band: 0xe23b3b,
  },
  pico: {
    call: 'Pico', name: 'ピコ', type: 'トリッキー', good: 'よく まがる', tagline: 'ぐにゃっと まがる ふしぎな ボール',
    stats: { power: 2, speed: 3, tech: 3, curve: 5, reach: 2 }, special: { kind: 'ghost', name: 'きえる まきゅう', color: 0x7dff6a },
    modelId: 'char.pico', wip: true, unlockWins: 0, pose: 'tech',
    build: 0.88, height: 0.92, voice: 1.35,
    skin: 0xc9b4ff, hair: 0xc9b4ff, hairStyle: 'none', eye: 0x1fa874, eyeShape: 'round', eyeBig: 1.25, grin: true, ears: false,
    antenna: 0x7dff6a, extras: ['antennas'],
    shirt: 0x4ee04e, accent: 0xffffff, bottoms: 0xffffff, skirt: false,
    shoes: 0x4ee04e, shoeAccent: 0xffffff, racket: 0x7dff6a, band: 0xc7ff3d,
  },
  robo: {
    call: 'Robomaru', name: 'ロボマル', type: 'ディフェンス', good: 'とどく はんいが ひろい', tagline: 'どんな ボールも とどく！',
    stats: { power: 3, speed: 2, tech: 2, curve: 3, reach: 5 }, special: { kind: 'laser', name: 'レーザービーム', color: 0x4de8ff },
    modelId: 'char.robo', wip: true, unlockWins: 0, pose: 'balance',
    build: 1.1, height: 1.0, voice: 0.9,
    skin: 0xeef3f8, hair: 0x3a9bff, hairStyle: 'none', eye: 0x5ff0ff, face: 'screen', ears: false, nose: false,
    extras: ['robotHead'],
    shirt: 0xf4f7fb, accent: 0x3a9bff, bottoms: 0x3a4a6a, skirt: false,
    shoes: 0x3a9bff, shoeAccent: 0xffffff, racket: 0x3a9bff, band: 0x3a9bff,
  },
  mike: {
    call: 'Meekay', name: 'ミケ', type: 'テクニック', good: 'すみを ねらいうち', tagline: 'コートの すみを ねらいうち',
    stats: { power: 2, speed: 3, tech: 5, curve: 3, reach: 2 }, special: { kind: 'star', name: 'スタードロップ', color: 0xff8fd0 },
    modelId: 'char.mike', wip: true, unlockWins: 0, pose: 'tech',
    build: 0.9, height: 0.94, voice: 1.3,
    skin: 0xfff4e6, hair: 0xf29a3a, hair2: 0x2b2b30, hairStyle: 'none', eye: 0x3fae5a, eyeShape: 'round', face: 'cat', ears: false, nose: 0xff8fb0,
    hat: { color: 0xb69cff, star: 0xffd23f }, tail: { color: 0xf29a3a, color2: 0x2b2b30, len: 0.36, r: 0.045, up: 0.9 },
    extras: ['catEars', 'calico', 'wizardHat', 'tail'],
    shirt: 0xffb3d1, accent: 0xc5b3ff, bottoms: 0xc5b3ff, skirt: true,
    shoes: 0xffb3d1, shoeAccent: 0xffffff, racket: 0xff8fc0, band: 0xc5b3ff,
  },
  king: {
    call: 'King', name: 'キング', type: 'パワー', good: 'ぜんぶ つよい', tagline: 'さいきょうの チャンピオン',
    stats: { power: 5, speed: 3, tech: 3, curve: 3, reach: 4 }, special: { kind: 'thunder', name: 'サンダースマッシュ', color: 0xffd23f },
    modelId: 'char.king', wip: true, unlockWins: 3, pose: 'power',
    build: 1.32, height: 1.08, voice: 0.65,
    skin: 0x4a4450, faceSkin: 0xc9a68c, hair: 0x2a2630, hairStyle: 'none', eye: 0x3a2618, boldBrow: true, grin: true,
    visor: 0xffc21a, extras: ['chestStar'],
    shirt: 0xff8a1f, accent: 0xffd23f, bottoms: 0xf4f4f4, skirt: false,
    shoes: 0x1c1c22, shoeAccent: 0xffd23f, racket: 0xffd23f, band: 0xffffff,
  },
};

// タイプの色（カード・VS の名前の下）
export const TYPE_COLOR = { パワー: '#e23b3b', スピード: '#7b5cff', テクニック: '#17a2a2', バランス: '#ff7a3d', トリッキー: '#3fbf4a', ディフェンス: '#2f8cff' };

// 勝ち数（wins）で、そのキャラが選べるか。all：おうちの人の「ぜんぶ かいほう」
export const isUnlocked = (key, wins = 0, all = false) => all || wins >= (CHARACTERS[key]?.unlockWins || 0);
