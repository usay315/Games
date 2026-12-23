// はやさしらべ：このきかいで絵を 1びょうに何回かけるかを、さいころ・移動・地図の 3つではかる（ぜんぶで 10びょう）
// ・ゲームと同じ舞台（stage.js）をそのまま動かす。お店もたくさんたてて、遊びのおわりに近い重さにする
// ・けっかはこのきかいの中だけ（machitore.speed）。どこにも送らない
import { CONFIG } from '../config.js';
import { createGame } from '../rules/engine.js';
import { store } from '../save/profile.js';

export const SPEED_PARTS = [
  ['dice', '🎲', 'さいころ', 2600],
  ['go', '🚂', '{移動|いどう}', 4000],
  ['map', '🗺️', '地図', 3400],
];
// 1コマごとのミリ秒→平均の回数・おそいとき（おそい 5％のコマ）の回数
export function summarizeFrames(ms) {
  const l = ms.filter((x) => x > 0);
  const t = l.reduce((a, b) => a + b, 0);
  if (!l.length) return { fps: 0, low: 0, n: 0 };
  const s = [...l].sort((a, b) => b - a);
  const k = Math.max(1, Math.ceil(l.length * 0.05));
  const slow = s.slice(0, k).reduce((a, b) => a + b, 0) / k;
  return { fps: Math.round((l.length * 1000) / t), low: Math.round(1000 / slow), n: l.length };
}
export const gradeOf = (r) =>
  r.fps >= CONFIG.speedTest.good && r.low >= CONFIG.speedTest.ok
    ? 'good'
    : r.fps >= CONFIG.speedTest.ok
      ? 'ok'
      : 'slow';
export const GRADE = { good: ['◎', 'なめらか'], ok: ['○', 'あそべる'], slow: ['△', 'おそい'] };

// 長いひと筆の道：同じマスにもどらないように進む（移動をはかるため）
export function walkPath(board, from, n) {
  const seen = new Set([from]);
  const out = [];
  let a = from;
  while (out.length < n) {
    const c = board.nodes[a].to.map((x) => x.n).filter((x) => !seen.has(x));
    if (!c.length) break;
    c.sort(
      (x, y) =>
        board.nodes[y].to.filter((q) => !seen.has(q.n)).length -
          board.nodes[x].to.filter((q) => !seen.has(q.n)).length || x - y,
    );
    a = c[0];
    seen.add(a);
    out.push(a);
  }
  return out;
}

export async function measureSpeed({ createStage, canvas, mapData, url, font, onPart }) {
  const g = createGame(mapData, {
    years: 1,
    seed: 11,
    pest: 'on',
    players: ['yu', 'gaku', 'rin', 'rex'].map((char) => ({ char, name: '' })),
  });
  g.apply({ type: 'start' });
  g.state.shops.forEach((s, i) => {
    if (i % 2) {
      s.o = i % 4;
      s.l = 1 + (i % 3);
    }
  });
  const st = await createStage(canvas, g, mapData, { url, font });
  const board = g.board;
  const home = g.state.players[0].at;
  const path = walkPath(board, home, 60);
  const res = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let draw = [0, 0];
  let i = 0;
  try {
    st.look(st.tokens[0].pos.clone(), { dist: st.viewRange.start, pitch: st.viewRange.pitch, now: true });
    await sleep(900); // はじめの数コマは絵のじゅんびなので数えない
    for (const [k, , , ms] of SPEED_PARTS) {
      onPart?.(k);
      const end = performance.now() + ms;
      const on = () => performance.now() < end;
      st.stats.log = [];
      const w = setInterval(() => {
        const r = st.renderer.info.render;
        draw = [Math.max(draw[0], r.calls), Math.max(draw[1], r.triangles)];
      }, 120);
      if (k === 'dice') {
        while (on()) {
          await st.roll([1 + (i % 6), 1 + ((i * 5 + 2) % 6)]);
          i++;
          await st.hideDice();
        }
      } else if (k === 'go') {
        let a = home;
        let p = 0;
        st.lookAtPlayer(0);
        while (on() && p < path.length) {
          const l = path.slice(p, p + 6);
          await st.travel(0, a, l, { step: 190 });
          a = l.at(-1);
          p += l.length;
          st.lookAtPlayer(0);
        }
      } else {
        let far = true;
        while (on()) {
          if (far) {
            st.look(st.geo.sphere ? { lon: board.nodes[home].lon, lat: 20 } : st.geo.home, {
              dist: st.viewRange.all,
              pitch: 66,
            });
          } else st.lookAtPlayer(0);
          far = !far;
          await st.wait(850);
        }
      }
      clearInterval(w);
      res[k] = summarizeFrames(st.stats.log);
      st.stats.log = null;
    }
    const c = st.graphics();
    return {
      d: new Date().toISOString().slice(0, 10),
      map: mapData.id,
      res,
      gfx: c,
      draw,
      size: [innerWidth, innerHeight],
      dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    };
  } finally {
    st.stats.log = null;
    st.dispose();
  }
}
export const saveSpeedResult = (r) => store.set('speed', r);
export const lastSpeedResult = () => store.get('speed', null);
// 人につたえるための文（コピー用。ふりがなはつけない）
export const graphicsText = (g) =>
  g.low ? 'いちばん かるい' : `こまかさ ${g.dpr.toFixed(2)}・かげ ${g.shadow ? 'あり' : 'なし'}`;
export const speedText = (r) =>
  [
    `はやさ しらべ（${r.map === 'world' ? '世界' : '日本'}・${r.d}）`,
    ...SPEED_PARTS.map(
      ([k, , n]) =>
        `${n.replace(/\{([^|]+)\|[^}]+\}/, '$1')}：1びょうに ${r.res[k].fps}回・おそい とき ${r.res[k].low}回`,
    ),
    `画質：${graphicsText(r.gfx)}`,
    `描く 量：${r.draw[0]}回・${Math.round(r.draw[1] / 10000)}万三角形`,
    `画面：${r.size.join('×')}（×${r.dpr}）`,
  ].join('\n');
