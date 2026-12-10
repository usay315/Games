// ブラウザを自動で動かして、ゲーム・ライティング調整ページ・モデル一覧の画面を撮る
// ・人が毎回スマホで開かなくても、Claude が変更の前後を見比べられる（ただし最終判断は人がタブレットで）
// ・描画の回数（draw call）と三角形の数を、ゲームのコードを変えずに数える（WebGL の呼び出しを数える）
// ・この作業環境には GPU がないので、fps は参考にならない（ソフトウェアで描くため遅い）
import path from 'node:path';
import fsp from 'node:fs/promises';
import { createRequire } from 'node:module';
import { abs, rel, log, ensureDir, writeJSON, exists, list, num } from './util.mjs';
import { startServer, routeCDN } from './server.mjs';

const require = createRequire(import.meta.url);

export async function launch(opts = {}, extraArgs = []) {
  const { chromium } = require('playwright');
  const args = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...extraArgs];
  try { return await chromium.launch({ args, ...opts }); }
  catch (e) {
    // 入っている Playwright とブラウザの版がちがうとき（クラウドの作業環境）
    for (const p of ['/opt/pw-browsers/chromium', process.env.CHROMIUM_PATH].filter(Boolean)) {
      if (exists(p)) { try { return await chromium.launch({ args, executablePath: p, ...opts }); } catch {} }
    }
    throw e;
  }
}

// 描画の数を数える仕掛け（ページの最初に入れる）
export const COUNTER = `(() => {
  const S = { frames: 0, draws: 0, tris: 0, last: null, hist: [] };
  window.__gpuStats = S;
  const wrap = (proto) => {
    if (!proto) return;
    const tri = (mode, count, inst = 1) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0) * inst;
    const de = proto.drawElements, da = proto.drawArrays, dei = proto.drawElementsInstanced, dai = proto.drawArraysInstanced;
    proto.drawElements = function (m, c, t, o) { S.draws++; S.tris += tri(m, c); return de.call(this, m, c, t, o); };
    proto.drawArrays = function (m, f, c) { S.draws++; S.tris += tri(m, c); return da.call(this, m, f, c); };
    if (dei) proto.drawElementsInstanced = function (m, c, t, o, n) { S.draws++; S.tris += tri(m, c, n); return dei.call(this, m, c, t, o, n); };
    if (dai) proto.drawArraysInstanced = function (m, f, c, n) { S.draws++; S.tris += tri(m, c, n); return dai.call(this, m, f, c, n); };
  };
  wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (S.draws) { S.last = { draws: S.draws, tris: Math.round(S.tris) }; S.hist.push(S.last); if (S.hist.length > 120) S.hist.shift(); }
    S.frames++; S.draws = 0; S.tris = 0; cb(t);
  });
})();`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 撮る手順（プリセット）
const PRESETS = {
  // ゲーム：タイトル → メニュー → フリーたいせん → 1ゲーム → コート＆てんき → しあい スタート → サーブ前 → しばらく後
  // （画面の切りかえ係が入る前の版は、タイトルに試合のボタンがじかにある。コート＆てんきの画面がない版は、1ゲームで始まる。どれでも動くようにする）
  async game(page, shot) {
    await page.waitForSelector('canvas', { timeout: 60000 });
    await sleep(2500); await shot('title');
    const click = async (sel, wait = 900) => {
      const el = await page.$(sel);
      if (!el || !(await el.isVisible())) return false;
      await el.click({ force: true }); await sleep(wait); return true; // スタートのボタンは、ゆっくり大きさが変わる（止まるのを待たない）
    };
    await page.waitForSelector('#title:not(.loading)', { timeout: 60000 }).catch(() => {});
    // はじめて ひらいた ときの「はじめて？ れんしゅう してみる？」が 出たら「あとで」→ もう一度 フリーたいせん（その ひとことが ない 前の版でも 動く）
    if (await click('#startBtn')) {
      await shot('menu'); await click('[data-mode="free"]');
      if (await click('#tutNo')) await click('[data-mode="free"]');
      await shot('free');
    }
    if (await click('button[data-format="game1"]', 2500)) {
      const stage = await page.$('#stageGo');
      if (stage && (await stage.isVisible())) { await shot('stage'); await click('#stageGo', 4500); } else await sleep(2000);
      await shot('serve'); await page.keyboard.press('Space'); await sleep(1500); await shot('rally'); }
  },
  // ライティング調整ページ：ページが用意する視点を順に
  async lookdev(page, shot) {
    await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready, null, { timeout: 120000 });
    const views = await page.evaluate(() => window.__lookdev.views());
    for (const v of views) { await page.evaluate((n) => window.__lookdev.setView(n), v); await sleep(800); await shot(v); }
  },
  // モデル一覧：全部描けるまで待って1枚
  async models(page, shot) {
    await page.waitForFunction(() => window.__sheet && window.__sheet.ready, null, { timeout: 120000 });
    await sleep(500); await shot('sheet');
  },
  // 動きのシート：視点ごとにコマ割りを描き直し、シートの大きさに画面を合わせて1枚ずつ。ずれの数字は report の motion に
  async motion(page, shot) {
    await page.waitForFunction(() => window.__motion && window.__motion.ready, null, { timeout: 180000 });
    const views = await page.evaluate(() => window.__motion.views());
    for (const v of views) {
      const r = await page.evaluate((n) => window.__motion.render(n), v);
      await page.setViewportSize({ width: r.width, height: r.height });
      await sleep(300);
      await shot(v, { motion: r.results });
    }
  },
};

export async function shots({ page: pagePath, preset, out, width = 1280, height = 720, scale = 1, query = '' } = {}) {
  const { server, url } = await startServer();
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  await routeCDN(context);
  await context.addInitScript(COUNTER);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  let missing = 0; // まだ作っていない素材（404）は数えるだけ
  page.on('console', (m) => { if (m.type() !== 'error') return; if (/status of 404/.test(m.text())) missing++; else errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  const dir = abs(out || `assets/_report/shots/${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`);
  await ensureDir(dir);
  const results = [];
  const shot = async (name, extra = {}) => {
    const f = path.join(dir, `${preset}-${name}.png`);
    await page.screenshot({ path: f });
    const stats = await page.evaluate(() => window.__gpuStats && window.__gpuStats.last);
    results.push({ name, file: rel(f), stats, ...extra });
    log.ok(`${rel(f)}${stats ? `  描画 ${stats.draws}回・三角形 ${stats.tris.toLocaleString()}` : ''}`);
  };
  try {
    const target = `${url}/${pagePath}${query ? (pagePath.includes('?') ? '&' : '?') + query : ''}`;
    log.step(`開く：${target}`);
    await page.goto(target, { waitUntil: 'load', timeout: 120000 });
    await PRESETS[preset](page, shot);
  } finally {
    await browser.close();
    server.close();
  }
  const report = { page: pagePath, preset, at: new Date().toISOString(), results, errors, missing };
  if (missing) log.info(`  （見つからないファイル ${missing}件：まだ作っていない素材など）`);
  await writeJSON(path.join(dir, `${preset}-report.json`), report);
  // 見比べ用の HTML
  const html = `<!doctype html><meta charset="utf-8"><title>shots ${preset}</title><style>body{font-family:system-ui;background:#111;color:#eee;margin:16px}img{max-width:100%;border:1px solid #333}figure{margin:0 0 24px}</style>
<h1>${preset}（${report.at}）</h1>${errors.length ? `<pre style="color:#f88">${errors.join('\n')}</pre>` : ''}
${results.map((r) => `<figure><img src="${path.basename(r.file)}"><figcaption>${r.name}${r.stats ? ` — 描画 ${r.stats.draws}回・三角形 ${r.stats.tris.toLocaleString()}` : ''}</figcaption></figure>`).join('')}`;
  await fsp.writeFile(path.join(dir, `${preset}.html`), html);
  if (errors.length) { log.warn(`ページのエラー ${errors.length}件`); for (const e of errors.slice(0, 10)) log.info(`  ${e}`); }
  return report;
}

export async function cli(args) {
  const preset = args.preset || 'game';
  if (preset === 'tour') return (await import('./tour.mjs')).cli(args); // 全画面の 自動巡回（画面の 大きさ 6つ）
  const pagePath = args.page || { game: 'index.html', lookdev: 'tools/lookdev.html', models: 'tools/model-sheet.html', motion: 'tools/motion-sheet.html' }[preset];
  // lookdev は調整パネルを隠して撮る（見比べに要らない。ソフトウェア描画だとパネルの下が黒く写ることもある）
  const query = args.query ?? (preset === 'lookdev' ? 'gui=0' : '');
  const r = await shots({ page: pagePath, preset, out: args.out, width: num(args.width, 1280), height: num(args.height, 720), scale: num(args.scale, 1), query });
  if (r.errors.some((e) => e.startsWith('pageerror'))) process.exitCode = 1;
  return r;
}
