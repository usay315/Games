// ブラウザの自動操作（API がない・API を使わないサービス用）
// ・ログインは人が1回だけ（2段階認証などがあるため）。その状態をファイルに保存し、次からは自動で使う
// ・手順（レシピ）は tools/pipeline/recipes/<名前>.mjs。ダウンロードは「素材id」の名前で assets/_inbox に受け取り、
//   そのあと build（軽量化・検査）まで自動で進める
// ・ログイン状態のファイルはリポジトリの外（~/.tennis-pipeline/）に置く。git に入れない・人に渡さない
// ・使う前に各サービスの利用規約を確かめる。公式 API があるものは API を使う（Tripo・ElevenLabs・Poly Haven）
import path from 'node:path';
import os from 'node:os';
import fsp from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { abs, log, exists, ensureDir, loadManifest, findAsset, PIPE_DIR } from './util.mjs';
import { launch } from './shots.mjs';
import { build } from './build.mjs';

const HOME = process.env.PIPE_HOME || path.join(os.homedir(), '.tennis-pipeline');
const stateFile = (service) => path.join(HOME, `${service}.storage.json`);
const RECIPES = path.join(PIPE_DIR, 'recipes');

async function loadRecipe(name) {
  const f = path.join(RECIPES, `${name}.mjs`);
  if (!exists(f)) throw new Error(`レシピがない：${path.relative(process.cwd(), f)}`);
  return import(pathToFileURL(f).href);
}

// 1回だけ人がログインする。ウィンドウを閉じたら、ログイン状態を保存する
export async function login(name) {
  const r = await loadRecipe(name);
  await ensureDir(HOME);
  const browser = await launch({ headless: false });
  const ctx = await browser.newContext(exists(stateFile(name)) ? { storageState: stateFile(name) } : {});
  const page = await ctx.newPage();
  await page.goto(r.meta.loginUrl || r.meta.url);
  log.info(`ブラウザでログインしてください。終わったらウィンドウを閉じる（${r.meta.title}）`);
  await new Promise((res) => {
    page.on('close', res);
    browser.on('disconnected', res);
  });
  try {
    await ctx.storageState({ path: stateFile(name) });
    log.ok(`ログイン状態を保存：${stateFile(name)}`);
  } catch {
    log.warn('保存できなかった（ウィンドウを閉じる前にログインが終わっていたか確認）');
  }
  await browser.close().catch(() => {});
}

// 手順の記録：人が1回操作すると、Playwright がその操作をコードにする（Claude がそれをレシピに直す）
export function record(name, url) {
  const out = path.join(RECIPES, `${name}.recorded.js`);
  const args = ['playwright', 'codegen', '--target', 'javascript', '-o', out];
  if (exists(stateFile(name))) args.push('--load-storage', stateFile(name));
  args.push(url);
  log.info(
    `記録を始める：${url}\n  操作が終わったらウィンドウを閉じる → ${path.relative(process.cwd(), out)} ができる`,
  );
  spawnSync('npx', args, { stdio: 'inherit', cwd: PIPE_DIR });
}

// レシピを動かす：素材ごとに run() を呼び、ダウンロードを assets/_inbox/<素材id>.<拡張子> に受け取る
export async function run(name, ids, { headed = false, noBuild = false } = {}) {
  const r = await loadRecipe(name);
  const m = await loadManifest();
  const assets = ids.length ? ids.map((id) => findAsset(m, id)) : m.assets.filter((a) => r.meta.accepts?.(a));
  if (!assets.length) {
    log.info('対象の素材がない');
    return [];
  }
  const browser = await launch({ headless: !headed });
  const ctx = await browser.newContext({
    acceptDownloads: true,
    ...(exists(stateFile(name)) ? { storageState: stateFile(name) } : {}),
  });
  ctx.setDefaultTimeout(r.meta.timeout || 60000);
  const done = [];
  try {
    for (const a of assets) {
      const page = await ctx.newPage();
      log.step(`${name}：${a.id}`);
      // trigger（クリックなど）でダウンロードが始まるのを待ち、素材idの名前で保存する
      const saveDownload = async (trigger, { ext, timeout = r.meta.downloadTimeout || 15 * 60e3 } = {}) => {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout }), trigger()]);
        const e = ext || path.extname(dl.suggestedFilename()) || '.glb';
        const dest = abs(`assets/_inbox/${a.id}${e}`);
        await ensureDir(path.dirname(dest));
        await dl.saveAs(dest);
        log.ok(`受け取った：${dl.suggestedFilename()} → assets/_inbox/${a.id}${e}`);
        return dest;
      };
      try {
        await r.run({ page, asset: a, manifest: m, saveDownload, log });
        done.push(a.id);
      } catch (e) {
        const shot = abs(`assets/_report/browser-${name}-${a.id}.png`);
        await ensureDir(path.dirname(shot));
        await page.screenshot({ path: shot }).catch(() => {});
        log.err(`${a.id}：${e.message}（そのときの画面：${path.relative(process.cwd(), shot)}）`);
      } finally {
        await page.close();
      }
    }
    await ctx.storageState({ path: stateFile(name) }).catch(() => {}); // ログインの延長を保存
  } finally {
    await browser.close();
  }
  if (done.length && !noBuild) await build(done, {});
  return done;
}

export async function cli(args) {
  const [, sub, name, ...rest] = args._;
  if (sub === 'login') return login(name);
  if (sub === 'record') return record(name, rest[0] || (await loadRecipe(name)).meta.url);
  if (sub === 'run') return run(name, rest, { headed: !!args.headed, noBuild: !!args['no-build'] });
  if (sub === 'list') {
    for (const f of (await fsp.readdir(RECIPES)).filter((x) => x.endsWith('.mjs'))) {
      const r = await loadRecipe(f.replace(/\.mjs$/, ''));
      log.info(`${f.replace(/\.mjs$/, '').padEnd(16)} ${r.meta.title}${r.meta.status ? `（${r.meta.status}）` : ''}`);
    }
    return;
  }
  throw new Error(
    '使い方：pipe browser list | login <レシピ> | record <レシピ> [url] | run <レシピ> [素材id…] [--headed]',
  );
}
