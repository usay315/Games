// 長いたびの楽しみ：よりみちミッション・県スタンプ・半分こえた・走ったきょり・おたすけ・れんしゅう・読み上げの文
import test from 'node:test';
import assert from 'node:assert/strict';
import './fake-storage.mjs';
import { CONFIG } from '../../../machitore/js/config.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { MISSIONS, kmText } from '../../../machitore/js/rules/trip.js';
import { LESSON, createCoach, LESSON_MONTHS } from '../../../machitore/js/play/lesson.js';
import { toSpeechText } from '../../../machitore/js/sound/voice.js';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
const rng = (s) => () => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return s / 0x7fffffff;
};
const players = (n, o = {}) =>
  ['yu', 'gaku', 'rin', 'rex'].slice(0, n).map((char, i) => ({ char, name: `P${i}`, ...o }));
function run(mapData, o, each) {
  const g = createGame(mapData, { seed: 3, years: 3, players: players(4), ...o });
  const r = rng(o.seed ?? 3);
  const all = [];
  g.apply({ type: 'start' }).forEach((e) => all.push(e));
  while (g.state.phase !== 'over') {
    const ev = g.apply(chooseAction(g, r));
    all.push(...ev);
    each?.(g, ev);
  }
  return { g, all };
}

test('よりみちミッション：8しゅるい ぜんぶ 出る・ぜんぶ できる・同じ しゅるいは つづかない', () => {
  const given = {};
  const done = {};
  for (const mapData of [japan, world]) {
    for (let s = 1; s < 9; s++) {
      const last = {};
      const { all } = run(mapData, { seed: s });
      for (const e of all) {
        if (e.type === 'mission') {
          given[e.m.k] = (given[e.m.k] || 0) + 1;
          assert.notEqual(last[e.p], e.m.k);
          last[e.p] = e.m.k;
          assert.equal(e.m.t, MISSIONS[e.m.k].t);
          assert.equal(e.m.n, 0);
        }
        if (e.type === 'msdone') {
          done[e.m.k] = (done[e.m.k] || 0) + 1;
          assert.ok(e.m.n >= e.m.t);
        }
      }
    }
  }
  for (const k of Object.keys(MISSIONS)) {
    assert.ok(given[k], `出ない：${k}`);
    assert.ok(done[k], `できない：${k}`);
  }
});
test('ミッションは 1人 1つ・期限で とりかわる・できたら お金が ふえる', () => {
  const { all, g } = run(japan, { seed: 5, years: 5 }, (g) => {
    for (const p of g.state.players) if (p.ms) assert.ok(g.state.round - p.ms.since <= CONFIG.trip.expire + 1);
  });
  for (let i = 0; i < all.length; i++) {
    if (all[i].type === 'msdone') {
      const m = all.slice(i + 1).find((e) => e.type === 'money');
      assert.equal(m.why, 'mission');
      assert.equal(m.p, all[i].p);
      assert.ok(m.d > 0);
    }
  }
  for (const p of g.state.players) assert.equal(p.n.ms, all.filter((e) => e.type === 'msdone' && e.p === p.i).length);
});
test('県・国の スタンプ：通るだけで 1つ・5つごとに ごほうび・同じ 県は 2回 おさない', () => {
  for (const mapData of [japan, world]) {
    const { all, g } = run(mapData, { seed: 8 });
    for (const p of g.state.players) {
      const L = all.filter((e) => e.type === 'newarea' && e.p === p.i);
      assert.equal(new Set(L.map((e) => e.area)).size, L.length);
      assert.equal(L.length + 1, Object.keys(p.areas).length);
      assert.ok(all.filter((e) => e.type === 'areas' && e.p === p.i).every((e) => e.n % CONFIG.trip.areaEvery === 0));
    }
  }
});
test('半分 こえた：1つの もくてきちに 1人 1回まで・本当に 半分より 近い', () => {
  const { all } = run(japan, { seed: 11 });
  let got = {};
  let n = 0;
  for (const e of all) {
    if (e.type === 'goal') got = {};
    if (e.type === 'half') {
      n++;
      assert.ok(!got[e.p]);
      got[e.p] = 1;
      assert.ok(e.left * 2 <= e.from && e.from >= CONFIG.trip.halfMin && e.left > 0);
    }
  }
  assert.ok(n > 10);
});
test('走った きょり：1年で 日本は 1000〜9000km・世界は その 5倍 いじょう', () => {
  const km = (mapData) => {
    let t = 0;
    let n = 0;
    for (let s = 1; s < 5; s++) {
      const { g } = run(mapData, { seed: s, years: 1 });
      for (const p of g.state.players) {
        t += p.km;
        n++;
      }
    }
    return t / n;
  };
  const j = km(japan);
  const w = km(world);
  assert.ok(j > 1000 && j < 9000, `${j}`);
  assert.ok(w > j * 5, `${w}`);
  assert.equal(kmText(100), '');
  assert.match(kmText(1300), /3回分/);
  assert.match(kmText(60000), /1\.5しゅう/);
});
test('おたすけ：はじめの お金と カプセルが ふえる・ほかの 人は そのまま', () => {
  const P = players(3);
  P[1].plus = 1;
  P[2].plus = 2;
  const g = createGame(japan, { seed: 2, years: 3, players: P });
  g.apply({ type: 'start' });
  const m = g.state.players.map((p) => p.money);
  const it = g.state.players.map((p) => p.items.length);
  assert.deepEqual(
    m,
    [1, CONFIG.start.handicapRates[1], CONFIG.start.handicapRates[2]].map((k) => k * CONFIG.start.money),
  );
  assert.deepEqual(it, [1, 2, 3]);
});
test('れんしゅう：九州で、10マス いじょう 先の もくてきちに、6か月までに おわる。ことばは いつも 出る', () => {
  for (let k = 0; k < 6; k++) {
    const g = createGame(japan, structuredClone(LESSON.opts));
    const c = createCoach(g);
    const r = rng(k + 1);
    const all = [];
    const said = [];
    all.push(...g.apply({ type: 'start' }));
    assert.ok(g.state.goalFrom >= 8);
    let end;
    let n = 0;
    while (!(end = c.watch(all)) && n++ < 400) {
      if (g.state.players[g.state.turn].human) {
        const t = c.tip(g.state.phase);
        if (t) said.push(t);
      }
      all.push(...g.apply(chooseAction(g, r)));
    }
    assert.ok(end, 'おわらない');
    assert.ok(g.state.round <= LESSON_MONTHS);
    assert.ok(said.length >= 4, said.join('|'));
  }
});
test('狭い 地方でも、もくてきちは となりの まちに ならない', () => {
  for (const r of ['kyushu', 'hokkaido', 'shikoku,chugoku']) {
    let sum = 0;
    let n = 0;
    for (let s = 1; s < 5; s++) {
      const { all } = run(japan, { seed: s, regions: r.split(','), years: 1 });
      for (const e of all) {
        if (e.type === 'goal') {
          sum += e.dist;
          n++;
        }
      }
    }
    assert.ok(sum / n > 5, `${r} ${sum / n}`);
  }
});
test('読み上げの 文：ふりがなは かなで・絵文字や タグは 読まない', () => {
  assert.equal(toSpeechText('{次|つぎ}の さいころ 🎲'), 'つぎのさいころ');
  assert.equal(toSpeechText('<b>青</b>の マス'), '青、のマス'.replace('、', '、'));
  assert.ok(!/[<>{}|]/.test(toSpeechText('<ruby>県<rt>けん</rt></ruby>の {名物|めいぶつ}<br>りんご')));
});
