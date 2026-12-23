// CPU（コンピューターのなかま）の考え方。画面なし。choose(ゲーム) →手
// ・強さは 3だんかい（config.js の cpu）。「まちがい」は、点の高いほうからえらばない形で入れる（ずるはしない）
// ・好み（chars.js の like）：好きな種類のお店を買いたがる。レックスは海、ロボマルは科学など
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';
import { CHARACTERS } from '../characters.js';
import { distancesFrom } from './board.js';

const rnd = Math.random;
export function chooseAction(g, rand = rnd) {
  const { state, board } = g;
  const p = state.turn;
  const pl = state.players[p];
  const L = CONFIG.cpu[pl.level] || CONFIG.cpu.normal;
  const o = g.options();
  const like = CHARACTERS[pl.char]?.like;
  const holder = state.pest.on === p;
  const knowGoal =
    state.goal >= 0 && (g.goalKnown() || state.hints >= (pl.level === 'hard' ? 1 : pl.level === 'normal' ? 2 : 3));
  const dg = state.goal >= 0 ? distancesFrom(board, state.goal) : null;
  const left = state.opts.years * 12 - state.round;
  if (state.phase === 'start') return { type: 'start' };
  if (state.phase === 'quiz') {
    const n = o.q.choices.length;
    return {
      type: 'answer',
      choice: rand() < L.quiz ? o.q.answer : (o.q.answer + 1 + Math.floor(rand() * (n - 1))) % n,
    };
  }
  if (state.phase === 'cup') {
    const w = state.players[o.who];
    const n = o.q.choices.length;
    const l = CONFIG.cpu[w.level] || CONFIG.cpu.normal;
    return {
      type: 'answer',
      choice: rand() < l.quiz ? o.q.answer : (o.q.answer + 1 + Math.floor(rand() * (n - 1))) % n,
    };
  }
  if (state.phase === 'airport') {
    const l = o.ports
      .filter((x) => x.can && x.left != null && o.now - x.left >= 6 && state.players[state.turn].money > x.price * 2.5)
      .sort((a, b) => a.left - b.left);
    return l.length && rand() < L.item ? { type: 'flyto', node: l[0].node } : { type: 'flyto' };
  }
  if (state.phase === 'janken') return { type: 'janken', a: Math.floor(rand() * 3) };
  if (state.phase === 'discard') {
    // いちばん出やすい（ありふれた）物をすてる
    let k = 0;
    o.items.forEach((id, i) => {
      if (ITEMS[id].weight > ITEMS[o.items[k]].weight) k = i;
    });
    return { type: 'discard', index: k };
  }
  if (state.phase === 'shop') {
    const c = o.shops
      .filter((s) => s.can)
      .map((s) => {
        const b = board.shops[s.i];
        const rest = board.nodes[b.node].shops.filter((x) => state.shops[x].o !== p).length;
        const gain = s.can === 'buy' ? b.income : b.income * CONFIG.shop.growGain;
        const back = s.price / Math.max(1, gain);
        return {
          ...s,
          v:
            gain / s.price +
            (s.can === 'buy' && rest === 1 ? 0.6 : 0) +
            (b.cat === like ? 0.25 : 0) +
            (b.cat === 'dream' ? 1 : 0),
          back,
        };
      })
      .sort((a, b) => b.v - a.v);
    const keep = Math.max(120, pl.money * (1 - L.buy) * 0.6);
    // もとがとれなくても、お店のねだんはそうしさんに数えるので損はしない
    const s = c.find((x) => pl.money - x.price >= keep || (left <= 6 && pl.money - x.price >= 0));
    if (s && rand() < 0.55 + L.buy * 0.45) return { type: s.can, shop: s.i };
    if (o.store?.bag && left > 8 && pl.items.length >= g.bagOf(p) - 1 && pl.money > o.store.bag.price * 6) {
      return { type: 'bag' };
    }
    if (o.store && left > 3 && pl.items.length < 5 && rand() < L.item) {
      // カプセル屋：お金によゆうがあるときに
      const n = pl.items.filter((x) => ITEMS[x].kind === 'move').length;
      const k = o.store.list
        .filter((x) => x.can && x.price <= pl.money * 0.22)
        .sort(
          (a, b) =>
            ((ITEMS[b.id].kind === 'move') - (ITEMS[a.id].kind === 'move')) * (n < 2 ? 1 : -1) || b.price - a.price,
        )[0];
      if (k) return { type: 'capsule', id: k.id };
    }
    return { type: 'leave' };
  }
  if (state.phase === 'move') {
    const best = [];
    const dr = pl.rock && board.towns[pl.rock] ? distancesFrom(board, board.towns[pl.rock].node) : null;
    let top = -1e9;
    for (const [n, path] of o.to) {
      const N = board.nodes[n];
      let v = rand() * 0.6;
      if (knowGoal) v -= dg[n] * (holder ? 0.7 : 1);
      else v -= 0;
      if (n === state.goal) v += 14;
      if (pl.rock && dr) {
        v -= dr[n] * 0.45;
        if (N.town === pl.rock) v += 6;
      }
      if (path.some((x) => state.drops[x])) v += 3;
      if (state.rb && path.includes(state.rb.at)) v += 6;
      if (
        holder &&
        path.some((x) =>
          state.players.some((q) => q.i !== p && q.at === x && !(state.pest.guard > 0 && state.pest.from === q.i)),
        )
      ) {
        v += 9;
      }
      if (N.kind === 'town' && !pl.visited[N.town] && g.trioTowns.has(N.town)) v += 1.4;
      if (N.kind === 'onsen') v += 0.8;
      if (N.kind === 'town') {
        const buys = N.shops.filter((i) => state.shops[i].o < 0 && board.shops[i].price <= pl.money * 0.8);
        v +=
          Math.min(2.2, buys.length * 0.7) * L.buy +
          (N.shops.some((i) => state.shops[i].o === p) ? 0.6 : 0) +
          (like && buys.some((i) => board.shops[i].cat === like) ? 0.6 : 0);
        if (N.dream != null && state.shops[N.dream].o < 0 && pl.money >= board.shops[N.dream].price) v += 8 * L.buy;
        if (state.news?.town === N.town && !state.news.got.includes(p)) v += 3;
      } else v += { plus: 1.3, minus: -1.8, capsule: 1.2, quiz: 1.2, happen: 0.4 }[N.kind] || 0;
      if (pl.ms) {
        const k = pl.ms.k;
        if ((k === 'plus' && N.kind === 'plus') || (k === 'quiz' && N.kind === 'quiz')) v += 0.9;
        else if (k === 'town' && N.kind === 'town' && !pl.visited[N.town]) v += 0.9;
        else if (
          (k === 'buy' || k === 'cheap') &&
          N.kind === 'town' &&
          N.shops.some(
            (i) =>
              state.shops[i].o < 0 &&
              board.shops[i].price <= pl.money &&
              (k === 'cheap' ? board.shops[i].price <= CONFIG.trip.cheap : board.shops[i].cat === pl.ms.cat),
          )
        ) {
          v += 0.9;
        }
      }
      if (v > top) top = v;
      best.push({ n, v });
    }
    best.sort((a, b) => b.v - a.v);
    return {
      type: 'move',
      node:
        rand() < L.plan || best.length < 2 ? best[0].n : best[1 + Math.floor(rand() * Math.min(3, best.length - 1))].n,
    };
  }
  if (state.phase === 'roll') {
    if (o.prep?.can && rand() < 0.3 + L.item * 0.7 && !pl.items.includes('roof')) return { type: 'prep' };
    if (o.give) {
      const q = state.players.find((x) => x.i !== p && x.money < 0);
      if (q && pl.money > 1500) return { type: 'give', target: q.i, v: Math.min(500, -q.money + 100) };
    }
    if (o.items.length && rand() < L.item) {
      const d = knowGoal ? dg[pl.at] : 12;
      const has = (id) => o.items.includes(id);
      const others = state.players.filter((q) => q.i !== p);
      const use = (id, x = {}) => ({ type: 'item', id, ...x });
      const rank = g.ranking();
      const lead = rank.find((r) => r.p !== p)?.p;
      const near = others.length ? others.reduce((a, q) => (dg && dg[q.at] < dg[a.at] ? q : a)) : null;
      if (holder && has('bye')) return use('bye', { target: lead });
      if (holder && has('snack') && state.pest.sleep < 1) return use('snack');
      if (holder && has('soap') && g.pestForm() !== 'chibi') return use('soap');
      if (has('pick') && d >= 1 && d <= 6) return use('pick', { value: d });
      if (has('cash')) return use('cash');
      if (has('cake')) return use('cake');
      if (has('flag') && g.shopsOf(p).length > 2) return use('flag');
      if (has('seed') && left > 7) return use('seed');
      if (has('study')) return use('study');
      if (has('bank') && (holder || pl.money > 4000) && left > 1) return use('bank');
      if (has('cat')) return use('cat');
      if (has('pass')) return use('pass');
      if (has('build')) {
        const s = g
          .shopsOf(p)
          .filter((i) => i !== board.dream && state.shops[i].l < CONFIG.shop.maxLevel)
          .sort((a, b) => board.shops[b].price - board.shops[a].price)[0];
        if (board.shops[s].price >= 800 || left < 8) return use('build', { shop: s });
      }
      if (has('jump') && d > 9) return use('jump');
      if (has('air') && d > 9) {
        const c = g.airTowns(p).sort((a, b) => dg[a] - dg[b])[0];
        if (dg[c] < d - 4) return use('air', { node: c });
      }
      if (has('swap') && near && dg && d - dg[near.at] > 8) return use('swap', { target: near.i });
      if (has('again') && d > 4) return use('again');
      for (const [id, a, b] of [
        ['dice5', 13, 99],
        ['dice4', 11, 99],
        ['dice3', 8, 99],
        ['tic3', 6, 99],
        ['tic2', 6, 99],
        ['tic1', 5, 99],
        ['lucky', 5, 99],
        ['dice2', 5, 99],
      ]) {
        if (has(id) && d >= a && d <= b) return use(id);
      }
      if (has('snail') && near && rand() < 0.5) return use('snail', { target: rand() < 0.5 ? lead : near.i });
      if (has('sale') && pl.money > 1500) return use('sale');
      if (has('deal') && pl.money > 1200) return use('deal');
      if (has('phone') && pl.money > 1000) {
        const c = g
          .phoneShops(p)
          .filter((i) => board.shops[i].price <= pl.money * 0.6)
          .sort((a, b) => {
            const r = (i) =>
              (board.nodes[board.shops[i].node].shops.every((x) => x === i || state.shops[x].o === p) ? 1e6 : 0) +
              (board.shops[i].cat === like ? 1.5 : 1) * board.shops[i].income;
            return r(b) - r(a);
          })[0];
        if (c != null) return use('phone', { shop: c });
      }
      if (has('mirror')) {
        const q = others.filter((x) => x.items.length).sort((a, b) => b.items.length - a.items.length)[0];
        if (q) return use('mirror', { target: q.i });
      }
      if (has('bell') && near && near.at !== pl.at && d - dg[near.at] > 6) return use('bell', { target: near.i });
      if (has('goal') && near && d > 14 && dg[near.at] < 4) return use('goal');
      if (has('home') && d > 14 && pl.money > 2000 && rand() < 0.4) return use('home');
      if (has('hunt') && d > 12 && pl.money > 1500 && rand() < 0.4) return use('hunt');
      if (has('heli') && d > 16 && rand() < 0.3) return use('heli');
      if (has('peek') && pl.items.length < 5 && rand() < 0.4) {
        const q = others.find((x) => x.items.length);
        if (q) return use('peek', { target: q.i });
      }
    }
    return { type: 'roll' };
  }
  return null;
}
