// フォントを、ゲームで使う文字だけに絞って woff2 にする
// 日本語のフォントは1つ 2〜5MB あり、そのままではタブレットでの読みこみが遅い。使う文字だけなら 100KB ほどになる。
// 使う文字は、マニフェストの chars.from のファイルから集める。ゲームの文を変えたら build しなおす。文字が同じなら飛ばす
import path from 'node:path';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import subsetFont from 'subset-font';
import { abs, rel, log, exists, download, ensureDir, fmtBytes, addCredit } from './util.mjs';

// JS・CSS・HTML のコメントを消す。文字列の中の「//」（URL など）は残す
export function stripComments(src) {
  let out = '';
  let i = 0;
  let q = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (q) {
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

// 使う文字を集める。ASCII の印字できる文字は必ず入れ、ほかはファイルのコメント以外に出てくる文字を入れる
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

// ファイルの場所を広げる。* を使えるのは、"js/*.js" のようにファイル名の中だけ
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

// フォントを1つ作る。文字と元のフォントが前に作ったとき（state の記録）と同じなら飛ばす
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
    log.info(`  ${a.id}：作成ずみ（文字の変更なし・${chars.length}文字）`);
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

// 元のフォントにない文字を探す。その文字は端末のフォントで表示される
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
