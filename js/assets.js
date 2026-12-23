// 素材（モデルと絵）の読みこみ
//
// 素材の一覧表（assets/pipeline.json）の id から、できあがったファイル（out）を探して読む。
// ファイルがないときや読めないときは null を返し、ゲームはコードで作った形のまま動く。
// 読みこみは1つの LoadingManager で数え、タイトルの「じゅんび中」のバーに出す。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { query } from './url-params.js';

// 素材の URL に、このファイルと同じ ?v= をつける。古いファイルが使い回されるのを防ぐ
const V = new URL(import.meta.url).search;
const url = (p) => new URL(`../${p}`, import.meta.url).href.split('?')[0] + V;

export const manager = new THREE.LoadingManager();
const draco = new DRACOLoader(manager).setDecoderPath(
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/',
);
const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco);
const texLoader = new THREE.TextureLoader(manager);

// KTX2 は、GPU に圧縮したまま載せられる絵（tools/pipeline/lib/ktx2.mjs で作る）。
// JPG や WebP は GPU で1画素4バイトに広がる。KTX2 は端末の形式（iPad は ASTC か ETC2、パソコンは BC7 など）に変換され、
// 1画素 0.5〜1 バイトですむ。どの形式も使えない端末では RGBA に広げるので、JPG と同じ重さになる
const ktx2 = new KTX2Loader(manager)
  .setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/')
  .setWorkerLimit(2);
// モデルは renderer を作る前に読むので、使える圧縮形式を調べるためだけに WebGL を1つ作り、すぐに捨てる
const KTX2_OK = (() => {
  try {
    const gl =
      document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return false;
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    ktx2.detectSupport({ extensions: { has: (n) => !!gl.getExtension(n) }, capabilities: { isWebGL2 } });
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
})();
if (KTX2_OK) gltfLoader.setKTX2Loader(ktx2);
// 道具のページ（tools/model-sheet.html、tools/lookdev.js）もこれを使う。KTX2Loader はページに1つだけ作る
export const ktx2Loader = () => (KTX2_OK ? ktx2 : null);

// 読みこみが進むたびに fn(割合) を呼ぶ。割合は 0〜1
const listeners = [];
export function onProgress(fn) {
  listeners.push(fn);
}
manager.onProgress = (_u, loaded, total) => {
  for (const f of listeners) f(total ? loaded / total : 1);
};

// 素材の一覧表。読めなければ null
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

// GLB を読む。同じファイルは1回だけ読んで使い回す
const cache = new Map();
function loadGLTF(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      gltfLoader.loadAsync(url(path)).catch((e) => {
        console.warn('読みこめなかった：', path, e?.message || e);
        return null;
      }),
    );
  }
  return cache.get(path);
}

// 素材 id から { gltf, info } を返す。info は一覧表の1件（height・count など）。読めなければ null
export async function loadModel(id) {
  const info = await assetInfo(id);
  if (!info?.out) return null;
  const gltf = await loadGLTF(info.out);
  return gltf ? { gltf, info } : null;
}

// 複数の素材をまとめて読み、{ id: { gltf, info } } を返す。読めなかった素材は null になる
export async function loadModels(ids) {
  const list = await Promise.all(ids.map((id) => loadModel(id)));
  return Object.fromEntries(ids.map((id, i) => [id, list[i]]));
}

export function loadTexture(path, { color = true } = {}) {
  return new Promise((resolve) =>
    texLoader.load(
      url(path),
      (t) => {
        if (color) t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      },
      undefined,
      () => resolve(null),
    ),
  );
}

// 空の絵を読む。となりに KTX2 があればそれを、なければ JPG を使う。
// KTX2 があるかは一覧表で判断し、ないファイルは読みに行かない（全体の ktx2 の設定と、素材ごとの ktx2: false）。
// 圧縮した絵は読むときに上下を反転できないので、作るときに反転してある（tools/pipeline/lib/build.mjs）
export async function loadSky(id, fallback) {
  const [m, a] = await Promise.all([manifest(), assetInfo(id)]);
  const path = a?.out || fallback;
  if (!path) return null;
  if (KTX2_OK && m?.ktx2 && a && a.ktx2 !== false) {
    const t = await ktx2.loadAsync(url(path.replace(/\.\w+$/, '.ktx2'))).catch((e) => {
      console.warn('KTX2 の空を読めなかった：', path, e?.message || e);
      return null;
    });
    if (t) return t;
  }
  return loadTexture(path);
}

// コートの質感（kind: 'pbr'）の KTX2。凹凸、粗さ、陰のテクスチャを、圧縮したまま GPU に載せる。
// どの絵が KTX2 かの判断は、tools/pipeline/lib/ktx2.mjs の pbrKTX2Maps とそろえる。skip に書いた絵は JPG のまま読む。
// ?ktx2=0 なら KTX2 を使わない
const PBR_OFF = query.get('ktx2') === '0';
function pbrKTX2Maps(m, a) {
  if (PBR_OFF || !KTX2_OK || !m?.ktx2 || !a || a.kind !== 'pbr' || a.ktx2 === false) return [];
  const skip = new Set((typeof a.ktx2 === 'object' && a.ktx2.skip) || []);
  return (a.source?.maps || []).filter((x) => !skip.has(x));
}
async function pbrKTX2(id, map) {
  const [m, a] = await Promise.all([manifest(), assetInfo(id)]);
  if (!pbrKTX2Maps(m, a).includes(map)) return null;
  return ktx2.loadAsync(url(`${a.out}${a.name || a.id}_${map}.ktx2`)).catch((e) => {
    console.warn('KTX2 の質感を読めなかった：', id, map, e?.message || e);
    return null;
  });
}
// コートを作る前に、質感の KTX2 を読んでおく（js/game/roster.js から呼ぶ）。
// js/scene.js の texture() が同じ絵を頼んだときに、pbrTexture() で渡す。
// pbrReady のキーは、'pbr/court/court_nor_gl.jpg' のような assets/tex/ からの場所
const pbrReady = new Map();
export async function preloadPBR(ids) {
  await Promise.all(
    ids.map(async (id) => {
      const [m, a] = await Promise.all([manifest(), assetInfo(id)]);
      await Promise.all(
        pbrKTX2Maps(m, a).map(async (map) => {
          const t = await pbrKTX2(id, map);
          if (t) pbrReady.set(`${a.out}${a.name || a.id}_${map}.jpg`.replace(/^assets\/tex\//, ''), t);
        }),
      );
    }),
  );
}
// 先に読んだ KTX2 を渡す。f は assets/tex/ からの場所。渡せるのは1回だけで、2回目からは null（呼んだ側が JPG を読む）
export function pbrTexture(f) {
  const t = pbrReady.get(f) || null;
  pbrReady.delete(f);
  return t;
}
// 質感のテクスチャを1枚読む。KTX2 がなければ JPG を使う。js/beach.js の砂が使う
export async function loadPBR(id, map, { color = false } = {}) {
  const a = await assetInfo(id);
  const t = await pbrKTX2(id, map);
  if (t) {
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  }
  return loadTexture(
    `${a?.out || `assets/tex/pbr/${id.split('.').pop()}/`}${a?.name || id.split('.').pop()}_${map}.jpg`,
    { color },
  );
}

// ---------- モデルを置くための道具 ----------

// 足元を y=0 に、高さを height（m）に合わせる。ふつうは素材を作るときに合わせてあるので、ずれていたときの保険
function fitModel(obj, height) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.max.y - box.min.y;
  if (height && h > 0 && Math.abs(h - height) / height > 0.03) obj.scale.multiplyScalar(height / h);
  obj.updateMatrixWorld(true);
  box.setFromObject(obj);
  obj.position.y -= box.min.y;
  return obj;
}

// GLB の材質を、光の計算が少ない Lambert に置きかえる。Tripo の材質は金属のように出やすいので、
// 使うのは色のテクスチャ（normal が true なら法線マップも）だけにする
const simpleMats = new Map();
function simpleMaterial(m, { normal = false } = {}) {
  const k = `${m.uuid}|${normal}`;
  if (!simpleMats.has(k)) {
    const s = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.map ? 0xffffff : m.color });
    if (normal && m.normalMap) s.normalMap = m.normalMap;
    s.name = m.name;
    simpleMats.set(k, s);
  }
  return simpleMats.get(k);
}

// GLB の形を [{ geometry, material }] にまとめる。足元は y=0、高さは height（m）にそろえる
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

// 同じモデルをたくさん置く。描画は材質ごとに1回ですむ。matrices は置く場所の行列の配列（place で作る）
export function instanced(parts, matrices, { castShadow = false, receiveShadow = true, colors = null } = {}) {
  return parts.map(({ geometry, material }) => {
    const im = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    if (colors) colors.forEach((c, i) => im.setColorAt(i, c));
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    // 画面の外なら描かない判定に、すべての置き場所を含める
    im.computeBoundingSphere();
    return im;
  });
}

// モデルを1つだけ置く
export function single(parts, { castShadow = true, receiveShadow = true } = {}) {
  const g = new THREE.Group();
  for (const { geometry, material } of parts) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    g.add(m);
  }
  return g;
}

const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
// 置き場所の行列。yaw は y 軸まわりの回転（ラジアン）
export function place(x, y, z, yaw = 0, scale = 1) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(scale, scale, scale));
}
