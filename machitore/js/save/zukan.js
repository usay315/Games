// ずかん。これまでの対戦で集めた物の記録（保存の zukan）。
//
// 種類ごとに { 名前: 回数 } を持つ。名前は次のとおりで、「地図」は japan か world
//   towns   止まったまち         '地図:まちの id'
//   shops   買った店             '地図:まちの id:まちの中で何番目か'
//   marks   ランドマークの写真    '地図:まちの id'
//   items   手に入れたカプセル    カプセルの id
//   fests   見た祭り             '地図:まちの id'
//   locals  ご当地の出来事        '地図:都道府県（国）の id'
//   areas   通った都道府県（国）   '地図:都道府県（国）の id'
//   friends まちのなかま          '地図:まちの id'
//   trios   三大めぐり           '地図:三大めぐりの id:まちの id'
//   whys    聞いた店の話          '地図:まちの id:まちの中で何番目か'
// ほかに、最後まで遊んだ回数 plays と、1位になった回数 wins がある
import { store } from './storage.js';

const emptyZukan = () => ({
  towns: {},
  shops: {},
  marks: {},
  items: {},
  fests: {},
  locals: {},
  areas: {},
  friends: {},
  trios: {},
  whys: {},
  wins: 0,
  plays: 0,
});

export const zukan = () => ({ ...emptyZukan(), ...store.get('zukan', {}) });

// 回数を1つ増やす。初めてなら true を返す
export function addToZukan(kind, key) {
  const collected = zukan();
  const isFirst = !collected[kind][key];
  collected[kind][key] = (collected[kind][key] || 0) + 1;
  store.set('zukan', collected);
  return isFirst;
}

export const addTown = (map, id) => addToZukan('towns', `${map}:${id}`);
export const addShop = (map, id) => addToZukan('shops', `${map}:${id}`);

// 写真は1回しか数えない
export function addLandmark(map, id) {
  const key = `${map}:${id}`;
  return !zukan().marks[key] && addToZukan('marks', key);
}

// 集めた種類の数。prefix（'japan:' など）を渡すと、名前がそれで始まる物だけを数える
export const countInZukan = (kind, prefix = '') =>
  Object.keys(zukan()[kind]).filter((key) => key.startsWith(prefix)).length;

// 対戦を最後まで遊んだとき
export function addPlay(isWin) {
  const collected = zukan();
  collected.plays++;
  if (isWin) collected.wins++;
  store.set('zukan', collected);
}
