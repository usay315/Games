// アイコン（ホーム画面・タブ）：ゲームのロゴ（js/logo.js の SVG）を、ブラウザで撮って PNG にする
// ・手作業なし。ゲームの名前（js/config.js の CONFIG.ui）やロゴを変えたら、もう一度 build（同じなら飛ばす）
// ・文字は assets/fonts/display.woff2（font.display）。先にフォントを作っておく
import path from 'node:path';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { abs, log, exists, ensureDir, fmtBytes, addCredit } from './util.mjs';
import { startServer } from './server.mjs';
import { launch } from './shots.mjs';

// 出す場所：out の「-512」を、それぞれの大きさにかえる（assets/icons/icon-512.png → icon-180.png …）
export const iconPath = (a, size) => a.out.replace(/-\d+(\.png)$/, `-${size}$1`);

export async function buildIcon(m, a, opts = {}, state = {}) {
  const s = a.source || {};
  const sizes = a.sizes || [180, 192, 512];
  const files = [s.logo || 'js/logo.js', s.config || 'js/config.js', s.font || 'assets/fonts/display.woff2'];
  for (const f of files) {
    if (!exists(abs(f))) throw new Error(`${a.id}：${f} がない（フォントは先に build font.display）`);
  }
  const h = crypto.createHash('md5');
  for (const f of files) h.update(await fsp.readFile(abs(f)));
  h.update(sizes.join(','));
  const key = h.digest('hex').slice(0, 12);
  if (opts.dryRun) {
    log.info(`[dry-run] ${a.id}: ${files[0]} のロゴ → ${sizes.map((z) => iconPath(a, z)).join('・')}`);
    return { dryRun: true };
  }
  if (state[a.id]?.key === key && sizes.every((z) => exists(abs(iconPath(a, z)))) && !opts.force) {
    log.info(`  ${a.id}：作りずみ（ロゴ・名前の変更なし）`);
    return { skipped: true };
  }

  const { server, url } = await startServer();
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
    await page.goto(`${url}/${files[1]}`); // 同じ場所（オリジン）のページにしてから中身を入れる（about:blank からは js を import できない）
    // ゲームと同じフォント・同じロゴの関数で描く（名前は CONFIG.ui）
    await page.setContent(`<!doctype html><html><head><style>
      @font-face { font-family: 'Dela Gothic One'; src: url('${url}/${files[2]}') format('woff2'); }
      html, body { margin: 0; background: transparent; } #i svg { display: block; width: 512px; height: 512px; }
      </style></head><body><div id="i"></div></body></html>`);
    await page.evaluate(
      async ({ logo, config }) => {
        const { logoSVG } = await import(logo);
        const { CONFIG } = await import(config);
        document.getElementById('i').innerHTML = logoSVG({ ...CONFIG.ui, mode: 'icon', id: 'ic' });
        await document.fonts.load("100px 'Dela Gothic One'", CONFIG.ui.short || CONFIG.ui.title);
        await document.fonts.ready;
      },
      { logo: `${url}/${files[0]}`, config: `${url}/${files[1]}` },
    );
    const big = await page.locator('#i svg').screenshot({ type: 'png' });
    const out = [];
    for (const z of sizes) {
      const p = abs(iconPath(a, z));
      await ensureDir(path.dirname(p));
      // 角は端末が丸くするので四角いまま。すき通しなし（iPad は透明を黒にする）
      await sharp(big)
        .resize(z, z)
        .flatten({ background: '#25306b' })
        .png({ compressionLevel: 9, palette: z <= 192 })
        .toFile(p);
      out.push(`${z}px ${fmtBytes((await fsp.stat(p)).size)}`);
    }
    state[a.id] = { key, at: new Date().toISOString(), sizes };
    log.ok(`${a.id}：${out.join('・')}`);
    for (const z of sizes) {
      await addCredit({
        file: iconPath(a, z),
        source: 'このゲームのロゴ（js/logo.js の SVG をブラウザで撮った）',
        author: '',
        license: '—',
        note: '文字は Dela Gothic One（SIL OFL 1.1）',
      });
    }
    return { sizes };
  } finally {
    await browser.close();
    server.close();
  }
}
