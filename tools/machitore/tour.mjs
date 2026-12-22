// まちトレ！の 画面の 自動巡回：タイトル → マップ → じゅんび → ずかん → クイズ → 遊ぶ → けっさん → けっか を、画面の 大きさ 6つで じっさいに さわって 撮る
//   node tools/machitore/tour.mjs [--only ipad-land,phone-port] [--map japan|world] [--out フォルダ]
// ・見る こと：ボタンが 画面の 外・重なり・上に 物・小さい ボタン・文字の 切れ・ふりがなの ない むずかしい 漢字・エラー・描く 回数と 三角形
// ・検査の 中身（audit）は テニスの 巡回（tools/pipeline/lib/tour.mjs）と 同じ もの。6つを 2つずつ 同時に 進めて、1分ほど
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer, routeCDN } from '../pipeline/lib/server.mjs';
import { launch } from '../pipeline/lib/shots.mjs';
import { VIEWPORTS, TAP_MIN, audit } from '../pipeline/lib/tour.mjs';
import { KANJI_G1, KANJI_G2 } from '../pipeline/lib/kanji.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'assets/_report/machitore'))), only = arg('only', '')?.split(',').filter(Boolean);
const LIMIT = { calls: 180, triangles: 400000 }; // 1コマに 描く 量の めやす

// ふりがな（ruby）の ない 漢字を さがす（ページの 中で 動く）
const bareKanji = (ok) => { const s = new Set(ok), out = {}, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const p = n.parentElement; if (!p || p.closest('script,style,noscript,ruby,.adult,.cap') || !p.getClientRects().length) continue; for (const c of n.textContent) if (/[\u4e00-\u9fff]/.test(c) && !s.has(c)) out[c] = n.textContent.trim().slice(0, 24); } return out; };

async function visit(b, url, vp, map) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: vp.touch, isMobile: !!vp.mobile, reducedMotion: 'reduce' }); await routeCDN(ctx);
  const p = await ctx.newPage(), rows = [], errors = []; p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(String(e.message))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => { localStorage.setItem('machitore.zukan', JSON.stringify({ towns: { 'japan:sapporo': 3, 'japan:aomori': 2 }, shops: {}, marks: { 'japan:himeji': 1, 'world:paris': 1 }, wins: 2, plays: 5 })); localStorage.setItem('machitore.settings', JSON.stringify({ pace: 1.6, cpu: 'fast', guide: 'auto' })); });
  await p.goto(`${url}/machitore/index.html?q=low&speed=60`); await p.waitForFunction('window.__mt?.ready', null, { timeout: 60000 });
  const go = (k, a) => p.evaluate(([k, a]) => { window.__mt.go(k, a); }, [k, a]), tap = (q) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) throw new Error(`ない：${q}`); e.click(); }, q), wait = (ms) => p.waitForTimeout(ms);
  const shot = async (name) => {
    await wait(260); await p.screenshot({ path: path.join(OUT, `${vp.id}-${name}.png`) });
    await p.evaluate(() => { const l = [...document.querySelectorAll('#panel .sheet')]; l.at(-1)?.classList.add('overlay'); });
    const a = await p.evaluate(audit, { okStr: [], tap: TAP_MIN }), k = await p.evaluate(bareKanji, [...KANJI_G1, ...KANJI_G2, ...'億兆']);
    await p.evaluate(() => document.querySelectorAll('.overlay').forEach((e) => e.classList.remove('overlay')));
    const r = await p.evaluate(() => { const i = window.__mt.play?.stage.renderer.info.render; return i ? { calls: i.calls, triangles: i.triangles } : null; });
    rows.push({ screen: name, ...a, kanji: k, render: r });
  };
  try {
    await shot('01-title'); await go('mode'); await shot('02-mode'); await tap('[data-m="part"]'); await p.waitForSelector('[data-r]'); await shot('03-part'); await tap('[data-go]'); await tap(`[data-m="${map}"]`); await p.waitForSelector('[data-start]'); await shot('04-setup');
    await tap('[data-face]'); await shot('05-face'); await tap('.faces [data-c="mio"]'); await go('zukan'); await p.waitForSelector('[data-t]'); await shot('06-zukan'); await tap('[data-t="aomori"]'); await shot('07-zukan-town'); await tap('.sheet button'); await tap('[data-lm="himeji"]'); await shot('07b-zukan-photo'); await tap('.sheet button'); await tap('[data-lm="tokyo"]'); await shot('07c-zukan-nophoto'); await tap('.sheet button'); await go('how'); await shot('08-how'); await go('opt'); await shot('09-option');
    await go('train'); await shot('10-train'); await tap('[data-start]'); await p.waitForSelector('.qz .ch'); await shot('11-quiz'); await tap('.qz .ch'); await p.waitForSelector('[data-n]'); await shot('12-answer'); await p.evaluate(() => { document.querySelector('#panel').innerHTML = ''; });
    // けっさんの 直前まで 頭脳だけで 進めて、「つづきから」で 入る（保存と 再開も 確かめる）
    await p.evaluate(async (map) => {
      const [{ createGame }, { choose }, D] = await Promise.all([import('./js/engine.js'), import('./js/cpu.js'), import(`./data/${map}.js`)]);
      const g = createGame(D.default, { seed: 12, years: 1, players: [{ char: 'yu', name: 'ユウ', human: true, quizLv: 1 }, { char: 'gaku', name: 'ガク', level: 'easy' }, { char: 'rin', name: 'リン' }, { char: 'king', name: 'キング', level: 'hard' }]});
      while (!(g.S.month === 3 && g.S.turn === 0 && g.S.phase === 'roll')) g.apply(choose(g)); localStorage.setItem('machitore.save', JSON.stringify(g.S));
    }, map);
    await go('title'); await shot('13-title-saved'); await go('resume'); await p.waitForSelector('[data-a="roll"]', { timeout: 40000 }); await shot('14-roll');
    await tap('[data-t="menu"]'); await shot('15-menu'); await tap('.sheet [data-x]');
    await p.evaluate((map) => { const { stage } = window.__mt.play, m = stage.markOf(map === 'world' ? 'cairo' : 'himeji'); stage.look(m.frame.p, { now: true }); }, map); await wait(200); await p.evaluate((map) => { const { stage } = window.__mt.play, m = stage.markOf(map === 'world' ? 'cairo' : 'himeji'), q = stage.project(m.frame, 1); stage.ui.onTap(q.x, q.y); }, map); await p.waitForSelector('.sheet.lm'); await shot('15b-landmark'); await tap('.sheet [data-x]');
    await tap('.pl'); await shot('16-player'); await tap('.sheet [data-x]'); await tap('[data-a="bag"]'); await shot('17-bag'); await tap('.sheet [data-x]'); await wait(150);
    await tap('[data-a="roll"]'); await p.waitForSelector('[data-a="go"]'); await wait(500); await shot('18-move');
    const seen = {}; const t0 = Date.now();
    while (Date.now() - t0 < 45000) { // あとは 出て きた ものに 答えて、けっかまで
      const s = await p.evaluate(() => { const v = (q) => { const e = document.querySelector(q); return e && !e.disabled && e.offsetParent !== null; }; return v('.winner') ? 'over' : v('[data-n]') ? 'next' : v('.qz .ch') ? 'quiz' : v('.sheet.town') ? 'town' : v('[data-a="go"]') || v('.act.mv') ? 'move' : v('.act [data-a="roll"]') ? 'roll' : v('.sheet .foot .btn') || v('.sheet .btn.big') ? 'ok' : v('.sheet .btn') ? 'other' : null; });
      if (!s) { await wait(60); continue; }
      const name = s === 'ok' ? ((await p.evaluate(() => document.querySelector('.sheet h2')?.textContent || '')).includes('けっさん') ? 'settle' : 'rank') : s; if (['town', 'settle', 'rank', 'over'].includes(name) && !seen[name]) { seen[name] = 1; if (name !== 'over') await wait(350); await shot({ town: '19-town', settle: '20-settle', rank: '21-rank', over: '22-result' }[name]); }
      if (s === 'over') break;
      await p.evaluate((s) => { const c = (q) => document.querySelector(q)?.click(); if (s === 'move') { const g = document.querySelector('[data-a="go"]'); if (!g.disabled) g.click(); else if (document.querySelector('[data-chip]')) c('[data-chip]'); else { const { game } = window.__mt.play; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); void game; } } else c({ next: '[data-n]', quiz: '.qz .ch', town: '.sheet.town [data-a="leave"], .sheet.town [data-a="close"]', roll: '.act [data-a="roll"]', ok: '.sheet .foot .btn, .sheet .btn.big', other: '.sheet .btn' }[s]); }, s); await wait(60);
    }
    for (const n of ['settle', 'rank', 'over']) if (!seen[n]) errors.push(`画面に 着かなかった：${n}`);
  } catch (e) { errors.push(String(e.message).split('\n')[0]); await p.screenshot({ path: path.join(OUT, `${vp.id}-99-error.png`) }); }
  errors.push(...(await p.evaluate('window.__mt?.errors || []').catch(() => []))); await ctx.close(); return { vp, rows, errors: [...new Set(errors)] };
}

const { url, server } = await startServer(), t0 = Date.now(); fs.mkdirSync(OUT, { recursive: true });
const list = VIEWPORTS.filter((v) => !only.length || only.includes(v.id)), res = [], b = await launch(), q = list.map((v, i) => [v, arg('map', i % 2 ? 'world' : 'japan')]);
await Promise.all([0, 1].map(async () => { while (q.length) { const [v, m] = q.shift(); res.push(await visit(b, url, v, m)); } })); await b.close(); server.close();
let bad = 0; const md = ['# まちトレ！ 画面の 巡回', ''];
for (const r of list.map((v) => res.find((x) => x.vp === v))) {
  const L = []; for (const e of r.errors) L.push(`エラー：${e}`);
  for (const s of r.rows) { for (const k of ['outside', 'overlap', 'covered', 'overflow', 'textOutside', 'small']) for (const x of s[k]) if (!(k === 'covered' && /^div\.row /.test(x.by))) L.push(`${s.screen} ${{ outside: '画面の 外', overlap: '重なり', covered: '上に 物', overflow: '文字が 切れる', textOutside: '文字が 外', small: '小さい' }[k]}：${JSON.stringify(x)}`); for (const [c, t] of Object.entries(s.kanji)) L.push(`${s.screen} ふりがななし：${c}「${t}」`); if (s.render && (s.render.calls > LIMIT.calls || s.render.triangles > LIMIT.triangles)) L.push(`${s.screen} 描く 量：${JSON.stringify(s.render)}`); }
  const u = [...new Set(L)], mx = r.rows.reduce((m, s) => (s.render ? [Math.max(m[0], s.render.calls), Math.max(m[1], s.render.triangles)] : m), [0, 0]); bad += u.length; md.push(`## ${r.vp.name}（${r.rows.length}画面・最大 ${mx[0]}回・${Math.round(mx[1] / 1000)}千三角形）`, ...(u.length ? u.map((x) => `- ${x}`) : ['- 気になる ところ なし']), '');
}
fs.writeFileSync(path.join(OUT, 'tour.md'), md.join('\n')); console.log(md.join('\n')); console.log(`${bad ? `気になる ところ ${bad}` : 'ぜんぶ よし'}・${((Date.now() - t0) / 1000).toFixed(0)}秒・${path.relative(ROOT, OUT)}`); process.exit(bad ? 1 : 0);
