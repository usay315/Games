// お店の「なぜここ？」・旅のしおり・「本当に行った！」・はじめの 1年の出しかた
import test from 'node:test';
import assert from 'node:assert/strict';
import { storage } from './fake-storage.mjs';
import { CONFIG } from '../../../machitore/js/config.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { createQuiz } from '../../../machitore/js/rules/quiz.js';
import { storyOf, storyOfShop, storyByKey, STORY_KINDS } from '../../../machitore/js/rules/shop-stories.js';
import * as pf from '../../../machitore/js/save/profile.js';
import * as real from '../../../machitore/js/ui/real-visits.js';
import { trailLines } from '../../../machitore/js/rules/trip.js';
import { simulateGame } from '../lib/simulate.mjs';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { readGame, scriptFiles } from '../lib/files.mjs';
const maps = { japan, world };

test('なぜ ここ？：文は ぜんぶ 本当に ある お店を さす・わけの 種類は 6つ・ちがう わけは 2つ', () => {
  for (const d of Object.values(maps)) {
    assert.ok(d.whys.length > 0, d.id);
    const seen = new Set();
    for (const [t, n, k, text, right, ...wrong] of d.whys) {
      const T = d.towns.find((x) => x.id === t);
      assert.ok(
        T?.shops.some((s) => s[1] === n),
        `${t} ${n}`,
      );
      assert.ok(STORY_KINDS[k], k);
      assert.ok(text && right && wrong.length === 2, n);
      assert.ok(!wrong.includes(right));
      assert.ok(!seen.has(t + n), n);
      seen.add(t + n);
      assert.equal(storyOf(d, t, n).text, text);
    }
  }
});
test('なぜ ここ？：後から 話を 消しても、前に 聞いた 人の セーブで クイズが 止まらない', () => {
  const d = maps.japan;
  const id = 'nikko';
  const k = d.towns.find((t) => t.id === id).shops.findIndex((s) => s[1].includes('かき{氷|'));
  assert.ok(k >= 0);
  assert.equal(storyOf(d, id, d.towns.find((t) => t.id === id).shops[k][1]), null, 'わけの 本文が ないので 消した');
  const g = createGame(d, { seed: 3, players: [{ char: 'yu', name: 'a', human: true, quizLv: 2 }] });
  const pl = g.state.players[0];
  pl.why = [`${id}:${k}`];
  assert.equal(storyByKey(g.board, pl.why[0]), null);
  for (let i = 0; i < 200; i++) assert.notEqual(createQuiz(g.board, g.state, pl).kind, 'why');
});
test('なぜ ここ？：聞いた 話からだけ クイズが 出る・買うと 聞いた ことに なる・まちがえた 話は あとで また 出る', () => {
  const d = maps.japan;
  const g = createGame(d, { seed: 3, players: [{ char: 'yu', name: 'a', human: true, quizLv: 2 }] });
  const pl = g.state.players[0];
  const board = g.board;
  for (let i = 0; i < 200; i++) {
    assert.notEqual(createQuiz(board, g.state, pl).kind, 'why', '聞いて いない 話は 出ない');
  }
  const i = board.shops.findIndex((_, k) => storyOfShop(board, k));
  assert.ok(g.hear(0, i));
  g.hear(0, i);
  assert.equal(pl.why.length, 1);
  assert.equal(storyByKey(board, pl.why[0]).i, i);
  let q = null;
  g.state.asked = [];
  for (let n = 0; n < 200 && q?.kind !== 'why'; n++) q = createQuiz(board, g.state, pl);
  assert.equal(q.kind, 'why');
  assert.equal(q.choices.length, 3);
  assert.equal(q.choices[q.answer], storyOfShop(board, i).right);
  assert.equal(q.why, storyOfShop(board, i).text);
  pl.why = [];
  pl.weak = [q.key];
  g.state.asked = [];
  let hit = 0;
  for (let n = 0; n < 60; n++) if (createQuiz(board, g.state, pl).key === q.key) hit++;
  assert.ok(hit > 0, 'まちがえた 話が また 出る');
});
test('旅の しおり：道が のこる・さいきんの 5つ・4万字より 小さい・線は 地図の はしで 分かれる', () => {
  for (const k of Object.keys(storage)) delete storage[k];
  const { game: g } = simulateGame(maps.world, { seed: 5, years: 3 });
  const day = new Date(2026, 11, 22);
  for (const p of g.state.players) {
    assert.ok(p.trail.length > 20);
    assert.equal(p.won.length, p.arrived);
    for (const t of p.trail) assert.ok(g.board.towns[t.replace('~', '')], t);
  }
  const t = pf.addTrip(g, day);
  assert.equal(t.d, '2026/12/22');
  assert.equal(t.p.length, 4);
  assert.ok(JSON.stringify(t).length < 40000);
  for (let i = 0; i < 7; i++) pf.addTrip(g, day);
  assert.equal(pf.recentTrips().length, pf.TRIPS_KEPT);
  const T = { a: { lon: 170, lat: 0 }, b: { lon: -170, lat: 0 }, c: { lon: -40, lat: 10 }, d: { lon: -20, lat: 10 } };
  const xy = (q) => [q.lon < -30 ? q.lon + 360 : q.lon, -q.lat];
  const n = (s) => (s.match(/M/g) || []).length;
  assert.equal(n(trailLines(['a', 'b'], T, xy, 360).land), 1);
  assert.equal(n(trailLines(['c', 'd'], T, xy, 360).land), 2, '320 と −20 は 両はしに');
  const f = trailLines(['a', '~b', 'a'], T, xy, 360, 0, (p, q) => p === 'b' && q === 'a');
  assert.equal(n(f.air), 2);
  assert.equal(f.land, '');
});
test('旅の しおり：実線は 線路で つながった まちの 間だけ（飛んだ とき・入れかえた ときは 空の 道）', () => {
  for (const d of Object.values(maps)) {
    for (const seed of [5, 6, 7]) {
      const { game: g } = simulateGame(d, { seed, years: 3 });
      const ok = new Set(
        g.board.edges.flatMap((e) => {
          const [a, b] = [g.board.nodes[e.a].town, g.board.nodes[e.b].town];
          return [`${a} ${b}`, `${b} ${a}`];
        }),
      );
      for (const p of g.state.players) {
        for (let i = 1; i < p.trail.length; i++) {
          const a = p.trail[i - 1].replace('~', '');
          const b = p.trail[i];
          assert.ok(b[0] === '~' || a === b || ok.has(`${a} ${b}`), `${d.id} ${seed}：${a} → ${b}`);
        }
      }
    }
  }
});
test('古い つづき（道の 記録が ない）も 読めて、しおりが 作れる', () => {
  const g = createGame(maps.japan, {
    seed: 4,
    players: [
      { char: 'yu', name: 'a', human: true },
      { char: 'rin', name: 'b' },
    ],
  });
  const state = JSON.parse(JSON.stringify(g.state));
  for (const p of state.players) for (const k of ['trail', 'won', 'why']) delete p[k];
  const h = createGame(maps.japan, state);
  for (const p of h.state.players) assert.deepEqual([p.trail, p.won, p.why], [[], [], []]);
  assert.ok(pf.tripRecord(h).p[0].t);
});
test('本当に 行った！：日づけが のこる・とりけせる・鍵は 1つだけ・外に 送る コードが ない', () => {
  for (const k of Object.keys(storage)) delete storage[k];
  const day = new Date(2026, 7, 3);
  real.setRealVisit('japan', 'aomori', true, day);
  real.setRealVisit('world', 'paris', true, day);
  assert.equal(real.realVisitDate('japan', 'aomori'), '2026/8/3');
  assert.equal(real.countRealVisits(), 2);
  assert.equal(real.countRealVisits('japan:'), 1);
  assert.deepEqual(Object.keys(storage), ['machitore.real']);
  real.setRealVisit('japan', 'aomori', true, new Date(2027, 0, 1));
  assert.equal(real.realVisitDate('japan', 'aomori'), '2026/8/3', '日づけは はじめの まま');
  real.setRealVisit('japan', 'aomori', false);
  assert.equal(real.countRealVisits(), 1);
  for (const f of scriptFiles('js')) {
    const s = readGame(f);
    assert.ok(
      !/sendBeacon|XMLHttpRequest|WebSocket|EventSource|geolocation|getUserMedia|method:\s*['"]POST/.test(s),
      f,
    );
    for (const m of s.matchAll(/fetch\(([^)]*)/g)) {
      assert.ok(/import\.meta\.url|url|AUD\(/.test(m[1]) && !/https?:/.test(m[1]), `${f}: ${m[0]}`);
    }
  }
});
test('はじめの 1年は 新しい 遊びが 2つだけ・3年目に ぜんぶ。まえから 遊んで いる 人は 数えなおさない', () => {
  const C = CONFIG.features;
  const at = (feat, year) => {
    const g = createGame(maps.japan, {
      seed: 1,
      feat,
      players: [
        { char: 'yu', name: 'a' },
        { char: 'rin', name: 'b' },
      ],
    });
    g.state.year = year;
    return C.filter((f) => g.happenings.has(f));
  };
  assert.deepEqual(at(0, 1), C.slice(0, 2));
  assert.deepEqual(at(0, 2), C.slice(0, 5));
  assert.deepEqual(at(0, 3), C);
  assert.deepEqual(at('all', 1), C);
  for (const k of Object.keys(storage)) delete storage[k];
  assert.equal(pf.knownFeatures(), 0);
  for (const f of ['store', 'rainbow', 'cat']) pf.learnFeature(f);
  pf.addPlay(false);
  assert.equal(pf.knownFeatures(), C.indexOf('news'), 'まえの 版で 3つ 知って いた 人');
});
