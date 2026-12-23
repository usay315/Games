// 画面全体の重さの見積もり。マニフェストの素材ごとの重さに、並べる数（count）を掛けて合計する
// instanced: true の素材は、何個並べても描画を1回と数える（InstancedMesh で描くため）。
// budget.onScreen は、同時に画面に出る数を id の頭ごとに決める。{ "char.": 2 } なら、キャラが何人いても重い順に2人分だけ数える。
// ダウンロードは onScreen を使わず、全部を数える。"load": "select" の素材（夕方の空、くつ、掛け声など）は選んだときだけ読むので、
// 初めに読む分（上限 maxDownload）とは別に、上限 maxSelect で数える
import fsp from 'node:fs/promises';
import path from 'node:path';
import { inspect } from './glb.mjs';
import { loadManifest, abs, exists, log, fmtBytes } from './util.mjs';
import { outFiles } from './audio.mjs';
import { ktx2Options, ktx2Info, pbrKTX2Maps } from './ktx2.mjs';

// ファイルやフォルダの大きさ（バイト）
async function dirBytes(p) {
  const st = await fsp.stat(p);
  if (!st.isDirectory()) return st.size;
  let s = 0;
  for (const f of await fsp.readdir(p)) s += await dirBytes(path.join(p, f));
  return s;
}

// onScreen のどの組に入るか。複数に当てはまるなら、名前が最も長い組を選ぶ
export function groupOf(id, onScreen = {}) {
  return (
    Object.keys(onScreen)
      .filter((p) => typeof onScreen[p] === 'number' && id.startsWith(p))
      .sort((a, b) => b.length - a.length)[0] || null
  );
}

// 素材ごとの重さ（rows）を合計する
export function totals(rows, onScreen = {}) {
  const t = { tris: 0, draws: 0, texGPU: 0, download: 0, select: 0 };
  const groups = {};
  for (const r of rows) {
    if (r.missing) continue;
    if (r.select) t.select += r.bytes || 0;
    else t.download += r.bytes || 0;
    if (r.tris === undefined) continue;
    const g = groupOf(r.id, onScreen);
    if (g) {
      (groups[g] ||= []).push(r);
      continue;
    }
    t.tris += r.tris;
    t.draws += r.draws;
    t.texGPU += r.texGPU;
  }
  for (const [g, list] of Object.entries(groups)) {
    const top = (k) =>
      list
        .map((r) => r[k])
        .sort((a, b) => b - a)
        .slice(0, onScreen[g])
        .reduce((s, v) => s + v, 0);
    t.tris += top('tris');
    t.draws += top('draws');
    t.texGPU += top('texGPU');
  }
  return t;
}

// KTX2 の絵が GPU で使う量。1画素1バイトで、mipmap を含めて 4/3 倍になる
function ktx2GPU(buf) {
  const h = ktx2Info(buf);
  return h ? (h.w * h.h * 4) / 3 : 0;
}

// 質感のテクスチャの重さ。KTX2 があるものはゲームがそちらを読むので、実際に読むファイルだけを足す
async function pbrWeight(m, a) {
  const ks = pbrKTX2Maps(m, a);
  const r = { bytes: 0 };
  for (const map of a.source?.maps || []) {
    const file = path.join(abs(a.out), `${a.name || a.id}_${map}`);
    if (ks.includes(map) && exists(`${file}.ktx2`)) {
      const buf = await fsp.readFile(`${file}.ktx2`);
      r.bytes += buf.length;
      r.ktx2 = true;
      r.gpu = (r.gpu || 0) + ktx2GPU(buf);
    } else if (exists(`${file}.jpg`)) r.bytes += (await fsp.stat(`${file}.jpg`)).size;
  }
  return r;
}

// 素材1つの重さ。ファイルがなければ null
async function weightOf(m, a) {
  if (a.kind === 'sfx' || a.kind === 'bgm') {
    // ファイルが複数ある音は、全部を足す
    const files = outFiles(a).filter(exists);
    if (!files.length) return null;
    return { bytes: (await Promise.all(files.map(dirBytes))).reduce((s, v) => s + v, 0) };
  }
  const out = abs(a.out);
  if (!exists(out)) return null;
  if (a.kind === 'pbr') return pbrWeight(m, a);
  if (a.kind === 'sky') {
    // 空の絵に KTX2 があれば、ゲームは JPG の代わりにそれを読む
    const k = out.replace(/\.\w+$/, '.ktx2');
    if (ktx2Options(m, a.ktx2) && exists(k)) {
      const buf = await fsp.readFile(k);
      return { bytes: buf.length, ktx2: true, gpu: ktx2GPU(buf) };
    }
  }
  const bytes = await dirBytes(out);
  if (a.kind !== 'model') return { bytes };
  const r = await inspect(a.out);
  const n = a.count || 1;
  return { count: n, tris: r.tris * n, draws: a.instanced ? r.prims : r.prims * n, texGPU: r.texGPU, bytes };
}

export async function budget() {
  const m = await loadManifest();
  const rows = [];
  for (const a of m.assets) {
    const w = await weightOf(m, a);
    rows.push(w ? { id: a.id, select: a.load === 'select', ...w } : { id: a.id, missing: true });
  }
  const b = m.budget || {};
  return { rows, total: totals(rows, b.onScreen), limit: b };
}

export async function cli() {
  const { rows, total, limit } = await budget();
  log.info('素材                     個数     三角形     描画   GPUのテクスチャ   ファイル');
  for (const r of rows) {
    if (r.missing) {
      log.info(`${r.id.padEnd(24)} （まだない）`);
      continue;
    }
    log.info(
      `${(r.id + (r.select ? '（選択時）' : '') + (r.ktx2 ? '（KTX2）' : '')).padEnd(24)} ${String(r.count ?? '').padStart(4)} ${String(r.tris?.toLocaleString() ?? '').padStart(10)} ${String(r.draws ?? '').padStart(6)} ${(r.texGPU !== undefined ? fmtBytes(r.texGPU) : r.gpu ? `(${fmtBytes(r.gpu)})` : '').padStart(9)} ${fmtBytes(r.bytes).padStart(9)}`,
    );
  }
  const line = (name, v, lim, f = (x) => x.toLocaleString()) => {
    const over = lim && v > lim;
    (over ? log.err : log.ok)(`${name} ${f(v)}${lim ? ` / 上限 ${f(lim)}（${Math.round((100 * v) / lim)}%）` : ''}`);
  };
  log.info('\n合計（マニフェストの素材だけ。いまのゲームのコート・キャラなどは別）');
  for (const [p, n] of Object.entries(limit.onScreen || {})) {
    if (typeof n === 'number') {
      log.info(`・${p} で始まる素材は、同時に画面に出る ${n}個分（重い順）だけ数える。ダウンロードは全部数える`);
    }
  }
  log.info('・ダウンロードは、最初に読む分と、選んだときだけ読む分（"load": "select"）を別に数える');
  line('三角形', total.tris, limit.maxTris);
  line('描画回数', total.draws, limit.maxDraws);
  line('GPUのテクスチャ', total.texGPU, limit.maxTexGPU, fmtBytes);
  line('ダウンロード（最初に読む）', total.download, limit.maxDownload, fmtBytes);
  line('ダウンロード（選ぶと読む）', total.select, limit.maxSelect, fmtBytes);
}
