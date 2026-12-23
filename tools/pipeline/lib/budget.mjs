// 画面全体の重さの見積もり：マニフェストの「何個ならべるか（count）」×「1個の重さ」
// ・instanced: true の素材は、何個ならべても描画1回分（InstancedMesh）として数える
// ・budget.onScreen：{ "id の頭": 同時に画面に出る数 }。例 { "char.": 2 }＝キャラは10人いても、画面に出るのは2人
//   その素材は、重い順に その数だけ数える（三角形・描画・GPU の絵）。ダウンロードは ぜんぶ数える
// ・"load": "select" の素材（夕方・夜の空・くつ・マイせんしゅの体など）は、えらんだときだけ読む
//   ダウンロード（download＝はじめに読む ぶん。上限 maxDownload）には入れず、select（上限 maxSelect）に べつに 数える
import fsp from 'node:fs/promises';
import path from 'node:path';
import { inspect } from './glb.mjs';
import { loadManifest, abs, exists, log, fmtBytes } from './util.mjs';
import { outFiles } from './audio.mjs';
import { ktx2Options, ktx2Info, pbrKTX2Maps } from './ktx2.mjs';

async function dirBytes(p) {
  const st = await fsp.stat(p);
  if (!st.isDirectory()) return st.size;
  let s = 0;
  for (const f of await fsp.readdir(p)) s += await dirBytes(path.join(p, f));
  return s;
}

// 同時に画面に出る数の決まり（onScreen）で、どの組に入るか
export function groupOf(id, onScreen = {}) {
  return (
    Object.keys(onScreen)
      .filter((p) => typeof onScreen[p] === 'number' && id.startsWith(p))
      .sort((a, b) => b.length - a.length)[0] || null
  );
}

// rows（1行＝1素材の重さ）から合計を出す。onScreen の組は、重い順に その数だけ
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

export async function budget() {
  const m = await loadManifest();
  const rows = [];
  for (const a of m.assets) {
    const out = abs(a.out);
    if (a.kind === 'sfx' || a.kind === 'bgm') {
      // 音：いくつか作る音は、ぜんぶのファイルを足す
      const fs = outFiles(a).filter(exists);
      if (!fs.length) rows.push({ id: a.id, missing: true });
      else rows.push({ id: a.id, bytes: (await Promise.all(fs.map(dirBytes))).reduce((s, v) => s + v, 0) });
      continue;
    }
    if (!exists(out)) {
      rows.push({ id: a.id, missing: true });
      continue;
    }
    const bytes = await dirBytes(out);
    // 空：KTX2 が あれば、ゲームは JPG の かわりに それを 読む（GPU には 1画素 1バイト・mipmap で 4/3 倍。JPG なら 4バイト）
    if (a.kind === 'sky') {
      const k = out.replace(/\.\w+$/, '.ktx2');
      const r = { id: a.id, bytes, select: a.load === 'select' };
      if (ktx2Options(m, a.ktx2) && exists(k)) {
        const buf = await fsp.readFile(k);
        const h = ktx2Info(buf);
        Object.assign(r, { bytes: buf.length, ktx2: true, gpu: h ? (h.w * h.h * 4) / 3 : 0 });
      }
      rows.push(r);
      continue;
    }
    // 質感（pbr）：KTX2 の ある 絵は、ゲームは JPG の かわりに それを 読む（VS-1d）。読む ほうの ファイルだけ 足す
    if (a.kind === 'pbr') {
      const ks = pbrKTX2Maps(m, a);
      const name = a.name || a.id;
      const r = { id: a.id, bytes: 0, select: a.load === 'select' };
      for (const map of a.source?.maps || []) {
        const k = path.join(out, `${name}_${map}.ktx2`);
        const j = path.join(out, `${name}_${map}.jpg`);
        if (ks.includes(map) && exists(k)) {
          const buf = await fsp.readFile(k);
          const h = ktx2Info(buf);
          r.bytes += buf.length;
          r.ktx2 = true;
          r.gpu = (r.gpu || 0) + (h ? (h.w * h.h * 4) / 3 : 0);
        } else if (exists(j)) r.bytes += (await fsp.stat(j)).size;
      }
      rows.push(r);
      continue;
    }
    if (a.kind !== 'model') {
      rows.push({ id: a.id, bytes, select: a.load === 'select' });
      continue;
    }
    const r = await inspect(a.out);
    const n = a.count || 1;
    const d = a.instanced ? r.prims : r.prims * n;
    rows.push({ id: a.id, count: n, tris: r.tris * n, draws: d, texGPU: r.texGPU, bytes, select: a.load === 'select' });
  }
  const b = m.budget || {};
  return { rows, total: totals(rows, b.onScreen), limit: b };
}

export async function cli() {
  const { rows, total, limit } = await budget();
  log.info('素材                     個数     三角形     描画   GPUの絵   ファイル');
  for (const r of rows) {
    if (r.missing) {
      log.info(`${r.id.padEnd(24)} （まだない）`);
      continue;
    }
    log.info(
      `${(r.id + (r.select ? '（えらぶと）' : '') + (r.ktx2 ? '（KTX2）' : '')).padEnd(24)} ${String(r.count ?? '').padStart(4)} ${String(r.tris?.toLocaleString() ?? '').padStart(10)} ${String(r.draws ?? '').padStart(6)} ${(r.texGPU !== undefined ? fmtBytes(r.texGPU) : r.gpu ? `(${fmtBytes(r.gpu)})` : '').padStart(9)} ${fmtBytes(r.bytes).padStart(9)}`,
    );
  }
  const line = (name, v, lim, f = (x) => x.toLocaleString()) => {
    const over = lim && v > lim;
    (over ? log.err : log.ok)(`${name} ${f(v)}${lim ? ` / 上限 ${f(lim)}（${Math.round((100 * v) / lim)}%）` : ''}`);
  };
  log.info('\n合計（マニフェストの素材だけ。いまのゲームのコート・キャラなどは別）');
  for (const [p, n] of Object.entries(limit.onScreen || {})) {
    if (typeof n === 'number') {
      log.info(`・${p}〜 は、同時に画面に出る ${n}個ぶん（重い順）だけ数える。ダウンロードは ぜんぶ`);
    }
  }
  log.info('・ダウンロードは、はじめに読む ぶん と、えらんだときだけ読む ぶん（"load": "select"）を べつに 数える');
  line('三角形', total.tris, limit.maxTris);
  line('描画回数', total.draws, limit.maxDraws);
  line('GPUの絵', total.texGPU, limit.maxTexGPU, fmtBytes);
  line('ダウンロード（はじめに読む）', total.download, limit.maxDownload, fmtBytes);
  line('ダウンロード（えらぶと読む）', total.select, limit.maxSelect, fmtBytes);
}
