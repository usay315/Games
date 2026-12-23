// 決まり（docs/ASSET_CONTRACT.md）に合っているかを、数字で自動チェックする
// ・見た目の良し悪しは人が見る。ここでは「数字で決まること」だけを判定する
import { getIO, inspectDoc } from './glb.mjs';
import { abs, rel, log, exists, loadManifest, contractFor, fmtBytes } from './util.mjs';
import fsp from 'node:fs/promises';

// Mixamo 形式の骨（three.js の読みこみで「mixamorig:」「mixamorig_」は消えることがあるので、頭の部分は無視して比べる）
export const MIXAMO_CORE = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
];
export const boneCore = (n) =>
  String(n)
    .replace(/^mixamorig\d*[:_]?/i, '')
    .replace(/^.*[|:]/, '');

const PASS = 'pass';
const WARN = 'warn';
const FAIL = 'fail';

// 1つのファイルを調べる。c＝決まり（contract）、expect＝{ height, align, top }（align: 'long' は長い物：マニフェストの optimize.align）
export async function validateFile(file, c = {}, expect = {}) {
  const checks = [];
  const add = (level, name, msg) => checks.push({ level, name, msg });
  if (!exists(abs(file))) {
    add(FAIL, 'file', `ファイルがない：${file}`);
    return { file, checks, ok: false };
  }
  const io = await getIO();
  const doc = await io.read(abs(file));
  const st = await fsp.stat(abs(file));
  const r = await inspectDoc(doc, st.size);

  // 大きさ（m）と足元
  const h = r.bounds.size[1];
  const tol = c.heightTol ?? 0.03;
  if (expect.height) {
    const d = Math.abs(h - expect.height) / expect.height;
    add(d <= tol ? PASS : FAIL, 'height', `高さ ${h.toFixed(3)}m（決まり ${expect.height}m ±${tol * 100}%）`);
  } else if (c.heightRange) {
    const [lo, hi] = c.heightRange;
    add(h >= lo && h <= hi ? PASS : FAIL, 'height', `高さ ${h.toFixed(3)}m（決まり ${lo}〜${hi}m）`);
  }
  const g = c.groundTol ?? 0.01;
  if (expect.align === 'long') {
    // 長い物（ラケット）：原点はグリップの端の近く（いちばん上が y=top）。足元の決まりはない
    const top = expect.top ?? 0;
    add(
      Math.abs(r.bounds.max[1] - top) <= g ? PASS : FAIL,
      'origin',
      `いちばん上 y=${r.bounds.max[1]}（決まり ${top} ±${g}m：グリップの端）`,
    );
  } else {
    add(Math.abs(r.bounds.min[1]) <= g ? PASS : FAIL, 'ground', `いちばん下 y=${r.bounds.min[1]}（決まり 0 ±${g}m）`);
  }
  const cx = (r.bounds.min[0] + r.bounds.max[0]) / 2;
  const cz = (r.bounds.min[2] + r.bounds.max[2]) / 2;
  const off = Math.hypot(cx, cz);
  const lim = Math.max(0.02, 0.1 * Math.max(r.bounds.size[0], r.bounds.size[2]));
  if (c.centered !== false) add(off <= lim ? PASS : WARN, 'center', `左右・前後のまん中のずれ ${off.toFixed(3)}m`);

  // 重さ
  if (c.maxTris) {
    add(
      r.tris <= c.maxTris ? PASS : FAIL,
      'tris',
      `三角形 ${r.tris.toLocaleString()}（上限 ${c.maxTris.toLocaleString()}）`,
    );
  }
  if (c.maxBytes) {
    add(r.bytes <= c.maxBytes ? PASS : FAIL, 'bytes', `ファイル ${fmtBytes(r.bytes)}（上限 ${fmtBytes(c.maxBytes)}）`);
  }
  if (c.maxTex) {
    const big = r.textures.filter((t) => Math.max(t.w || 0, t.h || 0) > c.maxTex);
    add(
      big.length ? FAIL : PASS,
      'texSize',
      big.length
        ? `絵が大きすぎる：${big.map((t) => `${t.w}x${t.h}`).join(', ')}（上限 ${c.maxTex}px）`
        : `絵の大きさ OK（上限 ${c.maxTex}px）`,
    );
  }
  if (c.maxDraws) {
    add(r.prims <= c.maxDraws ? PASS : WARN, 'draws', `描画 ${r.prims}回（目安 ${c.maxDraws}回以下。材質ごとに1回）`);
  }
  if (c.textured) {
    add(
      r.textures.length > 0 ? PASS : FAIL,
      'textured',
      r.textures.length ? `絵あり（${r.textures.length}枚）` : '絵（テクスチャ）がない。Tripo で色をつけ直す',
    );
  }
  if (c.compressed) {
    const ok = r.extensions.some((e) => e === 'KHR_draco_mesh_compression' || e === 'EXT_meshopt_compression');
    add(ok ? PASS : WARN, 'compressed', ok ? '形の圧縮あり' : '形の圧縮（draco / meshopt）がない');
  }
  // テカリ（Tripo は粗さが低め・金属っぽく出やすい）
  if (c.roughMin !== undefined) {
    const shiny = r.materials.filter((m) => !m.hasMR && m.rough < c.roughMin);
    add(
      shiny.length ? WARN : PASS,
      'shine',
      shiny.length
        ? `つやが強すぎる材質：${shiny.map((m) => `${m.name}(粗さ${m.rough.toFixed(2)})`).join(', ')}`
        : 'つやの強さ OK',
    );
  }
  if (c.metalMax !== undefined) {
    const metal = r.materials.filter((m) => m.metal > c.metalMax);
    add(
      metal.length ? WARN : PASS,
      'metal',
      metal.length ? `金属っぽすぎる材質：${metal.map((m) => `${m.name}(${m.metal})`).join(', ')}` : '金属の強さ OK',
    );
  }

  // 骨と動き
  if (c.skinned) {
    if (!r.skins.length) add(FAIL, 'skin', '骨（skin）がない。Tripo の自動の骨入れ（Mixamo 形式）を通す');
    else {
      const names = new Set(r.skins.flatMap((s) => s.joints.map(boneCore)));
      const need = c.bones === 'mixamo' || c.bones === undefined ? MIXAMO_CORE : c.bones;
      const missing = need.filter((b) => !names.has(b));
      add(
        missing.length ? FAIL : PASS,
        'bones',
        missing.length
          ? `足りない骨：${missing.join(', ')}`
          : `骨 ${names.size}本（必要な ${need.length}本はそろっている）`,
      );
      // 正面が +Z か：キャラの左腕（LeftArm）が +X 側にあるはず（glTF の決まり：正面は +Z）
      const world = (core) => {
        const n = doc
          .getRoot()
          .listNodes()
          .find((x) => boneCore(x.getName()) === core);
        return n ? n.getWorldMatrix() : null;
      };
      const L = world('LeftArm');
      const R = world('RightArm');
      if (L && R) {
        // 右腕 → 左腕 の向き。+X が主なら正面は +Z。前後（Z）の方が大きければ横向き（Tripo は +X 向きで出ることがある）
        const dx = L[12] - R[12];
        const dz = L[14] - R[14];
        const fix = Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? -90 : 90) : dx > 0 ? 0 : 180;
        const where = { 0: '', 180: 'うしろ（-Z）', '-90': '横（+X）', 90: '横（-X）' }[fix];
        add(
          fix === 0 ? PASS : FAIL,
          'facing',
          fix === 0
            ? '正面は +Z（glTF の決まりどおり）'
            : `正面が${where}を向いている。マニフェストの optimize.yaw: ${fix} で回す`,
        );
      }
    }
  }
  if (c.clips && c.clips.length) {
    const have = r.animations.map((a) => a.name.toLowerCase());
    const missing = c.clips.filter(
      (cl) =>
        !have.some((n) => n === cl.toLowerCase() || n.endsWith(`|${cl.toLowerCase()}`) || n.includes(cl.toLowerCase())),
    );
    add(
      missing.length ? (c.clipsRequired === false ? WARN : FAIL) : PASS,
      'clips',
      missing.length
        ? `足りない動き：${missing.join(', ')}（あるもの：${r.animations.map((a) => a.name).join(', ') || 'なし'}）`
        : `動き ${r.animations.length}本（${r.animations.map((a) => a.name).join(', ')}）`,
    );
  }
  const ok = !checks.some((x) => x.level === FAIL);
  return { file: rel(abs(file)), ok, checks, stats: r };
}

export function printResult(res) {
  const icon = { pass: '✔', warn: '⚠', fail: '✖' };
  (res.ok ? log.ok : log.err)(`${res.file}${res.ok ? '' : '  （決まりに合わない）'}`);
  for (const c of res.checks) if (c.level !== PASS || process.env.VERBOSE) log.info(`   ${icon[c.level]} ${c.msg}`);
}

// マニフェストの素材（out のファイル）を調べる
export async function validateAsset(m, a) {
  const c = contractFor(m, a);
  return validateFile(a.out, c, { height: a.height, align: a.optimize?.align, top: a.optimize?.top });
}

export async function cli(args) {
  const targets = args._.slice(1);
  const m = await loadManifest();
  const results = [];
  const models = m.assets.filter((a) => a.kind === 'model');
  const pick = targets.length ? targets : models.filter((a) => exists(abs(a.out))).map((a) => a.id);
  for (const t of pick) {
    if (t.endsWith('.glb') || t.endsWith('.gltf')) {
      const c = args.contract ? (m.contracts || {})[args.contract] || {} : {};
      results.push(await validateFile(t, c, { height: args.height ? Number(args.height) : undefined }));
    } else {
      const a = m.assets.find((x) => x.id === t);
      if (!a) {
        log.warn(`マニフェストにない：${t}`);
        continue;
      }
      if (a.kind !== 'model') continue;
      results.push(await validateAsset(m, a));
    }
  }
  for (const r of results) printResult(r);
  const bad = results.filter((r) => !r.ok).length;
  log.info(`\n${results.length}個中 ${results.length - bad}個 OK${bad ? `、${bad}個 だめ` : ''}`);
  if (args.json) await fsp.writeFile(abs(args.json), JSON.stringify(results, null, 2));
  if (bad) process.exitCode = 1;
  return results;
}
