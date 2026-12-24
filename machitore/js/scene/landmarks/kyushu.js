// 九州の名所の3D：nagasaki（めがね橋）、kagoshima（桜島）、yakushima（大杉）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  bar,
  box,
  circlePoints,
  cylinder,
  disc,
  extrudedShape,
  flatShape,
  icosahedron,
  lathe,
  nextRandom,
  pine,
  plate,
  pointAround,
  prism,
  rough,
  setRoughSeed,
  tree,
  visitor,
  waveLine,
} from './landmark-shapes.js';

// ---------- 長崎のめがね橋 ----------

const MEGANE = { stone: '#c3bcae', pillar: '#9a9386', water: '#4fb4ea', railing: '#d6cfc0' };

// アーチの半径と、2つのアーチの中心の x（左右対称）
const ARCH_RADIUS = 0.46;
const ARCH_X = 0.53;

// 橋の正面の z と奥行き、橋の片側の長さ
const BRIDGE_Z = 0.02;
const BRIDGE_DEPTH = 0.56;
const BRIDGE_HALF = 1.3;

// 橋の上面の高さ。中央が高い
const bridgeTopY = (x) => 0.86 - (x / BRIDGE_HALF) ** 2 * 0.24;

// 上面の輪郭を右端から左端へ並べた点
const bridgeTopPoints = () =>
  Array.from({ length: 13 }, (_, i) => {
    const x = BRIDGE_HALF - (i / 12) * 2.6;
    return [x, bridgeTopY(x)];
  });

// 2つのアーチの石橋。手前の水面にさかさの影を置き、アーチと合わせてめがねの形に見せる
export function nagasaki() {
  const waves = [
    [-0.3, 1.42],
    [0.5, -0.95],
    [-0.45, -1.15],
    [0.1, -1.35],
  ];
  const trees = [
    [-1.24, 0.6, 1.15, '#7ccf5e'],
    [1.26, 0.55, 1.25, '#59b35a'],
    [-1.22, -0.72, 1.2, '#59b35a'],
    [1.2, -0.8, 1.1, '#7ccf5e'],
  ];
  return [
    part(cylinder(1.6, 1.7, 0.56, 28), '#a9a294', 0, -0.285, 0),
    part(disc(1.6, 0.03), MEGANE.water),
    ...meganeBridge(),
    ...meganeRailings(),
    ...meganeReflection(),
    ...riverBanks(),
    // 飛び石
    ...[-0.75, -0.38, 0, 0.38, 0.75].map((x) => part(cylinder(0.1, 0.11, 0.09, 7), MEGANE.railing, x, 0.07, 1.22)),
    ...waves.map(([x, z]) => waveLine(x, 0.04, z)),
    heartStone(),
    ...trees.flatMap(([x, z, size, color]) => tree(x, 0.64, z, size, color)),
  ];
}

// 橋の本体と、アーチの縁に並ぶ石
function meganeBridge() {
  // アーチの輪郭。左の足もとから右の足もとへ、最初と最後に地面の点を足す
  const archPoints = (side) => {
    const arc = Array.from({ length: 13 }, (_, i) => {
      const angle = Math.PI - (i / 12) * Math.PI;
      return [side * ARCH_X + Math.cos(angle) * ARCH_RADIUS, 0.1 + Math.sin(angle) * ARCH_RADIUS];
    });
    return [[arc[0][0], 0], ...arc, [arc[12][0], 0]];
  };
  const outline = [[-BRIDGE_HALF, 0], ...archPoints(-1), ...archPoints(1), [BRIDGE_HALF, 0], ...bridgeTopPoints()];
  const parts = [part(extrudedShape(outline, BRIDGE_DEPTH), MEGANE.stone, 0, 0.03, BRIDGE_Z - BRIDGE_DEPTH)];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const angle = ((i + 0.5) / 11) * Math.PI;
      const x = side * ARCH_X + Math.cos(angle) * (ARCH_RADIUS + 0.045);
      const y = 0.13 + Math.sin(angle) * (ARCH_RADIUS + 0.045);
      parts.push(part(box(0.1, 0.128, 0.05), i % 2 ? '#ded7c8' : '#aaa294', x, y, BRIDGE_Z + 0.012, { rz: angle }));
    }
  }
  return parts;
}

// 前後の欄干と、その柱
function meganeRailings() {
  const parts = [];
  for (const z of [BRIDGE_Z - 0.03, BRIDGE_Z - BRIDGE_DEPTH + 0.03]) {
    for (let i = 0; i < 8; i++) {
      const x = -BRIDGE_HALF + (i / 8) * 2.6;
      const nextX = x + 0.325;
      parts.push(bar([x, bridgeTopY(x) + 0.15, z], [nextX, bridgeTopY(nextX) + 0.15, z], 0.06, MEGANE.railing));
      if (i > 0) parts.push(part(box(0.07, 0.22, 0.07), MEGANE.pillar, x, bridgeTopY(x) + 0.12, z));
    }
  }
  return parts;
}

// 水面に映る影。橋の正面の形を手前へ倒して、1.25倍に伸ばす。重ならないよう、アーチの色ほど少し高く置く
function meganeReflection() {
  const layFlat = (geometry, color, x, y) =>
    part(geometry.scale(1, 1.25, 1).rotateX(Math.PI / 2), color, x, y, BRIDGE_Z + 0.03);
  const topPoints = bridgeTopPoints()
    .slice(1, 12)
    .map(([x, y]) => [x * 0.92, y]);
  return [
    layFlat(flatShape([[-1.18, 0], [1.18, 0], ...topPoints]), '#8fa9b0', 0, 0.045),
    ...[-1, 1].flatMap((side) => [
      layFlat(new THREE.CircleGeometry(ARCH_RADIUS + 0.1, 14, 0, Math.PI), '#d5ddd6', side * ARCH_X, 0.052),
      layFlat(new THREE.CircleGeometry(ARCH_RADIUS, 14, 0, Math.PI), MEGANE.water, side * ARCH_X, 0.059),
    ]),
  ];
}

// 両岸の石垣と芝、橋につながる道
function riverBanks() {
  const banks = [-1, 1].flatMap((side) => {
    const outline = circlePoints(1.6, 40)
      .filter(([x]) => x * side > 1.0)
      .sort((a, b) => a[1] - b[1]);
    return [part(plate(outline, 0.62), '#b4ac9d'), part(plate(outline, 0.05), '#8ed37a', 0, 0.62, 0)];
  });
  return [
    ...banks,
    part(box(0.42, 0.03, 0.5), '#e6dcc2', 1.28, 0.665, BRIDGE_Z - 0.28),
    part(box(0.42, 0.03, 0.5), '#e6dcc2', -1.28, 0.665, BRIDGE_Z - 0.28),
  ];
}

// 左側の石垣にはめこまれた、ハートの形の石
function heartStone() {
  const outline = [
    [0, -0.1],
    [0.1, 0.02],
    [0.085, 0.085],
    [0.04, 0.095],
    [0, 0.055],
    [-0.04, 0.095],
    [-0.085, 0.085],
    [-0.1, 0.02],
  ];
  return part(extrudedShape(outline, 0.03), '#ff8fa3', -0.985, 0.36, 0.72, { ry: Math.PI / 2 });
}

// ---------- 鹿児島の桜島 ----------

// 砂浜に囲まれた火山と、ふもとの木、手前の家。煙は stage.js が SMOKE_POINTS の位置から出す
export function kagoshima() {
  setRoughSeed(21);
  // [中心のまわりの角度, 半径, 大きさ]
  const trees = [
    [0.3, 1.42, 0.9],
    [0.9, 1.5, 0.8],
    [1.7, 1.46, 0.9],
    [-0.5, 1.45, 0.8],
    [-1.2, 1.5, 0.9],
    [2.6, 1.45, 0.8],
    [-2.3, 1.48, 0.9],
  ];
  // [x, z, 屋根の色]
  const houses = [
    [0.1, 1.55, '#ff8a5c'],
    [-0.22, 1.5, '#7cc7ea'],
    [0.42, 1.48, '#ffd85c'],
  ];
  return [
    volcano(),
    part(cylinder(1.86, 1.95, 0.56, 28), '#e9d6a0', 0, -0.285, 0),
    part(disc(1.86, 0.05), '#f1e0b0'),
    ...trees.flatMap(([angle, radius, size]) => tree(...pointAround(angle, radius, 0.12), size, '#4fae5b')),
    ...houses.flatMap(([x, z, roofColor]) => [
      part(box(0.16, 0.13, 0.14), '#fff6e2', x, 0.2, z),
      part(prism(0.2, 0.1, 0.18), roofColor, x, 0.26, z),
    ]),
  ];
}

// 火口のある山。三角形ごとに、高さで色を変える。part は1色しか塗れないので、色をここで付ける
function volcano() {
  const profile = [
    [1.72, 0],
    [1.42, 0.2],
    [1.05, 0.56],
    [0.74, 1.02],
    [0.5, 1.46],
    [0.36, 1.66],
    [0.25, 1.62],
    [0.1, 1.42],
    [0, 1.4],
  ];
  // [色, この高さまで]
  const bands = [
    ['#6fb861', 0.28],
    ['#8fae6b', 0.62],
    ['#a08d78', 1.05],
    ['#8b7d74', 1.5],
    ['#75675f', 9],
  ].map(([color, maxY]) => ({ color: new THREE.Color(color), maxY }));
  const crater = new THREE.Color('#ff7a3d');
  const geometry = rough(lathe(profile, 15), 0.13).toNonIndexed();
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const color = Math.hypot(x, z) < 0.14 ? crater : bands.find((band) => y < band.maxY).color;
    for (let corner = 0; corner < 3; corner++) color.toArray(colors, (i + corner) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

// ---------- 屋久島の大杉 ----------

const CEDAR = { bark: '#8f6f55', lightBark: '#a5846a' };

// 幹の中心の z
const CEDAR_Z = -0.25;

// こぶだらけの太い幹の杉と、手前の見物の台
export function yakushima() {
  setRoughSeed(51);
  const pines = [
    [-1.3, 0.35, 1.3],
    [1.32, 0.1, 1.4],
    [-1.05, -1.0, 1.5],
    [1.0, -1.1, 1.5],
  ];
  return [
    part(disc(1.62, 0.05), '#5fae62'),
    part(rough(cylinder(1.0, 1.55, 0.4, 11), 0.18), '#4f9a58', 0, 0.18, -0.2),
    ...cedarTrunk(),
    ...cedarBranches(),
    ...viewingDeck(),
    ...pines.flatMap(([x, z, size]) => pine(x, 0.05, z, size, '#37865a')),
  ];
}

// 幹と、らせん状に並ぶこぶ、地面へ広がる根
function cedarTrunk() {
  const { bark, lightBark } = CEDAR;
  const profile = [
    [1.02, 0],
    [0.74, 0.22],
    [0.6, 0.6],
    [0.6, 1.1],
    [0.54, 1.55],
    [0.42, 1.95],
    [0.26, 2.2],
    [0.0, 2.3],
  ];
  const parts = [part(rough(lathe(profile, 11), 0.22), bark, 0, 0.18, CEDAR_Z)];
  for (let i = 0; i < 13; i++) {
    const y = 0.4 + (i / 13) * 1.55;
    const radius = 0.6 - Math.max(0, y - 1.1) * 0.16;
    const knot = rough(icosahedron(0.17 + nextRandom() * 0.09), 0.06);
    parts.push(part(knot, i % 2 ? lightBark : '#7d5f49', ...pointAround(i * 2.4, radius, y + 0.1, CEDAR_Z)));
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * 0.9 + 0.2;
    const tip = [Math.sin(angle) * 1.2, 0.12, CEDAR_Z + Math.cos(angle) * 1.05];
    parts.push(bar(pointAround(angle, 0.6, 0.42, CEDAR_Z), tip, 0.24, bark, 0.09));
  }
  return parts;
}

// 枝と、その先の二段の葉の茂み
function cedarBranches() {
  // [幹のまわりの角度, 高さ, 幹からの距離, 茂みの大きさ]
  const branches = [
    [0.3, 2.1, 0.75, 0.42],
    [1.5, 2.3, 0.86, 0.46],
    [2.8, 2.15, 0.7, 0.44],
    [4.1, 2.35, 0.9, 0.48],
    [5.3, 2.05, 0.8, 0.42],
    [0.9, 2.65, 0.35, 0.46],
    [3.6, 2.8, 0.3, 0.5],
  ];
  return branches.flatMap(([angle, y, distance, size]) => {
    const [x, , z] = pointAround(angle, distance, y, CEDAR_Z);
    return [
      bar(pointAround(angle, 0.3, y - 0.4, CEDAR_Z), [x, y, z], 0.14, CEDAR.lightBark, 0.07),
      part(rough(icosahedron(size), 0.14), '#3f8f4f', x, y + 0.12, z, { s: [1.15, 0.72, 1.1] }),
      part(rough(icosahedron(size * 0.66), 0.1), '#5fb25c', x * 0.95, y + 0.38, z, { s: [1.1, 0.7, 1] }),
    ];
  });
}

// 柵のある木の台と、帽子をかぶった見物の人
function viewingDeck() {
  const wood = '#8a5f3c';
  const visitors = [
    [-0.12, '#ff7a3d'],
    [0.14, '#4a8dff'],
  ];
  return [
    part(box(1.2, 0.05, 0.42), '#c79a63', 0.1, 0.42, 1.12),
    ...[-0.45, 0.1, 0.65].flatMap((x) => [0.95, 1.3].map((z) => part(box(0.05, 0.42, 0.05), wood, x, 0.2, z))),
    ...[-0.45, -0.17, 0.1, 0.38, 0.65].map((x) => part(box(0.035, 0.2, 0.035), wood, x, 0.54, 1.31)),
    part(box(1.2, 0.035, 0.04), '#a9794c', 0.1, 0.64, 1.31),
    ...visitors.flatMap(([x, color]) => [
      ...visitor(x, 0.54, 1.1, color),
      part(cylinder(0.09, 0.09, 0.02, 8), '#fff3c9', x, 0.75, 1.1),
    ]),
  ];
}
