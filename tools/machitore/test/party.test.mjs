// 家族で もりあがる：じゃんけん・クイズ大会・ノリノリ・ふしぎな 石・大きな バッグ・お店を 売る・けっせん・きっぷ
import test from 'node:test';
import assert from 'node:assert/strict';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
const box = {};
globalThis.localStorage ??= {
  getItem: (k) => box[k] ?? null,
  setItem: (k, v) => {
    box[k] = String(v);
  },
  removeItem: (k) => {
    delete box[k];
  },
};
const { CONFIG } = await import('../../../machitore/js/config.js');
const { createGame } = await import('../../../machitore/js/engine.js');
const { choose } = await import('../../../machitore/js/cpu.js');
const { janWin } = await import('../../../machitore/js/party.js');
const Tk = await import('../../../machitore/js/tickets.js');
const C = CONFIG.party;
const rng = (s) => () => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return s / 0x7fffffff;
};
const players = (n, o = {}) =>
  ['yu', 'gaku', 'rin', 'rex'].slice(0, n).map((char, i) => ({ char, name: `P${i}`, ...o }));
function run(D, o = {}, each) {
  const g = createGame(D, { seed: 3, years: 3, players: players(4), ...o });
  const r = rng(o.seed ?? 3);
  const all = [...g.apply({ type: 'start' })];
  while (g.S.phase !== 'over') {
    const ev = g.apply(choose(g, r));
    all.push(...ev);
    each?.(g, ev);
  }
  return { g, all };
}
const games = [];
for (const D of [japan, world]) for (let s = 1; s < 7; s++) games.push(run(D, { seed: s }));
const toShop = (o = {}, ok = () => true) => {
  for (let s = 1; s < 60; s++) {
    const g = createGame(japan, { seed: s, years: 3, players: players(2), ...o });
    const r = rng(s);
    g.apply({ type: 'start' });
    for (let i = 0; i < 300 && g.S.phase !== 'over'; i++) {
      if (g.S.phase === 'shop' && ok(g)) return g;
      g.apply(choose(g, r));
    }
  }
  throw new Error('見つからない');
};

test('じゃんけん：グー・チョキ・パーの 勝ち負けが 正しい', () => {
  assert.equal(janWin(0, 1), 1);
  assert.equal(janWin(1, 2), 1);
  assert.equal(janWin(2, 0), 1);
  assert.equal(janWin(1, 0), -1);
  assert.equal(janWin(2, 1), -1);
  assert.equal(janWin(0, 2), -1);
  for (const h of [0, 1, 2]) assert.equal(janWin(h, h), 0);
});
test('じゃんけん：出会うと おきる・まけても へらない・同じ 2人は 間を あける', () => {
  let n = 0;
  for (const { all } of games) {
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      if (e.e !== 'janken') continue;
      assert.notEqual(e.p, e.q);
      if (!e.end) continue;
      n++;
      const m = all.slice(i + 1, i + 3);
      assert.equal(m.length, 2);
      for (const x of m) {
        assert.equal(x.e, 'money');
        assert.equal(x.why, 'jan');
        assert.ok(x.d > 0);
        assert.ok([e.p, e.q].includes(x.p));
      }
      if (e.win >= 0) assert.ok(m.find((x) => x.p === e.win).d > m.find((x) => x.p !== e.win).d);
      else assert.ok(e.n === C.jan.ties);
    }
  }
  assert.ok(n > 5, `${n}回`);
});
test('クイズ大会：毎年 12月に 1回・みんなが 1問ずつ・ぜんいん せいかいで おまけ', () => {
  let bonus = 0;
  for (const { all, g } of games) {
    assert.equal(all.filter((e) => e.e === 'cup' && e.act === 'open').length, 3);
    const ans = all.filter((e) => e.e === 'cup' && e.act === 'answer');
    assert.equal(ans.length, 3 * g.S.players.length);
    for (const e of all) {
      if (e.e === 'cup' && e.act === 'end') {
        assert.equal(
          e.all,
          e.rows.every((r) => r.ok),
        );
        if (e.all) bonus++;
        for (const r of e.rows) assert.ok(r.d > 0);
      }
    }
  }
  assert.ok(bonus > 0);
});
test('クイズ大会の とちゅうで 保存しても つづきから できる', () => {
  let n = 0;
  run(japan, { seed: 4 }, (g) => {
    if (g.S.phase !== 'cup' && g.S.phase !== 'janken') return;
    n++;
    const h = createGame(japan, JSON.parse(JSON.stringify(g.S)));
    assert.equal(h.S.phase, g.S.phase);
    assert.equal(h.actor(), g.actor());
    const a = choose(h, rng(1));
    h.apply(a);
  });
  assert.ok(n > 6);
});
test('ノリノリ：1位から はなれた びりの 人だけ・さいころ ＋2・赤の マスで へらない', () => {
  let n = 0;
  let dice = 0;
  let guard = 0;
  for (const { all } of games) {
    let last = null;
    for (const e of all) {
      if (e.e === 'nori') n++;
      if (e.e === 'roll' && e.plus > 0) {
        dice++;
        assert.ok(e.n >= 1);
      }
      if (e.e === 'noriguard') {
        guard++;
        last = e;
      } else {
        if (last && e.e === 'money' && e.why === 'minus') assert.notEqual(e.p, last.p);
        last = null;
      }
    }
  }
  assert.ok(n > 5 && dice > 5 && guard > 0, `${n} ${dice} ${guard}`);
  const one = run(japan, { players: players(1), seed: 2 });
  assert.ok(!one.all.some((e) => ['nori', 'janken'].includes(e.e)));
});
test('ふしぎな 石：行き先の まちへ はこぶと 宝物・さいころは 1 へる', () => {
  let give = 0;
  let got = 0;
  for (const { all } of games) {
    const to = {};
    for (const e of all) {
      if (e.e === 'rock') {
        give++;
        to[e.p] = e.town;
      }
      if (e.e === 'treasure') {
        got++;
        assert.equal(e.town, to[e.p]);
      }
    }
    for (let i = 0; i < all.length; i++) {
      if (all[i].e === 'treasure') {
        assert.ok(all.slice(i, i + 4).some((e) => e.e === 'money' && e.why === 'rock' && e.d > 0));
      }
    }
  }
  assert.ok(give > 3 && got > 1, `${give} ${got}`);
});
test('大きな バッグ：カプセル屋で 買うと 8こ、つぎは 10こ まで', () => {
  const g = toShop({ feat: 'all' }, (g) => g.options().store);
  const p = g.S.turn;
  g.S.players[p].money = 99999;
  assert.equal(g.bagOf(p), 6);
  g.apply({ type: 'bag' });
  assert.equal(g.bagOf(p), 8);
  g.apply({ type: 'bag' });
  assert.equal(g.bagOf(p), 10);
  assert.equal(g.options().store.bag, null);
  assert.throws(() => g.apply({ type: 'bag' }));
});
test('お店を 売る：その まちに いる 自分の 店だけ・買った 日は 売れない・8わりの ねだん', () => {
  const g = toShop({}, (g) => g.options().shops?.some((s) => s.sell != null));
  const o = g.options().shops.find((s) => s.sell != null);
  const p = g.S.turn;
  const m = g.S.players[p].money;
  const b = g.B.shops[o.i];
  assert.ok(o.sell <= b.price * (1 + (o.level - 1) * CONFIG.shop.growCost) * C.sellShop + 10);
  g.apply({ type: 'sellshop', shop: o.i });
  assert.equal(g.S.shops[o.i].o, -1);
  assert.equal(g.S.players[p].money, m + o.sell);
  const h = toShop({}, (g) =>
    g.options().shops?.some((s) => s.owner < 0 && s.price > 0 && s.price <= g.S.players[g.S.turn].money),
  );
  const x = h.options().shops.find((s) => s.owner < 0 && s.price > 0 && s.price <= h.S.players[h.S.turn].money);
  h.apply({ type: 'buy', shop: x.i });
  assert.throws(() => h.apply({ type: 'sellshop', shop: x.i }));
});
test('けっせん：みんな 5つずつ お店を もって はじまる・ねうちの 差は 小さい・1年で おわる', () => {
  for (const D of [japan, world]) {
    for (let s = 1; s < 5; s++) {
      const { all, g } = run(D, { seed: s, years: 1, duel: true });
      const d = all.find((e) => e.e === 'duel');
      assert.ok(d);
      const v = d.rows.map((r) => r.v);
      for (const r of d.rows) assert.equal(r.shops.length, C.duel.shops);
      assert.ok(Math.max(...v) - Math.min(...v) <= C.duel.value * 0.35, v.join());
      assert.equal(g.S.year, 1);
    }
  }
});
test('じゃんけん・クイズ大会を「なし」に できる', () => {
  const { all } = run(japan, { seed: 2, party: false });
  assert.ok(!all.some((e) => ['janken', 'cup', 'rock'].includes(e.e)));
});
test('まえの セーブ（party が ない）も つづきから 遊べる', () => {
  const g = createGame(japan, { seed: 6, years: 1, players: players(3) });
  const r = rng(6);
  g.apply({ type: 'start' });
  for (let i = 0; i < 20; i++) g.apply(choose(g, r));
  const old = JSON.parse(JSON.stringify(g.S));
  delete old.jan;
  delete old.cup;
  delete old.opts.party;
  for (const p of old.players) {
    delete p.bag;
    delete p.rock;
    delete p.n.jan;
    delete p.n.rock;
  }
  if (['cup', 'janken'].includes(old.phase)) return;
  const h = createGame(japan, old);
  while (h.S.phase !== 'over') h.apply(choose(h, r));
  assert.ok(h.S.over);
});
test('きっぷ：遊んだ 分だけ ふえる・たりないと とりかえられない・つけかえられる', () => {
  Tk.gain(5);
  assert.equal(Tk.tickets().n, 5);
  assert.equal(Tk.swapFor('d-gold'), false);
  assert.equal(Tk.swapFor('d-berry'), true);
  assert.equal(Tk.tickets().n, 0);
  assert.equal(Tk.using('dice').id, 'd-berry');
  assert.equal(Tk.swapFor('d-berry'), false);
  Tk.wear('dice', 'd-berry');
  assert.equal(Tk.using('dice'), null);
  const { g } = run(japan, { seed: 3, years: 1, players: players(2).map((p, i) => ({ ...p, human: i === 0 })) });
  const l = Tk.earned(g, 1);
  assert.ok(l.reduce((n, x) => n + x[1], 0) >= 4);
  assert.equal(new Set(Tk.GOODS.map((x) => x.id)).size, Tk.GOODS.length);
});
