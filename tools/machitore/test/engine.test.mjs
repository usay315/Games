// 頭脳（ルール）の テスト：最後まで 遊べる・同じ たねなら 同じ・とちゅうで 保存して 再開しても 同じ・お金の 決まり
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { choose } from '../../../machitore/js/rules/cpu.js';
import { yen } from '../../../machitore/js/config.js';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { mock } from './mock.mjs';

const rng = (s) => () => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return s / 0x7fffffff;
};
const players = (n, o = {}) =>
  Array.from({ length: n }, (_, i) => ({ char: 'yu', name: `P${i}`, level: ['easy', 'normal', 'hard'][i % 3], ...o }));
// 最後まで 遊ぶ。each(ゲーム, 出来事) を 1手ごとに よぶ
function run(D, o, each = () => {}) {
  const g = createGame(D, { seed: 5, years: 1, players: players(3), ...o });
  const r = rng(9);
  let n = 0;
  while (g.S.phase !== 'over') {
    const a = choose(g, r);
    assert.ok(a, `手が ない：${g.S.phase}`);
    each(g, g.apply(a), a);
    assert.ok(++n < 20000, '終わらない');
  }
  return g;
}

test('日本・世界・にせマップを 最後まで 遊べる（じゅんいは 大きい じゅん）', () => {
  for (const D of [japan, world, mock()]) {
    for (const n of [1, 2, 4]) {
      const g = run(D, { players: players(n), pest: n > 1 ? 'on' : 'off' });
      const w = g.S.over.ranking.map((r) => r.worth);
      assert.deepEqual(
        w,
        [...w].sort((a, b) => b - a),
      );
      assert.equal(w.length, n);
      assert.equal(g.S.year, 1);
    }
  }
});

test('地方だけの マップでも 線路が つながって いて 最後まで 遊べる', () => {
  for (const [D, sets] of [
    [japan, [['hokkaido', 'tohoku'], ['kanto', 'chubu'], ['kinki', 'chugoku', 'shikoku'], ['kyushu'], ['hokkaido']]],
    [
      world,
      [
        ['asia', 'oceania'],
        ['europe', 'africa'],
        ['namerica', 'samerica'],
      ],
    ],
  ]) {
    for (const regions of sets) {
      const g = run(D, { regions });
      assert.ok(
        g.B.townIds.every((t) => Number.isFinite(g.dist(0, g.B.towns[t].node))),
        regions.join(),
      );
    }
  }
});

test('同じ たねと 同じ 手なら、同じ けっか', () => {
  assert.deepEqual(run(japan, { seed: 77 }).S, run(japan, { seed: 77 }).S);
});

test('とちゅうで 保存して 再開しても、続きは 同じ', () => {
  const g = createGame(japan, { seed: 3, years: 1, players: players(3) });
  const r = rng(4);
  for (let i = 0; i < 90; i++) g.apply(choose(g, r));
  const copy = createGame(japan, JSON.parse(JSON.stringify(g.S)));
  const r1 = rng(8);
  const r2 = rng(8);
  for (let i = 0; i < 90 && g.S.phase !== 'over'; i++) {
    g.apply(choose(g, r1));
    copy.apply(choose(copy, r2));
  }
  assert.deepEqual(JSON.parse(JSON.stringify(copy.S)), JSON.parse(JSON.stringify(g.S)));
});

test('お金は、出来事の 足し算と いつも 合う。カラッポンは 持ち金より 多く 食べない', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const have = {};
    run(japan, { seed, years: 3, players: players(4) }, (g, ev) => {
      for (const e of ev) {
        if (e.e === 'start') {
          g.S.players.forEach((p) => {
            have[p.i] = e.money;
          });
        } else if (e.e === 'money') {
          have[e.p] = (have[e.p] || 0) + e.d;
          assert.equal(have[e.p], e.left);
          if (e.why === 'pest') assert.ok(e.left >= 0, `カラッポンで マイナス：${e.left}`);
        }
      }
      for (const p of g.S.players) assert.equal(p.money, have[p.i] || 0);
    });
  }
});

test('移動：出た 目ちょうどの マスか、目より 近い まちだけに 行ける', () => {
  run(world, {}, (g) => {
    if (g.S.phase !== 'move') return;
    const { n, to } = g.options();
    assert.ok(to.size > 0);
    for (const [k, path] of to) {
      assert.ok(
        path.length === n || (path.length < n && g.B.nodes[k].kind === 'town'),
        `${path.length}/${n} ${g.B.nodes[k].kind}`,
      );
    }
  });
});

test('カプセルは 決まった 数まで。いたずら なしの ときは、相手を じゃまする カプセルが 出ない', async () => {
  const { ITEMS } = await import('../../../machitore/js/rules/items.js');
  run(japan, { years: 3, tricks: false }, (g) => {
    for (const p of g.S.players) {
      if (g.S.phase === 'roll') assert.ok(p.items.length <= p.bag && p.bag <= 10);
      for (const i of p.items) assert.ok(!ITEMS[i].trick, i);
    }
  });
});

test('お金の 書きかた', () => {
  assert.equal(yen(0), '0万円');
  assert.equal(yen(12345), '1億2345万円');
  assert.equal(yen(20000), '2億円');
  assert.equal(yen(-80), '−80万円');
});
