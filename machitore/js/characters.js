// なかま（駒にのるキャラ）。like：好きなお店の種類（CPUのときに買いたがる）。モデルはテニスゲームの assets/models/chars/ をそのまま使う
export const PLAYER_COLORS = ['#ff4d5a', '#2f8cff', '#ffb000', '#1fb573'];
export const CHARACTERS = {
  yu: { file: 'yu', like: 'sight', name: 'ユウ', tag: 'たびが 大すき', cpu: 'normal' },
  haru: { file: 'haru', like: 'food', name: 'ハル', tag: 'いつでも ダッシュ', cpu: 'normal' },
  gaku: { file: 'gaku', like: 'food', name: 'ガク', tag: 'ごはんが 大すき', cpu: 'easy' },
  rin: { file: 'rin', like: 'tech', name: 'リン', tag: 'けいさんが とくい', cpu: 'hard' },
  mio: { file: 'mio', like: 'sight', name: 'ミオ', tag: 'めいたんてい', cpu: 'hard' },
  rui: { file: 'rui', like: 'make', name: 'ルイ', tag: 'まじゅつし', cpu: 'normal' },
  kage: { file: 'kage', like: 'farm', name: 'シノブ', tag: 'にんじゃ', cpu: 'normal' },
  rex: { file: 'rex', like: 'fish', name: 'レックス', tag: 'きょうりゅう', cpu: 'easy' },
  robo: { file: 'robo', like: 'tech', name: 'ロボマル', tag: '地図に くわしい', cpu: 'hard' },
  king: { file: 'king', like: 'make', name: 'キング', tag: 'お店が 大すき', cpu: 'normal', h: 1.8 },
  dragon: { file: 'dragon', like: 'farm', name: 'タツ', tag: '空を とべる', cpu: 'normal', h: 1.9 },
  ghost: { file: 'ghost', like: 'sight', name: 'フワリ', tag: 'ふわふわ おばけ', cpu: 'easy', h: 1.45 },
};
