// 設定（保存の settings）
//
//   pace   すべての動きの速さの倍率
//   cpu    CPU の手番の速さ。same（pace と同じ）、fast（速い）、skip（見せない）
//   scene  演出の長さ。full、short
//   guide  目的地に近づく道に印を出すか。auto（クイズのむずかしさが1のプレイヤーだけ）、on、off。
//          前の形の true（on）、false（auto）が残っていることもある
//   tune   遊ぶときの曲。area（地方の曲）、usual（いつもの曲）
//   voice  読み上げ。off、slow、on
//   gfx    画質。auto、light
//   cpuSpeed  pace と cpu に分ける前の速さ。あれば、そこから pace と cpu の最初の値を決める
import { store } from './storage.js';

const CPU_OF_OLD_SPEED = { 1: 'same', 2: 'fast', 4: 'fast', 12: 'skip' };

export function settings() {
  const saved = store.get('settings', {});
  const current = {
    pace: saved.cpuSpeed === 4 && saved.pace == null ? 1.6 : 1,
    cpu: CPU_OF_OLD_SPEED[saved.cpuSpeed] || 'fast',
    scene: 'full',
    guide: false,
    tune: 'area',
    voice: 'off',
    gfx: 'auto',
    ...saved,
  };
  // こわれた値で止まらないようにする
  if (!(current.pace > 0)) current.pace = 1;
  return current;
}

export const setSetting = (key, value) => store.set('settings', { ...settings(), [key]: value });
