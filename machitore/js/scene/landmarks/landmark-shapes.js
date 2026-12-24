// 名所の3Dで共通に使う形。geometry を返すものと、色と位置まで付けた部品（part）を返すものがある
// 長さの単位は、名所の足もとの半径が約1.5になる大きさ。角度はラジアン
// part の最後の引数は { s: 拡大（数か [x, y, z]）, rx, ry, rz: 各軸の回転 }。拡大、x・y・z の回転、移動の順にかかる
import * as THREE from 'three';
import { part } from '../models.js';

// 円を一周する角度（2π）。桁を変えると頂点の位置がわずかに動き、撮ってある写真とずれる
export const FULL_TURN = 6.2832;

const UP = new THREE.Vector3(0, 1, 0);
const TRUNK_COLOR = '#7d5335';

// ---------- 基本の立体（原点が中心） ----------

export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth);
export const cylinder = (topRadius, bottomRadius, height, segments = 10) =>
  new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments);
export const cone = (radius, height, segments = 8) => new THREE.ConeGeometry(radius, height, segments);
export const sphere = (radius, widthSegments = 10, heightSegments = 8) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);
export const icosahedron = (radius) => new THREE.IcosahedronGeometry(radius, 0);
export const octahedron = (radius) => new THREE.OctahedronGeometry(radius, 0);

// 上面と下面の大きさがちがう四角い台。石垣、屋根、ピラミッドに使う
export function frustum(topWidth, bottomWidth, height, topDepth = topWidth, bottomDepth = bottomWidth) {
  const geometry = new THREE.BoxGeometry(1, height, 1);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const isTop = position.getY(i) > 0;
    position.setX(i, position.getX(i) * (isTop ? topWidth : bottomWidth));
    position.setZ(i, position.getZ(i) * (isTop ? topDepth : bottomDepth));
  }
  return geometry;
}

// ---------- 点の並びから作る形 ----------

// 正面から見た輪郭 [x, y] の並びを Shape にする
function shapeFromPoints(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

// 正面から見た輪郭の、厚みのない面
export const flatShape = (points) => new THREE.ShapeGeometry(shapeFromPoints(points));

// 正面から見た輪郭を、z=0 から手前へ depth だけ伸ばした形
export const extrudedShape = (points, depth) =>
  new THREE.ExtrudeGeometry(shapeFromPoints(points), { depth, bevelEnabled: false });

// 正面が二等辺三角形の柱。底辺の中央が原点で、奥行きは前後に半分ずつ
export const prism = (width, height, depth) =>
  extrudedShape(
    [
      [-width / 2, 0],
      [width / 2, 0],
      [0, height],
    ],
    depth,
  ).translate(0, 0, -depth / 2);

// 上から見た輪郭 [x, z] の並びを、y=0 から上へ height だけ伸ばした板
export const plate = (points, height) =>
  extrudedShape(
    points.map(([x, z]) => [x, -z]),
    height,
  ).rotateX(-Math.PI / 2);

// 円の輪郭 [x, z]
export const circlePoints = (radius, count = 28) =>
  Array.from({ length: count }, (_, i) => [
    Math.sin((i / count) * FULL_TURN) * radius,
    Math.cos((i / count) * FULL_TURN) * radius,
  ]);

// 星の輪郭 [x, z]。偶数番目が角、奇数番目がへこみ。turn が Math.PI なら角の1つが手前を向く
export const starPoints = (count, outerRadius, innerRadius, turn = 0) =>
  Array.from({ length: count * 2 }, (_, i) => {
    const angle = (i / (count * 2)) * Math.PI * 2 + turn;
    const radius = i % 2 ? innerRadius : outerRadius;
    return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
  });

// y=0 から上へ height だけの円い板。名所の地面や水面に使う
export const disc = (radius, height, segments = 28) => plate(circlePoints(radius, segments), height);

// 断面 [半径, y] の並びを、縦の軸のまわりに回した形
export const lathe = (points, segments, start = 0, angle = Math.PI * 2) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments,
    start,
    angle,
  );

// 三角形の頂点の座標を並べた配列 [x, y, z, x, y, z, …] をそのまま形にする
// 法線と uv は、ほかの部品とまとめるために入れる仮の値。法線は mergeParts が計算しなおす
export function trianglesGeometry(positions) {
  const count = positions.length / 3;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  return geometry;
}

// ---------- 岩のでこぼこ ----------

// 乱数の種は、すべての名所で1つを共有する。rough と nextRandom は、呼んだ順に乱数を使う
// rough を使う名所は、関数の先頭で必ず setRoughSeed を呼ぶ。忘れると、前に作った名所によって岩の形が変わる
// 名所の中で rough を呼ぶ順番や回数を変えても、それより後の岩の形が変わる
let seed = 1;

export function setRoughSeed(value) {
  seed = value;
}

// 0〜1 の乱数
export function nextRandom() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

// 頂点を amount の幅でずらし、岩や茂みのようにでこぼこにする。同じ位置の頂点は同じだけずらし、面のすき間を防ぐ
export function rough(geometry, amount) {
  const position = geometry.attributes.position;
  const offsets = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 100)).join();
    if (!offsets.has(key)) {
      offsets.set(key, [
        (nextRandom() - 0.5) * amount,
        (nextRandom() - 0.5) * amount * 0.6,
        (nextRandom() - 0.5) * amount,
      ]);
    }
    const [dx, dy, dz] = offsets.get(key);
    position.setXYZ(i, position.getX(i) + dx, position.getY(i) + dy, position.getZ(i) + dz);
  }
  return geometry;
}

// ---------- 配置 ----------

// 縦の軸のまわりの、角度 angle・半径 radius の点。角度 0 が手前。z は軸の位置
export const pointAround = (angle, radius, y, z = 0) => [Math.sin(angle) * radius, y, z + Math.cos(angle) * radius];

// 原点に組んだ部品を、拡大し、turn だけ向きを変えて、置き場所へ動かす
export const placeParts = (parts, x, y, z, turn = 0, scale = 1) =>
  parts.map((geometry) => geometry.scale(scale, scale, scale).rotateY(turn).translate(x, y, z));

// ---------- 棒と屋根（部品） ----------

// 2点をつなぐ四角い棒。width は from 側の太さ、endWidth は to 側の太さ
export function bar(from, to, width, color, endWidth = width) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  const geometry = frustum(endWidth, width, direction.length());
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()));
  const middle = start.add(end).multiplyScalar(0.5);
  return part(geometry, color, middle.x, middle.y, middle.z);
}

// 四方に広がる屋根。y は軒の高さ、topRatio は軒に対する上面の大きさ（1 なら平らな板）
export const hipRoof = (width, depth, height, color, x, y, z, topRatio = 0.62) =>
  part(frustum(width * topRatio, width, height, depth * topRatio, depth), color, x, y + height / 2, z);

// 厚みのある山形の屋根。下は開いている。y は軒の高さ。棟は前後の向きで、turn で回す
export function gableRoof(width, height, depth, thickness, color, x, y, z, turn = 0) {
  const eave = (thickness * width) / 2 / height;
  const outline = [
    [-width / 2, 0],
    [-width / 2 + eave, 0],
    [0, height - thickness],
    [width / 2 - eave, 0],
    [width / 2, 0],
    [0, height],
  ];
  return part(extrudedShape(outline, depth).translate(0, 0, -depth / 2), color, x, y, z, { ry: turn });
}

// 唐破風。中央が丸く盛り上がり、両端が少し反った屋根
export function karahafuRoof(width, height, depth, color, x, y, z) {
  const segments = 12;
  const curve = (t) => height * (0.86 * Math.exp(-((t * 2.5) ** 2)) + 0.14 * t * t);
  const top = Array.from({ length: segments + 1 }, (_, i) => {
    const t = 1 - (i / segments) * 2;
    return [(t * width) / 2, curve(t) + 0.02];
  });
  const outline = [[-width / 2, -0.03], [width / 2, -0.03], ...top];
  return part(extrudedShape(outline, depth).translate(0, 0, -depth / 2), color, x, y, z);
}

// ---------- 木・人・景色（部品の配列）。x, y, z は根もと、size は大きさの倍率 ----------

// 針葉樹
export const pine = (x, y, z, size = 1, color = '#3f9d62') => [
  part(cone(0.2 * size, 0.34 * size, 6), color, x, y + 0.24 * size, z),
  part(cone(0.15 * size, 0.28 * size, 6), color, x, y + 0.42 * size, z),
  part(cylinder(0.035 * size, 0.045 * size, 0.12 * size, 5), TRUNK_COLOR, x, y + 0.05 * size, z),
];

// 葉の丸い木。色を変えて桜や紅葉にも使う
export const tree = (x, y, z, size = 1, color = '#59b35a') => [
  part(icosahedron(0.2 * size), color, x, y + 0.3 * size, z),
  part(cylinder(0.035 * size, 0.05 * size, 0.2 * size, 5), TRUNK_COLOR, x, y + 0.08 * size, z),
];

// ヤシの木
export const palm = (x, y, z, size = 1) => [
  part(cylinder(0.03 * size, 0.05 * size, 0.6 * size, 5), '#a9794c', x, y + 0.3 * size, z),
  ...[0, 1, 2, 3, 4].map((i) => {
    const angle = i * 1.257;
    const leafX = x + Math.sin(angle) * 0.14 * size;
    const leafZ = z + Math.cos(angle) * 0.14 * size;
    return part(frustum(0.02, 0.12, 0.34, 0.01, 0.03), '#4fb155', leafX, y + 0.6 * size, leafZ, {
      s: size,
      rx: 1.95,
      ry: angle,
    });
  }),
];

// 見物の人の体と頭。y は体の中心の高さ。帽子は呼ぶ側で足す
export const visitor = (x, y, z, clothesColor, skinColor = '#ffd7b0') => [
  part(cylinder(0.05, 0.075, 0.2, 7), clothesColor, x, y, z),
  part(sphere(0.06, 7, 6), skinColor, x, y + 0.16, z),
];

// 水面の白い波の線
export const waveLine = (x, y, z, turn = 0, length = 0.32) =>
  part(box(length, 0.012, 0.035), '#ffffff', x, y, z, { ry: turn });

// 雪をかぶった山。capRatio は山に対する雪の大きさ、capY は雪の中心の高さ（どちらも山を1とした割合）
export const snowyPeak = ({ x, z, height, radius }, { color, roughness, capRatio, capY }) => [
  part(rough(cone(radius, height, 7), roughness), color, x, height / 2, z),
  part(cone(radius * capRatio, height * capRatio, 7), '#ffffff', x, height * capY, z),
];
