// 遊びの種類（CONFIG.features）のうち、この端末で出会った物の記録（保存の feat）。
// 初めて遊ぶ人には、遊びの種類を少しずつ増やす。一度出会った物は、次の対戦から最初に出す
import { CONFIG } from '../config.js';
import { store } from './storage.js';
import { zukan } from './zukan.js';

// feat の記録を始める前から遊んでいた人が、もう出会っている物
const FEATURES_BEFORE_RECORD = ['mission', 'janken', 'nori', 'rock'];

// CONFIG.features の先頭から続けて、いくつ出会っているか
export function knownFeatures() {
  const met = store.get('feat', {});
  const older = zukan().plays > 0 ? FEATURES_BEFORE_RECORD : [];
  const firstUnknown = CONFIG.features.findIndex((feature) => !met[feature] && !older.includes(feature));
  return firstUnknown < 0 ? CONFIG.features.length : firstUnknown;
}

// 出会ったことを記録する。初めてなら true を返す
export function learnFeature(feature) {
  const met = store.get('feat', {});
  if (met[feature]) return false;
  met[feature] = 1;
  store.set('feat', met);
  return true;
}
