// 汽車に乗るキャラと、プレイヤーの色

// プレイヤーの番号（0〜3）ごとの色
export const PLAYER_COLORS = ['#ff4d5a', '#2f8cff', '#ffb000', '#1fb573'];

// file はモデルのファイル名。テニスの assets/models/chars/ をそのまま読む
// like は好きな店の種類。CPU が使うとき、その種類の店を買いやすい
// h はモデルの高さ。なければ 1.75
export const CHARACTERS = {
  yu: { file: 'yu', like: 'sight', name: 'ユウ', tag: 'たびが 大すき' },
  haru: { file: 'haru', like: 'food', name: 'ハル', tag: 'いつでも ダッシュ' },
  gaku: { file: 'gaku', like: 'food', name: 'ガク', tag: 'ごはんが 大すき' },
  rin: { file: 'rin', like: 'tech', name: 'リン', tag: 'けいさんが とくい' },
  mio: { file: 'mio', like: 'sight', name: 'ミオ', tag: 'めいたんてい' },
  rui: { file: 'rui', like: 'make', name: 'ルイ', tag: 'まじゅつし' },
  kage: { file: 'kage', like: 'farm', name: 'シノブ', tag: 'にんじゃ' },
  rex: { file: 'rex', like: 'fish', name: 'レックス', tag: 'きょうりゅう' },
  robo: { file: 'robo', like: 'tech', name: 'ロボマル', tag: '地図に くわしい' },
  king: { file: 'king', like: 'make', name: 'キング', tag: 'お店が 大すき', h: 1.8 },
  dragon: { file: 'dragon', like: 'farm', name: 'タツ', tag: '空を とべる', h: 1.9 },
  ghost: { file: 'ghost', like: 'sight', name: 'フワリ', tag: 'ふわふわ おばけ', h: 1.45 },
};
