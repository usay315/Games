// GLB を調べる・軽くする・大きさをそろえる（gltf.report の中身と同じ glTF-Transform を、コマンドで使う）
// ・ブラウザの gltf.report に手でドロップする代わり。設定をマニフェストに書けば、何度でも同じ結果になる
import path from 'node:path';
import fsp from 'node:fs/promises';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, resample, getBounds, draco, meshopt, unpartition, flatten, join, normals } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { abs, rel, log, num, ensureDir, fmtBytes } from './util.mjs';

const QUIET = new Logger(Logger.Verbosity.ERROR);
let ioP = null;
export function getIO() {
  if (!ioP) ioP = (async () => {
    await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
    return new NodeIO().setLogger(QUIET).registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });
  })();
  return ioP;
}

// 三角形の数（描くときの数。インスタンスは1回分）
function triCount(prim) {
  const idx = prim.getIndices(), pos = prim.getAttribute('POSITION');
  const n = idx ? idx.getCount() : pos ? pos.getCount() : 0;
  const mode = prim.getMode();
  if (mode === 4) return n / 3;           // TRIANGLES
  if (mode === 5 || mode === 6) return Math.max(0, n - 2); // STRIP / FAN
  return 0;
}

async function imageSize(tex) {
  const img = tex.getImage();
  if (!img) return null;
  try { const m = await sharp(Buffer.from(img)).metadata(); return { w: m.width, h: m.height }; } catch { return null; }
}

// 中身の数字（検査・レポートで使う）
export async function inspectDoc(doc, fileBytes) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  let tris = 0, verts = 0, prims = 0;
  const meshUse = new Map();
  for (const node of root.listNodes()) if (node.getMesh()) meshUse.set(node.getMesh(), (meshUse.get(node.getMesh()) || 0) + 1);
  for (const mesh of root.listMeshes()) {
    const uses = meshUse.get(mesh) || 1;
    for (const p of mesh.listPrimitives()) {
      prims += uses; tris += triCount(p) * uses;
      verts += (p.getAttribute('POSITION')?.getCount() || 0) * uses;
    }
  }
  const bounds = scene ? getBounds(scene) : { min: [0, 0, 0], max: [0, 0, 0] };
  const size = bounds.max.map((v, i) => v - bounds.min[i]);
  const textures = [];
  for (const t of root.listTextures()) textures.push({ name: t.getName() || t.getURI(), mime: t.getMimeType(), bytes: t.getImage()?.byteLength || 0, ...(await imageSize(t)) });
  const materials = root.listMaterials().map((m) => ({
    name: m.getName(), rough: m.getRoughnessFactor(), metal: m.getMetallicFactor(), hasMap: !!m.getBaseColorTexture(),
    hasNormal: !!m.getNormalTexture(), hasMR: !!m.getMetallicRoughnessTexture(), color: m.getBaseColorFactor().map((v) => +v.toFixed(3)),
  }));
  const skins = root.listSkins().map((s) => ({ name: s.getName(), joints: s.listJoints().map((j) => j.getName()) }));
  const animations = root.listAnimations().map((a) => {
    let dur = 0;
    for (const s of a.listSamplers()) { const inp = s.getInput(); if (inp) dur = Math.max(dur, inp.getMax([])[0] || 0); }
    return { name: a.getName(), duration: +dur.toFixed(3), channels: a.listChannels().length };
  });
  const ext = root.listExtensionsUsed().map((e) => e.extensionName);
  // GPU に載る絵の量（RGBA8＋ミップマップで約 4/3 倍）
  const texGPU = textures.reduce((s, t) => s + (t.w ? t.w * t.h * 4 * 4 / 3 : 0), 0);
  return {
    bytes: fileBytes, tris: Math.round(tris), verts, prims, meshes: root.listMeshes().length, nodes: root.listNodes().length,
    materials, textures, texGPU, skins, animations, extensions: ext,
    bounds: { min: bounds.min.map((v) => +v.toFixed(4)), max: bounds.max.map((v) => +v.toFixed(4)), size: size.map((v) => +v.toFixed(4)) },
  };
}

export async function inspect(file) {
  const io = await getIO();
  const doc = await io.read(abs(file));
  const st = await fsp.stat(abs(file));
  return inspectDoc(doc, st.size);
}

export function printInspect(file, r) {
  log.info(`${rel(abs(file))}  ${fmtBytes(r.bytes)}`);
  log.info(`  三角形 ${r.tris.toLocaleString()}  頂点 ${r.verts.toLocaleString()}  描画 ${r.prims}回  メッシュ ${r.meshes}  ノード ${r.nodes}`);
  log.info(`  大きさ（m）幅 ${r.bounds.size[0]} × 高さ ${r.bounds.size[1]} × 奥 ${r.bounds.size[2]}   いちばん下 y=${r.bounds.min[1]}`);
  log.info(`  絵 ${r.textures.map((t) => `${t.w}x${t.h}${t.mime === 'image/webp' ? 'webp' : t.mime === 'image/png' ? 'png' : 'jpg'}`).join(', ') || 'なし'}  GPU約 ${fmtBytes(r.texGPU)}`);
  log.info(`  材質 ${r.materials.map((m) => `${m.name || '?'}(粗さ${+m.rough.toFixed(2)} 金属${+m.metal.toFixed(2)}${m.hasMap ? ' 絵' : ' 色のみ'})`).join(', ')}`);
  if (r.skins.length) log.info(`  骨 ${r.skins.map((s) => `${s.joints.length}本（${s.joints.slice(0, 4).join(', ')}…）`).join(' / ')}`);
  if (r.animations.length) log.info(`  動き ${r.animations.map((a) => `${a.name}(${a.duration}s)`).join(', ')}`);
  if (r.extensions.length) log.info(`  拡張 ${r.extensions.join(', ')}`);
}

// ---------- 大きさ・置き方をそろえる ----------
// ・高さを height(m) に、足元（いちばん下）を y=0 に、左右・前後のまん中を原点に
// ・いまある一番上のノードたちを、新しい親ノード（__normalize）の下に入れて、その親の変形で合わせる
//   （骨入りのモデルも、骨ごと動くので安全）
export function normalizeDoc(doc, { height, ground = true, center = true, yaw = 0 } = {}) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = getBounds(scene);
  const h = b.max[1] - b.min[1];
  const s = height ? height / h : 1;
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const tx = center ? -cx * s : 0, ty = ground ? -b.min[1] * s : 0, tz = center ? -cz * s : 0;
  const parent = doc.createNode('__normalize').setScale([s, s, s]);
  // まわす（y軸）：正面の向きをそろえる。まわしてから位置を合わせる
  const q = [0, Math.sin((yaw * Math.PI) / 360), 0, Math.cos((yaw * Math.PI) / 360)];
  if (yaw) {
    parent.setRotation(q);
    const c = Math.cos((yaw * Math.PI) / 180), sn = Math.sin((yaw * Math.PI) / 180);
    parent.setTranslation([tx * c + tz * sn, ty, -tx * sn + tz * c]);
  } else parent.setTranslation([tx, ty, tz]);
  for (const child of scene.listChildren()) { scene.removeChild(child); parent.addChild(child); }
  scene.addChild(parent);
  return { scale: s, before: { min: b.min, max: b.max } };
}

// ---------- テカリを抑える ----------
// 粗さの下限（roughness-min）・金属の上限（metal-max）。絵（metallicRoughness テクスチャ）があれば絵の画素も直す
async function tameShine(doc, { roughMin, metalMax }) {
  if (roughMin === undefined && metalMax === undefined) return;
  const done = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    if (roughMin !== undefined && !m.getMetallicRoughnessTexture()) m.setRoughnessFactor(Math.max(m.getRoughnessFactor(), roughMin));
    if (metalMax !== undefined) m.setMetallicFactor(Math.min(m.getMetallicFactor(), metalMax));
    const t = m.getMetallicRoughnessTexture();
    if (!t || done.has(t)) continue;
    done.add(t);
    // 絵の G＝粗さ、B＝金属。係数（factor）をかけた最終の値が下限・上限に収まるように画素を直す
    const rf = m.getRoughnessFactor() || 1, mf = m.getMetallicFactor();
    const { data, info } = await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      if (roughMin !== undefined) data[i + 1] = Math.max(data[i + 1], Math.min(255, Math.ceil((roughMin / rf) * 255)));
      if (metalMax !== undefined && mf > 0) data[i + 2] = Math.min(data[i + 2], Math.floor((metalMax / mf) * 255));
    }
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    t.setImage(png).setMimeType('image/png');
  }
}

// ---------- 軽くする（ひとまとめ） ----------
// opts: height, faces（三角形の上限）, tex（絵の一辺の上限 px）, compress（draco|meshopt|none）, format（webp|jpeg|png|keep）,
//       roughMin, metalMax, yaw, keepAnimations, join（同じ材質のメッシュをまとめる）
export async function optimize(inFile, outFile, opts = {}) {
  const io = await getIO();
  const doc = await io.read(abs(inFile));
  doc.setLogger(QUIET);
  const before = await inspectDoc(doc, (await fsp.stat(abs(inFile))).size);
  const skinned = doc.getRoot().listSkins().length > 0;
  const steps = [];

  // 圧縮を一度ほどく（読み込み時に展開ずみ。書き出し時の拡張を外す）
  for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof KHRDracoMeshCompression || e instanceof EXTMeshoptCompression) e.dispose();

  await doc.transform(dedup(), prune(), unpartition());
  steps.push('dedup+prune');
  // Tripo の出力に付いてくる「体積（KHR_materials_volume）」は、透過（transmission）がないなら意味がなく、描画の負担だけ。外す
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (e.extensionName === 'KHR_materials_volume' && !doc.getRoot().listExtensionsUsed().some((x) => x.extensionName === 'KHR_materials_transmission')) { e.dispose(); steps.push('volume拡張を外す'); }
  }
  if (!skinned && opts.join !== false) { await doc.transform(flatten(), join({ keepNamed: false })); steps.push('flatten+join'); }
  await doc.transform(weld({}));
  steps.push('weld');

  // 三角形を減らす：上限 faces に向けて ratio を決める。形がくずれすぎないよう error の上限も付ける
  const tris = (await inspectDoc(doc, 0)).tris;
  if (opts.faces && tris > opts.faces) {
    const ratio = Math.max(0.01, opts.faces / tris);
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: opts.simplifyError ?? (skinned ? 0.005 : 0.01), lockBorder: false }));
    // 法線の付け直し（減らしたあとの面に合わせる）は、元に法線があった時だけ
    steps.push(`simplify（${tris.toLocaleString()} → 目標 ${opts.faces.toLocaleString()}）`);
  }
  // 大きさ・足元は、形を減らしたあとに合わせる（減らすと一番下の点が消えて、少し浮くことがあるため）
  if (opts.height || opts.ground !== false) {
    const n = normalizeDoc(doc, { height: opts.height, ground: opts.ground !== false, center: opts.center !== false, yaw: opts.yaw || 0 });
    steps.push(`normalize（×${n.scale.toFixed(4)}${opts.yaw ? `・${opts.yaw}°` : ''}）`);
  }
  await tameShine(doc, { roughMin: opts.roughMin, metalMax: opts.metalMax });
  if (opts.roughMin !== undefined || opts.metalMax !== undefined) steps.push(`テカリ（粗さ≥${opts.roughMin ?? '-'}・金属≤${opts.metalMax ?? '-'}）`);

  if (opts.keepAnimations !== false && doc.getRoot().listAnimations().length) { await doc.transform(resample()); steps.push('resample（動きのキーを間引く）'); }

  // 絵：一辺の上限＋形式（webp が軽い。iPad の Safari 14 以降は対応）
  const fmt = opts.format || 'webp';
  if (opts.tex || fmt !== 'keep') {
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: fmt === 'keep' ? undefined : fmt, resize: opts.tex ? [opts.tex, opts.tex] : undefined, quality: opts.quality ?? 85 }));
    steps.push(`絵 ${opts.tex ? `≤${opts.tex}px ` : ''}${fmt}`);
  }
  await doc.transform(prune(), dedup());

  // 形の圧縮。three.js 側は DRACOLoader（draco）か MeshoptDecoder（meshopt）が要る
  const comp = opts.compress || 'draco';
  if (comp === 'draco') { await doc.transform(draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 })); steps.push('draco'); }
  if (comp === 'meshopt') { await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' })); steps.push('meshopt'); }

  await ensureDir(path.dirname(abs(outFile)));
  await io.write(abs(outFile), doc);
  const after = await inspect(outFile);
  return { before, after, steps };
}

export async function cli(args) {
  const [, sub, a, b] = args._;
  if (sub === 'inspect') {
    if (!a) throw new Error('使い方：pipe glb inspect <file.glb> [--json]');
    const r = await inspect(a);
    if (args.json) console.log(JSON.stringify(r, null, 2)); else printInspect(a, r);
    return r;
  }
  if (sub === 'optimize') {
    if (!a || !b) throw new Error('使い方：pipe glb optimize <in.glb> <out.glb> [--height m] [--faces n] [--tex px] [--compress draco|meshopt|none] [--format webp|jpeg|keep] [--roughness-min r] [--metal-max m] [--yaw 度]');
    const r = await optimize(a, b, {
      height: num(args.height), faces: num(args.faces), tex: num(args.tex), compress: args.compress, format: args.format,
      roughMin: num(args['roughness-min']), metalMax: num(args['metal-max']), yaw: num(args.yaw, 0),
      ground: args['no-ground'] ? false : true, center: args['no-center'] ? false : true,
    });
    log.ok(`${rel(abs(a))} → ${rel(abs(b))}`);
    log.info(`  手順：${r.steps.join(' → ')}`);
    log.info(`  大きさ ${fmtBytes(r.before.bytes)} → ${fmtBytes(r.after.bytes)}（${(100 * r.after.bytes / r.before.bytes).toFixed(0)}%）  三角形 ${r.before.tris.toLocaleString()} → ${r.after.tris.toLocaleString()}  GPUの絵 ${fmtBytes(r.before.texGPU)} → ${fmtBytes(r.after.texGPU)}`);
    log.info(`  寸法 ${r.after.bounds.size.join(' × ')} m  いちばん下 y=${r.after.bounds.min[1]}`);
    return r;
  }
  throw new Error('使い方：pipe glb inspect|optimize …');
}
