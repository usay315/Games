// トロフィー（ずかんの「きろく」）。12こ。とれていない ものは、とりかた（hint）を見せる
// ・数えるもの（js/main.js の record・tower）
//   record：wins・losses（しあい）、chars（キャラごとの { w, l }）、courts（コートごとの かち）、specials（ひっさつで とった ポイント）、
//           target（マトあての ハイスコア）、rally（100かいラリーの ベスト）
//   tower：top（勝った いちばん上の かい）・clears（ゆうしょうの かず）
// ・れんしゅう は しあいの かち に 数えない
export const TROPHIES = [
  { id: 'win1', icon: '🎾', name: 'はじめての しょうり', hint: 'しあいに 1かい かつ', ok: (s) => s.wins >= 1 },
  { id: 'win10', icon: '🥉', name: '10しょう', hint: 'しあいに 10かい かつ', ok: (s) => s.wins >= 10 },
  { id: 'win30', icon: '🥈', name: '30しょう', hint: 'しあいに 30かい かつ', ok: (s) => s.wins >= 30 },
  { id: 'special', icon: '💥', name: 'ひっさつ きまった！', hint: 'ひっさつショットで ポイントを とる', ok: (s) => s.specials >= 1 },
  { id: 'courts', icon: '🏟️', name: 'コート マスター', hint: '3つの コート ぜんぶで かつ', ok: (s) => s.courts >= 3 },
  { id: 'chars', icon: '🌈', name: 'みんなで かった', hint: 'ぜんいんの キャラで 1かいずつ かつ', ok: (s) => s.charTotal > 0 && s.charWins >= s.charTotal },
  { id: 'gold', icon: '🥇', name: 'ゴールドを たおした', hint: 'タワーの 5かいで かつ', ok: (s) => s.towerTop >= 5 },
  { id: 'champ', icon: '🏆', name: 'フィーバーカップ ゆうしょう', hint: 'タワーの 10かいで かつ', ok: (s) => s.cups >= 1 },
  { id: 'target100', icon: '🎯', name: 'マトあて 100てん', hint: 'マトあてで 100てん とる', ok: (s) => s.target >= 100 },
  { id: 'target300', icon: '🏹', name: 'マトあて 300てん', hint: 'マトあてで 300てん とる', ok: (s) => s.target >= 300 },
  { id: 'rally30', icon: '🔁', name: 'ラリー 30かい', hint: '100かいラリーで 30かい つづける', ok: (s) => s.rally >= 30 },
  { id: 'rally100', icon: '💯', name: 'ラリー 100かい', hint: '100かいラリーで 100かい つづける', ok: (s) => s.rally >= 100 },
];

// record・tower → 数（roster：数える キャラの名前）
export function trophyStats(record = {}, tower = {}, roster = []) {
  const chars = record.chars || {}, courts = record.courts || {};
  return {
    wins: record.wins || 0,
    specials: record.specials || 0,
    courts: Object.values(courts).filter((n) => n > 0).length,
    charWins: roster.filter((k) => chars[k]?.w > 0).length,
    charTotal: roster.length,
    towerTop: Math.max(tower.top || 0, tower.clears ? 10 : 0),
    cups: tower.clears || 0,
    target: record.target || 0,
    rally: record.rally || 0,
  };
}

// とれている トロフィーの id
export const earnedTrophies = (stats) => TROPHIES.filter((t) => t.ok(stats)).map((t) => t.id);
