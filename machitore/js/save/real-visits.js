// 「本当に行った！」の記録。実際に行ったまちを、保護者の長押しで金色にする
// 写真や現在地は使わない。記録はこの端末の中（localStorage）だけに残り、対戦の強さには影響しない
import { store } from './profile.js';

const STORE_KEY = 'real';
const keyOf = (mapId, townId) => `${mapId}:${townId}`;
// 「マップ:まち」→ 印を付けた日（例：2026/8/1）
const realVisits = () => store.get(STORE_KEY, {});

// 印を付けた日。付けていなければ空の文字列
export const realVisitDate = (mapId, townId) => realVisits()[keyOf(mapId, townId)] || '';
// mapId が空なら、全部のマップの合計
export const countRealVisits = (mapId = '') => Object.keys(realVisits()).filter((key) => key.startsWith(mapId)).length;

// もう印があるまちにもう一度付けても、日付は変わらない。保存できたかを返す
export function setRealVisit(mapId, townId, isVisited, day = new Date()) {
  const visits = realVisits();
  const key = keyOf(mapId, townId);
  if (isVisited) visits[key] ||= `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  else delete visits[key];
  return store.set(STORE_KEY, visits);
}
