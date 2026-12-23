// 球種の色と、画面に出す名前
import { CONFIG } from '../config.js';
import { $ } from '../dom.js';

export const kindColor = (k) => (CONFIG.kinds[k] || CONFIG.kinds.flat).color;
const KIND_NAME = { spin: 'スピン', flat: '強く', slice: 'スライス', lob: 'ロブ', drop: 'ドロップ' };

export function initShotKinds() {
  // 点数板の下の、軌道の色の見本
  $('kindLegend').innerHTML = Object.entries(KIND_NAME)
    .map(([k, n]) => `<span><i style="background:#${kindColor(k).toString(16).padStart(6, '0')}"></i>${n}</span>`)
    .join('');
}
