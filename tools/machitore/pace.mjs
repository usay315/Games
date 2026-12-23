#!/usr/bin/env node
// 1手ばんにかかる秒を測る：ロボットが画面をさわって遊ぶ（考える時間は 0）。秒はゲームの中の時計（?turbo=1）なので、この機械の速さによらない（20コマ/秒より速い端末と同じ）
// 使い方：node tools/machitore/pace.mjs ['{"pace":1.6,"cpu":"fast","scene":"short"}' …] [--seeds 5,6,7] [--turns 24] [--why]
//   せっていの数だけ順に。たね（--seeds）は同時に 3つまで（1つのたねだけだと、たまたまの出来事で 2秒くらいずれる）・--why：何に何秒かかったか
// せってい：pace 0.7・1・1.6・2.6／cpu same・fast・skip／scene full・short／first true＝はじめて遊ぶ人（新しい遊びのせつめいが出る。言わなければ 2回目からの人）。じゅんび画面の「だいたい○分」（js/screens.js の mins）はこの数がもと
import { startServer, routeCDN } from '../pipeline/lib/server.mjs';
import { launch } from '../pipeline/lib/shots.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? d : process.argv[i + 1];
};
const cfgs = process.argv.slice(2).filter((a) => a.startsWith('{'));
const seeds = String(arg('seeds', '5,6,7')).split(',').map(Number);
const TURNS = +arg('turns', 24);
const WHY = process.argv.includes('--why');
if (!cfgs.length) cfgs.push('{"pace":1,"cpu":"fast"}');
const { url, server } = await startServer();
const b = await launch();
async function one(cfg, seed) {
  const ctx = await b.newContext({ viewport: { width: 560, height: 320 }, hasTouch: true });
  await routeCDN(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  await p.goto(`${url}/machitore/index.html?q=low&turbo=1`);
  await p.waitForFunction(() => window.__mt?.ready);
  await p.evaluate(
    async ({ cfg, seed }) => {
      const { CONFIG } = await import('./js/config.js');
      localStorage.setItem('machitore.settings', JSON.stringify({ guide: 'auto', ...cfg }));
      if (!cfg.first) {
        const mapData = (await import('./data/japan.js')).default;
        localStorage.setItem(
          'machitore.feat',
          JSON.stringify(
            Object.fromEntries([...CONFIG.features, 'mission', 'nori', 'janken', 'rock'].map((k) => [k, 1])),
          ),
        );
        localStorage.setItem(
          'machitore.seen',
          JSON.stringify(
            Object.fromEntries(
              ['roll', 'plus', 'minus', 'capsule', 'quiz', 'happen', 'onsen', 'airport'].map((k) => [k, 1]),
            ),
          ),
        );
        localStorage.setItem(
          'machitore.zukan',
          JSON.stringify({ plays: 1, locals: Object.fromEntries(mapData.events.map((e) => [`japan:${e.area}`, 1])) }),
        );
      }
      window.__mt.go('start', {
        map: 'japan',
        opts: {
          years: 3,
          seed,
          ...(cfg.first ? { feat: 0 } : {}),
          players: [
            { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
            { char: 'gaku', name: 'ガク', level: 'easy' },
            { char: 'rin', name: 'リン', level: 'normal' },
          ],
        },
      });
    },
    { cfg, seed },
  );
  await p.waitForSelector('[data-a="roll"]');
  const r = await p.evaluate(
    async ({ seed, TURNS }) => {
      let sd = seed + 2;
      Math.random = () => {
        sd = (sd * 16807) % 2147483647;
        return sd / 2147483647;
      }; // CPUのまよいも毎回同じにする
      const T0 = performance.now();
      const now_ = () => window.__mt.play.stage.stats.t;
      const out = [];
      const tr = [];
      const G = window.__mt.play;
      const state = G.game.state;
      G.trace = tr;
      let last = now_();
      let turn = state.turn;
      let from = 0;
      const why = {};
      const tap = (q) => {
        const e = document.querySelector(q);
        if (!e || e.disabled || e.offsetParent === null) return false;
        e.click();
        return true;
      };
      while (out.length < TURNS && performance.now() - T0 < 75000) {
        await new Promise((ok) => setTimeout(ok, 0));
        const mv = document.querySelector('.act.mv');
        tap('[data-n]') ||
          tap('[data-h]') ||
          tap('[data-fly]') ||
          tap('.qz .ch') ||
          tap('.sheet .items [data-k]') ||
          tap('.sheet.town [data-a="leave"]') ||
          tap('[data-a="go"]') ||
          (mv && (tap('[data-chip]') || document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })))) ||
          tap('.act [data-a="roll"]');
        if (state.turn !== turn) {
          const now = now_();
          out.push([turn, now - last]);
          if (turn === 0) {
            for (const [k, , ms] of tr.slice(from)) {
              (why[k] ||= [0, 0])[0]++;
              why[k][1] += ms;
            }
          }
          from = tr.length;
          last = now;
          turn = state.turn;
        }
      }
      return { out, why, errors: window.__mt.errors?.length || 0 };
    },
    { seed, TURNS },
  );
  await ctx.close();
  return r;
}
try {
  for (const c of cfgs) {
    const cfg = JSON.parse(c);
    const rs = [];
    for (let i = 0; i < seeds.length; i += 3) {
      rs.push(...(await Promise.all(seeds.slice(i, i + 3).map((s) => one(cfg, s)))));
    }
    const all = rs.flatMap((r) => r.out);
    const of = (h) =>
      all
        .filter((x) => (x[0] === 0) === h)
        .map((x) => x[1])
        .sort((a, b) => a - b);
    const av = (l) => (l.reduce((a, x) => a + x, 0) / Math.max(1, l.length)).toFixed(1);
    const happenings = of(true);
    const C = of(false);
    console.log(
      `${c}\n  人 ${av(happenings)}秒（まん中 ${happenings[happenings.length >> 1]?.toFixed(1)}・手の 時間は 0）・CPU ${av(C)}秒・いちばん 長い 手ばん ${Math.max(...all.map((x) => x[1])).toFixed(1)}秒（人 ${happenings.length}手ばん・CPU ${C.length}手ばん・エラー ${rs.reduce((n, r) => n + r.errors, 0)}）`,
    );
    if (WHY) {
      const w = {};
      for (const r of rs) {
        for (const [k, [n, ms]] of Object.entries(r.why)) {
          (w[k] ||= [0, 0])[0] += n;
          w[k][1] += ms;
        }
      }
      console.log(
        Object.entries(w)
          .sort((a, b) => b[1][1] - a[1][1])
          .slice(0, 26)
          .map(
            ([k, [n, ms]]) =>
              `    ${(ms / happenings.length).toFixed(2)}秒/手ばん　${k}（${n}回・1回 ${(ms / n).toFixed(2)}秒）`,
          )
          .join('\n'),
      );
    }
  }
} finally {
  await b.close();
  server.close();
}
