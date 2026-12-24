// アフリカの名所の3D：cairo（ピラミッドとスフィンクス）、livingstone（ビクトリアの滝）、antananarivo（バオバブの並木）、capetown（テーブルマウンテン）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  extrudedShape,
  flatShape,
  frustum,
  icosahedron,
  lathe,
  palm,
  placeParts,
  plate,
  pointAround,
  prism,
  rough,
  setRoughSeed,
  sphere,
  tree,
} from './landmark-shapes.js';

// ---------- カイロのピラミッドとスフィンクス ----------

// 3つのピラミッドと、手前のスフィンクス、ヤシの木
export function cairo() {
  return [
    part(disc(1.75, 0.05), '#f2d48c'),
    ...pyramid({ x: -0.55, z: -0.5, width: 1.75, height: 1.42, steps: 9, hasCap: false }),
    ...pyramid({ x: 0.72, z: -0.72, width: 1.25, height: 1.06, steps: 8, hasCap: true }),
    ...pyramid({ x: 1.32, z: 0.1, width: 0.62, height: 0.48, steps: 5, hasCap: false }),
    ...sphinx(0.2, 0.72),
    ...palm(-1.05, 0.04, 0.75, 1.25),
    ...palm(-0.8, 0.04, 1.05, 1),
    ...palm(1.2, 0.04, 0.95, 1.1),
  ];
}

// 石の段を重ねたピラミッド。hasCap なら、上の2段に白い化粧石が残る
function pyramid({ x, z, width, height, steps, hasCap }) {
  const stepHeight = height / steps;
  return Array.from({ length: steps }, (_, i) => {
    const bottomRatio = 1 - i / steps;
    const topRatio = 1 - (i + 1) / steps;
    const stone = i % 2 ? '#e8c274' : '#dcb263';
    const color = hasCap && i >= steps - 2 ? '#fff3d6' : stone;
    return part(
      frustum(width * (topRatio + 0.02), width * bottomRatio, stepHeight),
      color,
      x,
      0.04 + stepHeight * (i + 0.5),
      z,
    );
  });
}

// 前を向いて伏せるスフィンクス。体、前足、頭巾、顔
function sphinx(x, z) {
  const stone = '#d9a85a';
  return [
    part(box(0.42, 0.24, 1.0), '#e3bf7c', x, 0.14, z - 0.05),
    part(sphere(0.21, 9, 7), stone, x, 0.36, z - 0.32, { s: [0.95, 0.85, 1.6] }),
    part(box(0.36, 0.3, 0.32), stone, x, 0.4, z + 0.12),
    ...[-1, 1].map((side) => part(box(0.11, 0.1, 0.5), stone, x + side * 0.13, 0.31, z + 0.44)),
    part(frustum(0.3, 0.46, 0.36, 0.22, 0.28), '#e9c678', x, 0.68, z + 0.14),
    part(box(0.24, 0.27, 0.2), '#edc98a', x, 0.71, z + 0.24),
    part(frustum(0.2, 0.32, 0.1, 0.2, 0.3), stone, x, 0.9, z + 0.16),
    ...[-1, 1].flatMap((side) => [
      part(box(0.05, 0.03, 0.01), '#5d4a35', x + side * 0.06, 0.76, z + 0.345),
      part(box(0.07, 0.3, 0.05), '#c9954a', x + side * 0.18, 0.62, z + 0.24),
    ]),
    part(box(0.035, 0.07, 0.03), stone, x, 0.71, z + 0.35),
    part(box(0.09, 0.02, 0.01), '#a8744a', x, 0.64, z + 0.345),
  ];
}

// ---------- ビクトリアの滝 ----------

// 弓なりの崖から落ちる幅の広い滝と、水しぶき、虹、手前の谷
export function livingstone() {
  setRoughSeed(81);
  // 水煙 [x, y, z, 半径]
  const mist = [
    [-0.6, 1.5, -0.2, 0.2],
    [-0.2, 1.68, -0.25, 0.26],
    [0.3, 1.6, -0.2, 0.2],
  ];
  const trees = [
    [-1.12, 0.6, 0.78, 1.1],
    [-0.62, 0.6, 1.0, 0.9],
    [1.2, 0.6, 0.72, 1.1],
    [0.8, 0.6, 1.02, 0.9],
    [-0.9, 1.14, -1.0, 0.9],
    [0.85, 1.14, -1.02, 0.9],
  ];
  return [
    part(disc(1.62, 0.05), '#7fae5c'),
    ...fallsPlateau(),
    ...fallsCurtain(),
    ...fallsGorge(),
    ...rainbowArc(),
    ...mist.map(([x, y, z, radius]) => part(icosahedron(radius), '#ffffff', x, y, z, { s: [1.3, 0.8, 0.8] })),
    ...trees.flatMap(([x, y, z, size]) => tree(x, y, z, size, '#5aa34f')),
  ];
}

// 滝の上の台地と、その上の川
function fallsPlateau() {
  const cliff = [
    [-1.5, -0.12],
    [-1.2, -1.02],
    [-0.5, -1.45],
    [0.5, -1.45],
    [1.2, -1.02],
    [1.5, -0.12],
    [0.8, -0.32],
    [0, -0.42],
    [-0.8, -0.32],
  ];
  const river = [
    [-1.3, -0.28],
    [-1.02, -1.02],
    [-0.45, -1.38],
    [0.45, -1.38],
    [1.02, -1.02],
    [1.3, -0.28],
    [0.7, -0.38],
    [0, -0.44],
    [-0.7, -0.38],
  ];
  return [part(plate(cliff, 1.12), '#8b7a62', 0, 0.02, 0), part(plate(river, 0.05), '#5fbbe4', 0, 1.13, 0)];
}

// 崖の縁に沿って並ぶ15枚の水の面。5枚に1枚は、水の切れ目の岩と茂み
function fallsCurtain() {
  const count = 15;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * 2 - 1;
    const x = t * 1.42;
    const z = -0.42 + t * t * 0.32;
    if (i % 5 === 3) {
      parts.push(
        part(box(0.2, 1.1, 0.12), '#6f7f52', x, 0.62, z + 0.06),
        part(icosahedron(0.13), '#4f9a58', x, 1.24, z, { s: [1.1, 0.8, 1] }),
      );
    } else {
      parts.push(
        part(box(0.2, 1.1, 0.12), i % 2 ? '#e8f7ff' : '#c4e8f8', x, 0.62, z + 0.06),
        part(box(0.035, 1.0, 0.13), '#9fd6f0', x + 0.05, 0.6, z + 0.066),
        part(icosahedron(0.19), '#ffffff', x, 0.18, z + 0.24, { s: [1.1, 0.75, 1] }),
      );
    }
  }
  return parts;
}

// 滝つぼから手前へ流れる川と、両岸の岩
function fallsGorge() {
  const river = [
    [-1.4, 0.05],
    [0, -0.28],
    [1.4, 0.05],
    [1.3, 0.42],
    [0.3, 0.5],
    [0.35, 1.5],
    [-0.05, 1.55],
    [-0.1, 0.5],
    [-1.3, 0.42],
  ];
  return [
    part(plate(river, 0.05), '#3f9fd0', 0, 0.03, 0),
    ...[-0.82, 0.94].flatMap((x) => [
      part(rough(frustum(0.78, 0.98, 0.5, 0.62, 0.8), 0.12), '#94826a', x, 0.28, 0.86),
      part(rough(frustum(0.72, 0.84, 0.12, 0.56, 0.68), 0.08), '#6bb158', x, 0.58, 0.86),
    ]),
  ];
}

// 外側から赤・だいだい・黄・緑・青・紫の虹
const rainbowArc = () =>
  ['#ff6b6b', '#ffb347', '#ffe15a', '#6fd672', '#5ab4ff', '#a98bff'].map((color, i) =>
    part(new THREE.TorusGeometry(0.98 - i * 0.05, 0.026, 4, 22, Math.PI), color, 0.12, 0.42, 0.34),
  );

// ---------- バオバブの並木 ----------

// 太い幹のバオバブ6本と、間を通る赤土の道、頭に荷物をのせて歩く親子
export function antananarivo() {
  setRoughSeed(101);
  const road = [
    [-0.3, 1.5],
    [0.3, 1.5],
    [0.2, 0.2],
    [0.06, -1.52],
    [-0.2, -1.52],
    [-0.24, 0.2],
  ];
  const bushes = [
    [-1.35, 0.5],
    [0.45, 0.45],
    [1.38, -0.55],
  ];
  return [
    part(disc(1.62, 0.05, 20), '#b9c96a'),
    part(plate(road, 0.065), '#e0905c'),
    ...baobab({ x: -0.6, z: -0.98, height: 1.95, radius: 0.2, turn: 0.3 }),
    ...baobab({ x: 0.36, z: -1.18, height: 1.85, radius: 0.2, turn: 0.9 }),
    ...baobab({ x: -0.98, z: -0.1, height: 1.7, radius: 0.23, turn: 0.1 }),
    ...baobab({ x: 1.1, z: 0.16, height: 1.8, radius: 0.23, turn: 0.6 }),
    ...baobab({ x: -0.74, z: 0.82, height: 1.2, radius: 0.19, turn: 0.5 }),
    ...baobab({ x: 0.78, z: 0.98, height: 1.0, radius: 0.17, turn: 0.1 }),
    ...baobabRoadWalkers(),
    ...bushes.map(([x, z]) => part(icosahedron(0.1), '#8fb84e', x, 0.1, z, { s: [1.4, 0.8, 1.2] })),
  ];
}

// 太い幹のてっぺんだけに4本の枝と葉がある木。radius は幹の半径、turn は枝の向き
function baobab({ x, z, height, radius, turn }) {
  const trunkProfile = [
    [radius * 1.32, 0],
    [radius * 1.02, height * 0.1],
    [radius * 1.14, height * 0.42],
    [radius * 0.6, height],
  ];
  const trunk = rough(lathe(trunkProfile, 9), radius * 0.12);
  const branches = [0, 1, 2, 3].flatMap((i) => {
    const angle = i * 1.5708 + turn;
    const reach = radius * (1.75 + (i % 2) * 0.4);
    const [dx, tipY, dz] = pointAround(angle, reach, height + 0.17 + (i % 2) * 0.09);
    const [baseDx, baseY, baseDz] = pointAround(angle, radius * 0.3, height * 0.94);
    return [
      bar([x + baseDx, baseY, z + baseDz], [x + dx, tipY, z + dz], radius * 0.4, '#b07e64', radius * 0.16),
      part(icosahedron(radius * 0.78), i % 2 ? '#5fae52' : '#4a9a4c', x + dx, tipY + 0.05, z + dz, {
        s: [1.2, 0.62, 1.1],
      }),
    ];
  });
  return [
    part(trunk, turn > 0.4 ? '#c99a7c' : '#bd8b70', x, 0.04, z),
    ...branches,
    part(icosahedron(radius * 0.9), '#6dbb58', x, height + 0.26, z, { s: [1.45, 0.7, 1.35] }),
  ];
}

function baobabRoadWalkers() {
  const skin = '#a8714f';
  return [
    part(cylinder(0.05, 0.085, 0.24, 6), '#ff7a3d', -0.06, 0.18, 0.86),
    part(sphere(0.066, 6, 4), skin, -0.06, 0.36, 0.86),
    part(cylinder(0.1, 0.06, 0.08, 6), '#ffd98a', -0.06, 0.45, 0.86),
    part(cylinder(0.04, 0.066, 0.17, 6), '#4a8dff', 0.12, 0.15, 0.94),
    part(sphere(0.056, 6, 4), skin, 0.12, 0.28, 0.94),
  ];
}

// ---------- ケープタウンのテーブルマウンテン ----------

// 上が平らな山と、その上の雲、ふもとの家、手前の海とペンギン
export function capetown() {
  setRoughSeed(111);
  const bay = [
    [-1.42, 0.62],
    [-0.6, 0.92],
    [0.5, 0.9],
    [1.42, 0.6],
    [1.08, 1.12],
    [0.5, 1.48],
    [-0.5, 1.48],
    [-1.08, 1.12],
  ];
  return [
    part(cylinder(1.62, 1.7, 0.56, 24), '#e9d9ac', 0, -0.285, 0),
    part(disc(1.62, 0.05, 24), '#8fd07a'),
    part(plate(bay, 0.065), '#4fb4ea'),
    ...tableMountain(),
    ...tablecloth(),
    ...capetownHouses(),
    part(rough(icosahedron(0.24), 0.05), '#e6dabd', 0.9, 0.05, 1.02, { s: [1.5, 0.4, 1] }),
    ...penguin(0.78, 1.04, 1.1, -0.1),
    ...penguin(1.06, 0.94, 0.85, 0.3),
    ...capetownSailboat(),
  ];
}

// すそ野の上の切り立った崖と平らな頂上、左右のとがった山
function tableMountain() {
  // 崖の正面は、縦の溝に見えるように前後へずらす
  const cliffFront = Array.from({ length: 11 }, (_, i) => [-0.86 + (i / 10) * 1.72, -0.13 + (i % 2 ? 0.08 : -0.03)]);
  const cliff = [...cliffFront, [0.92, -0.45], [0.84, -0.78], [-0.84, -0.78], [-0.92, -0.45]];
  return [
    part(rough(frustum(1.98, 2.5, 0.42, 0.9, 1.5), 0.1), '#6fae58', 0, 0.24, -0.4),
    part(rough(frustum(1.76, 1.98, 0.32, 0.7, 0.94), 0.06), '#93a35f', 0, 0.6, -0.44),
    part(plate(cliff, 0.6), '#b3a18a', 0, 0.74, 0),
    part(box(1.72, 0.05, 0.6), '#8fbf68', 0, 1.35, -0.47),
    part(rough(cone(0.52, 1.06, 7), 0.1), '#a08f7a', -1.06, 0.56, -0.3),
    part(rough(cone(0.4, 0.7, 7), 0.08), '#a8987c', 1.12, 0.4, -0.12),
  ];
}

// 頂上をおおい、テーブルクロスのように前へたれる雲
function tablecloth() {
  const cloud = '#ffffff';
  // 波打つすその輪郭。右から左へ並べる
  const hem = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const drop = 0.06 + Math.abs(Math.sin(t * Math.PI * 4)) ** 0.45 * (0.2 + 0.08 * Math.sin(t * 9 + 1));
    return [0.84 - t * 1.5, -drop];
  });
  // [x, z, 半径]
  const puffs = [
    [-0.6, -0.3, 0.19],
    [-0.3, -0.36, 0.25],
    [0.1, -0.3, 0.29],
    [0.5, -0.36, 0.25],
    [0.84, -0.3, 0.2],
  ];
  return [
    part(extrudedShape([[-0.66, 0.05], [0.84, 0.05], ...hem], 0.07), cloud, 0, 1.4, -0.075, { rx: -0.1 }),
    part(box(1.5, 0.1, 0.62), cloud, 0.09, 1.42, -0.4),
    ...puffs.map(([x, z, radius]) => part(sphere(radius, 8, 5), cloud, x, 1.46, z, { s: [1.25, 0.68, 1.15] })),
  ];
}

function capetownHouses() {
  // [x, z, 高さ, 壁の色]
  return [
    [-0.62, 0.55, 0.16, '#ffd9a8'],
    [-0.38, 0.62, 0.22, '#ffffff'],
    [-0.12, 0.6, 0.18, '#f7c5c0'],
    [0.14, 0.64, 0.26, '#bfe3f5'],
    [0.4, 0.6, 0.17, '#fff0b8'],
  ].flatMap(([x, z, height, color]) => [
    part(box(0.17, height, 0.16), color, x, 0.06 + height / 2, z),
    part(prism(0.2, 0.08, 0.18), '#e8694a', x, 0.06 + height, z),
  ]);
}

// 前（+z）を向いて立つペンギン
function penguin(x, z, scale, turn) {
  const black = '#2b3440';
  const white = '#ffffff';
  const parts = [
    part(sphere(0.12, 7, 5), black, 0, 0.17, 0, { s: [0.9, 1.3, 0.85] }),
    part(sphere(0.1, 6, 4), white, 0, 0.16, 0.038, { s: [0.82, 1.25, 0.8] }),
    part(sphere(0.088, 7, 5), black, 0, 0.36, 0),
    part(icosahedron(0.062), white, 0, 0.345, 0.045),
    part(cone(0.024, 0.08, 4), '#ff9a2e', 0, 0.345, 0.12, { rx: 1.57 }),
    part(box(0.03, 0.15, 0.07), black, -0.115, 0.19, 0, { rz: -0.3 }),
    part(box(0.03, 0.15, 0.07), black, 0.115, 0.19, 0, { rz: 0.3 }),
  ];
  return placeParts(parts, x, 0.09, z, turn, scale);
}

function capetownSailboat() {
  const sail = [
    [0, 0],
    [0.2, 0],
    [0, 0.34],
  ];
  return [
    part(frustum(0.13, 0.07, 0.07, 0.36, 0.24), '#ffffff', -0.5, 0.1, 1.2, { ry: 1.2 }),
    part(flatShape(sail), '#ff6b5e', -0.52, 0.14, 1.2),
  ];
}
