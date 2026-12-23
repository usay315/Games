// 版1〜5で足したもののテスト：少しずつふえる遊び・カプセル屋・天気・線路の開通・なかま・三大めぐり・みんなで・じぶんのえき・入れかえ・記録
import test from 'node:test';
import assert from 'node:assert/strict';
import { storage } from './fake-storage.mjs';
import * as pf from '../../../machitore/js/save/profile.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { distancesFrom } from '../../../machitore/js/rules/board.js';
import { CONFIG } from '../../../machitore/js/config.js';
import { ITEMS, LISTED_ITEMS } from '../../../machitore/js/rules/items.js';
import { TUNES, composeTune } from '../../../machitore/js/sound/tunes.js';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';

const rng = (s) => () => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return s / 0x7fffffff;
};
const players = (n, o = {}) =>
  Array.from({ length: n }, (_, i) => ({
    char: ['yu', 'gaku', 'rin', 'rex'][i],
    name: `P${i}`,
    level: 'normal',
    ...o,
  }));
function run(mapData, o, each = () => {}) {
  const g = createGame(mapData, { seed: 5, years: 1, players: players(4), ...o });
  const r = rng(9);
  let n = 0;
  while (g.state.phase !== 'over') {
    const a = chooseAction(g, r);
    each(g, g.apply(a), a);
    assert.ok(++n < 40000, '終わらない');
  }
  return g;
}
const my = (o = {}) => ({
  id: 'my1',
  mine: true,
  map: 'japan',
  area: 'nagano',
  name: 'ひみつきち',
  kana: 'ひみつきち',
  lon: 137.9,
  lat: 35.8,
  fact: 'x',
  hint: 'y',
  shops: [
    ['🍞', 'パンや', 'food', 1],
    ['📚', 'ほんや', 'make', 2],
    ['🎡', 'ゆうえんち', 'sight', 3],
  ],
  ...o,
});
const until = (g, f, r = rng(3)) => {
  let n = 0;
  while (!f(g)) {
    g.apply(chooseAction(g, r));
    assert.ok(g.state.phase !== 'over' && ++n < 20000, 'そこまで 行かない');
  }
  return g;
};

test('新しい 遊びは 少しずつ：はじめての 1年目は 2つだけ。知って いる 数だけ 早く ふえる', () => {
  const seen = (o) => {
    const s = new Set();
    run(japan, o, (g, ev) => {
      for (const e of ev) if (['rainbow', 'catday', 'news', 'warn', 'line'].includes(e.type)) s.add(e.type);
      if (g.state.phase === 'shop' && g.options().store) s.add('store');
    });
    return s;
  };
  const a = seen({ feat: 0 });
  for (const k of ['catday', 'news', 'warn', 'line']) assert.ok(!a.has(k), k);
  assert.ok(a.has('store') || a.has('rainbow'));
  const b = seen({ feat: 'all' });
  for (const k of ['store', 'catday', 'news', 'warn', 'line']) assert.ok(b.has(k), k);
});

test('どの 設定でも 最後まで 遊べて、お金が 足し算と 合う（みんなで・じぶんの えき・なぞなぞ・長い 遊び）', () => {
  for (const [mapData, o] of [
    [japan, { coop: 2 }],
    [world, { coop: 3, years: 3 }],
    [japan, { custom: [my(), my({ id: 'my2', name: 'うみのえき', area: 'kochi', lon: 133.2, lat: 33.0 })], years: 3 }],
    [world, { riddle: true }],
    [japan, { regions: ['kyushu'], years: 3 }],
    [japan, { years: 5, seed: 8 }],
  ]) {
    const have = {};
    run(mapData, o, (g, ev) => {
      for (const e of ev) {
        if (e.type === 'start') {
          g.state.players.forEach((p) => {
            have[p.i] = e.each?.[p.i] ?? e.money;
          });
        } else if (e.type === 'money') {
          have[e.p] += e.d;
          assert.equal(have[e.p], e.left, e.why);
        }
      }
      for (const p of g.state.players) assert.equal(p.money, have[p.i] || 0);
    });
  }
});

test('カプセル屋：ねだんの 分だけ へる・1回に 2つまで・売れる・そのほかの まちには ない', () => {
  const g = until(
    createGame(japan, { seed: 2, years: 1, players: players(2) }),
    (g) => g.state.phase === 'shop' && g.options().store,
  );
  const pl = g.state.players[g.state.turn];
  pl.money = 9000;
  pl.items = [];
  let o = g.options().store;
  assert.ok(g.board.stores.has(pl.at));
  assert.ok(o.list.length >= 3);
  const x = o.list.find((c) => c.can);
  g.apply({ type: 'capsule', id: x.id });
  assert.equal(pl.money, 9000 - x.price);
  assert.deepEqual(pl.items, [x.id]);
  o = g.options().store;
  g.apply({ type: 'capsule', id: o.list.find((c) => c.can).id });
  assert.equal(g.options().store.list.filter((c) => c.can).length, 0, '3つめは 買えない');
  const m = pl.money;
  const sell = g.options().store.sell[0];
  g.apply({ type: 'sell', index: sell.index });
  assert.equal(pl.money, m + sell.price);
  assert.ok(sell.price < x.price);
  assert.equal(pl.items.length, 1);
});

test('天気：そなえた 人は お金が へらない。よほうの 数が 大きい ほど、よく 来る', () => {
  const n = {};
  for (let s = 1; s <= 40; s++) {
    run(s % 2 ? japan : world, { seed: s, years: 1 }, (g, ev) => {
      for (const e of ev) {
        if (e.type === 'storm') {
          (n[e.odds] ||= [0, 0])[e.hit ? 0 : 1]++;
          for (const r of e.rows) assert.equal(r.d > 0, !!r.by);
          for (const p of e.safe) if (e.hit) assert.ok(e.rows.find((r) => r.p === p).d > 0);
        }
      }
    });
  }
  const k = Object.keys(n)
    .map(Number)
    .sort((a, b) => a - b);
  const rate = (x) => n[x][0] / (n[x][0] + n[x][1]);
  assert.ok(k.length >= 2);
  assert.ok(rate(k.at(-1)) > rate(k[0]), JSON.stringify(n));
});

test('新しい 線路：開く 前は 通れない・開くと 近道に なる・保存しても 開いた まま', () => {
  for (const mapData of [japan, world]) {
    const g0 = createGame(mapData, { seed: 1, years: 3, players: players(2) });
    assert.ok(g0.board.plans.length >= 3);
    const e = g0.board.plans[0];
    const before = distancesFrom(g0.board, e.a)[e.b];
    assert.ok(
      g0.board.nodes.every((n) => n.to.every((t) => g0.board.nodes[t.n].plan == null)),
      'つながって いない',
    );
    const g = until(g0, (g) => g.state.lines > 0);
    const after = distancesFrom(g.board, e.a)[e.b];
    assert.ok(after < before, `${before} → ${after}`);
    const c = createGame(mapData, JSON.parse(JSON.stringify(g.state)));
    assert.equal(distancesFrom(c.board, e.a)[e.b], after);
  }
});

test('まちの なかま：お店を ぜんぶ 買うと 1人だけの なかまに なる', () => {
  let n = 0;
  for (const seed of [1, 2, 3]) {
    const g = run(japan, { seed, years: 3 }, (g, ev) => {
      for (const e of ev) {
        if (e.type === 'friend') {
          n++;
          assert.ok(g.fullTown(e.town, e.p));
        }
      }
    });
    const all = g.state.players.flatMap((p) => p.friends);
    assert.equal(new Set(all).size, all.length, '1ぴきが 2人の なかまに なって いる');
  }
  assert.ok(n > 3);
});

test('三大めぐり：3つ そろうと 大きな ごほうび（1人 1回）', () => {
  const got = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    run(japan, { seed, years: 5 }, (g, ev) => {
      for (const e of ev) if (e.type === 'trio' && e.n === 3) got.push(`${seed}:${e.p}:${e.id}`);
    });
  }
  assert.ok(got.length > 0);
  assert.equal(new Set(got).size, got.length);
});

test('みんなで：いたずらは 出ない・お金を わけると 合計は 同じ・めあてに とどくと たっせい', () => {
  const g = run(japan, { coop: 1 }, (g) => {
    for (const p of g.state.players) for (const i of p.items) assert.ok(!ITEMS[i].trick, i);
  });
  const t = g.state.over.team;
  assert.equal(t.ok, t.sum >= t.target);
  const h = until(
    createGame(japan, { seed: 3, years: 1, coop: 2, players: players(3) }),
    (g) => g.state.phase === 'roll' && g.options().give,
  );
  const s = h.team().sum;
  const p = h.state.turn;
  const q = (p + 1) % 3;
  const m = h.state.players[q].money;
  const v = Math.min(50, h.state.players[p].money);
  h.apply({ type: 'give', target: q, v });
  assert.equal(h.team().sum, s);
  assert.equal(h.state.players[q].money, m + v);
  const a = createGame(japan, { years: 1, coop: 1, players: players(2) }).team().target;
  const b = createGame(japan, { years: 1, coop: 3, players: players(2) }).team().target;
  assert.ok(b > a);
});

test('じぶんの えき：地図に つながって いて、お店を 買える', () => {
  for (const c of [
    my(),
    my({ area: 'okinawa', lon: 127.9, lat: 26.5 }),
    my({ area: 'hokkaido', lon: 141.9, lat: 45.3 }),
  ]) {
    const g = createGame(japan, { seed: 1, years: 1, custom: [c], players: players(2) });
    const n = g.board.towns.my1.node;
    assert.ok(g.board.nodes[n].to.length > 0);
    assert.ok(Number.isFinite(g.dist(0, n)));
    assert.equal(g.board.nodes[n].shops.length, 3);
  }
  assert.equal(pf.cleanName('ひみつ<b>キチ!漢字Aa12'), 'ひみつbキチAa');
  assert.equal(pf.cleanName('<script>'), 'script');
  assert.equal(pf.cleanName('　 '), '');
});

test('とちゅうで 人と CPUを 入れかえても、年数を かえても つづく', () => {
  const g = until(
    createGame(japan, { seed: 6, years: 1, players: players(3) }),
    (g) => g.state.month === 9 && g.state.phase === 'roll',
  );
  g.setHuman(0, true);
  g.setYears(3);
  assert.equal(g.state.players[0].human, true);
  const r = rng(5);
  while (g.state.phase !== 'over') g.apply(chooseAction(g, r));
  assert.equal(g.state.year, 3);
});

test('まえの 版の つづき（新しい 欄が ない）も 読める', () => {
  const g = until(
    createGame(japan, { seed: 4, years: 3, players: players(3) }),
    (g) => g.state.month === 8 && g.state.phase === 'roll',
  );
  const state = JSON.parse(JSON.stringify(g.state));
  for (const k of ['rb', 'fc', 'news', 'newsUsed', 'lines', 'custom', 'leg']) delete state[k];
  delete state.opts.feat;
  delete state.opts.coop;
  for (const p of state.players) for (const k of ['friends', 'local', 'bank', 'n', 'skin']) delete p[k];
  const c = createGame(japan, state);
  const r = rng(2);
  while (c.state.phase !== 'over') c.apply(chooseAction(c, r));
  assert.equal(c.state.over.ranking.length, 3);
});

test('記録・メダル・つづき 3つ・汽車の 色', () => {
  for (const k of Object.keys(storage)) delete storage[k];
  const g = run(japan, { players: players(3, { human: true }) });
  assert.deepEqual(pf.savedGames(), [null, null, null]);
  pf.saveGame(0, { ...g.state, phase: 'roll' });
  pf.saveGame(2, { ...g.state, phase: 'roll' });
  assert.equal(pf.freeSlot(), 1);
  assert.equal(pf.savedGames()[2].slot, 2);
  pf.deleteSave(0);
  assert.equal(pf.freeSlot(), 0);
  assert.ok(pf.addResult(g).includes('best'));
  assert.ok(!pf.addResult(g).includes('best'), '同じ 記録は 新記録では ない');
  assert.equal(pf.records().log.length, 2);
  for (let i = 0; i < 12; i++) pf.addResult(g);
  assert.equal(pf.records().log.length, 10);
  assert.equal(pf.unlockedSkins().length, 1);
  pf.addPlay(true);
  const m = pf.checkMedals().map((x) => x.id);
  assert.ok(m.includes('play1') && m.includes('win1'));
  assert.deepEqual(pf.checkMedals(), []);
  assert.ok(pf.unlockedSkins().length > 1);
  pf.store.del('zukan');
  assert.equal(pf.knownFeatures(), 0);
  assert.equal(pf.learnFeature(CONFIG.features[0]), true);
  assert.equal(pf.learnFeature(CONFIG.features[0]), false);
  assert.equal(pf.knownFeatures(), 1);
  assert.equal(new Set(pf.MEDALS.map((x) => x.id)).size, pf.MEDALS.length);
});

test('カプセルは 30種より 多い・ねだんが ある・名前が 重ならない。曲は 地方と 州の ぶん ある', () => {
  assert.ok(LISTED_ITEMS.length >= 30);
  assert.equal(new Set(LISTED_ITEMS.map((k) => ITEMS[k].name)).size, LISTED_ITEMS.length);
  for (const k of LISTED_ITEMS) assert.ok(ITEMS[k].icon && ITEMS[k].text, k);
  for (const mapData of [japan, world]) for (const r of mapData.regions) assert.ok(TUNES[r.id], r.id);
  for (const id of Object.keys(TUNES)) {
    const { len, notes } = composeTune(id);
    assert.ok(len > 15 && len < 60, `${id} ${len}`);
    assert.ok(notes.length > 60);
    assert.ok(
      notes.every((n) => n.t >= 0 && n.t < len && (!n.m || n.m >= 24) && n.m <= 100),
      id,
    );
  }
});

test('目的地までの 道：ふつう・とおいは だれからも 近すぎない・マスが 重ならない・まえの 版の つづきは 元の 盤の まま', () => {
  const trip = {};
  for (const mapData of [japan, world]) {
    for (const far of ['near', 'normal', 'far']) {
      let n = 0;
      let r = 0;
      const l = [];
      for (const seed of [1, 2, 3, 4]) {
        run(mapData, { seed, far, years: 3 }, (g, ev) => {
          for (const e of ev) {
            if (e.type === 'goal') {
              l.push(e.dist);
              if (far !== 'near' && r++) {
                for (const p of g.state.players) {
                  assert.ok(g.dist(e.node, p.at) >= 5, `${mapData.id} ${far}：${g.dist(e.node, p.at)}マス`);
                }
              }
            } else if (e.type === 'arrive') n++;
          }
        });
      }
      trip[`${mapData.id}:${far}`] = l.reduce((a, b) => a + b, 0) / l.length;
      if (far !== 'near') assert.ok(n / 12 < 6, `着く 回数が 多い ${n / 12}`);
    }
  }
  for (const m of ['japan', 'world']) {
    assert.ok(trip[`${m}:normal`] > trip[`${m}:near`] * 1.5, JSON.stringify(trip));
    assert.ok(trip[`${m}:far`] > trip[`${m}:normal`]);
  }
  const old = JSON.parse(JSON.stringify(createGame(japan, { far: 'near', map: 1, players: players(2) }).state));
  delete old.opts.far;
  delete old.opts.map;
  const g = createGame(japan, old);
  assert.equal(g.board.nodes.length, 252);
  assert.equal(g.state.opts.far, 'near');
  const board = createGame(japan, { players: players(2) }).board;
  const tile = board.nodes.filter((n) => n.kind !== 'town');
  for (const e of board.edges) {
    for (let k = 1; k + 2 < e.path.length; k++) {
      const a = board.nodes[e.path[k]];
      const b = board.nodes[e.path[k + 1]];
      assert.ok(Math.hypot((a.lon - b.lon) * 8.99, (a.lat - b.lat) * 11.1) > 1.6);
    }
  }
  assert.ok(tile.length > 300);
});

test('おしい！賞：近くまで 来て いた 人だけが もらえて、近い ほど 多い', () => {
  let n = 0;
  for (const seed of [1, 2, 3]) {
    run(japan, { seed, years: 1 }, (g, ev) => {
      for (const e of ev) {
        if (e.type === 'close') {
          n++;
          const l = [...e.rows].sort((a, b) => a.left - b.left);
          for (let i = 1; i < l.length; i++) assert.ok(l[i].d <= l[i - 1].d);
          assert.ok(e.rows.every((r) => r.d > 0));
        }
      }
    });
  }
  assert.ok(n > 0);
});
