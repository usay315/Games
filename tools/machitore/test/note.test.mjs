// 自由研究ノート・はやさしらべの計算・遊びのようす（子どもテストの数）
import test from 'node:test';
import assert from 'node:assert/strict';
import './fake-storage.mjs';
import { CONFIG } from '../../../machitore/js/config.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import * as pf from '../../../machitore/js/save/profile.js';
import * as sp from '../../../machitore/js/scene/speed-test.js';
import * as wt from '../../../machitore/js/play/play-log.js';
import { notebookPages, questionSeeds, visitedMap } from '../../../machitore/js/ui/study-note.js';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';
import { readGame } from '../lib/files.mjs';
const maps = { japan, world };
const geo = Object.fromEntries(['japan', 'world'].map((m) => [m, JSON.parse(readGame(`data/geo-${m}.json`))]));
const game = (m, seed, n = 2) => {
  const g = createGame(maps[m], {
    seed,
    years: 1,
    players: ['yu', 'rin', 'gaku', 'king'].slice(0, n).map((char, i) => ({ char, name: `P${i}`, human: i < 2 })),
  });
  while (g.state.phase !== 'over') {
    for (const e of g.apply(chooseAction(g))) if (e.type === 'buy' && e.p < 2) g.hear(e.p, e.shop);
  }
  return g;
};

test('はやさ しらべ：平均と おそい ときの 回数・よい／ふつう／おそい', () => {
  const s = sp.summarizeFrames(Array(120).fill(1000 / 60));
  assert.deepEqual([s.fps, s.low, s.n], [60, 60, 120]);
  assert.equal(sp.gradeOf(s), 'good');
  const j = sp.summarizeFrames([...Array(95).fill(1000 / 60), ...Array(5).fill(100)]);
  assert.equal(j.low, 10);
  assert.ok(j.fps < 50);
  assert.equal(sp.gradeOf(j), 'ok', '平均は よくても、ひっかかりが あれば ◎に しない');
  assert.equal(sp.gradeOf(sp.summarizeFrames(Array(50).fill(50))), 'slow');
  assert.deepEqual(sp.summarizeFrames([]), { fps: 0, low: 0, n: 0 });
  assert.equal(
    sp.SPEED_PARTS.reduce((n, p) => n + p[3], 0),
    10000,
    'ぜんぶで 10びょう',
  );
  for (const m of ['japan', 'world']) {
    const g = createGame(maps[m], { seed: 11, players: [{ char: 'yu', name: 'a' }] });
    g.apply({ type: 'start' });
    const w = sp.walkPath(g.board, g.state.players[0].at, 60);
    assert.ok(w.length >= 24, `${m} の 道が みじかい：${w.length}`);
    assert.equal(new Set(w).size, w.length);
    let a = g.state.players[0].at;
    for (const n of w) {
      assert.ok(g.board.nodes[a].to.some((x) => x.n === n));
      a = n;
    }
  }
  const r = {
    d: '2026-12-23',
    map: 'japan',
    res: { dice: s, go: j, map: s },
    gfx: { dpr: 2, shadow: true },
    draw: [166, 514581],
    size: [1180, 820],
    dpr: 2,
  };
  const t = sp.speedText(r);
  assert.match(t, /移動：1びょうに \d+回・おそい とき 10回/);
  assert.ok(!/[{|}]/.test(t));
  assert.match(t, /51万三角形/);
});
test('遊びの ようす：数え方・読まずに とじた 数・さいきんの 5回だけ・つづきは 同じ 1回', () => {
  const g = createGame(maps.japan, {
    seed: 5,
    years: 1,
    players: [
      { char: 'yu', name: 'ユウ', human: true },
      { char: 'rin', name: 'リン' },
    ],
  });
  const state = g.state;
  g.apply({ type: 'start' });
  const w = wt.createPlayLog(state);
  for (const s of [50, 60, 40, 5]) {
    w.turn(0, state);
    w.act(0, (s / 2) * 1000);
    w.act(0, (s / 2) * 1000);
    w.end();
  }
  assert.deepEqual(w.data.p[0].first, [50, 60, 40], 'さいしょの 3手だけ');
  assert.equal(w.data.p[0].turns, 4);
  w.turn(1, state);
  w.end();
  assert.equal(w.data.p[1].turns, 0, 'CPUは 数えない');
  w.act(0, 9e6);
  assert.ok(w.data.p[0].sec <= 155 + wt.MAX_STEP_SECONDS, '席を 立った 時間は 3分まで');
  w.hear(0, 0);
  w.shut(800);
  w.hear(0, 1000);
  w.hear(0, 6000);
  w.shut(9000);
  assert.deepEqual([w.data.p[0].why, w.data.p[0].fast, w.data.p[0].read], [3, 1, 8.8]);
  w.shut(99999);
  assert.equal(w.data.p[0].read, 8.8);
  w.note(true);
  w.note(true);
  w.goal();
  w.goal();
  w.data.months = 12;
  w.put();
  const again = wt.createPlayLog(state);
  assert.equal(again.data.p[0].why, 3, 'つづきから でも 同じ きろく');
  assert.equal(wt.playLogs().length, 1);
  const A = wt.advise(w.data);
  const by = (i) => A.find((x) => x.icon === i);
  assert.equal(by('🚩').ok, false);
  assert.match(by('🚩').todo, /ちかい/);
  assert.equal(by('🎲').ok, false);
  assert.equal(by('💡').ok, true);
  assert.equal(by('📌').ok, false);
  assert.ok(!/[{|}]/.test(wt.playLogText(w.data)));
  for (let i = 0; i < 8; i++) {
    const h = createGame(maps.japan, { seed: 100 + i, players: [{ char: 'yu', name: 'a', human: true }] });
    wt.createPlayLog(h.state).put();
  }
  assert.equal(wt.playLogs().length, wt.LOGS_KEPT);
  const n = JSON.stringify(wt.playLogs());
  wt.createPlayLog(createGame(maps.japan, { seed: 999, players: [{ char: 'yu', name: 'a', human: true }] }).state, {
    save: false,
  }).put();
  assert.equal(JSON.stringify(wt.playLogs()), n, 'れんしゅうは のこさない');
  assert.ok(CONFIG.playLog.goal[0] < CONFIG.playLog.goal[1]);
});
test('遊びの ようす・はやさ しらべは、どこにも 送らない', () => {
  for (const f of ['js/scene/speed-test.js', 'js/play/play-log.js', 'js/ui/study-note.js']) {
    assert.ok(!/fetch\(|XMLHttp|sendBeacon|WebSocket|https?:/.test(readGame(f)), f);
  }
});
test('自由研究ノート：5つの しおり・白地図・たしかめる 紙が 1さつに なる・ページの 数が 合う', async () => {
  const L = [game('japan', 1), game('world', 2, 4), game('japan', 3), game('world', 4), game('japan', 5)].map((g) =>
    pf.tripRecord(g, new Date(2026, 7, 1)),
  );
  const P = notebookPages(L, maps, geo, { maps: ['japan', 'world'] });
  assert.equal(P.length, 9);
  P.forEach((h, i) => {
    assert.match(h, /^<div class="paper/);
    assert.ok(h.includes(`${i + 1}／9ページ`), `${i + 1}ページ`);
  });
  assert.match(P[0], /もくじ/);
  assert.match(P[8], /本当だった/);
  assert.equal(notebookPages(L.slice(0, 1), maps, geo).length, 3);
  const s = questionSeeds(L, maps);
  assert.equal(s.length, 4);
  assert.equal(new Set(s.map((x) => x.town)).size, 4, 'まちが かさならない');
  assert.ok(new Set(s.map((x) => x.kind)).size >= 3);
  const one = L.filter((t) => t.map === 'japan');
  const m = visitedMap(maps.japan, geo.japan, one);
  assert.equal(m.n, new Set(one.flatMap((t) => t.p.filter((p) => p.h).flatMap((p) => p.a))).size);
  assert.equal(m.all, 47);
  const none = structuredClone(L[0]);
  for (const p of none.p) p.y = [];
  assert.match(notebookPages([none], maps, geo).at(-1), /「なぜ ここ？」を おすと/, '話を 聞いて いない とき');
});
