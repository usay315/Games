// 北アメリカの名所の3D：newyork（自由の女神）、sanfrancisco（ゴールデンゲートブリッジ）、mexicocity（太陽のピラミッド）
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  extrudedShape,
  frustum,
  icosahedron,
  plate,
  pointAround,
  rough,
  setRoughSeed,
  sphere,
  starPoints,
  tree,
  visitor,
  waveLine,
} from './landmark-shapes.js';

// ---------- ニューヨークの自由の女神 ----------

const LIBERTY = { copper: '#79c9ae', shade: '#5fb396', light: '#8bd6bd', stone: '#e6d6b4' };

// 星形の砦と台座の上に立つ、たいまつを掲げた女神
export function newyork() {
  const trees = [
    [-1.15, 0.5],
    [1.15, 0.5],
    [-1.1, -0.55],
    [1.12, -0.5],
    [-0.62, 1.12],
    [0.62, 1.12],
  ];
  return [
    ...libertyPedestal(),
    ...libertyRobe(),
    ...libertyHead(),
    ...libertyArms(),
    ...trees.flatMap(([x, z]) => tree(x, 0.08, z, 0.75)),
  ];
}

// 島の地面、11の角がある星形の砦、2段の台座
function libertyPedestal() {
  const { stone } = LIBERTY;
  return [
    part(disc(1.42, 0.1), '#8fd07a'),
    part(disc(1.55, 0.06), '#d9cfb8'),
    part(plate(starPoints(11, 1.08, 0.86), 0.34), '#cdbb95'),
    part(frustum(0.74, 0.92, 0.36), stone, 0, 0.5, 0),
    part(frustum(0.6, 0.7, 0.7), '#efe2c4', 0, 1.0, 0),
    part(box(0.76, 0.09, 0.76), stone, 0, 1.38, 0),
    ...[-1, 1].flatMap((side) => [
      part(box(0.09, 0.42, 0.02), '#b3a17c', side * 0.15, 1.0, 0.335),
      part(box(0.02, 0.42, 0.09), '#b3a17c', side * 0.335, 1.0, 0),
    ]),
  ];
}

// 衣の体と、縦の9本のひだ、斜めの布
function libertyRobe() {
  const { copper, shade, light } = LIBERTY;
  const folds = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * 6.283;
    return bar(pointAround(angle, 0.355, 1.43), pointAround(angle, 0.2, 2.5), 0.075, i % 2 ? shade : light, 0.04);
  });
  return [
    part(cylinder(0.19, 0.36, 1.1, 10), copper, 0, 1.96, 0),
    part(cylinder(0.2, 0.22, 0.42, 10), copper, 0, 2.62, 0, { s: [1.12, 1, 0.9] }),
    ...folds,
    bar([-0.22, 2.78, 0.18], [0.24, 2.2, 0.27], 0.12, light),
  ];
}

// 首と頭、髪、目と鼻、7本のとげの冠
function libertyHead() {
  const { copper, shade, light } = LIBERTY;
  const crownSpikes = Array.from({ length: 7 }, (_, i) => {
    const angle = -1.32 + i * 0.44;
    return part(cone(0.026, 0.27, 5), light, Math.sin(angle) * 0.27, 3.17 + Math.cos(angle) * 0.17, 0.03, {
      rz: -angle,
    });
  });
  return [
    part(cylinder(0.07, 0.08, 0.14, 8), copper, 0, 2.88, 0),
    part(sphere(0.165, 10, 9), copper, 0, 3.04, 0.01, { s: [0.92, 1.12, 0.98] }),
    part(cylinder(0.175, 0.17, 0.06, 12), shade, 0, 3.14, 0),
    part(sphere(0.13, 8, 6), shade, 0, 3.1, -0.08),
    ...[-1, 1].map((side) => part(box(0.035, 0.018, 0.01), '#3b6f5e', side * 0.055, 3.05, 0.165)),
    part(box(0.025, 0.06, 0.035), shade, 0, 3.02, 0.17),
    ...crownSpikes,
  ];
}

// たいまつを掲げる右腕（画面の左）と、銘板を抱える左腕
function libertyArms() {
  const { copper, shade } = LIBERTY;
  return [
    bar([-0.2, 2.76, 0], [-0.4, 3.18, 0.03], 0.13, copper, 0.1),
    bar([-0.4, 3.16, 0.03], [-0.36, 3.62, 0.03], 0.1, copper, 0.07),
    part(cylinder(0.1, 0.045, 0.15, 8), shade, -0.36, 3.68, 0.03),
    part(sphere(0.1, 8, 7), '#ffd23f', -0.36, 3.85, 0.03, { s: [0.85, 1.35, 0.85] }),
    part(cone(0.05, 0.14, 6), '#ff9a3d', -0.36, 4.0, 0.03),
    bar([0.21, 2.74, 0.02], [0.31, 2.4, 0.18], 0.11, copper),
    part(box(0.2, 0.32, 0.06), '#a5e3cd', 0.31, 2.44, 0.24, { rx: -0.2, rz: 0.12 }),
  ];
}

// ---------- サンフランシスコのゴールデンゲートブリッジ ----------

const GOLDEN_GATE = { orange: '#e8492e', darkOrange: '#c93a22', hanger: '#f0806a' };

// 塔の中心の x（左右対称）、道の高さ、塔の頂上の高さ
const GATE_TOWER_X = 0.7;
const GATE_ROAD_Y = 0.62;
const GATE_TOP_Y = 2.2;

// 2つの赤い塔と長いケーブルのつり橋、両岸の岩、霧、ヨット
export function sanfrancisco() {
  setRoughSeed(71);
  // 霧の塊 [x, y, z, 半径]
  const fog = [
    [-1.1, 0.2, 0.62, 0.2],
    [-0.82, 0.17, 0.74, 0.26],
    [-0.5, 0.14, 0.66, 0.18],
    [0.95, 0.22, -0.62, 0.24],
    [1.22, 0.2, -0.5, 0.18],
  ];
  const waves = [
    [-0.2, 1.15, 0.2],
    [0.7, 1.12, -0.2],
    [0.1, -0.9, 0],
    [-0.75, -0.85, 0.1],
  ];
  return [
    part(cylinder(1.6, 1.7, 0.56, 28), '#cfe0b0', 0, -0.285, 0),
    part(disc(1.6, 0.03), '#4aa8e0'),
    part(disc(1.15, 0.05), '#6cc0ec'),
    ...goldenGateTower(-1),
    ...goldenGateTower(1),
    ...goldenGateRoad(),
    ...fog.map(([x, y, z, radius]) => part(icosahedron(radius), '#ffffff', x, y, z, { s: [1.5, 0.55, 1] })),
    ...goldenGateYacht(),
    ...waves.map(([x, z, turn]) => waveLine(x, 0.055, z, turn)),
  ];
}

// 片側の岸の岩と塔。side は -1 が左、1 が右
function goldenGateTower(side) {
  const { orange, darkOrange } = GOLDEN_GATE;
  const x = side * GATE_TOWER_X;
  // 上ほど細くなる柱の段 [高さ, 太さ]
  const legSections = [
    [0.7, 0.16],
    [0.55, 0.14],
    [0.45, 0.12],
    [0.35, 0.1],
  ];
  // 2本の柱をつなぐ横木 [y, 高さ]
  const crossbeams = [
    [0.42, 0.06],
    [0.98, 0.12],
    [1.38, 0.11],
    [1.74, 0.1],
    [2.1, 0.1],
  ];
  const parts = [
    part(rough(frustum(0.36, 0.62, 0.62, 0.95, 1.35), 0.14), '#b59a72', side * 1.48, 0.28, 0),
    part(rough(frustum(0.3, 0.42, 0.12, 0.8, 0.98), 0.06), '#8fc46a', side * 1.5, 0.6, 0),
    part(box(0.36, 0.2, 0.62), '#d8d0c0', x, 0.1, 0),
  ];
  for (const z of [-0.17, 0.17]) {
    let y = 0.15;
    for (const [height, width] of legSections) {
      parts.push(part(box(width, height, width * 0.9), orange, x, y + height / 2, z));
      y += height;
    }
  }
  parts.push(...crossbeams.map(([y, height]) => part(box(0.09, height, 0.34), darkOrange, x, y, 0)));
  return parts;
}

// 道と、前後のケーブル、道の上の車
function goldenGateRoad() {
  // [x, 色, z]
  const cars = [
    [-0.3, '#ffd23f', 0.06],
    [0.15, '#ffffff', -0.06],
    [1.0, '#4a8dff', 0.06],
  ];
  return [
    part(box(3.1, 0.06, 0.34), GOLDEN_GATE.darkOrange, 0, GATE_ROAD_Y, 0),
    part(box(3.1, 0.02, 0.27), '#59616b', 0, GATE_ROAD_Y + 0.04, 0),
    ...goldenGateCable(-0.165),
    ...goldenGateCable(0.165),
    ...cars.map(([x, color, z]) => part(box(0.15, 0.07, 0.08), color, x, GATE_ROAD_Y + 0.09, z)),
  ];
}

// 欄干と、塔の間でたるみ、塔の外は岸へまっすぐ下がるケーブル。縦の線で道をつる
function goldenGateCable(z) {
  const cableY = (x) => {
    const distance = Math.abs(x);
    if (distance <= GATE_TOWER_X) {
      return GATE_ROAD_Y + 0.16 + (x / GATE_TOWER_X) ** 2 * (GATE_TOP_Y - GATE_ROAD_Y - 0.16);
    }
    return GATE_TOP_Y - ((distance - GATE_TOWER_X) / 0.82) * (GATE_TOP_Y - GATE_ROAD_Y - 0.12);
  };
  const segments = 26;
  const step = 3.04 / segments;
  const parts = [part(box(3.1, 0.05, 0.02), GOLDEN_GATE.orange, 0, GATE_ROAD_Y + 0.08, z)];
  for (let i = 0; i < segments; i++) {
    const x = -1.52 + i * step;
    parts.push(bar([x, cableY(x), z], [x + step, cableY(x + step), z], 0.045, GOLDEN_GATE.orange));
    // 塔のすぐそばと、ケーブルが道に近い所には、縦の線を付けない
    const isNearTower = Math.abs(Math.abs(x) - GATE_TOWER_X) <= 0.07;
    if (i > 0 && !isNearTower && cableY(x) > GATE_ROAD_Y + 0.16) {
      parts.push(bar([x, cableY(x), z], [x, GATE_ROAD_Y + 0.06, z], 0.018, GOLDEN_GATE.hanger));
    }
  }
  return parts;
}

function goldenGateYacht() {
  const sail = [
    [0, 0],
    [0.2, 0],
    [0, 0.44],
  ];
  return [
    part(frustum(0.16, 0.08, 0.1, 0.46, 0.3), '#ffffff', 0.36, 0.09, 0.82, { ry: 0.6 }),
    part(extrudedShape(sail, 0.012), '#ffffff', 0.36, 0.16, 0.82, { ry: 0.3 }),
  ];
}

// ---------- メキシコの太陽のピラミッド ----------

// ピラミッドの中心の z
const SUN_PYRAMID_Z = -0.15;

// 段ごとの [幅, 高さ, 色]。下から順
const SUN_PYRAMID_TIERS = [
  [2.3, 0.3, '#b98f68'],
  [1.86, 0.3, '#c79d74'],
  [1.42, 0.26, '#bd946b'],
  [1.0, 0.24, '#cda57c'],
  [0.6, 0.2, '#c2986f'],
];

// 五段の石のピラミッドと正面の長い石段、手前に低い台とサボテン、見物の人
export function mexicocity() {
  // 低い石の台 [x, z, 高さ]
  const platforms = [
    [-1.3, 0.75, 0.3],
    [1.3, 0.75, 0.3],
    [-1.32, 0.35, 0.22],
  ];
  const visitors = [
    [0.42, 1.38, '#ff5d6e'],
    [-0.4, 1.42, '#4a8dff'],
  ];
  return [
    part(disc(1.68, 0.05), '#c9cf86'),
    part(box(0.62, 0.02, 0.9), '#e6d3a2', 0, 0.06, 1.2),
    ...sunPyramid(),
    ...platforms.flatMap(([x, z, height]) => [
      part(frustum(0.24, 0.36, height, 0.24, 0.36), '#bd946b', x, 0.05 + height / 2, z),
      part(box(0.26, 0.04, 0.26), '#e2c79c', x, 0.07 + height, z),
    ]),
    ...cactus(-0.82, 1.2, 1.2),
    ...cactus(0.9, 1.22, 1),
    ...cactus(1.4, -0.1, 1.1),
    ...visitors.flatMap(([x, z, color]) => [
      ...visitor(x, 0.16, z, color, '#e0aa7a'),
      part(cylinder(0.085, 0.085, 0.02, 8), '#ffffff', x, 0.36, z),
      part(cylinder(0.05, 0.055, 0.05, 7), '#ffffff', x, 0.39, z),
    ]),
  ];
}

function sunPyramid() {
  const parts = [];
  let y = 0.05;
  for (const [width, height, color] of SUN_PYRAMID_TIERS) {
    parts.push(
      part(frustum(width * 0.88, width, height), color, 0, y + height / 2, SUN_PYRAMID_Z),
      part(box(width * 0.9, 0.035, width * 0.9), '#e2c79c', 0, y + height, SUN_PYRAMID_Z),
    );
    // 正面の石積みの横の線。斜めの面に沿わせる
    for (const ratio of [0.25, 0.5, 0.75]) {
      const lineZ = SUN_PYRAMID_Z + (width / 2) * (0.99 - ratio * 0.12) + 0.004;
      parts.push(part(box(width * 0.93, 0.014, 0.02), '#96704f', 0, y + height * ratio, lineZ));
    }
    y += height;
  }
  return [...parts, ...sunPyramidStairs(y), part(box(0.2, 0.16, 0.2), '#d9b98a', 0, y + 0.08, SUN_PYRAMID_Z)];
}

// 正面の22段の石段と、左右の縁。topY はピラミッドの頂上の高さ
function sunPyramidStairs(topY) {
  const bottomZ = 1.2;
  const topZ = 0.12;
  const steps = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    const color = i % 2 ? '#f3dfb6' : '#dcc296';
    return part(box(0.34 - t * 0.1, 0.075, 0.1), color, 0, 0.09 + t * (topY - 0.12), bottomZ + (topZ - bottomZ) * t);
  });
  const edges = [-1, 1].map((side) =>
    bar([side * 0.21, 0.1, bottomZ], [side * 0.15, topY - 0.02, topZ], 0.07, '#b3895f', 0.05),
  );
  return [...steps, ...edges];
}

// 左右に腕が1本ずつあるサボテン
function cactus(x, z, size) {
  const green = '#4f9f5c';
  const arm = (length) => cylinder(0.035 * size, 0.035 * size, length * size, 6);
  return [
    part(cylinder(0.05 * size, 0.055 * size, 0.42 * size, 7), green, x, 0.05 + 0.21 * size, z),
    part(arm(0.14), green, x + 0.08 * size, 0.05 + 0.2 * size, z, { rz: 1.57 }),
    part(arm(0.18), green, x + 0.14 * size, 0.05 + 0.28 * size, z),
    part(arm(0.12), green, x - 0.08 * size, 0.05 + 0.26 * size, z, { rz: 1.57 }),
    part(arm(0.14), green, x - 0.13 * size, 0.05 + 0.32 * size, z),
  ];
}
