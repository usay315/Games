// 手作りの3Dに使う基本の形と、色を付けて1つにまとめる関数
// 名前に open が付く形と lathe の形は、底の面を作らない。上から見る前提で三角形を減らすため
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- 色を付けてまとめる ----------
/**
 * 形に頂点の色を付けて、大きさ・回転・位置の順に動かす。
 * @param {THREE.BufferGeometry} geometry index がなければ、この形をそのまま書きかえる
 * @param {THREE.ColorRepresentation} color
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {{ s?: number | number[], rx?: number, ry?: number, rz?: number }} options s は倍率、rx・ry・rz は回転（ラジアン）
 */
export function part(geometry, color, x = 0, y = 0, z = 0, { s: scale, rx, ry, rz } = {}) {
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  const { count } = result.attributes.position;
  const vertexColor = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) vertexColor.toArray(colors, i * 3);
  result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  result.deleteAttribute('uv');
  if (Array.isArray(scale)) result.scale(...scale);
  else if (scale) result.scale(scale, scale, scale);
  if (rx) result.rotateX(rx);
  if (ry) result.rotateY(ry);
  if (rz) result.rotateZ(rz);
  return result.translate(x, y, z);
}

// 部品を1つの形にまとめる。描画の回数を減らすため
export function mergeParts(parts) {
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------- 全部の面がある形 ----------
export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth);
export const roundedBox = (width, height, depth, radius = 0.08, segments = 2) =>
  new RoundedBoxGeometry(width, height, depth, segments, radius);
export const cylinder = (topRadius, bottomRadius, height, sides = 10) =>
  new THREE.CylinderGeometry(topRadius, bottomRadius, height, sides);
export const sphere = (radius, widthSegments = 10, heightSegments = 8) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);

function outlineShape(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => {
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  });
  shape.closePath();
  return shape;
}
// z 方向の厚みを付けた板。points は、正面から見た輪郭の [x, y]
export const slab = (depth, ...points) =>
  new THREE.ExtrudeGeometry(outlineShape(points), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
// 三角の屋根。棟は前後の向き
export const gable = (width, height, depth) => slab(depth, [-width / 2, 0], [width / 2, 0], [0, height]);

const starOutline = (outerRadius, innerRadius) =>
  Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? innerRadius : outerRadius;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
// 厚みのある星。ふちを少し丸める
export const starGeometry = (outerRadius = 1, innerRadius = 0.45, depth = 0.3) =>
  new THREE.ExtrudeGeometry(outlineShape(starOutline(outerRadius, innerRadius)), {
    depth,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
  }).translate(0, 0, -depth / 2);

// ---------- 三角形を減らした形 ----------
function geometryFromVertices(vertices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}
// 前からだけ見える板。窓や戸に使う
export const pane = (width, height) => new THREE.PlaneGeometry(width, height);

export function openBox(width, height, depth) {
  const geometry = box(width, height, depth);
  const isBottomFace = (i) => i >= 18 && i <= 23; // BoxGeometry の index は、4番目の面が底
  geometry.setIndex([...geometry.index.array].filter((_, i) => !isBottomFace(i)));
  return geometry;
}

/**
 * 輪郭を縦の軸で回した形。
 * @param {{ sides?: number, turn?: number, lid?: boolean }} options
 *   sides は角の数、turn は最初の角の向き（ラジアン。0 は +z）。lid が false なら、上の面をふさがない
 * @param {...[number, number]} profile [半径, 高さ] を下から順に並べる。外側を上って内側を下ると輪になる
 */
export function lathe({ sides = 8, turn = 0, lid = true }, ...profile) {
  const vertices = [];
  const pointAt = ([radius, y], side) => {
    const angle = turn + (side / sides) * Math.PI * 2;
    return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  };
  for (let ring = 0; ring + 1 < profile.length; ring++) {
    const lower = profile[ring];
    const upper = profile[ring + 1];
    for (let side = 0; side < sides; side++) {
      const lowerLeft = pointAt(lower, side);
      const lowerRight = pointAt(lower, side + 1);
      const upperRight = pointAt(upper, side + 1);
      const upperLeft = pointAt(upper, side);
      if (lower[0] > 0) vertices.push(...lowerLeft, ...lowerRight, ...upperRight);
      if (upper[0] > 0) vertices.push(...lowerLeft, ...upperRight, ...upperLeft);
    }
  }
  const top = profile.at(-1);
  if (lid && top[0] > 0) {
    for (let side = 1; side + 1 < sides; side++) {
      vertices.push(...pointAt(top, 0), ...pointAt(top, side), ...pointAt(top, side + 1));
    }
  }
  return geometryFromVertices(vertices);
}
export const openCylinder = (topRadius, bottomRadius, height, sides = 8) =>
  lathe({ sides }, [bottomRadius, -height / 2], [topRadius, height / 2]);
export const openCone = (radius, height, sides = 6, turn = 0) => lathe({ sides, turn }, [radius, 0], [0, height]);
export const dome = (radius, height, sides = 8) =>
  lathe({ sides }, [radius, 0], [radius * 0.82, height * 0.58], [0, height]);
// 角ばった玉
export const ball = (radius, sides = 6) =>
  lathe({ sides }, [0, -radius], [radius * 0.88, -radius * 0.48], [radius * 0.88, radius * 0.48], [0, radius]);

// 上と下で大きさがちがう四角い台
export function frustum(topWidth, topDepth, bottomWidth, bottomDepth, height) {
  const geometry = openBox(1, height, 1);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const isTop = position.getY(i) > 0;
    position.setX(i, position.getX(i) * (isTop ? topWidth : bottomWidth));
    position.setZ(i, position.getZ(i) * (isTop ? topDepth : bottomDepth));
  }
  return geometry;
}

// 2つの点をつなぐ棒。色を付けた部品を返す
export function bar(from, to, radius, color, endRadius = radius, sides = 4) {
  const direction = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = lathe({ sides, turn: Math.PI / 4 }, [radius, 0], [endRadius, direction.length()]);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
  );
  return part(geometry, color, ...from);
}

// 表と裏の中央がふくらんだ星
export function bulgingStar(outerRadius, innerRadius, thickness) {
  const outline = starOutline(outerRadius, innerRadius);
  const vertices = outline.flatMap(([x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    return [0, 0, thickness, x, y, 0, nextX, nextY, 0, 0, 0, -thickness, nextX, nextY, 0, x, y, 0];
  });
  return geometryFromVertices(vertices);
}
