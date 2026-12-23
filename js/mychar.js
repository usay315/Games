// マイせんしゅ（K-3・docs/kids-wishes.md）：子どもが じぶんで つくる 選手（1人）。画面は js/main.js（myScreen）
// ・強さ：5つに total ポイントを わける（1つ 2〜5）。カーブだけ 3〜5（3 より 下は ゲームで 効かない ので、下げても ポイントが ふえない ように）
//   いちばん 下が 2 なので、のこりは 4ポイント（★5 は 1つ まで。12人と 同じ 形に なる）
//   12/20 の 監査（--suite my）：下を 1 に すると「パワー1 で テクニック・スピードに まわす」が はじめの 4人より +13〜17 強かった
// ・ひっさつ：なかまの ひっさつから 1つ（from：その キャラ。合体ワザの ことばも その キャラの もの）
// ・こえ：なかまの 掛け声から 1つ（cv：その キャラ。登場の 型・声の 高さも その キャラの もの）
// ・見た目（K-3b）：Tripo の 体 6つ（char.my_*・えらんだ 体だけ 読む）＋ パーツ（あたま・かお・せなか・こし。prop.my_*・js/myparts.js）＋ ポイントの 色・せ
//   体が 読めない とき（?nomodels など）は 手づくりの 体（js/avatar.js）に、その 体に 近い 色と かみがた（MY_BODY_LOOK）
//   前の 見た目（K-3：かみがた・色・ぼうし など）の 保存は、近い 体に なおす（スカート・長い かみ → ツインテール、ほか → いなずま。ぼうし・ヘッドホンは パーツに）
// ・名前：ことばの 組み合わせ（前＋うしろ）。字を 打たない（本当の 名前が しんぶんの 写真に 入らない）
// ・保存：record.my（{ stats, from, cv, look, name: [前, うしろ] }）。CHARACTERS.my は myChar で 作る
//   CPU（相手）・なかまカプセル・合体ワザの 表・ずかんの 12人 には 出ない（main.js の ROSTER より あとで 足す）
//   なかよし Lv・へんしんチケットは なし（強さは 自分で 決める から）。ギアは つけられる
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

const C = (s) => parseInt(s.slice(1), 16);
// 見た目（ならびの じゅんに 画面に 出す）。body：体（Tripo の char.my_<体>）・head／face／back／hip：パーツ（Tripo の prop.my_<パーツ>。none＝なし）
//   accent：ポイントの 色（ラケット・リストバンド。'#rrggbb'）・height：せの 高さ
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
// 体が 読めない ときの 手づくりの 体（js/avatar.js）：その 体に 近い 色と かみがた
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
// 前の 見た目（K-3）→ 近い 体と パーツ
function fromOld(L) {
  const girl = L.bottom === 'skirt' || ['bob', 'ponytail', 'buns'].includes(L.hairStyle);
  return {
    body: girl ? 'girl' : 'boy',
    head: L.hat === 'cap' ? 'cap' : L.hat === 'headphones' ? 'phones' : 'none',
    accent: L.accent,
    height: L.height,
  };
}
// 名前の ことば（前＋うしろ。カタカナ だけ）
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

// タイプ：いちばん 大きい 強さ（同じ なら 前の もの）。3つ いじょう 同じ・いちばん 大きくても 3 なら バランス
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
  const v = MY_STATS.map((k) => [k, k === 'curve' ? st.curve - 1 : st[k]]); // カーブは 3 から なので 2 引いて くらべる（カーブ 5 ＝ ほかの 4）
  const m = Math.max(...v.map((x) => x[1]));
  const top = v.filter((x) => x[1] === m);
  if (m <= 3 || top.length >= 3) return 'バランス';
  return TYPE_OF[top[0][0]];
}

export const myRange = (k) => (k === 'curve' ? [3, 5] : [2, 5]);
export const mySum = (st) => MY_STATS.reduce((s, k) => s + (st[k] || 0), 0);
// ＋ が おせるか（上が ある・ポイントが のこって いる）
export const myCanUp = (st, k, total = 15) => st[k] < myRange(k)[1] && mySum(st) < total;

// はじめの マイせんしゅ（どれも 3）
export function myDefault() {
  return {
    stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 },
    from: 'yu',
    cv: 'yu',
    look: { body: 'boy', head: 'none', face: 'none', back: 'none', hip: 'none', accent: '#ffd23f', height: 1 },
    name: [0, 0],
  };
}

// 保存の 形を そろえる（こわれた 保存・ない 部品は はじめの もの）。total：わける ポイント（CONFIG.my.total）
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

// えらべる ひっさつ・こえ：いる なかま（はじめの 4人は いつも）。all：ぜんぶ かいほう
export const myChoices = (owned = [], all = false) =>
  Object.keys(CHARACTERS).filter((k) => k !== MY && (all || START.includes(k) || owned.includes(k)));

// CHARACTERS.my に 入れる 形（js/characters.js の 1人と 同じ 形）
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
