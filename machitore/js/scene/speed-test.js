// はやさ しらべ：この きかいで 絵を 1びょうに 何回 かけるかを、さいころ・移動・地図の 3つで はかる（ぜんぶで 10びょう）
// ・ゲームと 同じ 舞台（stage.js）を そのまま 動かす。お店も たくさん たてて、遊びの おわりに 近い 重さに する
// ・けっかは この きかいの 中だけ（machitore.speed）。どこにも 送らない
import { CONFIG } from '../config.js';
import { createGame } from '../rules/engine.js';
import { store } from '../save/profile.js';

export const PARTS = [
  ['dice', '🎲', 'さいころ', 2600],
  ['go', '🚂', '{移動|いどう}', 4000],
  ['map', '🗺️', '地図', 3400],
];
// 1コマごとの ミリ秒 → 平均の 回数・おそい とき（おそい 5％の コマ）の 回数
export function sum(ms) {
  const l = ms.filter((x) => x > 0);
  const t = l.reduce((a, b) => a + b, 0);
  if (!l.length) return { fps: 0, low: 0, n: 0 };
  const s = [...l].sort((a, b) => b - a);
  const k = Math.max(1, Math.ceil(l.length * 0.05));
  const slow = s.slice(0, k).reduce((a, b) => a + b, 0) / k;
  return { fps: Math.round((l.length * 1000) / t), low: Math.round(1000 / slow), n: l.length };
}
export const grade = (r) =>
  r.fps >= CONFIG.speed.good && r.low >= CONFIG.speed.ok ? 'good' : r.fps >= CONFIG.speed.ok ? 'ok' : 'slow';
export const GRADE = { good: ['◎', 'なめらか'], ok: ['○', 'あそべる'], slow: ['△', 'おそい'] };

// 長い ひと筆の 道：同じ マスに もどらない ように 進む（移動を はかる ため）
export function walk(B, from, n) {
  const seen = new Set([from]);
  const out = [];
  let a = from;
  while (out.length < n) {
    const c = B.nodes[a].to.map((x) => x.n).filter((x) => !seen.has(x));
    if (!c.length) break;
    c.sort(
      (x, y) =>
        B.nodes[y].to.filter((q) => !seen.has(q.n)).length - B.nodes[x].to.filter((q) => !seen.has(q.n)).length ||
        x - y,
    );
    a = c[0];
    seen.add(a);
    out.push(a);
  }
  return out;
}

export async function measure({ createStage, canvas, D, url, font, onPart }) {
  const g = createGame(D, {
    years: 1,
    seed: 11,
    pest: 'on',
    players: ['yu', 'gaku', 'rin', 'rex'].map((char) => ({ char, name: '' })),
  });
  g.apply({ type: 'start' });
  g.S.shops.forEach((s, i) => {
    if (i % 2) {
      s.o = i % 4;
      s.l = 1 + (i % 3);
    }
  });
  const st = await createStage(canvas, g, D, { url, font });
  const B = g.B;
  const home = g.S.players[0].at;
  const path = walk(B, home, 60);
  const res = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let draw = [0, 0];
  let i = 0;
  try {
    st.look(st.tokens[0].pos.clone(), { dist: st.V.start, pitch: st.V.pitch, now: true });
    await sleep(900); // はじめの 数コマは 絵の じゅんびなので 数えない
    for (const [k, , , ms] of PARTS) {
      onPart?.(k);
      const end = performance.now() + ms;
      const on = () => performance.now() < end;
      st.stat.log = [];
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
        st.lookP(0);
        while (on() && p < path.length) {
          const l = path.slice(p, p + 6);
          await st.travel(0, a, l, { step: 190 });
          a = l.at(-1);
          p += l.length;
          st.lookP(0);
        }
      } else {
        let far = true;
        while (on()) {
          if (far) {
            st.look(st.geo.sphere ? { lon: B.nodes[home].lon, lat: 20 } : st.geo.home, { dist: st.V.all, pitch: 66 });
          } else st.lookP(0);
          far = !far;
          await st.wait(850);
        }
      }
      clearInterval(w);
      res[k] = sum(st.stat.log);
      st.stat.log = null;
    }
    const c = st.gfx();
    return {
      d: new Date().toISOString().slice(0, 10),
      map: D.id,
      res,
      gfx: c,
      draw,
      size: [innerWidth, innerHeight],
      dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    };
  } finally {
    st.stat.log = null;
    st.dispose();
  }
}
export const keep = (r) => store.set('speed', r);
export const last = () => store.get('speed', null);
// 人に つたえる ための 文（コピー用。ふりがなは つけない）
export const gfxText = (g) =>
  g.low ? 'いちばん かるい' : `こまかさ ${g.dpr.toFixed(2)}・かげ ${g.shadow ? 'あり' : 'なし'}`;
export const speedText = (r) =>
  [
    `はやさ しらべ（${r.map === 'world' ? '世界' : '日本'}・${r.d}）`,
    ...PARTS.map(
      ([k, , n]) =>
        `${n.replace(/\{([^|]+)\|[^}]+\}/, '$1')}：1びょうに ${r.res[k].fps}回・おそい とき ${r.res[k].low}回`,
    ),
    `画質：${gfxText(r.gfx)}`,
    `描く 量：${r.draw[0]}回・${Math.round(r.draw[1] / 10000)}万三角形`,
    `画面：${r.size.join('×')}（×${r.dpr}）`,
  ].join('\n');
