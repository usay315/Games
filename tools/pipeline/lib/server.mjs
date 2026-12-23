// 手元確認用のサーバー＋「CDN の代わり」
// ・ゲームは three.js などを cdn.jsdelivr.net から読む。CDN に出られない場所（クラウドの作業環境など）でも、
//   npm から同じ版のパッケージを取ってきて、同じ URL の中身として返す（ブラウザの自動操作で使う）
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { REPO, CACHE, exists, log, num } from './util.mjs';

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ktx2': 'image/ktx2',
  '.md': 'text/markdown; charset=utf-8',
};
const mime = (f) => MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';

// ---------- npm のパッケージを、jsdelivr と同じ形で ----------
const NPM_DIR = path.join(CACHE, 'npm');
const versions = new Map();
function resolveVersion(name, range) {
  if (range && /^\d+\.\d+\.\d+/.test(range)) return range;
  const k = `${name}@${range || 'latest'}`;
  if (!versions.has(k)) {
    const r = spawnSync('npm', ['view', k, 'version', '--json'], { encoding: 'utf8' });
    const v = JSON.parse(r.stdout || 'null');
    versions.set(k, Array.isArray(v) ? v.at(-1) : v);
  }
  return versions.get(k);
}
function ensurePackage(name, version) {
  const dir = path.join(NPM_DIR, `${name.replace('/', '__')}@${version}`);
  if (exists(path.join(dir, 'package'))) return path.join(dir, 'package');
  fs.mkdirSync(dir, { recursive: true });
  const r = spawnSync('npm', ['pack', `${name}@${version}`, '--pack-destination', dir, '--silent'], {
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`npm pack ${name}@${version}: ${r.stderr}`);
  const tgz = fs.readdirSync(dir).find((f) => f.endsWith('.tgz'));
  spawnSync('tar', ['xzf', path.join(dir, tgz), '-C', dir]);
  return path.join(dir, 'package');
}
// "/npm/three@0.160.0/examples/jsm/x.js" → ファイルの場所
export function cdnFile(urlPath) {
  const m = urlPath.match(/^\/npm\/((?:@[^/]+\/)?[^/@]+)(?:@([^/]+))?(\/.*)?$/);
  if (!m) return null;
  const [, name, range, rest] = m;
  const version = resolveVersion(name, range);
  const pkg = ensurePackage(name, version);
  let file = rest && rest !== '/' ? path.join(pkg, decodeURIComponent(rest)) : null;
  if (!file) {
    const pj = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
    file = path.join(pkg, pj.module || pj.main || 'index.js');
  }
  return file;
}

// Playwright のページに「jsdelivr への読みこみを手元で返す」設定をする
export async function routeCDN(context) {
  await context.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\//, async (route) => {
    try {
      const u = new URL(route.request().url());
      const f = cdnFile(u.pathname);
      if (!f || !exists(f)) return route.fulfill({ status: 404, body: 'not found' });
      return route.fulfill({
        status: 200,
        body: await fsp.readFile(f),
        headers: { 'content-type': mime(f), 'access-control-allow-origin': '*' },
      });
    } catch (e) {
      return route.fulfill({ status: 500, body: String(e) });
    }
  });
}

// ---------- 静的ファイルのサーバー（リポジトリ全体） ----------
export function startServer({ port = 0, root = REPO } = {}) {
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      let f = path.join(root, decodeURIComponent(u.pathname));
      if (!f.startsWith(root)) {
        res.writeHead(403).end();
        return;
      }
      if (exists(f) && (await fsp.stat(f)).isDirectory()) f = path.join(f, 'index.html');
      if (!exists(f)) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': mime(f), 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  return new Promise((resolve) =>
    srv.listen(port, '127.0.0.1', () => resolve({ server: srv, url: `http://127.0.0.1:${srv.address().port}` })),
  );
}

export async function cli(args) {
  const { url } = await startServer({ port: num(args.port, 8080) });
  log.ok(`${url}/ でリポジトリを出しています（止めるときは Ctrl+C）`);
  log.info(
    `  ゲーム ${url}/index.html   ライティング調整 ${url}/tools/lookdev.html   モデル一覧 ${url}/tools/model-sheet.html`,
  );
  await new Promise(() => {});
}
