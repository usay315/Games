#!/usr/bin/env node
// 1手ばんに かかる 秒を 測る：ロボットが 画面を さわって 12手ばん 遊ぶ（考える 時間は 0）。
// 使い方：node tools/machitore/pace.mjs ['{"pace":1.6,"cpu":"fast","scene":"short"}'] … せっていの 数だけ 順に（1つ 約1分）
// せってい：pace 0.7・1・1.6・2.6／cpu same・fast・skip／scene full・short／first true＝はじめて 遊ぶ 人（新しい 遊びの せつめいが 出る。言わなければ 2回目からの 人）。じゅんび画面の「だいたい ○分」（js/screens.js の mins）は この 数が もと
import { startServer, routeCDN } from '../pipeline/lib/server.mjs';
import { launch } from '../pipeline/lib/shots.mjs';

const cfgs = process.argv.slice(2).filter((a) => a.startsWith('{')); if (!cfgs.length) cfgs.push('{"pace":1,"cpu":"fast"}');
const { url, server } = await startServer(), b = await launch();
try {
  for (const cfg of cfgs) {
    const ctx = await b.newContext({ viewport: { width: 560, height: 320 }, hasTouch: true }); await routeCDN(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(40000);
    await p.goto(`${url}/machitore/index.html?q=low`); await p.waitForFunction(() => window.__mt?.ready);
    await p.evaluate(async (cfg) => { localStorage.setItem('machitore.settings', JSON.stringify({ guide: 'auto', ...cfg })); if (!cfg.first) { const D = (await import('./data/japan.js')).default; localStorage.setItem('machitore.feat', JSON.stringify(Object.fromEntries(['store', 'rainbow', 'cat', 'news', 'weather', 'line', 'mission', 'nori'].map((k) => [k, 1])))); localStorage.setItem('machitore.zukan', JSON.stringify({ locals: Object.fromEntries(D.events.map((e) => [`japan:${e.area}`, 1])) })); } window.__mt.go('start', { map: 'japan', opts: { years: 3, seed: 5, players: [{ char: 'yu', name: 'ユウ', human: true, quizLv: 1 }, { char: 'gaku', name: 'ガク', level: 'easy' }, { char: 'rin', name: 'リン', level: 'normal' }] } }); }, JSON.parse(cfg));
    await p.waitForSelector('[data-a="roll"]');
    const r = await p.evaluate(async () => {
      let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; // CPUの まよいも 毎回 同じに する
      const T0 = performance.now(), out = [], S = window.__mt.play.game.S; let last = T0, turn = S.turn;
      const tap = (q) => { const e = document.querySelector(q); if (!e || e.disabled || e.offsetParent === null) return false; e.click(); return true; };
      while (out.length < 12 && performance.now() - T0 < 75000) {
        await new Promise((ok) => setTimeout(ok, 40));
        const mv = document.querySelector('.act.mv');
        tap('[data-n]') || tap('[data-h]') || tap('[data-fly]') || tap('.qz .ch') || tap('.sheet .items [data-k]') || tap('.sheet.town [data-a="leave"]') || tap('[data-a="go"]') || (mv && (tap('[data-chip]') || document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })))) || tap('.act [data-a="roll"]');
        if (S.turn !== turn) { const now = performance.now(); out.push([turn, (now - last) / 1000]); last = now; turn = S.turn; }
      }
      const av = (h) => { const l = out.filter((x) => (x[0] === 0) === h).map((x) => x[1]); return (l.reduce((a, c) => a + c, 0) / l.length).toFixed(1); };
      return { human: av(true), cpu: av(false), n: out.length, max: Math.max(...out.map((x) => x[1])).toFixed(1), errors: window.__mt.errors?.length || 0 };
    });
    console.log(`${cfg}\n  人 ${r.human}秒（手の 時間は 0）・CPU ${r.cpu}秒・いちばん 長い 手ばん ${r.max}秒（${r.n}手ばん・エラー ${r.errors}）`); await ctx.close();
  }
} finally { await b.close(); server.close(); }
