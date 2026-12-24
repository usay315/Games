// 速さの計測の結果。まとめ方、評価、保存と、人に伝える文。計測そのものは scene/speed-test.js が行う。
// 結果は端末の中（machitore.speed）だけに保存し、どこにも送らない
import { CONFIG } from '../config.js';
import { withoutKana } from '../kana.js';
import { store } from './storage.js';

// 計測する場面。項目は、結果のキー、絵文字、画面に出す名前、計測する時間（ミリ秒）
export const SPEED_PARTS = [
  ['dice', '🎲', 'さいころ', 2600],
  ['go', '🚂', '{移動|いどう}', 4000],
  ['map', '🗺️', '地図', 3400],
];
// 始めてすぐのフレームは準備の処理で遅いので、この時間がたってから数える（ミリ秒）
export const WARM_UP_MS = 900;
// 遅いフレームとして平均に使う割合
const SLOW_SHARE = 0.05;

/**
 * 保存する計測の結果。d は日付、map は地図の id、res は場面ごとの結果、gfx は計測したときの画質、
 * draw は1フレームの描画の回数と三角形の数の最大、size は画面の幅と高さ、dpr は端末の画素の細かさ
 * @typedef {object} SpeedResult
 * @property {string} d
 * @property {string} map
 * @property {Record<string, FrameSummary>} res
 * @property {{ dpr: number, shadow: boolean, low: boolean }} gfx
 * @property {[number, number]} draw
 * @property {[number, number]} size
 * @property {number} dpr
 */

/**
 * fps は1秒に描いた回数の平均、low は遅いほうの5%のフレームだけで計算した回数、n は数えたフレームの数
 * @typedef {{ fps: number, low: number, n: number }} FrameSummary
 */

// フレームごとの時間（ミリ秒）の配列をまとめる
/** @returns {FrameSummary} */
export function summarizeFrames(intervals) {
  const valid = intervals.filter((ms) => ms > 0);
  if (!valid.length) return { fps: 0, low: 0, n: 0 };
  const slowest = [...valid].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(valid.length * SLOW_SHARE)));
  return {
    fps: Math.round((valid.length * 1000) / sum(valid)),
    low: Math.round(1000 / (sum(slowest) / slowest.length)),
    n: valid.length,
  };
}
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// 結果の3段階の評価。good は遅いときも滑らか、ok は遊べる、slow は遅い
export function gradeOf({ fps, low }) {
  if (fps >= CONFIG.speedTest.good && low >= CONFIG.speedTest.ok) return 'good';
  return fps >= CONFIG.speedTest.ok ? 'ok' : 'slow';
}
export const GRADE = { good: ['◎', 'なめらか'], ok: ['○', 'あそべる'], slow: ['△', 'おそい'] };

export const saveSpeedResult = (result) => store.set('speed', result);
export const lastSpeedResult = () => store.get('speed', null);

export const graphicsText = ({ low, dpr, shadow }) =>
  low ? 'いちばん かるい' : `こまかさ ${dpr.toFixed(2)}・かげ ${shadow ? 'あり' : 'なし'}`;

// コピーして人に送る文。ふりがなは付けない
export function speedText(result) {
  const [calls, triangles] = result.draw;
  return [
    `はやさ しらべ（${result.map === 'world' ? '世界' : '日本'}・${result.d}）`,
    ...SPEED_PARTS.map(([key, , label]) => {
      const { fps, low } = result.res[key];
      return `${withoutKana(label)}：1びょうに ${fps}回・おそい とき ${low}回`;
    }),
    `画質：${graphicsText(result.gfx)}`,
    `描く 量：${calls}回・${Math.round(triangles / 10000)}万三角形`,
    `画面：${result.size.join('×')}（×${result.dpr}）`,
  ].join('\n');
}
