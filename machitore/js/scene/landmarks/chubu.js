// 中部の名所の3D：fukui（恐竜の博物館）、takayama（白川郷の合掌造り）、matsumoto（松本城）、tateyama（雪の壁）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  frustum,
  gableRoof,
  hipRoof,
  icosahedron,
  pine,
  placeParts,
  plate,
  prism,
  rough,
  setRoughSeed,
  snowyPeak,
  sphere,
  tree,
  visitor,
} from './landmark-shapes.js';

// ---------- 福井の恐竜の博物館 ----------

// 銀色の卵形のドームの博物館と、手前に首の長い恐竜
export function fukui() {
  return [
    part(disc(1.6, 0.06), '#a5dc7c'),
    ...dinosaurMuseum(),
    ...dinosaur(0.32, 0.55),
    ...tree(1.28, 0.04, -0.1, 1.1),
    ...tree(-1.2, 0.04, 0.5, 1),
    ...pine(1.2, 0.04, 0.95, 1),
    ...tree(-0.7, 0.04, 1.15, 0.8, '#7ccf5e'),
  ];
}

function dinosaurMuseum() {
  const z = -0.62;
  const domeX = -0.42;
  // ドームを一周する帯の [高さ, 半径]
  const bands = [
    [0.46, 0.7],
    [0.66, 0.725],
    [0.86, 0.69],
    [1.04, 0.57],
  ];
  return [
    part(box(1.9, 0.26, 0.8), '#eef0ee', -0.12, 0.18, z),
    part(box(1.7, 0.1, 0.02), '#7cc7ea', -0.12, 0.22, -0.21),
    part(sphere(0.72, 18, 12), '#ccd6de', domeX, 0.66, z, { s: [1.18, 0.86, 1] }),
    ...bands.map(([y, radius]) =>
      part(new THREE.TorusGeometry(radius, 0.013, 4, 26), '#9fb0bd', domeX, y, z, { rx: Math.PI / 2, s: [1.18, 1, 1] }),
    ),
    part(box(0.36, 0.3, 0.3), '#dfe4e2', 0.72, 0.42, z),
    part(box(0.4, 0.05, 0.34), '#ffffff', 0.72, 0.59, z),
  ];
}

// 首と尾の長い恐竜。頭は +x、x と z は胴の中心
function dinosaur(x, z) {
  const green = '#5fbf6a';
  const legs = [
    [-0.26, 0.17],
    [0.24, 0.17],
    [-0.26, -0.17],
    [0.24, -0.17],
  ];
  const plates = [0, 1, 2, 3, 4, 5].map((i) =>
    part(cone(0.05, 0.1, 5), '#ffb35c', x - 0.36 + i * 0.14, 0.96 - Math.abs(i - 2.4) * 0.028, z),
  );
  return [
    part(sphere(0.36, 12, 9), green, x, 0.62, z, { s: [1.35, 0.92, 0.86] }),
    part(sphere(0.3, 10, 7), '#a6e08c', x, 0.52, z, { s: [1.25, 0.8, 0.8] }),
    ...legs.map(([dx, dz]) => part(cylinder(0.085, 0.1, 0.44, 8), '#4fae5b', x + dx, 0.26, z + dz)),
    ...dinosaurNeck(x, z, green),
    part(sphere(0.13, 10, 8), green, x + 0.78, 1.6, z, { s: [1.45, 0.92, 0.95] }),
    ...[-1, 1].map((side) => part(sphere(0.032, 6, 5), '#14213a', x + 0.8, 1.65, z + 0.105 * side)),
    part(sphere(0.014, 5, 4), '#ffffff', x + 0.81, 1.665, z + 0.133),
    ...dinosaurTail(x, z, green),
    ...plates,
  ];
}

// 首。節ごとの球を、上ほど細い棒でつなぐ
function dinosaurNeck(x, z, color) {
  const joints = [
    [0.36, 0.74],
    [0.54, 0.98],
    [0.64, 1.26],
    [0.68, 1.54],
  ];
  return joints.flatMap(([dx, y], i) => {
    const joint = part(sphere(0.13 - i * 0.018, 8, 6), color, x + dx, y, z);
    const next = joints[i + 1];
    if (!next) return [joint];
    return [bar([x + dx, y, z], [x + next[0], next[1], z], 0.25 - i * 0.05, color, 0.2 - i * 0.045), joint];
  });
}

function dinosaurTail(x, z, color) {
  // [x, y, 太さ]
  const joints = [
    [-0.4, 0.62, 0.24],
    [-0.72, 0.5, 0.17],
    [-1.04, 0.5, 0.1],
    [-1.32, 0.62, 0.03],
  ];
  return joints.slice(1).map((next, i) => {
    const joint = joints[i];
    return bar([x + joint[0], joint[1], z], [x + next[0], next[1], z], joint[2], color, next[2]);
  });
}

// ---------- 白川郷の合掌造り ----------

// 大きなかや葺き屋根の家が3軒、手前に田んぼと道
export function takayama() {
  const pines = [
    [-0.5, -1.2, 1.6],
    [0.45, -1.32, 1.5],
    [1.42, -0.2, 1.1],
    [-1.45, -0.05, 1.1],
  ];
  return [
    part(disc(1.6, 0.06), '#9ad47a'),
    ...gasshoHouse(0.12, -0.18, 1.2, 0.5, true),
    ...gasshoHouse(-1.02, -0.72, 0.62, 0.35, false),
    ...gasshoHouse(1.12, -0.86, 0.56, 0.62, false),
    ...ricePaddy(-0.86, 0.72, 0.72, 0.5, 0.35),
    ...ricePaddy(1.08, 0.74, 0.5, 0.44, -0.4),
    part(box(0.24, 0.02, 0.62), '#ecdcb4', 0.24, 0.065, 1.16, { ry: 0.3 }),
    ...pines.flatMap(([x, z, size]) => pine(x, 0.03, z, size, '#38905a')),
    ...tree(-0.28, 0.04, 1.28, 0.75, '#7ccf5e'),
    ...tree(0.72, 0.04, 1.2, 0.7, '#ffb35c'),
  ];
}

// 合掌造りの家。hasDetails なら、裏の面と、棟の押さえ木、横の窓も作る
function gasshoHouse(x, z, scale, turn, hasDetails) {
  const parts = [
    part(box(0.98, 0.36, 1.3), '#7a5233', 0, 0.18, 0),
    gableRoof(1.5, 1.34, 1.52, 0.24, '#c2a56c', 0, 0.22, 0),
    part(prism(1.06, 1.0, 1.3), '#96683f', 0, 0.35, 0),
    part(prism(0.34, 0.22, 1.6), '#8f7748', 0, 1.38, 0),
  ];
  for (const side of hasDetails ? [-1, 1] : [1]) parts.push(...gasshoGable(side));
  if (hasDetails) {
    for (let i = 0; i < 5; i++) parts.push(part(prism(0.3, 0.2, 0.05), '#5f4a30', 0, 1.42, -0.6 + i * 0.3));
    for (const side of [-1, 1]) {
      for (const dz of [-0.35, 0.05, 0.42]) {
        parts.push(part(box(0.02, 0.16, 0.2), '#fff8e6', side * 0.5, 0.17, dz));
      }
    }
  }
  return placeParts(parts, x, 0.05, z, turn, scale);
}

// 家の三角の面。上ほど少なくなる窓、ひさし、戸。side は 1 が前、-1 が後ろ
function gasshoGable(side) {
  // [窓の数, 高さ]
  const windowRows = [
    [3, 0.55],
    [2, 0.82],
    [1, 1.07],
  ];
  const windows = windowRows.flatMap(([count, y]) =>
    Array.from({ length: count }, (_, i) =>
      part(box(0.15, 0.15, 0.02), '#fff8e6', (i - (count - 1) / 2) * 0.23, y, side * 0.656),
    ),
  );
  return [
    ...windows,
    part(box(1.02, 0.07, 0.2), '#a98d58', 0, 0.4, side * 0.72, { rx: side * 0.4 }),
    part(box(0.24, 0.28, 0.02), '#5d4028', -0.18, 0.15, side * 0.656),
    part(box(0.3, 0.17, 0.02), '#fff8e6', 0.22, 0.2, side * 0.656),
  ];
}

// 水を張った田んぼと、4列の稲
function ricePaddy(x, z, width, depth, turn) {
  const parts = [
    part(box(width + 0.08, 0.06, depth + 0.08), '#7fb85a', 0, 0.06, 0),
    part(box(width, 0.07, depth), '#8fdcf0', 0, 0.065, 0),
    ...[0, 1, 2, 3].map((row) => part(box(width * 0.88, 0.09, 0.03), '#5fbf4a', 0, 0.09, (row - 1.5) * depth * 0.23)),
  ];
  return placeParts(parts, x, 0, z, turn);
}

// ---------- 松本城 ----------

const MATSUMOTO = { board: '#262c36', plaster: '#ffffff', roof: '#5b6675' };

// 黒い板壁と白い壁の五重の天守、左右の小さな櫓、堀と赤い橋、後ろに雪山
export function matsumoto() {
  setRoughSeed(31);
  const moat = [
    [-1.35, -0.2],
    [1.35, -0.2],
    [1.25, 1.1],
    [-1.25, 1.1],
  ];
  const mountains = [
    { x: -0.95, z: -1.15, height: 1.15, radius: 0.62 },
    { x: 0.0, z: -1.3, height: 1.4, radius: 0.7 },
    { x: 0.95, z: -1.15, height: 1.05, radius: 0.6 },
  ];
  const snow = { color: '#7f9bb5', roughness: 0.1, capRatio: 0.42, capY: 0.81 };
  const keep = matsumotoKeep({ x: 0.2, z: -0.28, baseWidth: 0.98, floors: 5, scale: 1, stoneHeight: 0.42 });
  const cherryTrees = [
    [1.3, 0.75],
    [-1.42, 0.05],
    [0.72, 1.2],
  ];
  return [
    part(disc(1.62, 0.05), '#9ad47a'),
    part(plate(moat, 0.08), '#58b4e2'),
    ...mountains.flatMap((mountain) => snowyPeak(mountain, snow)),
    ...keep.parts,
    ...[-1, 1].map((side) =>
      part(cone(0.035, 0.12, 5), '#dfe6ec', 0.2 + side * 0.12, keep.topY + 0.02, -0.28, { rz: side * 0.3 }),
    ),
    ...matsumotoKeep({ x: -0.78, z: -0.22, baseWidth: 0.46, floors: 3, scale: 0.8, stoneHeight: 0.34 }).parts,
    ...matsumotoKeep({ x: 1.0, z: 0.02, baseWidth: 0.4, floors: 1, scale: 0.9, stoneHeight: 0.34 }).parts,
    ...matsumotoBridge(),
    ...cherryTrees.flatMap(([x, z]) => tree(x, 0.05, z, 0.9, '#ffb9d2')),
    ...matsumotoSwan(),
  ];
}

// 石垣の上に、上ほど小さい階を重ねた天守・櫓。scale は階の高さと窓の倍率。topY は屋根の頂上の高さ
function matsumotoKeep({ x, z, baseWidth, floors, scale, stoneHeight }) {
  const { board, plaster, roof } = MATSUMOTO;
  const stone = frustum(baseWidth * 1.04, baseWidth * 1.3, stoneHeight, baseWidth * 0.9, baseWidth * 1.14);
  const parts = [part(stone, '#b9b2a2', x, 0.05 + stoneHeight / 2, z)];
  const wallHeight = 0.29 * scale;
  let y = 0.05 + stoneHeight;
  let width = baseWidth;
  for (let floor = 0; floor < floors; floor++) {
    const isTop = floor === floors - 1;
    parts.push(
      part(box(width, wallHeight * 0.62, width * 0.84), board, x, y + wallHeight * 0.31, z),
      part(box(width * 0.98, wallHeight * 0.4, width * 0.82), plaster, x, y + wallHeight * 0.8, z),
    );
    for (const column of width > 0.45 ? [-1, 0, 1] : [0]) {
      parts.push(
        part(
          box(0.06 * scale, 0.09 * scale, 0.02),
          '#8fa0b0',
          x + column * width * 0.28,
          y + wallHeight * 0.36,
          z + width * 0.425,
        ),
      );
    }
    y += wallHeight;
    parts.push(hipRoof(width * 1.34, width * 1.18, (isTop ? 0.22 : 0.12) * scale, roof, x, y, z, isTop ? 0.4 : 0.76));
    y += (isTop ? 0.22 : 0.09) * scale;
    width *= 0.84;
  }
  return { parts, topY: y };
}

// 中央が高い赤い橋。9枚の板と、両側に5本ずつの欄干
function matsumotoBridge() {
  const planks = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  const x = (i) => -0.62 + i * 0.13;
  const rise = (i) => (1 - (i / 4) ** 2) * 0.12;
  return [
    ...planks.map((i) => part(box(0.14, 0.05, 0.24), '#e8432e', x(i), 0.24 + rise(i), 0.74, { rz: -(i / 4) * 0.2 })),
    ...[0.62, 0.86].flatMap((z) =>
      [-4, -2, 0, 2, 4].map((i) => part(box(0.04, 0.18, 0.04), '#c2301f', x(i), 0.34 + rise(i), z)),
    ),
  ];
}

// 堀の白鳥
function matsumotoSwan() {
  const white = '#ffffff';
  return [
    part(sphere(0.09, 8, 6), white, 0.7, 0.13, 0.7, { s: [1, 0.7, 1.4] }),
    bar([0, 0, 0], [0.02, 0.17, 0.02], 0.03, white).translate(0.7, 0.15, 0.8),
    part(sphere(0.045, 6, 5), white, 0.72, 0.34, 0.83),
    part(cone(0.02, 0.06, 5), '#ff9a2e', 0.72, 0.34, 0.89, { rx: 1.57 }),
  ];
}

// ---------- 立山の雪の壁 ----------

// 切り立った雪の壁の間の道と、バス、歩く人、後ろに雪山
export function tateyama() {
  setRoughSeed(41);
  const mountains = [
    { x: -0.75, z: -1.2, height: 1.9, radius: 0.85 },
    { x: 0.35, z: -1.45, height: 2.25, radius: 0.95 },
    { x: 1.25, z: -1.1, height: 1.5, radius: 0.7 },
  ];
  const snow = { color: '#8aa4c0', roughness: 0.16, capRatio: 0.55, capY: 0.735 };
  const walkers = [
    [0.3, 0.78, '#ff5d4a'],
    [0.42, 1.0, '#ffd23f'],
    [0.24, 1.18, '#4a8dff'],
  ];
  return [
    part(disc(1.62, 0.05), '#e9f3fa'),
    part(box(0.92, 0.03, 3.0), '#6b7480', 0, 0.075, 0),
    part(box(0.05, 0.034, 2.9), '#ffffff', 0, 0.078, 0),
    ...mountains.flatMap((mountain) => snowyPeak(mountain, snow)),
    ...snowWall(-1),
    ...snowWall(1),
    ...tateyamaBus(),
    ...walkers.flatMap(([x, z, color]) => [
      ...visitor(x, 0.2, z, color),
      part(cone(0.065, 0.09, 7), color, x, 0.44, z),
    ]),
  ];
}

// 道の片側の雪の壁。手前ほど低い6つの塊に、雪の層の線と、上に盛り上がった雪。side は -1 が左、1 が右
function snowWall(side) {
  const parts = [];
  for (let block = 0; block < 6; block++) {
    const height = 1.5 - block * 0.14;
    const z = -1.02 + block * 0.42;
    parts.push(part(box(0.62, height, 0.43), block % 2 ? '#f7fbff' : '#eaf4fb', side * 0.82, height / 2 + 0.05, z));
    for (let layer = 1; layer < 5; layer++) {
      const layerY = layer * 0.27;
      if (layerY < height) parts.push(part(box(0.012, 0.022, 0.42), '#b9d3e6', side * 0.507, 0.05 + layerY, z));
    }
    parts.push(part(rough(icosahedron(0.3), 0.1), '#ffffff', side * 0.86, height + 0.02, z, { s: [1.2, 0.5, 0.9] }));
  }
  parts.push(part(rough(icosahedron(0.34), 0.12), '#ffffff', side * 1.25, 0.2, 0.5, { s: [1, 0.8, 1.6] }));
  return parts;
}

function tateyamaBus() {
  const x = -0.2;
  const y = 0.1;
  const glass = '#5aa9d8';
  return [
    part(box(0.42, 0.36, 0.86), '#ffffff', x, y + 0.27, 0.1),
    part(box(0.43, 0.09, 0.87), '#2f9d6a', x, y + 0.16, 0.1),
    part(box(0.435, 0.12, 0.7), glass, x, y + 0.33, 0.1),
    part(box(0.34, 0.16, 0.02), glass, x, y + 0.32, 0.535),
    ...[-0.38, -0.02].flatMap((wheelX) =>
      [-0.16, 0.36].map((z) => part(cylinder(0.075, 0.075, 0.05, 10), '#2b3440', wheelX, y + 0.08, z, { rz: 1.57 })),
    ),
  ];
}
