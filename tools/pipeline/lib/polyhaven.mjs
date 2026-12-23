// Poly Haven（CC0）の素材を API で探す・取ってくる。ブラウザ操作は要らない（公式の公開 API）
// API：https://api.polyhaven.com （User-Agent を付ける決まり。util.mjs の UA）
import path from 'node:path';
import fsp from 'node:fs/promises';
import sharp from 'sharp';
import { getJSON, download, ensureDir, abs, rel, log, addCredit, list, fmtBytes } from './util.mjs';

const API = 'https://api.polyhaven.com';
const TYPES = {
  hdri: 'hdris',
  hdris: 'hdris',
  texture: 'textures',
  textures: 'textures',
  model: 'models',
  models: 'models',
};
// 呼び名 → Poly Haven の files の名前
const MAP_ALIAS = {
  diff: 'Diffuse',
  diffuse: 'Diffuse',
  color: 'Diffuse',
  nor: 'nor_gl',
  normal: 'nor_gl',
  nor_gl: 'nor_gl',
  nor_dx: 'nor_dx',
  rough: 'Rough',
  roughness: 'Rough',
  ao: 'AO',
  arm: 'arm',
  disp: 'Displacement',
  height: 'Displacement',
  metal: 'Metal',
  bump: 'Bump',
};
// 保存するときの名前（いまの assets/tex と同じ「<id>_diff.jpg」の形）
const MAP_SHORT = {
  Diffuse: 'diff',
  nor_gl: 'nor_gl',
  nor_dx: 'nor_dx',
  Rough: 'rough',
  AO: 'ao',
  arm: 'arm',
  Displacement: 'disp',
  Metal: 'metal',
  Bump: 'bump',
};

export async function info(id) {
  return getJSON(`${API}/info/${id}`);
}
export async function files(id) {
  return getJSON(`${API}/files/${id}`);
}
const kindOf = (inf) => ['hdri', 'texture', 'model'][inf.type];
const authorsOf = (inf) => Object.keys(inf.authors || {}).join(', ');

// 探す：種類・カテゴリ・言葉。ダウンロード数の多い順
export async function search({ type = 'hdris', categories = [], q = '', limit = 20 } = {}) {
  const t = TYPES[type] || type;
  const url = `${API}/assets?type=${t}${categories.length ? `&categories=${encodeURIComponent(categories.join(','))}` : ''}`;
  const all = await getJSON(url);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(all)
    .map(([id, a]) => ({ id, ...a }))
    .filter((a) =>
      words.every((w) =>
        [a.id, a.name, ...(a.tags || []), ...(a.categories || [])].join(' ').toLowerCase().includes(w),
      ),
    )
    .sort((a, b) => (b.download_count || 0) - (a.download_count || 0))
    .slice(0, limit)
    .map((a) => ({
      id: a.id,
      name: a.name,
      categories: a.categories,
      tags: a.tags,
      downloads: a.download_count,
      thumb: a.thumbnail_url,
      page: `https://polyhaven.com/a/${a.id}`,
    }));
}

// 候補を見比べる HTML（サムネイルは Poly Haven のサーバーから表示。iPad でも開ける）
export async function searchGallery(results, outFile, title) {
  const cards = results
    .map(
      (r) =>
        `<a class="c" href="${r.page}" target="_blank"><img loading="lazy" src="${r.thumb}"><b>${r.id}</b><span>${r.name}</span><small>${(r.categories || []).join(' · ')}</small></a>`,
    )
    .join('\n');
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;margin:16px;background:#111;color:#eee}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.c{display:flex;flex-direction:column;background:#222;border-radius:10px;overflow:hidden;color:#eee;text-decoration:none}.c img{width:100%;aspect-ratio:2/1;object-fit:cover;background:#333}
.c b{padding:6px 8px 0;font-family:monospace;font-size:12px;user-select:all}.c span{padding:0 8px}.c small{padding:0 8px 8px;color:#999}</style>
<h1>${title}</h1><p>ID（等幅の文字）をコピーして、assets/pipeline.json の polyhaven に書くか、Claude に伝える</p><div class="g">${cards}</div>`;
  await ensureDir(path.dirname(outFile));
  await fsp.writeFile(outFile, html);
  return outFile;
}

// 取ってくる。HDRI は .hdr（と、あれば見た目確認用の小さい JPG）、テクスチャは指定の地図（diff/nor_gl/rough…）、モデルは glTF 一式
export async function get(
  id,
  { res = '2k', maps = ['diff', 'nor_gl', 'rough'], format = 'jpg', out, name, note } = {},
) {
  const inf = await info(id);
  const kind = kindOf(inf);
  const f = await files(id);
  const base = name || id;
  const credit = (file) =>
    addCredit({
      file: rel(file),
      source: `Poly Haven: ${inf.name}`,
      url: `https://polyhaven.com/a/${id}`,
      author: authorsOf(inf),
      license: 'CC0',
      note: note || `${res}`,
    });
  const done = [];
  if (kind === 'hdri') {
    const dir = abs(out || 'assets/hdri');
    const e = f.hdri?.[res]?.hdr;
    if (!e) throw new Error(`${id} に ${res} の .hdr がない（あるもの：${Object.keys(f.hdri || {}).join(', ')}）`);
    const dest = path.join(dir, `${base}_${res}.hdr`);
    const r = await download(e.url, dest, { md5: e.md5 });
    await credit(dest);
    done.push({ ...r, size: e.size });
  } else if (kind === 'texture') {
    const dir = abs(out || `assets/tex/${base}`);
    for (const m of maps) {
      const key = MAP_ALIAS[m] || m;
      const e = f[key]?.[res]?.[format] || f[key]?.[res]?.jpg || f[key]?.[res]?.png;
      if (!e) {
        log.warn(`${id}: ${m}（${key}）の ${res} がない。あるもの：${Object.keys(f).join(', ')}`);
        continue;
      }
      const ext = path.extname(new URL(e.url).pathname);
      const dest = path.join(dir, `${base}_${MAP_SHORT[key] || key}${ext}`);
      const r = await download(e.url, dest, { md5: e.md5 });
      await credit(dest);
      done.push({ ...r, size: e.size });
    }
  } else if (kind === 'model') {
    const dir = abs(out || `assets/models/polyhaven/${base}`);
    const g = f.gltf?.[res]?.gltf;
    if (!g) throw new Error(`${id} に ${res} の glTF がない`);
    const main = path.join(dir, `${base}.gltf`);
    // .gltf の中の相対パス（.bin・textures/…）はそのまま使えるように、include の場所に置く
    await download(g.url, main, { md5: g.md5 });
    for (const [p, e] of Object.entries(g.include || {})) {
      done.push(await download(e.url, path.join(dir, p), { md5: e.md5 }));
    }
    await credit(main);
    done.push({ dest: main });
  }
  for (const d of done) {
    log.ok(`${d.skipped ? '（同じものがある）' : ''}${rel(d.dest)}${d.size ? `  ${fmtBytes(d.size)}` : ''}`);
  }
  return { id, kind, name: inf.name, files: done.map((d) => rel(d.dest)) };
}

// ---------- 背景の空の絵（kind: sky）：てんきの背景（空のドームにはる JPG） ----------
// Poly Haven の色調整ずみの JPG（tonemapped：HDR を見た目に合わせて JPG にしたもの）を元データに取る
export async function getSky(id, { out = 'assets/_raw/sky', name, note } = {}) {
  const inf = await info(id);
  const e = (await files(id)).tonemapped;
  if (!e) throw new Error(`${id} に 色調整ずみの JPG（tonemapped）がない`);
  const dest = path.join(abs(out), `${name || id}.jpg`);
  const r = await download(e.url, dest, { md5: e.md5 });
  await addCredit({
    file: rel(dest),
    source: `Poly Haven: ${inf.name}`,
    url: `https://polyhaven.com/a/${id}`,
    author: authorsOf(inf),
    license: 'CC0',
    note: note || '色調整ずみの JPG',
  });
  log.ok(`${r.skipped ? '（同じものがある）' : ''}${rel(dest)}  ${fmtBytes(e.size)}`);
  return { id, file: rel(dest) };
}

// レベル補正の表（色ごと 0〜255 → 0〜255）：black より暗い所は黒、white より明るい所は白、あいだは gamma のカーブ
//   gamma が 1 より大きいと暗い所がより暗く（夜の空：空は紺に、月と星は明るいまま）
export function levelsLUT({ black = 0, white = 255, gamma = 1 } = {}) {
  const ch = (v) => (Array.isArray(v) ? v : [v, v, v]);
  const B = ch(black);
  const W = ch(white);
  const G = ch(gamma);
  return [0, 1, 2].map((c) =>
    Uint8Array.from({ length: 256 }, (_, i) => {
      const t = Math.min(1, Math.max(0, (i - B[c]) / Math.max(1, W[c] - B[c])));
      return Math.round(255 * t ** G[c]);
    }),
  );
}

// 空の絵を作る：上の top（割合。0.5＝上半分＝地平線より上）を切り出し、はば width px に。色の調整は
//   modulate：{ brightness, saturation, hue }（sharp）、tint：[r, g, b] をかける、levels：levelsLUT の値
export async function makeSky(src, dst, { width = 4096, top = 0.5, quality = 82, modulate, tint, levels } = {}) {
  const m = await sharp(src).metadata();
  const h = Math.round(m.height * top);
  let img = sharp(src)
    .extract({ left: 0, top: 0, width: m.width, height: h })
    .resize(width, Math.round((width * h) / m.width), { kernel: 'lanczos3' });
  if (modulate) img = img.modulate(modulate);
  if (tint) img = img.linear(tint, [0, 0, 0]);
  if (levels) {
    const { data, info: inf } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const L = levelsLUT(levels);
    for (let i = 0; i < data.length; i++) data[i] = L[i % inf.channels][data[i]];
    img = sharp(data, { raw: inf });
  }
  await ensureDir(path.dirname(dst));
  await img.jpeg({ quality, mozjpeg: true }).toFile(dst);
  return (await fsp.stat(dst)).size;
}

export async function cli(args) {
  const [, sub, id] = args._;
  if (sub === 'search') {
    const type = args.type || id || 'hdris';
    const r = await search({ type, categories: list(args.cat), q: args.q || '', limit: Number(args.limit || 20) });
    for (const a of r) {
      log.info(`${a.id.padEnd(42)} ${String(a.downloads).padStart(7)}  ${a.categories.slice(0, 5).join(', ')}`);
    }
    if (args.html) {
      log.ok(
        `見比べページ：${rel(await searchGallery(r, abs(args.html), `Poly Haven ${type} ${args.cat || ''} ${args.q || ''}`))}`,
      );
    }
    return r;
  }
  if (sub === 'get') {
    if (!id) {
      throw new Error(
        '使い方：pipe polyhaven get <id> [--res 2k] [--maps diff,nor_gl,rough] [--out dir] [--name 名前]',
      );
    }
    return get(id, {
      res: args.res || '2k',
      maps: list(args.maps, ['diff', 'nor_gl', 'rough']),
      format: args.format || 'jpg',
      out: args.out,
      name: args.name,
    });
  }
  if (sub === 'sky') {
    if (!id) {
      throw new Error(
        '使い方：pipe polyhaven sky <id> [--name 名前]（色調整ずみの JPG を assets/_raw/sky/ に取る。ゲーム用の絵はマニフェストの kind: sky で build）',
      );
    }
    return getSky(id, { name: args.name });
  }
  if (sub === 'info') {
    const i = await info(id);
    log.info(JSON.stringify(i, null, 2));
    return i;
  }
  throw new Error('使い方：pipe polyhaven search|get|sky|info …');
}
