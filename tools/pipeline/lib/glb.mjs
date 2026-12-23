// GLB を調べる・軽くする・大きさをそろえる。ブラウザの gltf.report と同じ glTF-Transform を使う
// 設定はマニフェストに書くので、何度実行しても同じ結果になる
import path from 'node:path';
import fsp from 'node:fs/promises';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  simplify,
  textureCompress,
  resample,
  getBounds,
  draco,
  meshopt,
  unpartition,
  flatten,
  join,
  clearNodeParent,
  clearNodeTransform,
} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { abs, rel, log, num, ensureDir, fmtBytes } from './util.mjs';
import { ktx2Doc, ktx2Info } from './ktx2.mjs';

const QUIET = new Logger(Logger.Verbosity.ERROR);
let ioP = null;
export function getIO() {
  if (!ioP) {
    ioP = (async () => {
      await MeshoptSimplifier.ready;
      await MeshoptEncoder.ready;
      await MeshoptDecoder.ready;
      return new NodeIO()
        .setLogger(QUIET)
        .registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({
          'draco3d.decoder': await draco3d.createDecoderModule(),
          'draco3d.encoder': await draco3d.createEncoderModule(),
          'meshopt.decoder': MeshoptDecoder,
          'meshopt.encoder': MeshoptEncoder,
        });
    })();
  }
  return ioP;
}

// 描くときの三角形の数
function triCount(prim) {
  const idx = prim.getIndices();
  const pos = prim.getAttribute('POSITION');
  const n = idx ? idx.getCount() : pos ? pos.getCount() : 0;
  const mode = prim.getMode();
  if (mode === 4) return n / 3; // TRIANGLES
  if (mode === 5 || mode === 6) return Math.max(0, n - 2); // STRIP / FAN
  return 0;
}

async function imageSize(tex) {
  const img = tex.getImage();
  if (!img) return null;
  if (tex.getMimeType() === 'image/ktx2') {
    const k = ktx2Info(img);
    return k ? { w: k.w, h: k.h } : null;
  }
  try {
    const m = await sharp(Buffer.from(img)).metadata();
    return { w: m.width, h: m.height };
  } catch {
    return null;
  }
}

// モデルの中身の数字。検査と表示に使う
export async function inspectDoc(doc, fileBytes) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  let tris = 0;
  let verts = 0;
  let prims = 0;
  const meshUse = new Map();
  for (const node of root.listNodes()) {
    if (node.getMesh()) meshUse.set(node.getMesh(), (meshUse.get(node.getMesh()) || 0) + 1);
  }
  for (const mesh of root.listMeshes()) {
    const uses = meshUse.get(mesh) || 1;
    for (const p of mesh.listPrimitives()) {
      prims += uses;
      tris += triCount(p) * uses;
      verts += (p.getAttribute('POSITION')?.getCount() || 0) * uses;
    }
  }
  const bounds = scene ? getBounds(scene) : { min: [0, 0, 0], max: [0, 0, 0] };
  const size = bounds.max.map((v, i) => v - bounds.min[i]);
  const textures = [];
  for (const t of root.listTextures()) {
    textures.push({
      name: t.getName() || t.getURI(),
      mime: t.getMimeType(),
      bytes: t.getImage()?.byteLength || 0,
      ...(await imageSize(t)),
    });
  }
  const materials = root.listMaterials().map((m) => ({
    name: m.getName(),
    rough: m.getRoughnessFactor(),
    metal: m.getMetallicFactor(),
    hasMap: !!m.getBaseColorTexture(),
    hasNormal: !!m.getNormalTexture(),
    hasMR: !!m.getMetallicRoughnessTexture(),
    color: m.getBaseColorFactor().map((v) => +v.toFixed(3)),
  }));
  const skins = root.listSkins().map((s) => ({ name: s.getName(), joints: s.listJoints().map((j) => j.getName()) }));
  const animations = root.listAnimations().map((a) => {
    let dur = 0;
    for (const s of a.listSamplers()) {
      const inp = s.getInput();
      if (inp) dur = Math.max(dur, inp.getMax([])[0] || 0);
    }
    return { name: a.getName(), duration: +dur.toFixed(3), channels: a.listChannels().length };
  });
  const ext = root.listExtensionsUsed().map((e) => e.extensionName);
  // GPU に載る絵の量。mipmap を含めて 4/3 倍になる
  // JPG・PNG・WebP は1画素4バイト（RGBA8）に広がる。KTX2 は端末の形式によって1画素 0.5〜1バイトなので、多いほうの1バイトで数える
  const texGPU = textures.reduce((s, t) => s + (t.w ? (t.w * t.h * (t.mime === 'image/ktx2' ? 1 : 4) * 4) / 3 : 0), 0);
  return {
    bytes: fileBytes,
    tris: Math.round(tris),
    verts,
    prims,
    meshes: root.listMeshes().length,
    nodes: root.listNodes().length,
    materials,
    textures,
    texGPU,
    skins,
    animations,
    extensions: ext,
    bounds: {
      min: bounds.min.map((v) => +v.toFixed(4)),
      max: bounds.max.map((v) => +v.toFixed(4)),
      size: size.map((v) => +v.toFixed(4)),
    },
  };
}

export async function inspect(file) {
  const io = await getIO();
  const doc = await io.read(abs(file));
  const st = await fsp.stat(abs(file));
  return inspectDoc(doc, st.size);
}

const MIME_LABEL = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/ktx2': 'ktx2' };
export function printInspect(file, r) {
  log.info(`${rel(abs(file))}  ${fmtBytes(r.bytes)}`);
  log.info(
    `  三角形 ${r.tris.toLocaleString()}  頂点 ${r.verts.toLocaleString()}  描画 ${r.prims}回  メッシュ ${r.meshes}  ノード ${r.nodes}`,
  );
  log.info(
    `  大きさ（m）幅 ${r.bounds.size[0]} × 高さ ${r.bounds.size[1]} × 奥行き ${r.bounds.size[2]}   下端 y=${r.bounds.min[1]}`,
  );
  log.info(
    `  絵 ${r.textures.map((t) => `${t.w}x${t.h}${MIME_LABEL[t.mime] || 'jpg'}`).join(', ') || 'なし'}  GPU約 ${fmtBytes(r.texGPU)}`,
  );
  log.info(
    `  材質 ${r.materials.map((m) => `${m.name || '?'}(粗さ${+m.rough.toFixed(2)} 金属${+m.metal.toFixed(2)}${m.hasMap ? ' 絵' : ' 色のみ'})`).join(', ')}`,
  );
  if (r.skins.length) {
    log.info(`  骨 ${r.skins.map((s) => `${s.joints.length}本（${s.joints.slice(0, 4).join(', ')}…）`).join(' / ')}`);
  }
  if (r.animations.length) log.info(`  動き ${r.animations.map((a) => `${a.name}(${a.duration}s)`).join(', ')}`);
  if (r.extensions.length) log.info(`  拡張 ${r.extensions.join(', ')}`);
}

// ---------- 大きさと置き方をそろえる ----------
// 高さを height（m）にし、足元を y=0、左右と前後の中心を原点に合わせる
// 最上位のノードを新しい親（__normalize）の下に入れ、親の変形だけで合わせる。骨入りのモデルも骨ごと動くので、形がくずれない
export function normalizeDoc(doc, { height, ground = true, center = true, yaw = 0 } = {}) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = getBounds(scene);
  const h = b.max[1] - b.min[1];
  const s = height ? height / h : 1;
  const cx = (b.min[0] + b.max[0]) / 2;
  const cz = (b.min[2] + b.max[2]) / 2;
  const tx = center ? -cx * s : 0;
  const ty = ground ? -b.min[1] * s : 0;
  const tz = center ? -cz * s : 0;
  const parent = doc.createNode('__normalize').setScale([s, s, s]);
  // y 軸まわりに回して正面の向きをそろえる。位置は、回したあとの向きで合わせる
  const q = [0, Math.sin((yaw * Math.PI) / 360), 0, Math.cos((yaw * Math.PI) / 360)];
  if (yaw) {
    parent.setRotation(q);
    const c = Math.cos((yaw * Math.PI) / 180);
    const sn = Math.sin((yaw * Math.PI) / 180);
    parent.setTranslation([tx * c + tz * sn, ty, -tx * sn + tz * c]);
  } else parent.setTranslation([tx, ty, tz]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    parent.addChild(child);
  }
  scene.addChild(parent);
  return { scale: s, before: { min: b.min, max: b.max } };
}

// ---------- 長い物（ラケット）の向きをそろえる ----------
// Tripo の出力は置き方がばらばらなので、頂点の散らばり（主成分）から向きを決める
// 最も長い向きを Y、最も薄い向きを Z（ラケットの面の向き）、残りを X にする。太い端（頭）が -Y、細い端（グリップ）が +Y になる。
// 長さを length（m）にし、細い端を y = top に置く。ゲームでは、原点を手の骨に付けるだけでよい（docs/ASSET_CONTRACT.md）
export function alignLongDoc(doc, { length, top = 0 } = {}) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const pts = [];
  const v = [0, 0, 0];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const n = pos.getCount();
      const step = Math.max(1, Math.floor(n / 20000));
      for (let i = 0; i < n; i += step) {
        pos.getElement(i, v);
        pts.push([
          m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
          m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
          m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
        ]);
      }
    }
  });
  if (pts.length < 4) throw new Error('向きをそろえられない：頂点がない');
  const c = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
  const C = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - c[i]) * (p[j] - c[j]);
  const { vals, vecs } = eigSym3(C);
  const ord = [0, 1, 2].sort((a, b) => vals[b] - vals[a]); // 長さ、幅、厚みの順
  const u = vecs[ord[0]];
  const w = vecs[ord[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // 両端から 30% までの頂点の幅を比べて、太い端を決める
  const t = pts.map((p) => dot(p, u));
  const tmin = Math.min(...t);
  const tmax = Math.max(...t);
  const L = tmax - tmin;
  const spread = (sel) => {
    const q = pts.filter((p, i) => sel(t[i])).map((p) => dot(p, w));
    return q.length ? Math.max(...q) - Math.min(...q) : 0;
  };
  const headUp = spread((x) => x > tmax - 0.3 * L) > spread((x) => x < tmin + 0.3 * L);
  const ey = headUp ? u.map((x) => -x) : u;
  const ex = w;
  const ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]]; // 右手系
  const R = [ex, ey, ez];
  const rp = pts.map((p) => R.map((r) => dot(r, p)));
  const lo = [0, 1, 2].map((k) => Math.min(...rp.map((p) => p[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...rp.map((p) => p[k])));
  const s = length ? length / (hi[1] - lo[1]) : 1;
  const parent = doc
    .createNode('__align')
    .setScale([s, s, s])
    .setRotation(quatFromRows(R))
    .setTranslation([(-s * (lo[0] + hi[0])) / 2, top - s * hi[1], (-s * (lo[2] + hi[2])) / 2]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    parent.addChild(child);
  }
  scene.addChild(parent);
  // 骨がなければ、変形を頂点に焼きこむ。ノードに回転が残らないので、three.js での大きさの計算や当たり判定にそのまま使える
  if (!root.listSkins().length) {
    const meshNodes = [];
    parent.traverse((n) => {
      if (n.getMesh()) meshNodes.push(n);
    });
    for (const n of meshNodes) {
      clearNodeParent(n);
      clearNodeTransform(n);
    }
    parent.dispose();
  }
  return { scale: s, size: [0, 1, 2].map((k) => (hi[k] - lo[k]) * s), headWasUp: headUp };
}

// ---------- ラケットの頭の内側（ガット）を抜く ----------
// Tripo が作るガットは、軽くすると穴だらけになる。頭の内側の三角形を消し、ゲームで透ける糸の絵を貼る
// 頭の形は、高さごとの幅から楕円（中心 cy、幅の半分 a、高さの半分 b）として求め、その k 倍より内側を消す。
// 求めた楕円はノードの extras.racketHead に書く。three.js では userData.racketHead で読める。
// alignLongDoc で向きをそろえ、変形を焼きこんだあとに使う
export function hollowHeadDoc(doc, { k = 0.86 } = {}) {
  const nodes = doc
    .getRoot()
    .listNodes()
    .filter((n) => n.getMesh());
  const pos = [];
  for (const n of nodes) {
    for (const prim of n.getMesh().listPrimitives()) {
      const a = prim.getAttribute('POSITION');
      const v = [0, 0, 0];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v);
        pos.push([v[0], v[1]]);
      }
    }
  }
  const ymin = Math.min(...pos.map((p) => p[1]));
  const ymax = Math.max(...pos.map((p) => p[1]));
  const L = ymax - ymin;
  // 頭がある下側 60% のうち、幅が最も広い高さを頭の中心とする
  const bins = new Map();
  for (const [x, y] of pos) {
    if (y > ymin + 0.6 * L) continue;
    const b = Math.round(y / 0.005);
    bins.set(b, Math.max(bins.get(b) || 0, Math.abs(x)));
  }
  let cy = ymin;
  let a = 0;
  for (const [b, w] of bins) {
    if (w > a) {
      a = w;
      cy = b * 0.005;
    }
  }
  const b = cy - ymin;
  const inside = (x, y) => (x / (a * k)) ** 2 + ((y - cy) / (b * k)) ** 2 < 1;
  let removed = 0;
  for (const n of nodes) {
    for (const prim of n.getMesh().listPrimitives()) {
      const P = prim.getAttribute('POSITION');
      const I = prim.getIndices();
      if (!I) continue;
      const v = [0, 0, 0];
      const keep = [];
      const inn = (i) => {
        P.getElement(i, v);
        return inside(v[0], v[1]);
      };
      const arr = I.getArray();
      for (let t = 0; t < arr.length; t += 3) {
        if (inn(arr[t]) && inn(arr[t + 1]) && inn(arr[t + 2])) {
          removed++;
          continue;
        }
        keep.push(arr[t], arr[t + 1], arr[t + 2]);
      }
      I.setArray(new arr.constructor(keep));
    }
  }
  const head = { cy: +cy.toFixed(4), a: +a.toFixed(4), b: +b.toFixed(4), k };
  for (const n of nodes) n.setExtras({ ...n.getExtras(), racketHead: head });
  return { ...head, removed };
}

// 3×3 の対称行列の固有値と固有ベクトル（ヤコビ法）
function eigSym3(A) {
  const a = A.map((r) => r.slice());
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 50; sweep++) {
    if (Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]) < 1e-14) break;
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(a[p][q]) < 1e-18) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const tt = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(tt * tt + 1);
      const sn = tt * cs;
      for (let k = 0; k < 3; k++) {
        const x = a[k][p];
        const y = a[k][q];
        a[k][p] = cs * x - sn * y;
        a[k][q] = sn * x + cs * y;
      }
      for (let k = 0; k < 3; k++) {
        const x = a[p][k];
        const y = a[q][k];
        a[p][k] = cs * x - sn * y;
        a[q][k] = sn * x + cs * y;
      }
      for (let k = 0; k < 3; k++) {
        const x = V[k][p];
        const y = V[k][q];
        V[k][p] = cs * x - sn * y;
        V[k][q] = sn * x + cs * y;
      }
    }
  }
  return { vals: [a[0][0], a[1][1], a[2][2]], vecs: [0, 1, 2].map((j) => [V[0][j], V[1][j], V[2][j]]) };
}

// 回転行列（行が新しい X・Y・Z の向き）をクォータニオン [x, y, z, w] にする
function quatFromRows(R) {
  const [[m00, m01, m02], [m10, m11, m12], [m20, m21, m22]] = R;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const S = Math.sqrt(tr + 1) * 2;
    return [(m21 - m12) / S, (m02 - m20) / S, (m10 - m01) / S, 0.25 * S];
  }
  if (m00 > m11 && m00 > m22) {
    const S = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [0.25 * S, (m01 + m10) / S, (m02 + m20) / S, (m21 - m12) / S];
  }
  if (m11 > m22) {
    const S = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / S, 0.25 * S, (m12 + m21) / S, (m02 - m20) / S];
  }
  const S = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / S, (m12 + m21) / S, 0.25 * S, (m10 - m01) / S];
}

// ---------- つやを抑える ----------
// 粗さの下限（roughMin）と金属の上限（metalMax）を当てる。粗さと金属のテクスチャがあれば、絵の画素も直す
async function tameShine(doc, { roughMin, metalMax }) {
  if (roughMin === undefined && metalMax === undefined) return;
  const done = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    if (roughMin !== undefined && !m.getMetallicRoughnessTexture()) {
      m.setRoughnessFactor(Math.max(m.getRoughnessFactor(), roughMin));
    }
    if (metalMax !== undefined) m.setMetallicFactor(Math.min(m.getMetallicFactor(), metalMax));
    const t = m.getMetallicRoughnessTexture();
    if (!t || done.has(t)) continue;
    done.add(t);
    // 絵の G が粗さ、B が金属。係数を掛けた最終の値が範囲に収まるように直す
    const rf = m.getRoughnessFactor() || 1;
    const mf = m.getMetallicFactor();
    const { data, info } = await sharp(Buffer.from(t.getImage()))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      if (roughMin !== undefined) data[i + 1] = Math.max(data[i + 1], Math.min(255, Math.ceil((roughMin / rf) * 255)));
      if (metalMax !== undefined && mf > 0) data[i + 2] = Math.min(data[i + 2], Math.floor((metalMax / mf) * 255));
    }
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png()
      .toBuffer();
    t.setImage(png).setMimeType('image/png');
  }
}

// ---------- 軽くする ----------
export const KTX2_DEFAULTS = { quality: 128, slots: 'baseColorTexture|normalTexture' };
// GLB を軽くして書き出す。opts の中身は次のとおり
//   height          高さ（m）。align が 'long' なら長さ
//   ground, center  false なら、足元や中心を合わせない
//   yaw             y 軸まわりの回転（度）
//   faces           三角形の上限
//   simplifyError   形のくずれの上限
//   join            false なら、同じ材質のメッシュをまとめない
//   tex             テクスチャの一辺の上限（px）
//   format          絵の形式。webp（既定）、jpeg、png、keep（変えない）
//   compress        形の圧縮。draco（既定）、meshopt、none
//   roughMin        粗さの下限。metalMax は金属の上限
//   align           'long' なら、長い物の向きをそろえて細い端を y = top に置く
//   hollow          align のあとで、ラケットの頭の内側を抜く。数なら楕円の倍率
//   colorOnly       色のテクスチャだけを残す
//   ktx2            true か { quality（1〜255）, slots }。絵を KTX2 にする（ktx2.mjs）
//   keepAnimations  false なら、動きのキーの間引きをしない
export async function optimize(inFile, outFile, opts = {}) {
  const io = await getIO();
  const doc = await io.read(abs(inFile));
  doc.setLogger(QUIET);
  const before = await inspectDoc(doc, (await fsp.stat(abs(inFile))).size);
  const skinned = doc.getRoot().listSkins().length > 0;
  const steps = [];

  // 圧縮の拡張を外す。中身は読みこんだときに展開されている
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (e instanceof KHRDracoMeshCompression || e instanceof EXTMeshoptCompression) e.dispose();
  }

  await doc.transform(dedup(), prune(), unpartition());
  steps.push('dedup+prune');
  // Tripo の出力に付く KHR_materials_volume は、透過がなければ見た目に効かず、描画が重くなるだけなので外す
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (
      e.extensionName === 'KHR_materials_volume' &&
      !doc
        .getRoot()
        .listExtensionsUsed()
        .some((x) => x.extensionName === 'KHR_materials_transmission')
    ) {
      e.dispose();
      steps.push('volume拡張を外す');
    }
  }
  if (!skinned && opts.join !== false) {
    await doc.transform(flatten(), join({ keepNamed: false }));
    steps.push('flatten+join');
  }
  await doc.transform(weld({}));
  steps.push('weld');

  // 三角形を上限 faces まで減らす。error の上限で、形がくずれすぎるのを防ぐ
  const tris = (await inspectDoc(doc, 0)).tris;
  if (opts.faces && tris > opts.faces) {
    const ratio = Math.max(0.01, opts.faces / tris);
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio,
        error: opts.simplifyError ?? (skinned ? 0.005 : 0.01),
        lockBorder: false,
      }),
    );
    steps.push(`simplify（${tris.toLocaleString()} → 目標 ${opts.faces.toLocaleString()}）`);
  }
  // 減らすと最も低い頂点が消えて少し浮くことがあるので、大きさと足元は、三角形を減らしたあとに合わせる
  if (opts.align === 'long') {
    const n = alignLongDoc(doc, { length: opts.height, top: opts.top ?? 0 });
    steps.push(`向きそろえ（長い物：×${n.scale.toFixed(4)}・${n.size.map((x) => x.toFixed(3)).join('×')}m）`);
    if (opts.hollow) {
      const h = hollowHeadDoc(doc, { k: opts.hollow === true ? undefined : opts.hollow });
      await doc.transform(prune());
      steps.push(`頭の内側を抜く（三角形 ${h.removed}・頭 y=${h.cy} 幅の半分 ${h.a} 高さの半分 ${h.b}）`);
    }
  } else if (opts.height || opts.yaw || opts.ground !== false || opts.center !== false) {
    const n = normalizeDoc(doc, {
      height: opts.height,
      ground: opts.ground !== false,
      center: opts.center !== false,
      yaw: opts.yaw || 0,
    });
    steps.push(`normalize（×${n.scale.toFixed(4)}${opts.yaw ? `・${opts.yaw}°` : ''}）`);
  }
  await tameShine(doc, { roughMin: opts.roughMin, metalMax: opts.metalMax });
  if (opts.roughMin !== undefined || opts.metalMax !== undefined) {
    steps.push(`つや（粗さ≥${opts.roughMin ?? '-'}・金属≤${opts.metalMax ?? '-'}）`);
  }

  if (opts.keepAnimations !== false && doc.getRoot().listAnimations().length) {
    await doc.transform(resample());
    steps.push('resample（動きのキーを間引く）');
  }

  if (opts.colorOnly) {
    let n = 0;
    for (const m of doc.getRoot().listMaterials()) {
      for (const k of ['Normal', 'MetallicRoughness', 'Occlusion']) {
        if (m[`get${k}Texture`]()) {
          m[`set${k}Texture`](null);
          n++;
        }
      }
      // 粗さと金属のテクスチャを外すと係数の 1 がそのまま効き、暗く見えるので、つやなしにする
      m.setMetallicFactor(0).setRoughnessFactor(1);
    }
    await doc.transform(prune());
    steps.push(`色のテクスチャだけ（${n}枚外す）`);
  }

  // 絵を縮小し、形式を変える。webp は軽く、iPad の Safari 14 以降で読める
  const fmt = opts.format || 'webp';
  const resize = opts.tex ? [opts.tex, opts.tex] : undefined;
  // KTX2 にする絵は、縮小して PNG にしてから KTX2 にする。WebP を経由すると画質が2回落ちるため。
  // KTX2 になった絵は、あとの textureCompress が飛ばす
  if (opts.ktx2) {
    const k = { ...KTX2_DEFAULTS, ...(opts.ktx2 === true ? {} : opts.ktx2) };
    await doc.transform(
      textureCompress({ encoder: sharp, targetFormat: 'png', resize, slots: new RegExp(`^(${k.slots})$`) }),
    );
    const r = await ktx2Doc(doc, k);
    if (r.n) steps.push(`KTX2 ${r.n}枚（q${k.quality}）`);
  }
  if (opts.tex || fmt !== 'keep') {
    await doc.transform(
      textureCompress({
        encoder: sharp,
        targetFormat: fmt === 'keep' ? undefined : fmt,
        resize,
        quality: opts.quality ?? 85,
      }),
    );
    steps.push(`絵 ${opts.tex ? `≤${opts.tex}px ` : ''}${fmt}`);
  }
  await doc.transform(prune(), dedup());

  // 形の圧縮。three.js では、draco は DRACOLoader、meshopt は MeshoptDecoder で読む
  const comp = opts.compress || 'draco';
  if (comp === 'draco') {
    await doc.transform(
      draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
    );
    steps.push('draco');
  }
  if (comp === 'meshopt') {
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    steps.push('meshopt');
  }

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
    if (args.json) console.log(JSON.stringify(r, null, 2));
    else printInspect(a, r);
    return r;
  }
  if (sub === 'optimize') {
    if (!a || !b) {
      throw new Error(
        '使い方：pipe glb optimize <in.glb> <out.glb> [--height m] [--faces n] [--tex px] [--compress draco|meshopt|none] [--format webp|jpeg|png|keep] [--roughness-min r] [--metal-max m] [--yaw 度] [--align long --top m] [--no-ground] [--no-center] [--color-only] [--ktx2 [画質]]',
      );
    }
    const r = await optimize(a, b, {
      height: num(args.height),
      faces: num(args.faces),
      tex: num(args.tex),
      compress: args.compress,
      format: args.format,
      roughMin: num(args['roughness-min']),
      metalMax: num(args['metal-max']),
      yaw: num(args.yaw, 0),
      align: args.align,
      top: num(args.top),
      ground: !args['no-ground'],
      center: !args['no-center'],
      colorOnly: !!args['color-only'],
      ktx2: args.ktx2 ? (args.ktx2 === true ? true : { quality: num(args.ktx2) }) : undefined,
    });
    log.ok(`${rel(abs(a))} → ${rel(abs(b))}`);
    log.info(`  手順：${r.steps.join(' → ')}`);
    log.info(
      `  大きさ ${fmtBytes(r.before.bytes)} → ${fmtBytes(r.after.bytes)}（${((100 * r.after.bytes) / r.before.bytes).toFixed(0)}%）  三角形 ${r.before.tris.toLocaleString()} → ${r.after.tris.toLocaleString()}  GPUのテクスチャ ${fmtBytes(r.before.texGPU)} → ${fmtBytes(r.after.texGPU)}`,
    );
    log.info(`  寸法 ${r.after.bounds.size.join(' × ')} m  下端 y=${r.after.bounds.min[1]}`);
    return r;
  }
  throw new Error('使い方：pipe glb inspect|optimize …');
}
