// この端末に保存する記録：勝ち数・コイン・なかま・ギア・マイせんしゅ
import { BENCH } from '../perf.js';
import { CONFIG } from '../config.js';
import { bonusCoins, sumCoins } from '../coins.js';
import { capsuleInit, lvOf, skinOf } from '../capsule.js';
import { MY } from '../mychar.js';
import { gearInit, gearOn } from '../gears.js';
import { readJSON, readText, writeJSON, writeText } from '../storage.js';
import { ROSTER } from './roster.js';

const COINS = CONFIG.coins;
const RECORD_KEY = 'tennis.record';
const UNLOCK_KEY = 'tennis.unlockAll';

export const record = readJSON(RECORD_KEY, {});

export function saveRecord() {
  if (BENCH) return; // ベンチの自動試合で、遊んでいる人の記録を変えない
  writeJSON(RECORD_KEY, record);
}

export const profile = {
  // 「ぜんぶ かいほう」：タイトルのかぎの長押しで切りかえる。すべてのキャラとギアが使える
  unlockAll: readText(UNLOCK_KEY) === '1',
  // お店で試着しているギア（{ racket, shoes }）。ないときは null
  gearTry: null,
};

export function setUnlockAll(on) {
  profile.unlockAll = on;
  writeText(UNLOCK_KEY, on ? '1' : '0');
}

// コインをもらう。items は { label, n } の一覧（js/coins.js）。もらった合計を返す
export function coinAdd(items) {
  const n = sumCoins(items);
  if (n > 0) {
    record.coins = (record.coins || 0) + n;
    record.coinsTotal = (record.coinsTotal || 0) + n;
    saveRecord();
  }
  return n;
}

// なかまになっているキャラか（js/capsule.js）。対戦相手には、なかまでないキャラも出る
export const owned = (k) => record.owned.includes(k);
export const hasMy = () => !!record.my;
// 自分がえらべるキャラの並び。マイせんしゅがいれば先頭に置く
export const meRoster = () => (hasMy() ? [MY, ...ROSTER] : ROSTER);
export const canUse = (k) => (k === MY ? hasMy() : ROSTER.includes(k) && (profile.unlockAll || owned(k)));
// なかよしレベル。なかまでないキャラは 1
export const friendLv = (k) => lvOf(record, k) || 1;
// 使っている色ちがい（'gold'・'dark'・null）
export const skinFor = (k) => skinOf(record, k);

export const gearAll = () => profile.unlockAll;
export const equippedGear = () => ({
  racket: gearOn(record, 'racket', gearAll()),
  shoes: gearOn(record, 'shoes', gearAll()),
});
// いま身につけるギア。試着しているときは、そのギア
export const activeGear = () => profile.gearTry || equippedGear();

// 足りない項目を補って、保存しなおす
export function initProfile() {
  // コインがなかったころから遊んでいる人には、これまでの勝ち数の分を一度だけ渡す
  if (record.coinBonus === undefined) {
    record.coinBonus = bonusCoins(COINS, record.wins || 0);
    if (!coinAdd([{ label: 'ごほうび', n: record.coinBonus }])) saveRecord();
  }
  capsuleInit(record);
  gearInit(record);
  saveRecord();
}
