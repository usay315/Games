// マイせんしゅ（K-3・docs/kids-wishes.md）：子どもが じぶんで つくる 選手（1人）。画面は js/main.js（myScreen）
// ・強さ：5つに total ポイントを わける（1つ 2〜5）。カーブだけ 3〜5（3 より 下は ゲームで 効かない ので、下げても ポイントが ふえない ように）
//   いちばん 下が 2 なので、のこりは 4ポイント（★5 は 1つ まで。12人と 同じ 形に なる）
//   12/20 の 監査（--suite my）：下を 1 に すると「パワー1 で テクニック・スピードに まわす」が はじめの 4人より +13〜17 強かった
// ・ひっさつ：なかまの ひっさつから 1つ（from：その キャラ。合体ワザの ことばも その キャラの もの）
// ・こえ：なかまの 掛け声から 1つ（cv：その キャラ。登場の 型・声の 高さも その キャラの もの）
// ・見た目：手づくりの 体（js/avatar.js）の かみがた・色・ぼうし・せ・体つき
// ・名前：ことばの 組み合わせ（前＋うしろ）。字を 打たない（本当の 名前が しんぶんの 写真に 入らない）
// ・保存：record.my（{ stats, from, cv, look, name: [前, うしろ] }）。CHARACTERS.my は myChar で 作る
//   CPU（相手）・なかまカプセル・合体ワザの 表・ずかんの 12人 には 出ない（main.js の ROSTER より あとで 足す）
//   なかよし Lv・へんしんチケットは なし（強さは 自分で 決める から）。ギアは つけられる
import { CHARACTERS, START } from './characters.js';

export const MY = 'my';
export const MY_STATS = ['power', 'speed', 'tech', 'curve', 'reach'];
export const MY_STAT_NAME = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'カーブ', reach: 'リーチ' };
export const MY_STAT_HINT = { power: '球の 速さ', speed: '走る 速さ', tech: 'ジャストの とりやすさ', curve: 'スライス・ドロップの 曲がり', reach: 'ラケットが とどく 長さ' };

const C = (s) => parseInt(s.slice(1), 16);
// 見た目の 部品（ならびの じゅんに 画面に 出す）。色は '#rrggbb'
export const MY_PARTS = {
  hairStyle: [['short', 'みじかい'], ['spiky', 'ツンツン'], ['spikyXL', 'もっと ツンツン'], ['wolf', 'ウルフ'], ['perm', 'くるくる'], ['bob', 'ボブ'], ['ponytail', 'ポニーテール'], ['buns', 'おだんご']],
  hair: ['#26262c', '#5a3a22', '#a0612c', '#f2c14e', '#e23b3b', '#ff7ab8', '#7b5cff', '#3d8bff', '#2fc4a0', '#f1f1f1'],
  skin: ['#ffe6d2', '#ffd9b8', '#f3c9a5', '#e4ae86', '#c98a5e', '#8d5a3b'],
  eye: ['#3a2618', '#2d5a8a', '#1f6b5c', '#5a3aa8', '#b3261e'],
  shirt: ['#ff7a3d', '#e23b3b', '#ff6fb1', '#ffd23f', '#2fc4a0', '#17a2a2', '#3d8bff', '#7b5cff', '#26262c', '#ffffff'],
  bottom: [['pants', 'ズボン'], ['skirt', 'スカート']],
  bottoms: ['#2f3e5c', '#26262c', '#ffffff', '#e23b3b', '#3d8bff', '#7b5cff'],
  shoes: ['#ffffff', '#26262c', '#e23b3b', '#3d8bff', '#ffd23f', '#2fc4a0'],
  hat: [['none', 'なし'], ['headband', 'ヘアバンド'], ['visor', 'サンバイザー'], ['cap', 'ぼうし'], ['headphones', 'ヘッドホン']],
  accent: ['#ffd23f', '#ffffff', '#e23b3b', '#ff7a3d', '#ff6fb1', '#7b5cff', '#4dd6ff', '#2fc4a0', '#26262c', '#9fe8ff'],
  height: [[0.94, 'ひくい'], [1, 'ふつう'], [1.06, 'たかい']],
  build: [[0.9, 'ほっそり'], [1, 'ふつう'], [1.15, 'がっしり']],
};
// 名前の ことば（前＋うしろ。カタカナ だけ）
export const MY_NAMES = {
  a: ['スーパー', 'ミラクル', 'ハイパー', 'サンダー', 'ファイア', 'ハッピー', 'ラッキー', 'ゴールデン', 'ジャンボ', 'キラキラ', 'ニコニコ', 'ドリーム', 'ロケット', 'レインボー', 'マッハ', 'スター'],
  b: ['エース', 'ヒーロー', 'ボーイ', 'ガール', 'キッド', 'マン', 'タロウ', 'ハナコ', 'プリンス', 'プリンセス', 'ファイター', 'マスター', 'ジュニア', 'チャンプ', 'マル', 'スター'],
};

// タイプ：いちばん 大きい 強さ（同じ なら 前の もの）。3つ いじょう 同じ・いちばん 大きくても 3 なら バランス
const TYPE_OF = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'トリッキー', reach: 'ディフェンス' };
const GOOD = { パワー: 'ボールが 速い', スピード: '足が 速い', テクニック: 'ジャストが かんたん', トリッキー: 'よく 曲がる', ディフェンス: '遠くまで とどく', バランス: '何でも できる' };
const POSE = { パワー: 'power', スピード: 'speed', テクニック: 'tech', トリッキー: 'tech', ディフェンス: 'balance', バランス: 'balance' };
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
    from: 'yu', cv: 'yu',
    look: { hairStyle: 'short', hair: '#5a3a22', skin: '#ffd9b8', eye: '#3a2618', shirt: '#3d8bff', bottom: 'pants', bottoms: '#2f3e5c', shoes: '#ffffff', hat: 'none', accent: '#ffd23f', height: 1, build: 1 },
    name: [0, 0],
  };
}

// 保存の 形を そろえる（こわれた 保存・ない 部品は はじめの もの）。total：わける ポイント（CONFIG.my.total）
export function myClean(def, total = 15) {
  const d0 = myDefault(), d = def && typeof def === 'object' ? def : {};
  const st = {};
  for (const k of MY_STATS) { const [lo, hi] = myRange(k), n = Math.round(Number(d.stats?.[k])); st[k] = Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d0.stats[k]; }
  const out = { stats: mySum(st) > total ? { ...d0.stats } : st };
  out.from = CHARACTERS[d.from] && d.from !== MY ? d.from : d0.from;
  out.cv = CHARACTERS[d.cv] && d.cv !== MY ? d.cv : d0.cv;
  const L = d.look || {}, look = {};
  for (const [k, v0] of Object.entries(d0.look)) {
    const list = MY_PARTS[k], ok = list.some((x) => (Array.isArray(x) ? x[0] : x) === L[k]);
    look[k] = ok ? L[k] : v0;
  }
  out.look = look;
  const nm = Array.isArray(d.name) ? d.name : [];
  out.name = [MY_NAMES.a[nm[0]] ? nm[0] : 0, MY_NAMES.b[nm[1]] ? nm[1] : 0];
  return out;
}
export const myName = (nm) => `${MY_NAMES.a[nm[0]] || MY_NAMES.a[0]}${MY_NAMES.b[nm[1]] || MY_NAMES.b[0]}`;

// えらべる ひっさつ・こえ：いる なかま（はじめの 4人は いつも）。all：ぜんぶ かいほう
export const myChoices = (owned = [], all = false) => Object.keys(CHARACTERS).filter((k) => k !== MY && !CHARACTERS[k].wip && (all || START.includes(k) || owned.includes(k)));

// CHARACTERS.my に 入れる 形（js/characters.js の 1人と 同じ 形）
export function myChar(def, total = 15) {
  const d = myClean(def, total), src = CHARACTERS[d.from], vc = CHARACTERS[d.cv], L = d.look, type = myType(d.stats);
  const ac = C(L.accent), sp = { ...src.special };
  const hat = L.hat === 'headband' ? { headband: ac } : L.hat === 'visor' ? { visor: ac } : L.hat === 'cap' ? { cap: { color: ac, brim: C(L.shirt) } }
    : L.hat === 'headphones' ? { headphones: { band: 0x26262c, cups: ac } } : {};
  const name = myName(d.name);
  return {
    custom: true, name, nameParts: [MY_NAMES.a[d.name[0]], MY_NAMES.b[d.name[1]]], type, good: GOOD[type], tagline: 'じぶんで つくった せんしゅ',
    stats: { ...d.stats }, special: sp, from: d.from, cv: d.cv,
    rarity: 0, pose: POSE[type], entrance: vc.entrance || 'jumpIn',
    lines: ['よろしくね！', 'じぶんで つくった せんしゅだよ！', `${sp.name}、見せて あげる！`],
    build: L.build, height: L.height, voice: vc.voice || 1,
    skin: C(L.skin), hair: C(L.hair), hairStyle: L.hairStyle, eye: C(L.eye),
    shirt: C(L.shirt), accent: ac, bottoms: C(L.bottoms), skirt: L.bottom === 'skirt',
    shoes: C(L.shoes), shoeAccent: ac, racket: ac, band: ac, ...hat,
  };
}
