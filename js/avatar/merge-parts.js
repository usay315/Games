// 手づくりの体の、動かない部品をまとめて、描画の回数を減らす。
// 部品1つにつき、部品・輪郭線・影の3回描くので、小物の多いキャラでは差が大きい
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// シェーダーを書きかえていない材質か
const isPlain = (m) => m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;

// ---------- 骨入りの体に取りこむ ----------

// 動かない部品を、骨入りの体（SkinnedMesh）に取りこむ。部品がついていた骨だけに重み1をつけるので、動きは変わらない。
// 輪郭線のある部品は体の形に足し、体の輪郭線をそのまま使う。ない部品は、輪郭線なしのメッシュ1つにまとめる。
// 対象は、体と同じ設定の材質（トゥーン・不透明・絵なし）の部品だけ。skip の中（ラケット・ポニーテール）は取りこまない。
// outline は輪郭線の材質（js/avatar/materials.js）
export function bakeParts(root, outline, skip) {
  const body = root.children.find((o) => o.isSkinnedMesh && o.material !== outline && o.material.vertexColors);
  if (!body) return;
  const bodyLine = root.children.find((o) => o.isSkinnedMesh && o.material === outline && o.geometry === body.geometry);
  root.updateMatrixWorld(true);
  const { lined, bare, used } = findBakeable(root, body, outline, skip);
  if (lined.length) {
    const geo = skinnedGeometry(body.geometry, lined);
    body.geometry = geo;
    if (bodyLine) bodyLine.geometry = geo;
  }
  if (bare.length) {
    const mesh = new THREE.SkinnedMesh(skinnedGeometry(null, bare), body.material);
    mesh.castShadow = bare.some(({ mesh: m }) => m.castShadow);
    mesh.frustumCulled = false;
    root.add(mesh);
    mesh.bind(body.skeleton, body.bindMatrix);
  }
  for (const o of used) o.parent?.remove(o);
}

// 取りこめる部品を探す。lined は輪郭線のある部品、bare はない部品で、それぞれ { mesh, bone（骨の番号）, matrix } の並び。
// used は、取りこんだあとに外すもの（部品とその輪郭線）
function findBakeable(root, body, outline, skip) {
  const { skeleton } = body;
  const lined = [];
  const bare = [];
  const used = [];
  const matrix = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const walk = (parent, parentBone) => {
    if (skip.has(parent)) return;
    for (const mesh of [...parent.children]) {
      const bone = mesh.isBone ? mesh : parentBone;
      walk(mesh, bone);
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.children.length || !bone) continue;
      if (!sameSettings(mesh.material, body.material)) continue;
      const i = skeleton.bones.indexOf(bone);
      if (i < 0) continue;
      // いまの骨から見た部品の位置を、体を骨に結びつけたとき（bind）の座標に直す
      matrix
        .copy(body.bindMatrixInverse)
        .multiply(tmp.copy(skeleton.boneInverses[i]).invert())
        .multiply(tmp.copy(bone.matrixWorld).invert())
        .multiply(mesh.matrixWorld);
      if (matrix.determinant() <= 0) continue;
      const lines = parent.children.filter((o) => o !== mesh && o.geometry === mesh.geometry && o.material === outline);
      (lines.length ? lined : bare).push({ mesh, bone: i, matrix: matrix.clone() });
      used.push(mesh, ...lines);
    }
  };
  walk(root, null);
  return { lined, bare, used };
}

// 体と同じ描き方のトゥーン材質か。違ってよいのは色だけ
const sameSettings = (m, bodyMat) =>
  m &&
  !Array.isArray(m) &&
  m.isMeshToonMaterial &&
  isPlain(m) &&
  !m.map &&
  !m.transparent &&
  m.opacity === 1 &&
  m.side === bodyMat.side &&
  m.gradientMap === bodyMat.gradientMap &&
  !m.polygonOffset &&
  m.depthWrite &&
  m.depthTest &&
  (!m.emissive || m.emissive.getHex() === 0);

// base の形（なければ空）に parts を足した、骨入りの形を作る。材質の色は頂点の色に移す
function skinnedGeometry(base, parts) {
  const position = [];
  const normal = [];
  const color = [];
  const skinIndex = [];
  const skinWeight = [];
  const index = [];
  if (base) {
    const a = base.attributes;
    position.push(...a.position.array);
    normal.push(...a.normal.array);
    color.push(...a.color.array);
    skinIndex.push(...a.skinIndex.array);
    skinWeight.push(...a.skinWeight.array);
    index.push(...base.index.array);
  }
  const normalMatrix = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const { mesh, bone, matrix } of parts) {
    const { attributes, index: indices } = mesh.geometry;
    const { count } = attributes.position;
    const vertexColor = mesh.material.vertexColors ? attributes.color : null;
    const c = mesh.material.color;
    const first = position.length / 3;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix);
      position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(attributes.normal, i).applyMatrix3(normalMatrix).normalize();
      normal.push(v.x, v.y, v.z);
      color.push(
        c.r * (vertexColor ? vertexColor.getX(i) : 1),
        c.g * (vertexColor ? vertexColor.getY(i) : 1),
        c.b * (vertexColor ? vertexColor.getZ(i) : 1),
      );
      skinIndex.push(bone, 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    }
    if (indices) for (let i = 0; i < indices.count; i++) index.push(first + indices.getX(i));
    else for (let i = 0; i < count; i++) index.push(first + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setIndex(index);
  return geo;
}

// ---------- 同じ材質どうしをまとめる ----------

// 動かない部品を、親・材質・影の設定が同じものごとに1つの形へまとめる。
// 絵を貼った部品、透明な部品、左右反転した部品と、skip の中はまとめない。
// あとで表示や色を切りかえる部品には使えない
export function mergeParts(root, skip) {
  for (const { parent, colored, list } of groupByMaterial(root, skip)) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((mesh) => plainGeometry(mesh, colored)));
    const [first] = list;
    let mat = first.material;
    if (colored) {
      mat = mat.clone();
      mat.color.set(0xffffff);
      mat.vertexColors = true;
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((c) => c.castShadow);
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    for (const c of list) parent.remove(c);
    parent.add(mesh);
  }
}

// まとめられる部品の組。colored が true の組は、色の違う部品が混ざっていて、材質の色を頂点の色に移す
function groupByMaterial(root, skip) {
  const groups = new Map();
  const walk = (parent) => {
    if (parent === skip) return;
    for (const mesh of [...parent.children]) {
      walk(mesh);
      const m = mesh.material;
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.children.length) continue;
      if (!m || Array.isArray(m) || m.map || m.transparent) continue;
      mesh.updateMatrix();
      if (mesh.matrix.determinant() <= 0) continue;
      const colored = m.isMeshToonMaterial && !m.vertexColors && isPlain(m);
      const key = [parent.uuid, ...materialKey(m, colored), mesh.receiveShadow, mesh.renderOrder].join('|');
      if (!groups.has(key)) groups.set(key, { parent, colored, list: [] });
      groups.get(key).list.push(mesh);
    }
  };
  walk(root);
  return groups.values();
}

// 同じ値なら一緒に描ける材質。トゥーンの材質は色を頂点の色に移せるので、色の違いは見ない
const materialKey = (m, colored) => [
  colored,
  m.type,
  m.side,
  m.gradientMap?.uuid,
  m.emissive?.getHex(),
  m.opacity,
  m.depthWrite,
  m.depthTest,
  m.polygonOffset && `${m.polygonOffsetFactor},${m.polygonOffsetUnits}`,
  ...(colored ? [] : [m.color?.getHex(), m.vertexColors, isPlain(m) ? '' : m.uuid]),
];

// 位置・法線・色だけを残し、親から見た位置に動かした形。colored なら、材質の色をすべての頂点の色にする
function plainGeometry(mesh, colored) {
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const geo = new THREE.BufferGeometry();
  const names = mesh.material.vertexColors ? ['position', 'normal', 'color'] : ['position', 'normal'];
  for (const name of names) geo.setAttribute(name, source.attributes[name]);
  if (colored) {
    const { count } = source.attributes.position;
    const colors = new Float32Array(count * 3);
    const { r, g, b } = mesh.material.color;
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return geo.applyMatrix4(mesh.matrix);
}
