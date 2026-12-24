// 速さの計測。この端末で1秒に何回描けるかを、さいころ、移動、地図の3つの場面で調べる。
// 対戦と同じ stage.js を動かし、店もたくさん建てて、対戦の終わりごろに近い重さにする。
// 結果は端末の中（machitore.speed）だけに保存し、どこにも送らない
import { CONFIG } from '../config.js';
import { createGame } from '../rules/engine.js';
import { store } from '../save/profile.js';

// 計測する場面。項目は、結果のキー、絵文字、画面に出す名前、計測する時間（ミリ秒）
export const SPEED_PARTS = [
  ['dice', '🎲', 'さいころ', 2600],
  ['go', '🚂', '{移動|いどう}', 4000],
  ['map', '🗺️', '地図', 3400],
];
// 始めてすぐのフレームは準備の処理で遅いので、この時間がたってから数える（ミリ秒）
const WARM_UP = 900;
// 遅いフレームとして平均に使う割合
const SLOW_SHARE = 0.05;
const CHARACTER_IDS = ['yu', 'gaku', 'rin', 'rex'];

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

// from のマスから、同じマスに戻らずに進む道。行き止まりを避けて、count マスまで伸ばす
export function walkPath(board, from, count) {
  const seen = new Set([from]);
  const unseenNeighbors = (node) => board.nodes[node].to.map((link) => link.n).filter((next) => !seen.has(next));
  const path = [];
  let current = from;
  while (path.length < count) {
    const candidates = unseenNeighbors(current);
    if (!candidates.length) break;
    candidates.sort((a, b) => unseenNeighbors(b).length - unseenNeighbors(a).length || a - b);
    current = candidates[0];
    seen.add(current);
    path.push(current);
  }
  return path;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 計測して、保存する形の結果を返す。場面が始まるたびに onPart(場面のキー) を呼ぶ
/** @returns {Promise<SpeedResult>} */
export async function measureSpeed({ createStage, canvas, mapData, url, font, onPart }) {
  const game = createBusyGame(mapData);
  const stage = await createStage(canvas, game, mapData, { url, font });
  const runners = { dice: rollDice, go: moveToken, map: zoomMap };
  const res = {};
  let draw = [0, 0];
  try {
    stage.lookAtPlayer(0, { now: true });
    await sleep(WARM_UP);
    for (const [key, , , duration] of SPEED_PARTS) {
      onPart?.(key);
      const endTime = performance.now() + duration;
      stage.stats.log = [];
      const sampler = setInterval(() => {
        const { calls, triangles } = stage.renderer.info.render;
        draw = [Math.max(draw[0], calls), Math.max(draw[1], triangles)];
      }, 120);
      await runners[key](stage, game, () => performance.now() < endTime);
      clearInterval(sampler);
      res[key] = summarizeFrames(stage.stats.log);
      stage.stats.log = null;
    }
    return {
      d: new Date().toISOString().slice(0, 10),
      map: mapData.id,
      res,
      gfx: stage.graphics(),
      draw,
      size: [innerWidth, innerHeight],
      dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    };
  } finally {
    stage.stats.log = null;
    stage.dispose();
  }
}

// 店の半分に持ち主がいる対戦
function createBusyGame(mapData) {
  const game = createGame(mapData, {
    years: 1,
    seed: 11,
    pest: 'on',
    players: CHARACTER_IDS.map((char) => ({ char, name: '' })),
  });
  game.apply({ type: 'start' });
  game.state.shops.forEach((shop, i) => {
    if (i % 2 === 0) return;
    shop.o = i % 4;
    shop.l = 1 + (i % 3);
  });
  return game;
}

// ---------- 計測する場面。isRunning() が false になるまで動かす ----------

async function rollDice(stage, game, isRunning) {
  for (let i = 0; isRunning(); i++) {
    await stage.roll([1 + (i % 6), 1 + ((i * 5 + 2) % 6)]);
    await stage.hideDice();
  }
}

async function moveToken(stage, { state, board }, isRunning) {
  const home = state.players[0].at;
  const path = walkPath(board, home, 60);
  let from = home;
  stage.lookAtPlayer(0);
  for (let start = 0; start < path.length && isRunning(); start += 6) {
    const part = path.slice(start, start + 6);
    await stage.travel(0, from, part, { step: 190 });
    from = part.at(-1);
    stage.lookAtPlayer(0);
  }
}

// 地図の全体と駒のアップを、交互に見る
async function zoomMap(stage, { state, board }, isRunning) {
  const home = board.nodes[state.players[0].at];
  const center = stage.geo.sphere ? { lon: home.lon, lat: 20 } : stage.geo.home;
  for (let isWide = true; isRunning(); isWide = !isWide) {
    if (isWide) stage.look(center, { dist: stage.viewRange.all, pitch: 66 });
    else stage.lookAtPlayer(0);
    await stage.wait(850);
  }
}

// ---------- 結果の保存と、人に伝える文 ----------

export const saveSpeedResult = (result) => store.set('speed', result);
export const lastSpeedResult = () => store.get('speed', null);

export const graphicsText = ({ low, dpr, shadow }) =>
  low ? 'いちばん かるい' : `こまかさ ${dpr.toFixed(2)}・かげ ${shadow ? 'あり' : 'なし'}`;

// コピーして人に送る文。ふりがなは付けない
export function speedText(result) {
  const withoutKana = (text) => text.replace(/\{([^|]+)\|[^}]+\}/, '$1');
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
