// フォント（OFL の無料フォント）：元のフォントを取って、ゲームで使う文字だけにしぼり、woff2 にする
// ・日本語のフォントは 1つ 2〜5MB あるので、そのままだとタブレットで読みこみが重い。画面に出る文字だけにすると 100KB ほど
// ・使う文字は、マニフェストの chars.from のファイル（index.html・js/*.js）から集める。コメントの文字は入れない
// ・ゲームの文を変えたら、もう一度 build（文字がふえていれば作り直す。同じなら飛ばす）
import path from 'node:path';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import subsetFont from 'subset-font';
import { abs, rel, log, exists, download, ensureDir, fmtBytes, addCredit } from './util.mjs';

// コメントを消す（JS・CSS の // と /* */、HTML の <!-- -->）。文字列の中の「//」（URL など）は残す
export function stripComments(src) {
  let out = '';
  let i = 0;
  let q = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (q) {
      // 文字列の中
      out += c;
      if (c === '\\') {
        out += n ?? '';
        i += 2;
        continue;
      }
      if (c === q) q = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      q = c;
      out += c;
      i++;
      continue;
    }
    if (c === '/' && n === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e < 0 ? src.length : e + 2;
      continue;
    }
    if (c === '/' && n === '/' && src[i - 1] !== ':') {
      const e = src.indexOf('\n', i);
      i = e < 0 ? src.length : e;
      continue;
    }
    if (c === '<' && src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i + 4);
      i = e < 0 ? src.length : e + 3;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// 文字を集める：ASCII の見える文字はいつも入れる。ほかは、ファイルの中（コメント以外）に出てくる文字
export function collectChars(texts, extra = '') {
  const set = new Set();
  for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCharCode(c));
  for (const ch of extra) set.add(ch);
  for (const t of texts) {
    for (const ch of stripComments(t)) {
      const cp = ch.codePointAt(0);
      if (cp >= 0x80 && !/\s/.test(ch)) set.add(ch);
    }
  }
  return [...set].sort().join('');
}

// ファイルの場所（"js/*.js" のような 1段の * だけ）
async function expand(pattern) {
  if (!pattern.includes('*')) return exists(abs(pattern)) ? [abs(pattern)] : [];
  const dir = abs(path.dirname(pattern));
  const re = new RegExp(
    `^${path
      .basename(pattern)
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')}$`,
  );
  if (!exists(dir)) return [];
  return (await fsp.readdir(dir))
    .filter((f) => re.test(f))
    .sort()
    .map((f) => path.join(dir, f));
}

export async function charsFor(a) {
  const files = (await Promise.all((a.chars?.from || []).map(expand))).flat();
  const texts = await Promise.all(files.map((f) => fsp.readFile(f, 'utf8')));
  return { chars: collectChars(texts, a.chars?.extra || ''), files: files.map(rel) };
}

// 1つのフォントを作る。state：前に作ったときの印（文字と元のフォントが同じなら飛ばす）
export async function buildFont(m, a, opts = {}, state = {}) {
  const s = a.source || {};
  const raw = a.raw || `assets/_raw/fonts/${path.basename(new URL(s.url).pathname)}`;
  if (!exists(abs(raw))) {
    if (opts.dryRun) log.info(`[dry-run] ${a.id}: ${s.url} → ${raw}`);
    else {
      await download(s.url, abs(raw));
      log.ok(`取った：${s.family || a.id} → ${raw}`);
    }
  }
  const { chars, files } = await charsFor(a);
  if (opts.dryRun) {
    log.info(`[dry-run] ${a.id}: ${files.length}ファイルから ${chars.length}文字 → ${a.out}`);
    return { dryRun: true, chars: chars.length };
  }
  const buf = await fsp.readFile(abs(raw));
  const key = crypto.createHash('md5').update(chars).update(String(buf.length)).digest('hex').slice(0, 12);
  if (state[a.id]?.key === key && exists(abs(a.out)) && !opts.force) {
    log.info(`  ${a.id}：しぼりずみ（文字の変更なし・${chars.length}文字）`);
    return { skipped: true };
  }
  const out = await subsetFont(buf, chars, { targetFormat: 'woff2' });
  await ensureDir(path.dirname(abs(a.out)));
  await fsp.writeFile(abs(a.out), out);
  const missing = await missingChars(buf, chars);
  state[a.id] = { key, at: new Date().toISOString(), bytes: out.length, chars: chars.length, missing: missing.length };
  log.ok(
    `${a.id}：${fmtBytes(buf.length)} → ${fmtBytes(out.length)}（${chars.length}文字${missing.length ? `・フォントにない ${missing.length}文字：${missing.slice(0, 40)}` : ''}）`,
  );
  const max = a.maxBytes ?? 300000;
  if (out.length > max) {
    log.warn(`${a.id}：${fmtBytes(out.length)} は上限 ${fmtBytes(max)} より大きい（文字が多すぎないか見る）`);
  }
  await addCredit({
    file: a.out,
    source: `Google Fonts：${s.family || a.id}`,
    url: s.page || s.url,
    author: s.author || '',
    license: s.license || 'SIL Open Font License 1.1',
    note: `ゲームで使う文字だけにしぼった（${chars.length}文字・woff2）`,
  });
  return { bytes: out.length, chars: chars.length, missing };
}

// フォントにない文字：元のフォントが持っている文字の一覧とくらべる（ない文字は、端末の文字で出る）
async function missingChars(buf, chars) {
  try {
    const hb = await import('harfbuzzjs');
    const blob = new hb.Blob(buf);
    const face = new hb.Face(blob);
    const cov = new Set(face.collectUnicodes());
    return [...chars].filter((ch) => !cov.has(ch.codePointAt(0))).join('');
  } catch (e) {
    log.warn(`フォントにない文字を数えられなかった：${e.message}`);
    return '';
  }
}
