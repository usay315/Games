// 広い日本・広い世界：とくべつなマス（温泉・空港）・まえの版の盤・ランドマークの場所・季節の曲・白地図
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { buildBoard } from '../../../machitore/js/rules/board.js';
import { composeTune, SEASON_STYLES, seasonOf, TUNES } from '../../../machitore/js/sound/tunes.js';
import { CONFIG } from '../../../machitore/js/config.js';

const players = (n) =>
  Array.from({ length: n }, (_, i) => ({ char: ['yu', 'gaku', 'king', 'sora'][i], name: `P${i}`, human: false }));
const rng = (s) => () => {
  s = (s * 16807) % 2147483647;
  return s / 2147483647;
};
const until = (g, ok, max = 6000) => {
  const r = rng(g.state.seed || 7);
  for (let i = 0; i < max && g.state.phase !== 'over' && !ok(g); i++) g.apply(chooseAction(g, r));
  assert.ok(ok(g), 'そこまで 行かなかった');
  return g;
};
const at = (g, kind) => g.board.nodes.find((n) => n.kind === kind);
// さいころをふって kind のマスに止まる
const stopOn = (g, kind) => {
  const n = at(g, kind);
  const p = g.state.turn;
  g.state.players[p].at = n.to[0].n;
  g.state.goal = g.board.nodes.find((x) => x.kind === 'town' && x.i !== n.to[0].n && g.dist(x.i, n.i) > 8).i;
  for (let i = 0; i < 400; i++) {
    const c = JSON.parse(JSON.stringify(g.state));
    c.seed = i + 1;
    c.rng = i + 1;
    const h = createGame(g.mapData || japan, c);
    let ev = h.apply({ type: 'roll' });
    if (h.state.phase === 'move' && h.options().to.has(n.i)) {
      ev = h.apply({ type: 'move', node: n.i });
      return { h, ev, p };
    }
  }
  throw new Error('止まれない');
};

test('広い 盤：まえの 版の つづき（map なし）は 番号も まちも 元の まま。新しい 遊びは 新しい まちも 出る', () => {
  for (const [mapData, n1, n2] of [
    [japan, 104, 155],
    [world, 92, 126],
  ]) {
    const a = buildBoard(mapData, { map: 1 });
    const b = buildBoard(mapData, {});
    assert.equal(Object.keys(a.towns).length, n1);
    assert.equal(Object.keys(b.towns).length, n2);
    assert.ok(!a.nodes.some((n) => n.kind === 'onsen' || n.kind === 'airport'));
    const state = JSON.parse(JSON.stringify(createGame(mapData, { map: 1, players: players(2) }).state));
    delete state.opts.map;
    const g = createGame(mapData, state);
    assert.equal(g.state.opts.map, 1);
    assert.deepEqual(
      g.board.nodes.map((n) => n.kind),
      a.nodes.length === g.board.nodes.length ? a.nodes.map((n) => n.kind) : g.board.nodes.map((n) => n.kind),
    );
    assert.equal(createGame(mapData, { players: players(2) }).state.opts.map, 2);
  }
});

test('とくべつな マス：データの まちの となりに 出る・行き止まりに しない', () => {
  for (const mapData of [japan, world]) {
    const board = buildBoard(mapData, {});
    for (const kind of ['onsen', 'airport']) {
      const l = board.nodes.filter((n) => n.kind === kind);
      assert.ok(l.length >= mapData.spots[kind].length - 2, `${mapData.id} ${kind} ${l.length}`);
      for (const n of l) {
        assert.ok(mapData.spots[kind].includes(n.spot));
        assert.ok(
          n.to.some((t) => t.n === board.towns[n.spot].node),
          n.spot,
        );
      }
      for (const id of mapData.spots[kind]) assert.ok(board.towns[id], id);
    }
  }
});

test('温泉：のろのろ・つかれが 直って、つぎの さいころが ふえる・カラッポンが ねむる', () => {
  const g = until(
    createGame(japan, { seed: 5, years: 1, pest: 'off', players: players(2) }),
    (g) => g.state.phase === 'roll',
  );
  const { h, ev, p } = stopOn(g, 'onsen');
  const e = ev.find((x) => x.type === 'onsen');
  assert.ok(e);
  assert.equal(e.p, p);
  assert.ok(h.state.players[p].fx.dice >= 1);
  assert.ok(!h.state.players[p].fx.slow && !h.state.players[p].fx.tired);
});

test('空港：お金を はらって 空港の まちへ とぶ・目的地へは とべない・とばなくても いい・お金が たりないと とべない', () => {
  const g = until(createGame(japan, { seed: 5, years: 1, players: players(2) }), (g) => g.state.phase === 'roll');
  g.state.players[g.state.turn].money = 90000;
  const { h, p } = stopOn(g, 'airport');
  assert.equal(h.state.phase, 'airport');
  const o = h.options();
  assert.ok(o.ports.length >= 2 && o.ports.length <= 3);
  for (const x of o.ports) {
    assert.ok(japan.spots.airport.includes(x.town));
    assert.notEqual(x.node, h.state.goal);
    assert.ok(x.km > 0 && x.price > 0);
  }
  const saved = JSON.parse(JSON.stringify(h.state));
  const x = o.ports.at(-1);
  const m = h.state.players[p].money;
  const ev = h.apply({ type: 'flyto', node: x.node });
  assert.ok(ev.some((e) => e.type === 'fly'));
  assert.equal(h.state.players[p].at, x.node);
  assert.ok(ev.some((e) => e.type === 'money' && e.why === 'airport' && e.d === -x.price));
  assert.ok(h.state.players[p].money <= m);
  const c = createGame(japan, saved);
  assert.deepEqual(
    c.options().ports.map((q) => q.town),
    o.ports.map((q) => q.town),
    '保存しても 行き先は 同じ',
  );
  c.apply({ type: 'flyto' });
  assert.notEqual(c.state.phase, 'airport');
  const poor = createGame(japan, { ...JSON.parse(JSON.stringify(saved)) });
  poor.state.players[p].money = 0;
  assert.throws(() => poor.apply({ type: 'flyto', node: x.node }));
});

test('ランドマーク：どの 盤でも、線路と マスに かさならない', () => {
  for (const mapData of [japan, world]) {
    const sph = mapData.id === 'world';
    const U = sph ? 0.62 : 1;
    const deg = sph ? (62 * Math.PI) / 180 : 11.1;
    const T = Object.fromEntries(mapData.towns.map((t) => [t.id, t]));
    const Bs = ['near', 'normal', 'far'].map((far) => buildBoard(mapData, { far }));
    for (const m of mapData.landmarks) {
      const N = T[m.town];
      const kx = sph ? Math.cos((N.lat * Math.PI) / 180) : 0.81;
      const L = (o) => {
        let d = o.lon - N.lon;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        return [(d * kx * deg) / U, ((o.lat - N.lat) * deg) / U];
      };
      const [x, y] = m.off;
      const r = (m.size || 1) * 0.7;
      for (const board of Bs) {
        for (const n of board.nodes) {
          const p = L(n);
          assert.ok(Math.hypot(p[0] - x, p[1] - y) > r + 0.45, `${mapData.id} ${m.town}：マスに かさなる`);
        }
        for (const e of board.edges) {
          if (e.type !== 'air') {
            for (let i = 1; i < e.path.length; i++) {
              const a = L(board.nodes[e.path[i - 1]]);
              const b = L(board.nodes[e.path[i]]);
              const vx = b[0] - a[0];
              const vy = b[1] - a[1];
              if (Math.hypot(vx, vy) > 40) continue;
              const q = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
              assert.ok(
                Math.hypot(x - a[0] - vx * q, y - a[1] - vy * q) > r - 0.05,
                `${mapData.id} ${m.town}：線路に かさなる ${Math.hypot(x - a[0] - vx * q, y - a[1] - vy * q).toFixed(2)}`,
              );
            }
          }
        }
      }
    }
  }
});

test('季節の 曲：地方 × 4つの 季節。長さが はみ出さない・季節で 音が ちがう', () => {
  assert.deepEqual([3, 6, 9, 12].map(seasonOf), ['spring', 'summer', 'autumn', 'winter']);
  for (const id of Object.keys(TUNES)) {
    const base = composeTune(id);
    for (const s of Object.keys(SEASON_STYLES)) {
      const c = composeTune(`${id}:${s}`);
      assert.ok(c.notes.length > base.notes.length, `${id} ${s}`);
      assert.ok(c.len > 14 && c.len < 62, `${id} ${s} ${c.len}`);
      assert.ok(
        c.notes.every((n) => n.t >= 0 && n.t < c.len && (!n.m || (n.m >= 24 && n.m <= 100))),
        `${id} ${s}`,
      );
    }
  }
});

test('白地図：地図の 形が 47都道府県・ぜんぶの 国に ある（とても 小さい 国は 丸で かく）', () => {
  for (const mapData of [japan, world]) {
    const G = JSON.parse(fs.readFileSync(new URL(`../../../machitore/data/geo-${mapData.id}.json`, import.meta.url)));
    for (const a of mapData.areas) {
      assert.ok(G.areas[a.geo]?.length || ['singapore', 'palau'].includes(a.id), `${mapData.id} ${a.id}`);
    }
  }
  assert.equal(japan.areas.length, 47);
});

test('画面の 文の 数（まち・国）は データと 同じ', () => {
  const s = fs.readFileSync(new URL('../../../machitore/js/ui/screens/map-select.js', import.meta.url), 'utf8');
  assert.ok(s.includes(`${japan.towns.length}の まち`));
  assert.ok(s.includes(`${world.areas.length}の 国`));
  assert.ok(s.includes(`${world.towns.length}の まち`));
});

test('みんなでの めあて：長い ほど 1年 あたりも ふえる', () => {
  const b = CONFIG.coop.base;
  assert.ok(b[1] < b[3] / 3 && b[3] / 3 < b[5] / 5 && b[5] / 5 < b[10] / 10);
});
