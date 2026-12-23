// お店の「なぜ ここ？」・旅の しおり・「本当に 行った！」・はじめの 1年の 出しかた
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const box = {};
const sent = 0;
globalThis.localStorage = {
  getItem: (k) => box[k] ?? null,
  setItem: (k, v) => {
    box[k] = String(v);
  },
  removeItem: (k) => {
    delete box[k];
  },
};
const J = new URL('../../../machitore/', import.meta.url);
const js = (f) => import(new URL(`js/${f}`, J).href);
const data = async (f) => (await import(new URL(`data/${f}.js`, J).href)).default;
const { CONFIG } = await js('config.js');
const { createGame } = await js('engine.js');
const { makeQuiz } = await js('quiz.js');
const { whyOf, whyShop, whyKey, WHY } = await js('why.js');
const pf = await js('profile.js');
const real = await js('real.js');
const { lines } = await js('trip.js');
const { play } = await import('../balance.mjs');
const D = { japan: await data('japan'), world: await data('world') };

test('なぜ ここ？：文は ぜんぶ 本当に ある お店を さす・わけの 種類は 6つ・ちがう わけは 2つ', () => {
  for (const d of Object.values(D)) {
    assert.ok(d.whys.length > 0, d.id);
    const seen = new Set();
    for (const [t, n, k, text, right, ...wrong] of d.whys) {
      const T = d.towns.find((x) => x.id === t);
      assert.ok(
        T?.shops.some((s) => s[1] === n),
        `${t} ${n}`,
      );
      assert.ok(WHY[k], k);
      assert.ok(text && right && wrong.length === 2, n);
      assert.ok(!wrong.includes(right));
      assert.ok(!seen.has(t + n), n);
      seen.add(t + n);
      assert.equal(whyOf(d, t, n).text, text);
    }
  }
});
test('なぜ ここ？：後から 話を 消しても、前に 聞いた 人の セーブで クイズが 止まらない', () => {
  const d = D.japan;
  const id = 'nikko';
  const k = d.towns.find((t) => t.id === id).shops.findIndex((s) => s[1].includes('かき{氷|'));
  assert.ok(k >= 0);
  assert.equal(whyOf(d, id, d.towns.find((t) => t.id === id).shops[k][1]), null, 'わけの 本文が ないので 消した');
  const g = createGame(d, { seed: 3, players: [{ char: 'yu', name: 'a', human: true, quizLv: 2 }] });
  const pl = g.S.players[0];
  pl.why = [`${id}:${k}`];
  assert.equal(whyKey(g.B, pl.why[0]), null);
  for (let i = 0; i < 200; i++) assert.notEqual(makeQuiz(g.B, g.S, pl).kind, 'why');
});
test('なぜ ここ？：聞いた 話からだけ クイズが 出る・買うと 聞いた ことに なる・まちがえた 話は あとで また 出る', () => {
  const d = D.japan;
  const g = createGame(d, { seed: 3, players: [{ char: 'yu', name: 'a', human: true, quizLv: 2 }] });
  const pl = g.S.players[0];
  const B = g.B;
  for (let i = 0; i < 200; i++) assert.notEqual(makeQuiz(B, g.S, pl).kind, 'why', '聞いて いない 話は 出ない');
  const i = B.shops.findIndex((_, k) => whyShop(B, k));
  assert.ok(g.hear(0, i));
  g.hear(0, i);
  assert.equal(pl.why.length, 1);
  assert.equal(whyKey(B, pl.why[0]).i, i);
  let q = null;
  g.S.asked = [];
  for (let n = 0; n < 200 && q?.kind !== 'why'; n++) q = makeQuiz(B, g.S, pl);
  assert.equal(q.kind, 'why');
  assert.equal(q.choices.length, 3);
  assert.equal(q.choices[q.answer], whyShop(B, i).right);
  assert.equal(q.why, whyShop(B, i).text);
  pl.why = [];
  pl.weak = [q.key];
  g.S.asked = [];
  let hit = 0;
  for (let n = 0; n < 60; n++) if (makeQuiz(B, g.S, pl).key === q.key) hit++;
  assert.ok(hit > 0, 'まちがえた 話が また 出る');
});
test('旅の しおり：道が のこる・さいきんの 5つ・4万字より 小さい・線は 地図の はしで 分かれる', () => {
  for (const k of Object.keys(box)) delete box[k];
  const { g } = play(D.world, { seed: 5, years: 3 });
  const day = new Date(2026, 11, 22);
  for (const p of g.S.players) {
    assert.ok(p.trail.length > 20);
    assert.equal(p.won.length, p.arrived);
    for (const t of p.trail) assert.ok(g.B.towns[t.replace('~', '')], t);
  }
  const t = pf.addTrip(g, day);
  assert.equal(t.d, '2026/12/22');
  assert.equal(t.p.length, 4);
  assert.ok(JSON.stringify(t).length < 40000);
  for (let i = 0; i < 7; i++) pf.addTrip(g, day);
  assert.equal(pf.trips().length, pf.KEEP);
  const T = { a: { lon: 170, lat: 0 }, b: { lon: -170, lat: 0 }, c: { lon: -40, lat: 10 }, d: { lon: -20, lat: 10 } };
  const xy = (q) => [q.lon < -30 ? q.lon + 360 : q.lon, -q.lat];
  const n = (s) => (s.match(/M/g) || []).length;
  assert.equal(n(lines(['a', 'b'], T, xy, 360).land), 1);
  assert.equal(n(lines(['c', 'd'], T, xy, 360).land), 2, '320 と −20 は 両はしに');
  const f = lines(['a', '~b', 'a'], T, xy, 360, 0, (p, q) => p === 'b' && q === 'a');
  assert.equal(n(f.air), 2);
  assert.equal(f.land, '');
});
test('旅の しおり：実線は 線路で つながった まちの 間だけ（飛んだ とき・入れかえた ときは 空の 道）', () => {
  for (const d of Object.values(D)) {
    for (const seed of [5, 6, 7]) {
      const { g } = play(d, { seed, years: 3 });
      const ok = new Set(
        g.B.edges.flatMap((e) => {
          const [a, b] = [g.B.nodes[e.a].town, g.B.nodes[e.b].town];
          return [`${a} ${b}`, `${b} ${a}`];
        }),
      );
      for (const p of g.S.players) {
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
  const g = createGame(D.japan, {
    seed: 4,
    players: [
      { char: 'yu', name: 'a', human: true },
      { char: 'rin', name: 'b' },
    ],
  });
  const S = JSON.parse(JSON.stringify(g.S));
  for (const p of S.players) for (const k of ['trail', 'won', 'why']) delete p[k];
  const h = createGame(D.japan, S);
  for (const p of h.S.players) assert.deepEqual([p.trail, p.won, p.why], [[], [], []]);
  assert.ok(pf.tripOf(h).p[0].t);
});
test('本当に 行った！：日づけが のこる・とりけせる・鍵は 1つだけ・外に 送る コードが ない', () => {
  for (const k of Object.keys(box)) delete box[k];
  const day = new Date(2026, 7, 3);
  real.setReal('japan', 'aomori', true, day);
  real.setReal('world', 'paris', true, day);
  assert.equal(real.realDay('japan', 'aomori'), '2026/8/3');
  assert.equal(real.realN(), 2);
  assert.equal(real.realN('japan:'), 1);
  assert.deepEqual(Object.keys(box), ['machitore.real']);
  real.setReal('japan', 'aomori', true, new Date(2027, 0, 1));
  assert.equal(real.realDay('japan', 'aomori'), '2026/8/3', '日づけは はじめの まま');
  real.setReal('japan', 'aomori', false);
  assert.equal(real.realN(), 1);
  for (const f of fs.readdirSync(new URL('js/', J))) {
    const s = fs.readFileSync(new URL(`js/${f}`, J), 'utf8');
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
    const g = createGame(D.japan, {
      seed: 1,
      feat,
      players: [
        { char: 'yu', name: 'a' },
        { char: 'rin', name: 'b' },
      ],
    });
    g.S.year = year;
    return C.filter((f) => g.H.has(f));
  };
  assert.deepEqual(at(0, 1), C.slice(0, 2));
  assert.deepEqual(at(0, 2), C.slice(0, 5));
  assert.deepEqual(at(0, 3), C);
  assert.deepEqual(at('all', 1), C);
  for (const k of Object.keys(box)) delete box[k];
  assert.equal(pf.known(), 0);
  for (const f of ['store', 'rainbow', 'cat']) pf.learn(f);
  pf.addPlay(false);
  assert.equal(pf.known(), C.indexOf('news'), 'まえの 版で 3つ 知って いた 人');
});
