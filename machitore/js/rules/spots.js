// とくべつな マス：♨ 温泉（つかれが とれて、つぎの さいころが ふえる）・✈ 空港（お金を はらうと、ほかの {空港|くうこう}の まちへ とべる）
// ・場所は データの spots（まちの id）。その まちの となりの マスが 1つ かわる。まえの セーブ（map 1）には 出さない
import { CONFIG } from '../config.js';
import { distKm } from './board.js';
import { int } from './random.js';

export const SPOT = {
  onsen: ['♨️', '{温泉|おんせん}の マス（つかれが とれる）'],
  airport: ['🛫', '{空港|くうこう}の マス（ほかの まちへ とべる）'],
};
export function placeSpots(D, nodes, edges, townNode) {
  // まちの となりの マスを かえる（長い 線路の マスを 先に えらぶ）
  const used = new Set();
  for (const kind of Object.keys(SPOT)) {
    for (const id of D.spots?.[kind] || []) {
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
export function createSpots(K) {
  const { S, B, D, emit, r10, yr } = K;
  const C = CONFIG.spots;
  function onsen(p) {
    const pl = S.players[p];
    const pest = S.pest.on === p && S.pest.sleep < C.sleep;
    delete pl.fx.slow;
    delete pl.fx.tired;
    pl.fx.dice = Math.max(pl.fx.dice || 0, 1);
    if (pest) S.pest.sleep = C.sleep;
    emit('onsen', { p, town: B.nodes[pl.at].spot, pest });
  }
  // 行き先 3つ（その 月の 間は かわらない）。もくてきちの まちへは とべない（さいごは 自分で 着く）
  function ports(p) {
    const at = S.players[p].at;
    const home = B.nodes[at].spot;
    const r = { seed: (S.round * 7919 + p * 211 + at * 13) | 0 };
    const c = (D.spots?.airport || []).filter((id) => B.towns[id] && id !== home && B.towns[id].node !== S.goal);
    const out = [];
    while (out.length < 3 && c.length) out.push(c.splice(int(r, 0, c.length - 1), 1)[0]);
    return out
      .map((id) => {
        const t = B.towns[id];
        const km = Math.round(distKm(B.towns[home], t));
        return { town: id, node: t.node, km, price: r10((C.fly + km * C.perKm[B.id]) * (1 + 0.3 * yr())) };
      })
      .sort((a, b) => a.km - b.km);
  }
  return { onsen, ports };
}
