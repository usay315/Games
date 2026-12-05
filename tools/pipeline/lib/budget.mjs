// 画面全体の重さの見積もり：マニフェストの「何個ならべるか（count）」×「1個の重さ」
// ・instanced: true の素材は、何個ならべても描画1回分（InstancedMesh）として数える
import fsp from 'node:fs/promises';
import path from 'node:path';
import { inspect } from './glb.mjs';
import { loadManifest, abs, exists, log, fmtBytes } from './util.mjs';

async function dirBytes(p) {
  const st = await fsp.stat(p);
  if (!st.isDirectory()) return st.size;
  let s = 0;
  for (const f of await fsp.readdir(p)) s += await dirBytes(path.join(p, f));
  return s;
}

export async function budget() {
  const m = await loadManifest();
  const rows = [];
  let tris = 0, draws = 0, tex = 0, dl = 0;
  for (const a of m.assets) {
    const out = abs(a.out);
    if (!exists(out)) { rows.push({ id: a.id, missing: true }); continue; }
    const bytes = await dirBytes(out);
    dl += bytes;
    if (a.kind !== 'model') { rows.push({ id: a.id, bytes }); continue; }
    const r = await inspect(a.out);
    const n = a.count || 1;
    const d = a.instanced ? r.prims : r.prims * n;
    rows.push({ id: a.id, count: n, tris: r.tris * n, draws: d, texGPU: r.texGPU, bytes });
    tris += r.tris * n; draws += d; tex += r.texGPU;
  }
  const b = m.budget || {};
  return { rows, total: { tris, draws, texGPU: tex, download: dl }, limit: b };
}

export async function cli() {
  const { rows, total, limit } = await budget();
  log.info('素材                     個数     三角形     描画   GPUの絵   ファイル');
  for (const r of rows) {
    if (r.missing) { log.info(`${r.id.padEnd(24)} （まだない）`); continue; }
    log.info(`${r.id.padEnd(24)} ${String(r.count ?? '').padStart(4)} ${String(r.tris?.toLocaleString() ?? '').padStart(10)} ${String(r.draws ?? '').padStart(6)} ${(r.texGPU !== undefined ? fmtBytes(r.texGPU) : '').padStart(9)} ${fmtBytes(r.bytes).padStart(9)}`);
  }
  const line = (name, v, lim, f = (x) => x.toLocaleString()) => {
    const over = lim && v > lim;
    (over ? log.err : log.ok)(`${name} ${f(v)}${lim ? ` / 上限 ${f(lim)}（${Math.round((100 * v) / lim)}%）` : ''}`);
  };
  log.info('\n合計（マニフェストの素材だけ。いまのゲームのコート・キャラなどは別）');
  line('三角形', total.tris, limit.maxTris);
  line('描画回数', total.draws, limit.maxDraws);
  line('GPUの絵', total.texGPU, limit.maxTexGPU, fmtBytes);
  line('ダウンロード', total.download, limit.maxDownload, fmtBytes);
}
