// まちトレ！の絵と文字を作る：node tools/machitore/assets.mjs [fonts|faces|landmarks|flags|icons]（なにも書かないとぜんぶ）
// ・fonts：machitore の文に出る文字だけにしぼったフォント（元はテニスゲームと同じ OFL のフォント）
// ・faces：3Dモデル（assets/models/chars）から顔の絵・landmarks：手づくりの 3D（js/landmarks3d.js）から「写真」・flags：国旗（flag-icons・MIT）から使う分だけ・icons：ホーム画面のアイコン
import path from 'node:path';
import fsp from 'node:fs/promises';
import { REPO, abs, addCredit, loadManifest, log } from '../pipeline/lib/util.mjs';
import { buildFont } from '../pipeline/lib/fonts.mjs';
import { launch } from '../pipeline/lib/shots.mjs';
import { startServer, routeCDN } from '../pipeline/lib/server.mjs';
import { scriptFiles } from './lib/files.mjs';

const M = 'machitore';
const pipe = await loadManifest();
const src = (id) => {
  return pipe.assets.find((a) => a.id === id);
};
async function fonts() {
  const all = [`${M}/index.html`, ...[...scriptFiles('js'), ...scriptFiles('data')].map((f) => `${M}/${f}`)];
  for (const [out, id, from, extra] of [
    [
      'display',
      'font.display',
      [
        `${M}/js/config.js`,
        `${M}/js/play/play.js`,
        ...scriptFiles('js/ui/screens').map((f) => `${M}/${f}`),
        `${M}/data/*.js`,
      ],
      '0123456789＋−×％',
    ],
    ['head', 'font.head', all, '①②③④'],
    ['body', 'font.body', all, '①②③④'],
  ]) {
    const a = src(id);
    await buildFont(
      pipe,
      {
        id: `machitore.${id}`,
        source: a.source,
        raw: a.raw,
        out: `${M}/fonts/${out}.woff2`,
        chars: { from, extra },
        maxBytes: 420000,
      },
      { force: true },
      {},
    );
  }
}
async function browser(f) {
  const { url, server } = await startServer();
  const b = await launch();
  try {
    const c = await b.newContext({ viewport: { width: 512, height: 512 } });
    await routeCDN(c);
    await f(await c.newPage(), url);
  } finally {
    await b.close();
    server.close();
  }
}
async function faces() {
  await browser(async (p, url) => {
    p.on('pageerror', (e) => log.warn(e.message));
    await p.goto(`${url}/tools/machitore/faces.html`);
    await p.waitForFunction('window.ready');
    const o = await p.evaluate('window.faces()');
    for (const [id, d] of Object.entries(o)) {
      await fsp.writeFile(abs(`${M}/img/face_${id}.webp`), Buffer.from(d.split(',')[1], 'base64'));
    }
    log.ok(`顔 ${Object.keys(o).length}まい`);
  });
}
async function landmarks() {
  await browser(async (p, url) => {
    p.on('pageerror', (e) => log.warn(e.message));
    await p.goto(`${url}/tools/machitore/landmarks.html`);
    await p.waitForFunction('window.ready');
    const o = await p.evaluate('window.shoot()');
    let n = 0;
    for (const [id, d] of Object.entries(o)) {
      const b = Buffer.from(d.url.split(',')[1], 'base64');
      n += b.length;
      await fsp.writeFile(abs(`${M}/img/lm_${id}.webp`), b);
    }
    log.ok(
      `ランドマーク ${Object.keys(o).length}まい・${Math.round(n / 1024)}KB・三角形 ${Object.entries(o)
        .map(([k, d]) => `${k} ${d.tris}`)
        .join('・')}`,
    );
  });
}
async function flags() {
  const mapData = (await import(abs(`${M}/data/world.js`))).default;
  const dir = abs(`${M}/img/flags`);
  const from = path.join(REPO, 'tools/machitore/node_modules/flag-icons/flags/4x3');
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.mkdir(dir, { recursive: true });
  let n = 0;
  for (const a of mapData.areas) {
    if (!a.iso2) continue;
    await fsp.copyFile(path.join(from, `${a.iso2}.svg`), path.join(dir, `${a.iso2}.svg`));
    n += (await fsp.stat(path.join(dir, `${a.iso2}.svg`))).size;
  }
  await addCredit({
    file: `${M}/img/flags/`,
    source: 'flag-icons 7.9.0',
    url: 'https://github.com/lipis/flag-icons',
    author: 'Panayiotis Lipiridis',
    license: 'MIT',
    note: `国旗 ${mapData.areas.length}まい（SVG・そのまま）`,
  });
  log.ok(`国旗 ${mapData.areas.length}まい・${Math.round(n / 1024)}KB`);
}
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#7fd6ff"/><circle cx="400" cy="112" r="52" fill="#ffd23f"/><path d="M0 330Q130 250 270 318T512 296V512H0Z" fill="#7fcf72"/><path d="M0 430H512" stroke="#14213a" stroke-width="20"/><path d="M0 468H512" stroke="#14213a" stroke-width="20"/><g stroke="#a9794c" stroke-width="22">${[40, 120, 200, 280, 360, 440, 510].map((x) => `<path d="M${x} 416v68"/>`).join('')}</g><g stroke="#14213a" stroke-width="16" stroke-linejoin="round"><path d="M120 250v-66h58v66" fill="#ffd23f"/><rect x="82" y="244" width="220" height="130" rx="26" fill="#2f8cff"/><rect x="262" y="150" width="150" height="224" rx="26" fill="#ff4d5a"/><rect x="292" y="184" width="90" height="74" rx="12" fill="#e9f8ff"/><path d="M82 330H40v44H82Z" fill="#fff"/><circle cx="146" cy="382" r="42" fill="#fff"/><circle cx="256" cy="382" r="42" fill="#fff"/><circle cx="360" cy="382" r="42" fill="#fff"/></g><g fill="#fff"><circle cx="150" cy="140" r="26"/><circle cx="110" cy="104" r="34"/><circle cx="62" cy="72" r="26"/></g></svg>`;
async function icons() {
  await fsp.writeFile(abs(`${M}/img/icon.svg`), ICON);
  await browser(async (p) => {
    for (const s of [180, 192, 512]) {
      await p.setViewportSize({ width: s, height: s });
      await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${ICON}`);
      await p.screenshot({ path: abs(`${M}/img/icon-${s}.png`) });
    }
    log.ok('アイコン 3まい');
  });
}
const T = { fonts, faces, landmarks, flags, icons };
const w = process.argv.slice(2);
for (const k of w.length ? w : Object.keys(T)) await T[k]();
