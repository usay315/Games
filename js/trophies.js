// トロフィーの一覧と、取れたかどうかの判定
//
// 並び順は、トロフィー棚の置き場所（js/showcase.js）と旗の絵（js/flags.js）の順でもある。
// 新しいトロフィーは最後に足す。棚と旗の絵に入るのは24個まで。
// tier は棚で見せる色で、bronze は銅、silver は銀、gold は金。hint は、まだ取れていない人に見せる取り方。
//
// 数えるのは、端末に保存した記録（record、tower）の次の項目。練習は試合の勝ち数に入らない。
//   record.wins      試合に勝った数
//   record.specials  必殺ショットで取ったポイントの数
//   record.chars     キャラごとの勝ち負け { w, l }
//   record.courts    コートごとの勝ち数
//   record.target    マト当ての最高点
//   record.rally     100回ラリーの最高回数
//   record.cups      トーナメントのカップごとの優勝の数
//   record.tutDone   「はじめての練習」を最後まで終えたか
//   record.combos    見つけた合体ワザ（js/combos.js）
//   record.bossHp    HP バトルで倒した中ボスの数。キャラごと
//   record.owned     なかまのキャラ（js/capsule.js）
//   tower.top        タワーで勝ったいちばん上の階
//   tower.clears     タワーを最上階まで勝ちぬいた数
import { comboCount, COMBO_TOTAL } from './combos.js';

export const TROPHIES = [
  {
    id: 'tut',
    tier: 'bronze',
    icon: 'beginner',
    name: 'はじめての 練習',
    hint: '練習の「はじめての 練習」を さいごまで やる',
    ok: (s) => s.tut >= 1,
  },
  {
    id: 'win1',
    tier: 'bronze',
    icon: 'ball',
    name: 'はじめての しょうり',
    hint: 'しあいに 1回 勝つ',
    ok: (s) => s.wins >= 1,
  },
  { id: 'win10', tier: 'bronze', icon: 'bronze', name: '10勝', hint: 'しあいに 10回 勝つ', ok: (s) => s.wins >= 10 },
  { id: 'win30', tier: 'silver', icon: 'silver', name: '30勝', hint: 'しあいに 30回 勝つ', ok: (s) => s.wins >= 30 },
  {
    id: 'special',
    tier: 'silver',
    icon: 'burst',
    name: 'ひっさつ 決まった！',
    hint: 'ひっさつショットで ポイントを 取る',
    ok: (s) => s.specials >= 1,
  },
  {
    id: 'courts',
    tier: 'silver',
    icon: 'stadium',
    name: 'コート マスター',
    hint: '3しゅるいの コートで 勝つ',
    // コートを足しても3のままにする。増やすと、もう取れている人のトロフィーが消えてしまう
    ok: (s) => s.courts >= 3,
  },
  {
    id: 'beach',
    tier: 'silver',
    icon: 'beach',
    name: 'ビーチで しょうり',
    hint: 'ビーチコートで 勝つ',
    ok: (s) => s.beach >= 1,
  },
  {
    id: 'chars',
    tier: 'gold',
    icon: 'rainbow',
    name: 'みんなで 勝った',
    hint: '全員の キャラで 1回ずつ 勝つ',
    ok: (s) => s.charTotal > 0 && s.charWins >= s.charTotal,
  },
  {
    id: 'gold',
    tier: 'gold',
    icon: 'gold',
    name: 'ゴールドを たおした',
    hint: 'タワーの 5階で 勝つ',
    ok: (s) => s.towerTop >= 5,
  },
  {
    id: 'champ',
    tier: 'gold',
    icon: 'cup',
    name: 'フィーバーカップ ゆうしょう',
    hint: 'タワーの 10階で 勝つ',
    ok: (s) => s.towerClears >= 1,
  },
  {
    id: 'cup1',
    tier: 'silver',
    icon: 'rosette',
    name: 'トーナメント ゆうしょう',
    hint: 'トーナメントで ゆうしょう する',
    ok: (s) => s.cupWins >= 1,
  },
  {
    id: 'legend',
    tier: 'gold',
    icon: 'crown',
    name: 'レジェンドカップ ゆうしょう',
    hint: 'レジェンドカップで ゆうしょう する',
    ok: (s) => s.legend >= 1,
  },
  {
    id: 'target100',
    tier: 'bronze',
    icon: 'target',
    name: 'マト当て 100点',
    hint: 'マト当てで 100点 取る',
    ok: (s) => s.target >= 100,
  },
  {
    id: 'target300',
    tier: 'silver',
    icon: 'bullseye',
    name: 'マト当て 300点',
    hint: 'マト当てで 300点 取る',
    ok: (s) => s.target >= 300,
  },
  {
    id: 'rally30',
    tier: 'bronze',
    icon: 'loop',
    name: 'ラリー 30回',
    hint: '100回ラリーで 30回 つづける',
    ok: (s) => s.rally >= 30,
  },
  {
    id: 'rally100',
    tier: 'gold',
    icon: 'hundred',
    name: 'ラリー 100回',
    hint: '100回ラリーで 100回 つづける',
    ok: (s) => s.rally >= 100,
  },
  {
    id: 'combo1',
    tier: 'bronze',
    icon: 'puzzle',
    name: 'はじめての 合体ワザ',
    hint: 'ちがう キャラの ひっさつを ジャストで 返す',
    ok: (s) => s.combos >= 1,
  },
  {
    id: 'combo10',
    tier: 'silver',
    icon: 'link',
    name: '合体ワザ 10こ',
    hint: '合体ワザを 10こ 発見 する',
    ok: (s) => s.combos >= 10,
  },
  {
    id: 'combo66',
    tier: 'gold',
    icon: 'bigstar',
    name: '合体ワザ コンプリート',
    hint: '合体ワザを 66こ 全部 発見 する',
    ok: (s) => s.combos >= COMBO_TOTAL,
  },
  {
    id: 'bossHp',
    tier: 'silver',
    icon: 'boss',
    name: 'ボス たいじ',
    hint: 'タワーの ボス HP バトル（3階・8階）で ボスの HP を 0に する',
    ok: (s) => s.bossHp >= 1,
  },
  {
    id: 'nakama',
    tier: 'gold',
    icon: 'capsule',
    name: 'なかま コンプリート',
    hint: 'なかまカプセルで 12人 全員 そろえる',
    ok: (s) => s.charTotal > 0 && s.nakama >= s.charTotal,
  },
];

// 記録から、トロフィーの判定に使う数を作る。roster は数える対象のキャラの一覧
export function trophyStats(record = {}, tower = {}, roster = []) {
  const chars = record.chars || {};
  const courts = record.courts || {};
  return {
    wins: record.wins || 0,
    specials: record.specials || 0,
    courts: Object.values(courts).filter((n) => n > 0).length,
    beach: courts.beach || 0,
    charWins: roster.filter((k) => chars[k]?.w > 0).length,
    charTotal: roster.length,
    nakama: roster.filter((k) => (record.owned || []).includes(k)).length,
    towerTop: Math.max(tower.top || 0, tower.clears ? 10 : 0),
    towerClears: tower.clears || 0,
    cupWins: Object.values(record.cups || {}).reduce((a, n) => a + (n || 0), 0),
    legend: record.cups?.legend || 0,
    target: record.target || 0,
    rally: record.rally || 0,
    tut: record.tutDone ? 1 : 0,
    combos: comboCount(record.combos),
    bossHp: Object.values(record.bossHp || {}).reduce((a, n) => a + (n || 0), 0),
  };
}

// 取れているトロフィーの id の一覧
export const earnedTrophies = (stats) => TROPHIES.filter((t) => t.ok(stats)).map((t) => t.id);
