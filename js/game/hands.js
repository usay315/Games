// 利き手（'R' 右きき・'L' 左きき）。自分用と CPU 用を、キャラごとに保存する
import { readJSON, writeJSON } from '../storage.js';

// 保存の形：{ me: { gaku: 'L' }, cpu: { rin: 'L' } }
const HAND_KEY = 'tennis.hand';
const hands = loadHands();

function loadHands() {
  const saved = readJSON(HAND_KEY, {});
  if (saved.me || saved.cpu) return { me: saved.me || {}, cpu: saved.cpu || {} };
  // 自分と CPU を分けていなかったころの保存（{ gaku: 'L' }）は、両方に使う
  return { me: { ...saved }, cpu: { ...saved } };
}

export const handOf = (role, key) => (hands[role][key] === 'L' ? 'L' : 'R');

export function switchHand(role, key) {
  hands[role][key] = handOf(role, key) === 'L' ? 'R' : 'L';
  writeJSON(HAND_KEY, hands);
}
