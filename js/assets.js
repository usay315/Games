// 素材の読みこみ係
// ・assets/pipeline.json（素材の一覧表）の id から、できあがったファイル（out）を読む
// ・ファイルがない・読めないときは null を返す。ゲームは今の形（手づくりの形）のまま動く
// ・読みこみの進み具合は、ぜんぶ1つの LoadingManager で数える（タイトルの「じゅんび中」のバー）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// このファイルと同じ ?v= を素材にもつける（古いファイルが使い回されないように）
const V = new URL(import.meta.url).search;
const url = (p) => new URL(`../${p}`, import.meta.url).href.split('?')[0] + V;

export const manager = new THREE.LoadingManager();
const draco = new DRACOLoader(manager).setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco);
const texLoader = new THREE.TextureLoader(manager);

// 進み具合：fn(0〜1)
const listeners = [];
export function onProgress(fn) { listeners.push(fn); }
manager.onProgress = (_u, loaded, total) => { for (const f of listeners) f(total ? loaded / total : 1); };

// 素材の一覧表
let manifestP = null;
export function manifest() {
  if (!manifestP) {
    manager.itemStart('manifest');
    manifestP = fetch(url('assets/pipeline.json'))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .finally(() => manager.itemEnd('manifest'));
  }
  return manifestP;
}
export async function assetInfo(id) {
  const m = await manifest();
  return m?.assets?.find((a) => a.id === id) || null;
}

// GLB を1回だけ読む（同じファイルは使い回す）
const cache = new Map();
export function loadGLTF(path) {
  if (!cache.has(path)) {
    cache.set(path, gltfLoader.loadAsync(url(path)).catch((e) => {
      console.warn('読みこめなかった：', path, e?.message || e);
      return null;
    }));
  }
  return cache.get(path);
}

// 素材 id → { gltf, info }（info はマニフェストの1行：height・count など）。ないときは null
export async function loadModel(id) {
  const info = await assetInfo(id);
  if (!info?.out) return null;
  const gltf = await loadGLTF(info.out);
  return gltf ? { gltf, info } : null;
}

// いくつかの素材をまとめて読む → { id: { gltf, info } | null }
export async function loadModels(ids) {
  const list = await Promise.all(ids.map((id) => loadModel(id)));
  return Object.fromEntries(ids.map((id, i) => [id, list[i]]));
}

export function loadTexture(path, { color = true } = {}) {
  return new Promise((resolve) => texLoader.load(url(path), (t) => {
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    resolve(t);
  }, undefined, () => resolve(null)));
}

// 音（fetch → decodeAudioData）。ないときは null
export async function loadAudio(path, ctx) {
  manager.itemStart(path);
  try {
    const r = await fetch(url(path));
    if (!r.ok) return null;
    return await ctx.decodeAudioData(await r.arrayBuffer());
  } catch { return null; } finally { manager.itemEnd(path); }
}

// ---------- モデルを置くための道具 ----------

// 念のための補正：足元を y=0、高さを height（m）に。モデルは道具で合わせてあるので、ふつうは何も変わらない
export function fitModel(obj, height) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.max.y - box.min.y;
  if (height && h > 0 && Math.abs(h - height) / height > 0.03) obj.scale.multiplyScalar(height / h);
  obj.updateMatrixWorld(true);
  box.setFromObject(obj);
  obj.position.y -= box.min.y;
  return obj;
}

// GLB の材質を、軽い材質（Lambert：光の計算が少ない）にかえる。Tripo の材質は金属っぽく出やすく、
// ゲームには空の映りこみ（環境マップ）がないので黒っぽくなる。色の絵（と凹凸の絵）だけ使う
const simpleMats = new Map();
export function simpleMaterial(m, { normal = false } = {}) {
  const k = `${m.uuid}|${normal}`;
  if (!simpleMats.has(k)) {
    const s = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.map ? 0xffffff : m.color });
    if (normal && m.normalMap) s.normalMap = m.normalMap;
    s.name = m.name;
    simpleMats.set(k, s);
  }
  return simpleMats.get(k);
}

// GLB の形を、1つの「型」にまとめる：[{ geometry, material }]（形は足元 y=0・高さ height にそろえる）
export function modelParts(gltf, { height, normal = false } = {}) {
  const root = gltf.scene.clone();
  fitModel(root, height);
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const mat of [].concat(o.material)) parts.push({ geometry, material: simpleMaterial(mat, { normal }) });
  });
  return parts;
}

// 同じモデルをたくさん置く（材質ごとに描画1回）。matrices：置く場所の行列の配列
export function instanced(parts, matrices, { castShadow = false, receiveShadow = true, colors = null } = {}) {
  return parts.map(({ geometry, material }) => {
    const im = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    if (colors) colors.forEach((c, i) => im.setColorAt(i, c));
    im.castShadow = castShadow; im.receiveShadow = receiveShadow;
    im.computeBoundingSphere(); // 画面の外なら描かない判定を、ぜんぶの置き場所で
    return im;
  });
}

// 1つだけ置く（影あり）
export function single(parts, { castShadow = true, receiveShadow = true } = {}) {
  const g = new THREE.Group();
  for (const { geometry, material } of parts) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = castShadow; m.receiveShadow = receiveShadow;
    g.add(m);
  }
  return g;
}

// 置き場所の行列（x, y, z, 向き（y軸の回転）, 大きさ）
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function place(x, y, z, yaw = 0, scale = 1) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(scale, scale, scale));
}
