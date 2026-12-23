// 利き手（右ききは 'R'、左ききは 'L'）。自分用と CPU 用を分けて、キャラごとに保存する
import { readJSON, writeJSON } from '../storage.js';

// 保存の形は { me: { gaku: 'L' }, cpu: { rin: 'L' } }。書かれていないキャラは右きき
const HAND_KEY = 'tennis.hand';
const hands = loadHands();

function loadHands() {
  const saved = readJSON(HAND_KEY, {});
  if (saved.me || saved.cpu) return { me: saved.me || {}, cpu: saved.cpu || {} };
  // 自分と CPU を分けていない古い形（{ gaku: 'L' }）の保存も読めるようにする。値は両方に使う
  return { me: { ...saved }, cpu: { ...saved } };
}

export const handOf = (role, key) => (hands[role][key] === 'L' ? 'L' : 'R');

export function switchHand(role, key) {
  hands[role][key] = handOf(role, key) === 'L' ? 'R' : 'L';
  writeJSON(HAND_KEY, hands);
}
