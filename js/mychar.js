// マイせんしゅ（子どもが自分で作るキャラ。1人だけ）の選択肢、保存した値の点検、キャラの一覧に入れる形への変換
//
// 画面は js/ui/my-screen.js、モデルの読みこみと一覧への追加は js/game/my-player.js、体につけるパーツは js/myparts.js。
// 保存は record.my に { stats, from, cv, look, name } の形で行う。
//
// 強さは、5つの能力に合計15（CONFIG.my.total）を分ける。1つ2〜5で、カーブだけは3〜5。
// カーブは3より下げてもゲームで効かないので、下限を2にすると、下げた分をほかに回すのが得になってしまう。
// ほかの能力も、下限を1にすると、パワーを捨てたキャラが強くなりすぎる。
//
// 必殺ショットは from のキャラ、掛け声と登場の動きは cv のキャラのものを借りる。合体ワザも from のキャラとして扱う。
// 名前を自由に入力させず、言葉の組みあわせから選ばせるのは、本名がミラクル新聞の写真に残らないようにするため。
// CPU の相手、なかまカプセル、ずかんには出ない。なかよしレベルとへんしんチケットもないが、ギアは着けられる。
import { CHARACTERS, START } from './characters.js';

export const MY = 'my';
export const MY_STATS = ['power', 'speed', 'tech', 'curve', 'reach'];
export const MY_STAT_NAME = {
  power: 'パワー',
  speed: 'スピード',
  tech: 'テクニック',
  curve: 'カーブ',
  reach: 'リーチ',
};
export const MY_STAT_HINT = {
  power: '球の 速さ',
  speed: '走る 速さ',
  tech: 'ジャストの とりやすさ',
  curve: 'スライス・ドロップの 曲がり',
  reach: 'ラケットが とどく 長さ',
};

// '#rrggbb' を数にする
const C = (s) => parseInt(s.slice(1), 16);
// 見た目の選択肢。画面にもこの順で並ぶ。
// body は体のモデル（char.my_*）、head・face・back・hip は体につけるパーツ（prop.my_*）で、none はなし。
// accent はラケットとリストバンドの色、height は背の高さの倍率。
export const MY_SLOTS = ['head', 'face', 'back', 'hip'];
export const MY_LOOK = {
  body: [
    ['bear', 'くま'],
    ['fox', 'きつね'],
    ['space', 'うちゅう'],
    ['hero', 'ヒーロー'],
    ['boy', 'いなずま'],
    ['girl', 'ツインテール'],
  ],
  head: [
    ['none', 'なし'],
    ['cap', 'ぼうし'],
    ['crown', 'おうかん'],
    ['horn', 'ユニコーンの つの'],
    ['phones', 'ヘッドホン'],
  ],
  face: [
    ['none', 'なし'],
    ['glasses', 'ほしの サングラス'],
  ],
  back: [
    ['none', 'なし'],
    ['wings', 'てんしの はね'],
    ['jet', 'ジェットパック'],
    ['cape', 'ヒーローの マント'],
    ['ballpack', 'ボールの リュック'],
  ],
  hip: [
    ['none', 'なし'],
    ['tail', 'きょうりゅうの しっぽ'],
  ],
  accent: [
    '#ffd23f',
    '#ffffff',
    '#e23b3b',
    '#ff7a3d',
    '#ff6fb1',
    '#7b5cff',
    '#4dd6ff',
    '#2fc4a0',
    '#26262c',
    '#9fe8ff',
  ],
  height: [
    [0.94, 'ひくい'],
    [1, 'ふつう'],
    [1.06, 'たかい'],
  ],
};
// モデルを読めないときに使う、手づくりの体（js/avatar.js）の色と髪型。モデルの体に近い見た目にする
const MY_BODY_LOOK = {
  bear: {
    skin: 0xb07a48,
    hair: 0x7a4f2a,
    hairStyle: 'short',
    eye: 0x2a1a10,
    shirt: 0x3fbf5a,
    bottoms: 0xffffff,
    skirt: false,
    shoes: 0xffffff,
  },
  fox: {
    skin: 0xffd9b8,
    hair: 0xff7a2d,
    hairStyle: 'wolf',
    eye: 0x5a3a22,
    shirt: 0x8a4fd8,
    bottoms: 0x8a4fd8,
    skirt: true,
    shoes: 0xffffff,
  },
  space: {
    skin: 0xc98a5e,
    hair: 0x26262c,
    hairStyle: 'perm',
    eye: 0x3a2618,
    shirt: 0xffffff,
    bottoms: 0xffffff,
    skirt: false,
    shoes: 0xffffff,
  },
  hero: {
    skin: 0xffd9b8,
    hair: 0x26262c,
    hairStyle: 'spiky',
    eye: 0x3a2618,
    shirt: 0xe23b3b,
    bottoms: 0xe23b3b,
    skirt: false,
    shoes: 0xe23b3b,
  },
  boy: {
    skin: 0xffd9b8,
    hair: 0x3dc4e8,
    hairStyle: 'spikyXL',
    eye: 0x3a2618,
    shirt: 0xffd23f,
    bottoms: 0x2f3e5c,
    skirt: false,
    shoes: 0x3d8bff,
  },
  girl: {
    skin: 0xffe6d2,
    hair: 0x8a5cff,
    hairStyle: 'ponytail',
    eye: 0x5a3aa8,
    shirt: 0x7fe0c0,
    bottoms: 0x7fe0c0,
    skirt: true,
    shoes: 0xffffff,
  },
};
const val = (x) => (Array.isArray(x) ? x[0] : x);
const has = (k, v) => MY_LOOK[k].some((x) => val(x) === v);
// 体のモデルを選ぶ形になる前に保存された見た目を、近い体とパーツに置きかえる
function fromOld(L) {
  const girl = L.bottom === 'skirt' || ['bob', 'ponytail', 'buns'].includes(L.hairStyle);
  return {
    body: girl ? 'girl' : 'boy',
    head: L.hat === 'cap' ? 'cap' : L.hat === 'headphones' ? 'phones' : 'none',
    accent: L.accent,
    height: L.height,
  };
}
// 名前に使う言葉。a が前、b が後ろ
export const MY_NAMES = {
  a: [
    'スーパー',
    'ミラクル',
    'ハイパー',
    'サンダー',
    'ファイア',
    'ハッピー',
    'ラッキー',
    'ゴールデン',
    'ジャンボ',
    'キラキラ',
    'ニコニコ',
    'ドリーム',
    'ロケット',
    'レインボー',
    'マッハ',
    'スター',
  ],
  b: [
    'エース',
    'ヒーロー',
    'ボーイ',
    'ガール',
    'キッド',
    'マン',
    'タロウ',
    'ハナコ',
    'プリンス',
    'プリンセス',
    'ファイター',
    'マスター',
    'ジュニア',
    'チャンプ',
    'マル',
    'スター',
  ],
};

// いちばん高い能力で、キャラのタイプを決める。同点なら MY_STATS で先にあるもの。
// 3つ以上が同点か、いちばん高い値が3以下ならバランスにする。
const TYPE_OF = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'トリッキー', reach: 'ディフェンス' };
const GOOD = {
  パワー: 'ボールが 速い',
  スピード: '足が 速い',
  テクニック: 'ジャストが かんたん',
  トリッキー: 'よく 曲がる',
  ディフェンス: '遠くまで とどく',
  バランス: '何でも できる',
};
const POSE = {
  パワー: 'power',
  スピード: 'speed',
  テクニック: 'tech',
  トリッキー: 'tech',
  ディフェンス: 'balance',
  バランス: 'balance',
};
export function myType(st) {
  // カーブだけ下限が1高いので、1引いてほかの能力と比べる
  const v = MY_STATS.map((k) => [k, k === 'curve' ? st.curve - 1 : st[k]]);
  const m = Math.max(...v.map((x) => x[1]));
  const top = v.filter((x) => x[1] === m);
  if (m <= 3 || top.length >= 3) return 'バランス';
  return TYPE_OF[top[0][0]];
}

// 能力ごとの [下限, 上限]
export const myRange = (k) => (k === 'curve' ? [3, 5] : [2, 5]);
export const mySum = (st) => MY_STATS.reduce((s, k) => s + (st[k] || 0), 0);
// 能力 k をまだ上げられるか。上限に届いておらず、ポイントが残っているとき true
export const myCanUp = (st, k, total = 15) => st[k] < myRange(k)[1] && mySum(st) < total;

// 最初のマイせんしゅ。能力はすべて3
export function myDefault() {
  return {
    stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 },
    from: 'yu',
    cv: 'yu',
    look: { body: 'boy', head: 'none', face: 'none', back: 'none', hip: 'none', accent: '#ffd23f', height: 1 },
    name: [0, 0],
  };
}

// 保存した値を点検し、壊れた値や、もうない選択肢を最初の値に置きかえる。total は分けるポイントの合計
export function myClean(def, total = 15) {
  const d0 = myDefault();
  const d = def && typeof def === 'object' ? def : {};
  const st = {};
  for (const k of MY_STATS) {
    const [lo, hi] = myRange(k);
    const n = Math.round(Number(d.stats?.[k]));
    st[k] = Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d0.stats[k];
  }
  const out = { stats: mySum(st) > total ? { ...d0.stats } : st };
  out.from = CHARACTERS[d.from] && d.from !== MY ? d.from : d0.from;
  out.cv = CHARACTERS[d.cv] && d.cv !== MY ? d.cv : d0.cv;
  const L0 = d.look && typeof d.look === 'object' ? d.look : {};
  const look = {};
  const L = has('body', L0.body) ? L0 : fromOld(L0);
  for (const [k, v0] of Object.entries(d0.look)) look[k] = has(k, L[k]) ? L[k] : v0;
  out.look = look;
  const nm = Array.isArray(d.name) ? d.name : [];
  out.name = [MY_NAMES.a[nm[0]] ? nm[0] : 0, MY_NAMES.b[nm[1]] ? nm[1] : 0];
  return out;
}
const myName = (nm) => `${MY_NAMES.a[nm[0]] || MY_NAMES.a[0]}${MY_NAMES.b[nm[1]] || MY_NAMES.b[0]}`;

// 必殺ショットと掛け声を借りられるキャラ。なかまと、最初からいる4人。all が true なら全員
export const myChoices = (owned = [], all = false) =>
  Object.keys(CHARACTERS).filter((k) => k !== MY && (all || START.includes(k) || owned.includes(k)));

// CHARACTERS.my に入れる形（js/characters.js の1人分と同じ形）に変換する
export function myChar(def, total = 15) {
  const d = myClean(def, total);
  const src = CHARACTERS[d.from];
  const vc = CHARACTERS[d.cv];
  const L = d.look;
  const type = myType(d.stats);
  const ac = C(L.accent);
  const sp = { ...src.special };
  const B = MY_BODY_LOOK[L.body];
  const name = myName(d.name);
  return {
    custom: true,
    name,
    nameParts: [MY_NAMES.a[d.name[0]], MY_NAMES.b[d.name[1]]],
    type,
    good: GOOD[type],
    tagline: 'じぶんで つくった せんしゅ',
    stats: { ...d.stats },
    special: sp,
    from: d.from,
    cv: d.cv,
    rarity: 0,
    pose: POSE[type],
    entrance: vc.entrance || 'jumpIn',
    lines: ['よろしくね！', 'じぶんで つくった せんしゅだよ！', `${sp.name}、見せて あげる！`],
    build: 1,
    height: L.height,
    voice: vc.voice || 1,
    modelId: `char.my_${L.body}`,
    myBody: L.body,
    myParts: Object.fromEntries(MY_SLOTS.map((k) => [k, L[k]])),
    ...B,
    accent: ac,
    shoeAccent: ac,
    racket: ac,
    band: ac,
  };
}
