// 速さの計測。この端末で1秒に何回描けるかを、さいころ、移動、地図の3つの場面で調べる。
// 対戦と同じ stage.js を動かし、店もたくさん建てて、対戦の終わりごろに近い重さにする。
// 結果の形と保存は save/speed-results.js にある
import { createGame } from '../rules/engine.js';
import { SPEED_PARTS, WARM_UP_MS, summarizeFrames } from '../save/speed-results.js';

const CHARACTER_IDS = ['yu', 'gaku', 'rin', 'rex'];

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

// 計測して、保存する形の結果を返す。場面が始まるたびに onPart(場面のキー) を呼ぶ。
// createStage を引数で受けとるのは、このファイルを three.js なしで読めるようにして、計算の部分を Node でテストするため
/** @returns {Promise<import('../save/speed-results.js').SpeedResult>} */
export async function measureSpeed({ createStage, canvas, mapData, onPart }) {
  const game = createBusyGame(mapData);
  const stage = await createStage(canvas, game, mapData);
  const runners = { dice: rollDice, go: moveToken, map: zoomMap };
  const res = {};
  let draw = [0, 0];
  try {
    stage.lookAtPlayer(0, { now: true });
    await sleep(WARM_UP_MS);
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
