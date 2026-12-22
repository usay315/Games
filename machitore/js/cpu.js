// CPU（コンピューターの なかま）の 考え方。画面なし。choose(ゲーム) → 手
// ・強さは 3だんかい（config.js の cpu）。「まちがい」は、点の 高い ほうから えらばない 形で 入れる（ずるは しない）
import { CONFIG } from './config.js';
import { ITEMS } from './items.js';
import { distFrom } from './board.js';

const rnd = Math.random;
export function choose(g, rand = rnd) {
  const { S, B } = g, p = S.turn, pl = S.players[p], L = CONFIG.cpu[pl.level] || CONFIG.cpu.normal, o = g.options();
  const holder = S.pest.on === p, knowGoal = S.goal >= 0 && (g.goalKnown() || S.hints >= (pl.level === 'hard' ? 1 : pl.level === 'normal' ? 2 : 3));
  const dg = S.goal >= 0 ? distFrom(B, S.goal) : null;
  if (S.phase === 'start') return { type: 'start' };
  if (S.phase === 'quiz') { const n = o.q.choices.length; return { type: 'answer', choice: rand() < L.quiz ? o.q.answer : (o.q.answer + 1 + Math.floor(rand() * (n - 1))) % n }; }
  if (S.phase === 'discard') { // いちばん 出やすい（ありふれた）物を すてる
    let k = 0; o.items.forEach((id, i) => { if (ITEMS[id].w > ITEMS[o.items[k]].w) k = i; }); return { type: 'discard', index: k };
  }
  if (S.phase === 'shop') {
    const c = o.shops.filter((s) => s.can).map((s) => {
      const b = B.shops[s.i], rest = B.nodes[b.node].shops.filter((x) => S.shops[x].o !== p).length;
      const gain = s.can === 'buy' ? b.income : b.income * CONFIG.shop.growGain, back = s.price / Math.max(1, gain);
      return { ...s, v: gain / s.price + (s.can === 'buy' && rest === 1 ? 0.6 : 0), back };
    }).sort((a, b) => b.v - a.v);
    const left = S.opts.years * 12 - S.round, keep = Math.max(120, pl.money * (1 - L.buy) * 0.6);
    // もとが とれなくても、お店の ねだんは そうしさんに 数えるので 損は しない
    const s = c.find((x) => pl.money - x.price >= keep || (left <= 6 && pl.money - x.price >= 0));
    return s && rand() < 0.55 + L.buy * 0.45 ? { type: s.can, shop: s.i } : { type: 'leave' };
  }
  if (S.phase === 'move') {
    const best = []; let top = -1e9;
    for (const [n, path] of o.to) {
      const N = B.nodes[n]; let v = rand() * 0.6;
      if (knowGoal) v -= dg[n] * (holder ? 0.7 : 1); else v -= 0;
      if (n === S.goal) v += 14;
      if (path.some((x) => S.drops[x])) v += 3;
      if (holder && path.some((x) => S.players.some((q) => q.i !== p && q.at === x && !(S.pest.guard > 0 && S.pest.from === q.i)))) v += 9;
      if (N.kind === 'town') { const buys = N.shops.filter((i) => S.shops[i].o < 0 && B.shops[i].price <= pl.money * 0.8).length; v += Math.min(2.2, buys * 0.7) * L.buy + (N.shops.some((i) => S.shops[i].o === p) ? 0.6 : 0); } else v += { plus: 1.3, minus: -1.8, capsule: 1.2, quiz: 1.2, happen: 0.4 }[N.kind] || 0;
      if (v > top) top = v; best.push({ n, v });
    }
    best.sort((a, b) => b.v - a.v);
    return { type: 'move', node: rand() < L.plan || best.length < 2 ? best[0].n : best[1 + Math.floor(rand() * Math.min(3, best.length - 1))].n };
  }
  if (S.phase === 'roll') {
    if (o.items.length && rand() < L.item) {
      const d = knowGoal ? dg[pl.at] : 12, has = (id) => o.items.includes(id), others = S.players.filter((q) => q.i !== p);
      const rank = g.ranking(), lead = rank.find((r) => r.p !== p)?.p, near = others.length ? others.reduce((a, q) => (dg && dg[q.at] < dg[a.at] ? q : a)) : null;
      if (holder && has('bye')) return { type: 'item', id: 'bye', target: lead };
      if (holder && has('snack') && S.pest.sleep < 1) return { type: 'item', id: 'snack' };
      if (has('pick') && d >= 1 && d <= 6) return { type: 'item', id: 'pick', value: d };
      if (has('cash')) return { type: 'item', id: 'cash' };
      if (has('cat')) return { type: 'item', id: 'cat' };
      if (has('pass')) return { type: 'item', id: 'pass' };
      if (has('build')) { const s = g.shopsOf(p).filter((i) => S.shops[i].l < CONFIG.shop.maxLevel).sort((a, b) => B.shops[b].price - B.shops[a].price)[0]; if (B.shops[s].price >= 800 || S.round > S.opts.years * 12 - 8) return { type: 'item', id: 'build', shop: s }; }
      if (has('jump') && d > 9) return { type: 'item', id: 'jump' };
      if (has('swap') && near && dg && d - dg[near.at] > 8) return { type: 'item', id: 'swap', target: near.i };
      for (const [id, a, b] of [['dice5', 13, 99], ['dice3', 8, 99], ['dice2', 5, 99]]) if (has(id) && d >= a && d <= b) return { type: 'item', id };
      if (has('snail') && near && rand() < 0.5) return { type: 'item', id: 'snail', target: rand() < 0.5 ? lead : near.i };
      if (has('sale') && pl.money > 1500) return { type: 'item', id: 'sale' };
      if (has('goal') && near && d > 14 && dg[near.at] < 4) return { type: 'item', id: 'goal' };
      if (has('heli') && d > 16 && rand() < 0.3) return { type: 'item', id: 'heli' };
      if (has('peek') && pl.items.length < 5 && rand() < 0.4) { const q = others.find((x) => x.items.length); if (q) return { type: 'item', id: 'peek', target: q.i }; }
    }
    return { type: 'roll' };
  }
  return null;
}
