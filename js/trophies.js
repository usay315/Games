// トロフィー（ずかんの「きろく」）。20こ（12/6 に トーナメントの 2つ・ビーチの 1つ、12/8 に はじめての れんしゅう・合体ワザの 3つ、12/9 に ボス HP バトルの 1つを 足した）。とれていない ものは、とりかた（hint）を見せる
// ・ならびの じゅん ＝ 棚の くぼみ・旗の 絵の じゅん（js/showcase.js・js/flags.js。いまは 20こまで）。新しい ものは うしろに 足す
// ・数えるもの（js/main.js の record・tower）
//   record：wins・losses（しあい）、chars（キャラごとの { w, l }）、courts（コートごとの かち）、specials（ひっさつで とった ポイント）、
//           target（マトあての ハイスコア）、rally（100かいラリーの ベスト）、cups（トーナメントの カップごとの ゆうしょうの かず）
//           tutDone（はじめての れんしゅうを さいごまで やった）、combos（はっけんした 合体ワザ。js/combos.js）
//           bossHp（ボス HP バトルで たおした かず。キャラごと { robo: 1, rex: 2 }）
//   tower：top（勝った いちばん上の かい）・clears（ゆうしょうの かず）
// ・れんしゅう は しあいの かち に 数えない
// ・tier：ずかんの トロフィー棚での 色（bronze 銅・silver 銀・gold 金。js/showcase.js）
import { comboCount, COMBO_TOTAL } from './combos.js';

export const TROPHIES = [
  { id: 'tut', tier: 'bronze', icon: '🔰', name: 'はじめての れんしゅう', hint: 'れんしゅうの「はじめての れんしゅう」を さいごまで やる', ok: (s) => s.tut >= 1 },
  { id: 'win1', tier: 'bronze', icon: '🎾', name: 'はじめての しょうり', hint: 'しあいに 1かい かつ', ok: (s) => s.wins >= 1 },
  { id: 'win10', tier: 'bronze', icon: '🥉', name: '10しょう', hint: 'しあいに 10かい かつ', ok: (s) => s.wins >= 10 },
  { id: 'win30', tier: 'silver', icon: '🥈', name: '30しょう', hint: 'しあいに 30かい かつ', ok: (s) => s.wins >= 30 },
  { id: 'special', tier: 'silver', icon: '💥', name: 'ひっさつ きまった！', hint: 'ひっさつショットで ポイントを とる', ok: (s) => s.specials >= 1 },
  { id: 'courts', tier: 'silver', icon: '🏟️', name: 'コート マスター', hint: '3しゅるいの コートで かつ', ok: (s) => s.courts >= 3 }, // ビーチが ふえても 3つの まま（とった トロフィーが きえないように）
  { id: 'beach', tier: 'silver', icon: '🏖️', name: 'ビーチで しょうり', hint: 'ビーチコートで かつ', ok: (s) => s.beach >= 1 },
  { id: 'chars', tier: 'gold', icon: '🌈', name: 'みんなで かった', hint: 'ぜんいんの キャラで 1かいずつ かつ', ok: (s) => s.charTotal > 0 && s.charWins >= s.charTotal },
  { id: 'gold', tier: 'gold', icon: '🥇', name: 'ゴールドを たおした', hint: 'タワーの 5かいで かつ', ok: (s) => s.towerTop >= 5 },
  { id: 'champ', tier: 'gold', icon: '🏆', name: 'フィーバーカップ ゆうしょう', hint: 'タワーの 10かいで かつ', ok: (s) => s.cups >= 1 },
  { id: 'cup1', tier: 'silver', icon: '🎖️', name: 'トーナメント ゆうしょう', hint: 'トーナメントで ゆうしょう する', ok: (s) => s.cupWins >= 1 },
  { id: 'legend', tier: 'gold', icon: '👑', name: 'レジェンドカップ ゆうしょう', hint: 'レジェンドカップで ゆうしょう する', ok: (s) => s.legend >= 1 },
  { id: 'target100', tier: 'bronze', icon: '🎯', name: 'マトあて 100てん', hint: 'マトあてで 100てん とる', ok: (s) => s.target >= 100 },
  { id: 'target300', tier: 'silver', icon: '🏹', name: 'マトあて 300てん', hint: 'マトあてで 300てん とる', ok: (s) => s.target >= 300 },
  { id: 'rally30', tier: 'bronze', icon: '🔁', name: 'ラリー 30かい', hint: '100かいラリーで 30かい つづける', ok: (s) => s.rally >= 30 },
  { id: 'rally100', tier: 'gold', icon: '💯', name: 'ラリー 100かい', hint: '100かいラリーで 100かい つづける', ok: (s) => s.rally >= 100 },
  { id: 'combo1', tier: 'bronze', icon: '🧩', name: 'はじめての がったいワザ', hint: 'ちがう キャラの ひっさつを ジャストで かえす', ok: (s) => s.combos >= 1 },
  { id: 'combo10', tier: 'silver', icon: '🤝', name: 'がったいワザ 10こ', hint: 'がったいワザを 10こ はっけん する', ok: (s) => s.combos >= 10 },
  { id: 'combo66', tier: 'gold', icon: '🌟', name: 'がったいワザ コンプリート', hint: 'がったいワザを 66こ ぜんぶ はっけん する', ok: (s) => s.combos >= COMBO_TOTAL },
  { id: 'bossHp', tier: 'silver', icon: '💪', name: 'ボス たいじ', hint: 'タワーの ボス HP バトル（3かい・8かい）で ボスの HP を 0に する', ok: (s) => s.bossHp >= 1 },
];

// record・tower → 数（roster：数える キャラの名前）
export function trophyStats(record = {}, tower = {}, roster = []) {
  const chars = record.chars || {}, courts = record.courts || {};
  return {
    wins: record.wins || 0,
    specials: record.specials || 0,
    courts: Object.values(courts).filter((n) => n > 0).length,
    beach: courts.beach || 0,
    charWins: roster.filter((k) => chars[k]?.w > 0).length,
    charTotal: roster.length,
    towerTop: Math.max(tower.top || 0, tower.clears ? 10 : 0),
    cups: tower.clears || 0,
    cupWins: Object.values(record.cups || {}).reduce((a, n) => a + (n || 0), 0),
    legend: record.cups?.legend || 0,
    target: record.target || 0,
    rally: record.rally || 0,
    tut: record.tutDone ? 1 : 0,
    combos: comboCount(record.combos),
    bossHp: Object.values(record.bossHp || {}).reduce((a, n) => a + (n || 0), 0),
  };
}

// とれている トロフィーの id
export const earnedTrophies = (stats) => TROPHIES.filter((t) => t.ok(stats)).map((t) => t.id);
