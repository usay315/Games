// 共通の道具。パス、ログ、引数、ダウンロード、マニフェスト、API キー、出典の記録
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const PIPE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = path.resolve(PIPE_DIR, '..', '..');
export const CACHE = path.join(PIPE_DIR, '.cache');
// Poly Haven の API は、アプリごとに違う User-Agent を求める。個人やリポジトリの情報は入れない
export const UA = process.env.PIPE_UA || 'threejs-game-asset-pipeline/0.1 (Node.js)';

export const rel = (p) => path.relative(REPO, p) || '.';
export const abs = (p) => (path.isAbsolute(p) ? p : path.join(REPO, p));

// ---------- ログ ----------
const color = (c, s) => (process.stdout.isTTY ? `\x1b[${c}m${s}\x1b[0m` : s);
export const log = {
  info: (...a) => console.log(...a),
  step: (s) => console.log(color('36', `▶ ${s}`)),
  ok: (s) => console.log(color('32', `✔ ${s}`)),
  warn: (s) => console.log(color('33', `⚠ ${s}`)),
  err: (s) => console.error(color('31', `✖ ${s}`)),
};

// ---------- 引数 ----------
// 値を取らないスイッチ。次の語は値にしない（build --force char.yu の char.yu は素材の id）
const SWITCHES = new Set([
  'color-only',
  'dry-run',
  'force',
  'headed',
  'help',
  'mono',
  'no-build',
  'no-center',
  'no-generate',
  'no-ground',
  'quick',
  'raw',
  'trim',
]);
// 値を省ける引数と、値として読む語の形。形に合わない語は値にしない（audio post --loop in.wav の in.wav はファイル名）
const OPTIONAL_VALUES = { json: /\.json$/, ktx2: /^\d+$/, loop: /^best$/, robot: /^[\d.]+$/ };
const takesValue = (name, next) =>
  next !== undefined && !next.startsWith('--') && !SWITCHES.has(name) && (OPTIONAL_VALUES[name]?.test(next) ?? true);

// 例：["get", "abc", "--res", "2k", "--dry-run"] → { _: ["get","abc"], res: "2k", "dry-run": true }
export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out._.push(a);
      continue;
    }
    const eq = a.indexOf('=');
    if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
    else {
      const name = a.slice(2);
      out[name] = takesValue(name, argv[i + 1]) ? argv[++i] : true;
    }
  }
  return out;
}
export const list = (v, def = []) =>
  v === undefined || v === true
    ? def
    : String(v)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
export const num = (v, def) => (v === undefined || v === true ? def : Number(v));

// ---------- ファイル ----------
export async function ensureDir(d) {
  await fsp.mkdir(d, { recursive: true });
  return d;
}
export const exists = (p) => fs.existsSync(p);
export async function md5(file) {
  const h = crypto.createHash('md5');
  await new Promise((res, rej) =>
    fs
      .createReadStream(file)
      .on('data', (d) => h.update(d))
      .on('end', res)
      .on('error', rej),
  );
  return h.digest('hex');
}
export async function readJSON(p, def) {
  try {
    return JSON.parse(await fsp.readFile(p, 'utf8'));
  } catch (e) {
    if (def !== undefined) return def;
    throw e;
  }
}
export async function writeJSON(p, data) {
  await ensureDir(path.dirname(p));
  await fsp.writeFile(p, `${JSON.stringify(data, null, 2)}\n`);
}
export const fmtBytes = (n) =>
  n > 1048576 ? `${(n / 1048576).toFixed(2)}MB` : n > 1024 ? `${(n / 1024).toFixed(0)}KB` : `${n}B`;

// ---------- 通信 ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function fetchRetry(url, opts = {}, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (r.status === 429 || r.status >= 500) {
        last = new Error(`HTTP ${r.status} ${url}`);
        await sleep(1000 * 2 ** i);
        continue;
      }
      return r;
    } catch (e) {
      last = e;
      await sleep(1000 * 2 ** i);
    }
  }
  throw last;
}
export async function getJSON(url, opts) {
  const r = await fetchRetry(url, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
// ダウンロードする。md5 を渡すと、手元のファイルが同じなら何もせず、届いたファイルが違えばエラーにする
export async function download(url, dest, { md5: want, headers } = {}) {
  if (want && exists(dest) && (await md5(dest)) === want) return { dest, skipped: true };
  await ensureDir(path.dirname(dest));
  const r = await fetchRetry(url, { headers });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const tmp = `${dest}.part`;
  await fsp.writeFile(tmp, buf);
  if (want) {
    const got = crypto.createHash('md5').update(buf).digest('hex');
    if (got !== want) {
      await fsp.rm(tmp);
      throw new Error(`md5 が違う ${url}`);
    }
  }
  await fsp.rename(tmp, dest);
  return { dest, skipped: false, bytes: buf.length };
}

// ---------- API キー ----------
// 環境変数、リポジトリ直下の .env.local（git に入れない）の順に探す
let dotenv = null;
export function secret(name) {
  if (process.env[name]) return process.env[name];
  if (!dotenv) {
    dotenv = {};
    const f = path.join(REPO, '.env.local');
    if (exists(f)) {
      for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m) dotenv[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return dotenv[name];
}

// ---------- マニフェスト（assets/pipeline.json） ----------
export const MANIFEST = path.join(REPO, 'assets', 'pipeline.json');
export async function loadManifest(file = MANIFEST) {
  const m = await readJSON(file);
  m.assets = m.assets || [];
  return m;
}
export function findAsset(m, id) {
  const a = m.assets.find((x) => x.id === id);
  if (!a) throw new Error(`マニフェストに ${id} がない（assets/pipeline.json）`);
  return a;
}
// 素材の決まり（contract）。種類ごとの既定に、素材ごとの check を重ねる
export function contractFor(m, a) {
  const base = (m.contracts || {})[a.contract || a.kind] || {};
  return { ...base, ...(a.check || {}) };
}

// ---------- 出典 ----------
// assets/credits.json に書き、assets/CREDITS.md を作りなおす
export const CREDITS_JSON = path.join(REPO, 'assets', 'credits.json');
export async function addCredit(entry) {
  const all = await readJSON(CREDITS_JSON, []);
  const i = all.findIndex((c) => c.file === entry.file);
  if (i >= 0) all[i] = { ...all[i], ...entry };
  else all.push(entry);
  await writeCredits(all);
}

// 消してよい出典。マニフェストの out になく、ファイルもないものだけを選ぶ。元データ（assets/_raw/）の出典は残す
export function staleCredits(all, outs, fileExists) {
  return all.filter((c) => !c.file.startsWith('assets/_raw/') && !outs.has(c.file) && !fileExists(c.file));
}
// マニフェストから消した素材の出典を消し、消したファイル名を返す
export async function pruneCredits(manifest) {
  const all = await readJSON(CREDITS_JSON, []);
  const outs = new Set(manifest.assets.map((a) => a.out).filter(Boolean));
  const stale = new Set(staleCredits(all, outs, (f) => exists(abs(f))));
  if (!stale.size) return [];
  await writeCredits(all.filter((c) => !stale.has(c)));
  return [...stale].map((c) => c.file);
}

async function writeCredits(all) {
  all.sort((a, b) => a.file.localeCompare(b.file));
  await writeJSON(CREDITS_JSON, all);
  const lines = [
    '# 素材の出典（自動生成：tools/pipeline が書く。手で直さない）',
    '',
    '| ファイル | 出典 | 作者 | ライセンス | メモ |',
    '|---|---|---|---|---|',
  ];
  for (const c of all.filter((x) => !x.file.startsWith('assets/_raw/'))) {
    lines.push(
      `| ${c.file} | ${c.url ? `[${c.source}](${c.url})` : c.source} | ${c.author || ''} | ${c.license || ''} | ${c.note || ''} |`,
    );
  }
  await fsp.writeFile(path.join(REPO, 'assets', 'CREDITS.md'), `${lines.join('\n')}\n`);
}
