// 四国の名所の3D：miyoshi（かずら橋）、matsuyama（道後温泉本館）
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  frustum,
  hipRoof,
  icosahedron,
  karahafuRoof,
  pine,
  prism,
  rough,
  setRoughSeed,
  sphere,
  tree,
} from './landmark-shapes.js';

// ---------- 三好のかずら橋 ----------

// 橋の片側の長さ。中央が x=0
const VINE_BRIDGE_HALF = 0.66;

// 川をはさむ両岸の崖と、つるで編んだつり橋
export function miyoshi() {
  setRoughSeed(5);
  // 川の中の岩 [x, z, 半径]
  const rocks = [
    [0.16, 0.7, 0.12],
    [-0.2, 1.0, 0.1],
    [0.2, -0.8, 0.12],
    [-0.1, -0.55, 0.08],
    [0.05, 1.25, 0.08],
  ];
  return [
    part(disc(1.55, 0.05), '#8ed37a'),
    part(box(0.72, 0.03, 2.86), '#56bdf0', 0, 0.06, 0),
    ...gorgeCliff(-1),
    ...gorgeCliff(1),
    ...vineBridge(),
    ...rocks.map(([x, z, radius]) => part(rough(icosahedron(radius), 0.03), '#c9c4ba', x, 0.09, z)),
    ...[-1.1, -0.2, 0.45, 1.15].map((z) => part(box(0.3, 0.012, 0.04), '#ffffff', -0.05, 0.085, z, { ry: 0.3 })),
  ];
}

// 片側の崖と、橋をつるす門の形の柱、松。side は -1 が左、1 が右
function gorgeCliff(side) {
  const wood = '#7d5335';
  const pines = [
    [-0.75, 1.5],
    [0.72, 1.35],
    [-0.35, 1.1],
  ];
  return [
    part(rough(frustum(0.78, 1.02, 1.05, 2.0, 2.5), 0.16), '#9c9283', side * 0.98, 0.52, 0),
    part(rough(frustum(0.6, 0.86, 0.26, 1.7, 2.1), 0.1), '#6dbb58', side * 1.02, 1.12, 0),
    ...[-0.2, 0.2].map((z) => part(cylinder(0.06, 0.08, 0.86, 7), wood, side * VINE_BRIDGE_HALF, 1.5, z)),
    part(box(0.08, 0.08, 0.56), wood, side * VINE_BRIDGE_HALF, 1.86, 0),
    ...pines.flatMap(([z, size]) => pine(side * (1.12 + (z > 0 ? 0.05 : 0)), 1.18, z, size)),
  ];
}

// 中央がたるんだ踏み板と、両側の手すりのつる、縦のつる
function vineBridge() {
  const deckY = (x) => 1.2 - (1 - (x / VINE_BRIDGE_HALF) ** 2) * 0.17;
  const railY = (x) => 1.82 - (1 - (x / VINE_BRIDGE_HALF) ** 2) * 0.36;
  const parts = [];
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.105;
    parts.push(part(box(0.07, 0.035, 0.36), i % 2 ? '#c08a55' : '#a8744a', x, deckY(x), 0));
  }
  for (const z of [-0.2, 0.2]) {
    for (let i = -6; i < 6; i++) {
      const x = i * 0.11;
      const nextX = x + 0.11;
      parts.push(
        bar([x, railY(x), z], [nextX, railY(nextX), z], 0.05, '#6f8a3a'),
        bar([x, railY(x), z], [x, deckY(x), z], 0.024, '#8a9a4a'),
      );
      if (i % 3 === 0) parts.push(part(icosahedron(0.05), '#78b94a', x, railY(x), z));
    }
  }
  return parts;
}

// ---------- 松山の道後温泉本館 ----------

const DOGO = { wall: '#fff0d2', wood: '#8a5f3c', roof: '#66788e', eave: '#d5dee6' };

// 建物の中心の x（右の別棟と足湯をのぞく）
const DOGO_X = -0.2;

// 三階建ての本館と、屋根の上の太鼓の部屋と白鷺、右の別棟、玄関、足湯と湯気
export function matsuyama() {
  const trees = [
    [-1.26, 0.6, 1.05],
    [-0.86, 1.02, 0.7],
    [1.36, -0.62, 1.1],
    [0.28, 1.2, 0.65],
  ];
  return [
    part(disc(1.6, 0.06), '#e6dcc4'),
    part(disc(1.45, 0.07), '#efe7d3'),
    ...dogoMainBuilding(),
    ...dogoDrumRoom(),
    ...dogoHeron(),
    ...dogoAnnex(),
    ...dogoEntrance(),
    ...dogoFootbath(),
    ...trees.flatMap(([x, z, size]) => tree(x, 0.05, z, size)),
    ...pine(-1.36, 0.04, -0.5, 1.2),
  ];
}

function dogoMainBuilding() {
  const { wall, roof, eave } = DOGO;
  const topZ = -0.3;
  return [
    ...dogoFloor({ x: -0.1, z: -0.2, width: 1.9, depth: 1.1, y: 0.06, height: 0.44 }, 9),
    ...dogoRoof({ x: -0.1, z: -0.2, width: 2.2, depth: 1.42, y: 0.5, height: 0.17 }, 0.8),
    ...dogoFloor({ x: -0.16, z: -0.26, width: 1.42, depth: 0.84, y: 0.62, height: 0.36 }, 7),
    ...dogoRoof({ x: -0.16, z: -0.26, width: 1.74, depth: 1.16, y: 0.98, height: 0.16 }, 0.74),
    ...dogoFloor({ x: DOGO_X, z: topZ, width: 0.92, depth: 0.6, y: 1.1, height: 0.32 }, 5),
    ...dogoRoof({ x: DOGO_X, z: topZ, width: 1.26, depth: 0.96, y: 1.42, height: 0.16 }, 0.62),
    part(prism(0.62, 0.28, 0.86), roof, DOGO_X, 1.55, topZ, { ry: Math.PI / 2 }),
    part(box(0.92, 0.05, 0.08), eave, DOGO_X, 1.83, topZ),
    ...[-1, 1].map((side) =>
      part(prism(0.42, 0.18, 0.02), wall, DOGO_X + side * 0.432, 1.58, topZ, { ry: Math.PI / 2 }),
    ),
  ];
}

// 1つの階。正面と左右に障子があり、正面には格子が latticeCount 本並ぶ
function dogoFloor({ x, z, width, depth, y, height }, latticeCount) {
  const { wall, wood } = DOGO;
  const frontZ = z + depth / 2;
  const middleY = y + height * 0.5;
  const lattice = Array.from({ length: latticeCount }, (_, i) =>
    part(
      box(0.028, height * 0.56, 0.02),
      wood,
      x + ((i + 0.5) / latticeCount - 0.5) * width * 0.94,
      middleY,
      frontZ + 0.014,
    ),
  );
  return [
    part(box(width, height, depth), wood, x, y + height / 2, z),
    part(box(width * 0.94, height * 0.56, 0.02), wall, x, middleY, frontZ + 0.005),
    ...lattice,
    part(box(0.02, height * 0.56, depth * 0.8), wall, x + width / 2 + 0.005, middleY, z),
    part(box(0.02, height * 0.56, depth * 0.8), wall, x - width / 2 - 0.005, middleY, z),
  ];
}

// 瓦の屋根と、軒先の明るい縁
function dogoRoof({ x, z, width, depth, y, height }, topRatio) {
  const { roof, eave } = DOGO;
  return [
    hipRoof(width, depth, height, roof, x, y, z, topRatio),
    hipRoof(width + 0.05, depth + 0.05, 0.03, eave, x, y - 0.015, z, 1),
  ];
}

// 屋根の上の、赤いガラスの太鼓の部屋
function dogoDrumRoom() {
  const { wood, roof, eave } = DOGO;
  const x = DOGO_X;
  const z = -0.3;
  const frame = '#fffaf0';
  return [
    part(box(0.4, 0.08, 0.4), wood, x, 1.86, z),
    part(box(0.3, 0.26, 0.3), '#ff4f3a', x, 2.02, z),
    ...[-1, 1].flatMap((sideX) =>
      [-1, 1].map((sideZ) => part(box(0.045, 0.28, 0.045), frame, x + sideX * 0.15, 2.02, z + sideZ * 0.15)),
    ),
    part(box(0.31, 0.025, 0.31), frame, x, 2.03, z),
    hipRoof(0.54, 0.54, 0.2, roof, x, 2.16, z, 0.16),
    hipRoof(0.56, 0.56, 0.025, eave, x, 2.15, z, 1),
  ];
}

// 太鼓の部屋の屋根に立つ白鷺
function dogoHeron() {
  const white = '#ffffff';
  const x = DOGO_X;
  const y = 2.36;
  const z = -0.3;
  return [
    part(cylinder(0.012, 0.012, 0.12, 4), '#5d6b7a', x, y + 0.04, z),
    part(sphere(0.085, 7, 5), white, x, y + 0.16, z, { s: [1.5, 0.85, 0.8], rz: 0.35 }),
    part(frustum(0.02, 0.09, 0.14, 0.02, 0.05), white, x - 0.13, y + 0.11, z, { rz: 1.9 }),
    bar([x + 0.09, y + 0.19, z], [x + 0.13, y + 0.35, z], 0.045, white, 0.035),
    part(icosahedron(0.042), white, x + 0.14, y + 0.37, z),
    part(cone(0.018, 0.1, 4), '#ffb52e', x + 0.21, y + 0.36, z, { rz: -1.6 }),
  ];
}

// 右の別棟。棟の向きが本館とちがい、前後に走る
function dogoAnnex() {
  const { wall, roof, eave } = DOGO;
  const x = 1.0;
  const z = 0.02;
  return [
    ...dogoFloor({ x, z, width: 0.56, depth: 0.84, y: 0.06, height: 0.66 }, 3),
    ...dogoRoof({ x, z, width: 0.82, depth: 1.1, y: 0.72, height: 0.12 }, 0.76),
    part(prism(0.58, 0.3, 0.84), roof, x, 0.82, z),
    part(prism(0.4, 0.2, 0.02), wall, x, 0.84, 0.445),
    part(box(0.07, 0.05, 0.9), eave, x, 1.12, z),
  ];
}

// 唐破風の屋根の玄関。青いのれんと、左右のちょうちん
function dogoEntrance() {
  const { wood, roof, eave } = DOGO;
  const x = DOGO_X;
  return [
    part(box(0.7, 0.4, 0.34), wood, x, 0.26, 0.5),
    part(box(0.52, 0.18, 0.02), '#2f62c4', x, 0.34, 0.68),
    part(cylinder(0.06, 0.06, 0.02, 8), '#ffffff', x, 0.34, 0.69, { rx: Math.PI / 2 }),
    part(box(0.5, 0.16, 0.02), '#4a3222', x, 0.15, 0.675),
    karahafuRoof(0.98, 0.26, 0.5, eave, x, 0.465, 0.54),
    karahafuRoof(1.02, 0.3, 0.46, roof, x, 0.475, 0.53),
    ...[-1, 1].map((side) =>
      part(sphere(0.065, 7, 5), '#ffd98a', x + side * 0.42, 0.36, 0.72, { s: [0.85, 1.25, 0.85] }),
    ),
  ];
}

// 右手前の足湯と、左奥の煙突。それぞれ湯気が3つずつ
function dogoFootbath() {
  const stone = '#b7b0a4';
  const steam = [
    [0.76, 0.3, 0.98, 0.08],
    [0.9, 0.44, 0.96, 0.1],
    [0.82, 0.62, 0.94, 0.07],
    [-0.98, 1.0, -0.6, 0.12],
    [-1.08, 1.24, -0.62, 0.15],
    [-0.96, 1.5, -0.64, 0.11],
  ];
  return [
    part(cylinder(0.34, 0.36, 0.1, 10), stone, 0.82, 0.1, 0.98),
    part(cylinder(0.28, 0.28, 0.02, 10), '#6fd3ea', 0.82, 0.155, 0.98),
    ...steam.map(([x, y, z, radius]) => part(icosahedron(radius), '#ffffff', x, y, z)),
    part(cylinder(0.06, 0.08, 0.4, 6), stone, -0.98, 0.74, -0.6),
  ];
}
