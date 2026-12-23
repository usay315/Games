// 重さの ベンチ（docs/quality-up.md の VS-0）：ゲームを ?bench=1 で 開いて、おなじ 試合を 自動で 回す
// ・ゲームの js/perf.js が 数えた 数（描く 回数・三角形・GPU の 絵の 量・1コマの 時間）を 表に する
// ・この 作業環境は GPU が ないので、fps・1コマの 時間は 参考に ならない。くらべに 使うのは 描く 回数・三角形・GPU の 絵の 量
//   ほんとうの 速さは、人が iPad で index.html?bench=1 を 開いて「コピー」した 数字で 見る
import path from 'node:path';
import fsp from 'node:fs/promises';
import { abs, rel, log, ensureDir, list, num } from './util.mjs';
import { startServer, routeCDN } from './server.mjs';
import { launch } from './shots.mjs';

export const SIZES = {
  'ipad-mini': { width: 1133, height: 744, dpr: 2, touch: true },
  ipad: { width: 1180, height: 820, dpr: 2, touch: true },
  phone: { width: 844, height: 390, dpr: 3, touch: true, mobile: true },
  pc: { width: 1440, height: 900, dpr: 1, touch: false },
};
export const TIERS = ['high', 'normal', 'light', 'off', 'lowest'];

// 1つの 画質で ベンチを 1回。もどり値：js/perf.js の summary() と report()
export async function runBench(
  browser,
  url,
  { quality, size = 'ipad-mini', secs = 10, timeout = 900, shot = null, query = '' } = {},
) {
  const S = SIZES[size] || SIZES['ipad-mini'];
  const context = await browser.newContext({
    viewport: { width: S.width, height: S.height },
    deviceScaleFactor: S.dpr,
    hasTouch: S.touch,
    isMobile: !!S.mobile,
  });
  await routeCDN(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  try {
    const q = new URLSearchParams({ bench: '1', secs: String(secs) });
    if (quality) q.set('quality', quality);
    for (const [k, v] of new URLSearchParams(query)) q.set(k, v); // --query ktx2=0 など（くらべる ため。VS-1d）
    await page.goto(`${url}/index.html?${q}`, { waitUntil: 'load', timeout: timeout * 1000 });
    await page.waitForFunction(() => window.__perf?.bench?.done, null, { timeout: timeout * 1000, polling: 1000 });
    const out = await page.evaluate(() => ({ summary: window.__perf.summary(), report: window.__perf.bench.result }));
    // 撮る のが おそくても（GPU の ない 箱の 高い 画質）、はかった 数字は のこす
    if (shot) {
      await page
        .screenshot({ path: shot, timeout: 120000 })
        .catch((e) => errors.push(`screenshot: ${e.message.split('\n')[0]}`));
    }
    return { ...out, errors };
  } finally {
    await context.close();
  }
}

const row = (q, s) => {
  const m = s.scenes['試合'] || {};
  return `| ${q} | ${s.tier} | ${s.ratio} | ${s.size} | ${m.draws ?? '-'} | ${m.tris ? `${(m.tris / 10000).toFixed(1)}万` : '-'} | ${s.texMB}MB | ${s.rbMB}MB | ${s.peakMB}MB | ${m.frames ?? '-'} | ${m.p50 ?? '-'}ms |`;
};

export async function cli(args) {
  const tiers = list(args.quality, ['light']);
  const qs = tiers.includes('all') ? TIERS : tiers;
  for (const q of qs) if (!TIERS.includes(q)) throw new Error(`画質は ${TIERS.join('・')}・all の どれか（${q}）`);
  const size = args.size && args.size !== true ? String(args.size) : 'ipad-mini';
  if (!SIZES[size]) throw new Error(`大きさは ${Object.keys(SIZES).join('・')} の どれか（${size}）`);
  const secs = num(args.secs, 10);
  const dir = await ensureDir(
    abs(
      args.out && args.out !== true
        ? args.out
        : `assets/_report/perf/${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`,
    ),
  );
  const { server, url } = await startServer();
  const browser = await launch();
  const rows = [];
  const reports = [];
  let bad = 0;
  try {
    for (const q of qs) {
      log.info(`▶ ${q}（${size}・${secs}秒）`);
      let r;
      try {
        r = await runBench(browser, url, {
          quality: q,
          size,
          secs,
          timeout: num(args.timeout, 900),
          shot: path.join(dir, `${q}.png`),
          query: args.query && args.query !== true ? String(args.query) : '',
        });
      } catch (e) {
        bad++;
        log.err(`${q}：${e.message.split('\n')[0]}`);
        rows.push(`| ${q} | うまく はかれなかった（${e.message.split('\n')[0].slice(0, 80)}） ||||||||||`);
        continue;
      }
      rows.push(row(q, r.summary));
      reports.push(
        `## ${q}\n\n\`\`\`\n${r.report}\n\`\`\`\n${r.errors.length ? `\nエラー：\n${r.errors.map((e) => `- ${e}`).join('\n')}\n` : ''}`,
      );
      const m = r.summary.scenes['試合'] || {};
      if (r.errors.some((e) => e.startsWith('pageerror'))) bad++;
      log.ok(
        `${q}：描く ${m.draws}回・三角形 ${m.tris}・GPU の 絵 ${r.summary.texMB}MB（ほか ${r.summary.rbMB}MB・いちばん 多い とき ${r.summary.peakMB}MB）・${m.frames}コマ${r.errors.length ? `・エラー ${r.errors.length}` : ''}`,
      );
    }
  } finally {
    await browser.close();
    server.close();
  }
  const md = [
    `# 重さの ベンチ（${new Date().toLocaleString('ja-JP')}・${size}${args.query && args.query !== true ? `・?${args.query}` : ''}）`,
    '',
    'この 作業環境は GPU が ないので、fps・1コマの 時間は 参考に ならない。くらべるのは 描く 回数・三角形・GPU の 絵の 量。',
    '',
    '| 画質 | 名前 | 細かさ | 描く 画素 | 描く 回数 | 三角形 | GPU の 絵 | ほかの 描き先 | いちばん 多い とき | はかった コマ | 1コマ（参考） |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    ...reports,
  ].join('\n');
  await fsp.writeFile(path.join(dir, 'perf.md'), md);
  log.ok(`表：${rel(path.join(dir, 'perf.md'))}`);
  if (bad) process.exitCode = 1;
}
