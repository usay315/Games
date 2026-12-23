// とくべつなマス：♨温泉（つかれがとれて、つぎのさいころがふえる）・✈空港（お金をはらうと、ほかの {空港|くうこう}のまちへとべる）
// ・場所はデータの spots（まちの id）。そのまちのとなりのマスが 1つかわる。まえのセーブ（map 1）には出さない
import { CONFIG } from '../config.js';
import { distKm } from './board.js';
import { randomInt } from './random.js';

export const SPOT_INFO = {
  onsen: ['♨️', '{温泉|おんせん}の マス（つかれが とれる）'],
  airport: ['🛫', '{空港|くうこう}の マス（ほかの まちへ とべる）'],
};
export function placeSpots(mapData, nodes, edges, townNode) {
  // まちのとなりのマスをかえる（長い線路のマスを先にえらぶ）
  const used = new Set();
  for (const kind of Object.keys(SPOT_INFO)) {
    for (const id of mapData.spots?.[kind] || []) {
      const at = townNode[id];
      if (at == null) continue;
      const c = edges
        .filter((e) => (e.a === at || e.b === at) && e.path.length > 2 && (kind === 'airport' || e.type !== 'air'))
        .map((e) => ({
          n: e.a === at ? e.path[1] : e.path.at(-2),
          l: e.path.length - (e.type === 'air' ? 50 : 0),
          i: e.i,
        }))
        .filter((x) => !used.has(x.n))
        .sort((a, b) => b.l - a.l || a.i - b.i)[0];
      if (!c) continue;
      used.add(c.n);
      nodes[c.n].kind = kind;
      nodes[c.n].spot = id;
    }
  }
}
export function createSpots(context) {
  const { state, board, mapData, emit, r10, yr } = context;
  const C = CONFIG.spots;
  function onsen(p) {
    const pl = state.players[p];
    const pest = state.pest.on === p && state.pest.sleep < C.sleep;
    delete pl.fx.slow;
    delete pl.fx.tired;
    pl.fx.dice = Math.max(pl.fx.dice || 0, 1);
    if (pest) state.pest.sleep = C.sleep;
    emit('onsen', { p, town: board.nodes[pl.at].spot, pest });
  }
  // 行き先 3つ（その月の間はかわらない）。もくてきちのまちへはとべない（さいごは自分で着く）
  function ports(p) {
    const at = state.players[p].at;
    const home = board.nodes[at].spot;
    const r = { seed: (state.round * 7919 + p * 211 + at * 13) | 0 };
    const c = (mapData.spots?.airport || []).filter(
      (id) => board.towns[id] && id !== home && board.towns[id].node !== state.goal,
    );
    const out = [];
    while (out.length < 3 && c.length) out.push(c.splice(randomInt(r, 0, c.length - 1), 1)[0]);
    return out
      .map((id) => {
        const t = board.towns[id];
        const km = Math.round(distKm(board.towns[home], t));
        return { town: id, node: t.node, km, price: r10((C.fly + km * C.perKm[board.id]) * (1 + 0.3 * yr())) };
      })
      .sort((a, b) => a.km - b.km);
  }
  return { onsen, ports };
}
