// 関東の名所の3D：tokyo（634メートルのタワー）、nikko（陽明門）
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  frustum,
  karahafuRoof,
  octahedron,
  pine,
  pointAround,
  prism,
  tree,
} from './landmark-shapes.js';

// ---------- 634メートルのタワー ----------

const SKY_TOWER = { white: '#f4f9fc', lattice: '#c3d6e2', glass: '#6fc4ee', deck: '#eaf3f8' };

// 三本足から円い柱へ変わる塔。展望台が2つと細い先端、足もとに小さなビルと木
export function tokyo() {
  const buildings = [
    [-0.95, 0.55, 0.42, '#ffd9a8'],
    [-0.72, 0.86, 0.3, '#bfe3f5'],
    [0.98, 0.42, 0.36, '#f7c5c0'],
    [0.82, -0.7, 0.5, '#d8d2f0'],
    [-0.9, -0.55, 0.56, '#cfe8cf'],
  ];
  return [
    part(disc(1.05, 0.08), '#dfe6ea'),
    part(disc(0.8, 0.13), '#c6d2da'),
    ...skyTowerLegs(),
    ...skyTowerShaft(),
    ...buildings.flatMap(([x, z, height, color]) => [
      part(box(0.26, height, 0.26), color, x, height / 2 + 0.03, z),
      part(box(0.28, 0.04, 0.28), '#ffffff', x, height + 0.05, z),
    ]),
    ...tree(0.55, 0.05, 0.95, 0.8),
    ...tree(0.1, 0.05, 1.12, 0.7),
    ...tree(-0.35, 0.05, 1.08, 0.75),
  ];
}

// 三角形に並ぶ3本の足と、となりの足との間の斜めの骨組み
function skyTowerLegs() {
  const { white, lattice } = SKY_TOWER;
  const legSpacing = 2.094; // 120度
  const radiusAt = (y) => 0.62 - (y - 0.1) * 0.154;
  const parts = [];
  for (const angle of [0, legSpacing, 4.189].map((a) => a + 0.5)) {
    const nextAngle = angle + legSpacing;
    parts.push(bar(pointAround(angle, 0.62, 0.1), pointAround(angle, 0.22, 2.7), 0.17, white, 0.12));
    for (let row = 0; row < 6; row++) {
      const y = 0.3 + row * 0.4;
      const upperY = y + 0.4;
      const point = (a, height) => pointAround(a, radiusAt(height), height);
      parts.push(
        bar(point(angle, y), point(nextAngle, upperY), 0.045, lattice),
        bar(point(nextAngle, y), point(angle, upperY), 0.045, lattice),
      );
    }
  }
  return parts;
}

// 中央の円い柱、上下2つの展望台、先端
function skyTowerShaft() {
  const { white, glass, deck } = SKY_TOWER;
  const rings = Array.from({ length: 9 }, (_, i) =>
    part(cylinder(0.225 - i * 0.006, 0.23 - i * 0.006, 0.3, 14), i % 2 ? '#d3e2ec' : white, 0, 0.3 + i * 0.3, 0),
  );
  return [
    ...rings,
    part(cylinder(0.44, 0.27, 0.2, 18), deck, 0, 3.02, 0),
    part(cylinder(0.45, 0.45, 0.13, 18), glass, 0, 3.18, 0),
    part(cylinder(0.36, 0.44, 0.09, 18), '#ffffff', 0, 3.29, 0),
    part(cylinder(0.17, 0.2, 0.62, 12), '#dfeaf2', 0, 3.62, 0),
    part(cylinder(0.3, 0.2, 0.13, 16), deck, 0, 3.96, 0),
    part(cylinder(0.3, 0.3, 0.1, 16), glass, 0, 4.07, 0),
    part(cylinder(0.2, 0.29, 0.07, 16), '#ffffff', 0, 4.16, 0),
    part(cylinder(0.085, 0.11, 0.62, 8), '#eef4f8', 0, 4.5, 0),
    part(cylinder(0.05, 0.07, 0.42, 8), '#cfdde6', 0, 5.0, 0),
    part(cylinder(0.012, 0.035, 0.4, 6), '#ffffff', 0, 5.4, 0),
  ];
}

// ---------- 日光の陽明門 ----------

const YOMEIMON = {
  white: '#fffaf0',
  gold: '#ffc933',
  roof: '#454c5a',
  red: '#e2472f',
  stone: '#cdc7bb',
  green: '#2f9d6a',
  blue: '#3f86d6',
  panel: '#f2e8d2',
};

// 門の本体の中心の z
const GATE_Z = -0.11;

// 白い柱と金の飾りの二階建ての門。左右に塀と灯籠、後ろに杉
export function nikko() {
  const cedars = [
    [-1.3, -0.85, 2.3],
    [-0.72, -1.2, 2.6],
    [0.66, -1.22, 2.5],
    [1.28, -0.85, 2.2],
    [-1.32, 0.62, 1.2],
    [1.32, 0.62, 1.2],
  ];
  return [
    part(disc(1.6, 0.06), '#8fcf74'),
    ...yomeimonBase(),
    ...yomeimonLowerFloor(),
    ...yomeimonUpperFloor(),
    ...yomeimonRoof(),
    ...yomeimonWalls(),
    ...cedars.flatMap(([x, z, size]) => pine(x, 0.02, z, size, size > 2 ? '#2f8a54' : '#4aa86a')),
  ];
}

// 石の土台、手前の3段の石段、参道
function yomeimonBase() {
  return [
    part(box(2.0, 0.16, 1.15), YOMEIMON.stone, 0, 0.13, -0.1),
    ...[0, 1, 2].map((i) =>
      part(box(0.8, 0.14 - i * 0.045, 0.14), i % 2 ? '#d9d4c9' : '#c4bdb0', 0, 0.11 - i * 0.02, 0.54 + i * 0.13),
    ),
    part(box(0.62, 0.03, 0.6), '#e6dcc2', 0, 0.06, 1.15),
  ];
}

function yomeimonLowerFloor() {
  const { white, gold, roof, red, green, blue, panel } = YOMEIMON;
  const parts = [];
  for (const x of [-0.68, -0.27, 0.27, 0.68]) {
    parts.push(
      part(cylinder(0.062, 0.062, 0.7, 7), white, x, 0.56, 0.2),
      part(box(0.15, 0.06, 0.15), gold, x, 0.24, 0.2),
    );
  }
  for (const side of [-1, 1]) {
    parts.push(
      part(box(0.34, 0.6, 0.06), panel, side * 0.475, 0.53, 0.12),
      part(box(0.22, 0.3, 0.03), gold, side * 0.475, 0.54, 0.16),
      part(box(0.14, 0.2, 0.03), green, side * 0.475, 0.54, 0.175),
      part(box(0.06, 0.6, 0.6), panel, side * 0.68, 0.53, -0.1),
    );
  }
  parts.push(
    part(box(0.5, 0.62, 0.03), '#5a3a2c', 0, 0.52, -0.42),
    ...colorBand({ y: 0.95, width: 1.56, depth: 0.8, count: 8 }, gold, [green, white, blue]),
    part(box(1.84, 0.05, 1.06), roof, 0, 1.05, GATE_Z),
    part(box(1.8, 0.13, 0.03), red, 0, 1.14, 0.4),
    part(box(1.82, 0.03, 0.05), gold, 0, 1.22, 0.4),
  );
  return parts;
}

function yomeimonUpperFloor() {
  const { white, gold, red, blue } = YOMEIMON;
  return [
    part(box(1.4, 0.42, 0.66), white, 0, 1.28, GATE_Z),
    ...[-0.7, -0.27, 0.27, 0.7].flatMap((x) => [
      part(cylinder(0.055, 0.055, 0.42, 6), white, x, 1.28, 0.24),
      part(box(0.12, 0.05, 0.12), gold, x, 1.46, 0.24),
    ]),
    part(box(0.36, 0.3, 0.03), gold, 0, 1.3, 0.23),
    part(box(0.24, 0.2, 0.03), '#2b4f86', 0, 1.3, 0.245),
    ...[-1, 1].map((side) => part(box(0.26, 0.26, 0.03), red, side * 0.485, 1.3, 0.23)),
    ...colorBand({ y: 1.55, width: 1.6, depth: 0.86, count: 9 }, gold, [blue, white, red, white]),
  ];
}

// 軒下の飾りの帯。土台の色の角材の前に、色ちがいの小さな四角を count 個並べる
function colorBand({ y, width, depth, count }, baseColor, colors) {
  const height = 0.12;
  const spacing = width / count;
  const blocks = Array.from({ length: count }, (_, i) => {
    const x = (i - (count - 1) / 2) * spacing;
    return part(box(spacing * 0.55, height * 0.8, 0.07), colors[i % colors.length], x, y, GATE_Z + depth / 2 + 0.01);
  });
  return [part(box(width, height, depth), baseColor, 0, y, GATE_Z), ...blocks];
}

// 黒い屋根と棟、正面の唐破風、四隅の金の飾り
function yomeimonRoof() {
  const { white, gold, roof } = YOMEIMON;
  const parts = [
    part(box(2.24, 0.05, 1.42), gold, 0, 1.64, GATE_Z),
    part(frustum(1.5, 2.3, 0.3, 0.62, 1.48), roof, 0, 1.8, GATE_Z),
    part(prism(0.62, 0.3, 1.5), roof, 0, 1.93, GATE_Z, { ry: Math.PI / 2 }),
    part(box(1.6, 0.09, 0.11), '#343a46', 0, 2.24, GATE_Z),
    part(box(1.62, 0.03, 0.13), gold, 0, 2.29, GATE_Z),
    ...[-1, 1].flatMap((side) => [
      part(prism(0.44, 0.22, 0.02), gold, side * 0.752, 1.96, GATE_Z, { ry: Math.PI / 2 }),
      part(cone(0.06, 0.18, 5), gold, side * 0.8, 2.36, GATE_Z, { rz: -side * 0.35 }),
    ]),
    karahafuRoof(1.16, 0.34, 0.5, gold, 0, 1.64, 0.42),
    karahafuRoof(1.2, 0.38, 0.46, roof, 0, 1.655, 0.4),
    part(box(0.3, 0.14, 0.03), white, 0, 1.7, 0.67),
    part(octahedron(0.06), gold, 0, 1.72, 0.69),
  ];
  for (const side of [-1, 1]) {
    for (const z of [0.6, -0.8]) parts.push(part(cone(0.05, 0.16, 5), gold, side * 1.12, 1.7, z, { rz: -side }));
  }
  return parts;
}

// 門の左右の赤い塀と、手前の石灯籠
function yomeimonWalls() {
  const { gold, roof, red, stone, green } = YOMEIMON;
  return [-1, 1].flatMap((side) => [
    part(box(0.52, 0.5, 0.36), red, side * 1.2, 0.36, -0.3),
    part(box(0.36, 0.22, 0.02), green, side * 1.2, 0.38, -0.115),
    part(box(0.54, 0.05, 0.38), gold, side * 1.2, 0.6, -0.3),
    part(prism(0.6, 0.2, 0.62), roof, side * 1.2, 0.63, -0.3, { ry: Math.PI / 2 }),
    part(cylinder(0.05, 0.07, 0.24, 6), stone, side * 0.72, 0.18, 1.02),
    part(box(0.14, 0.11, 0.14), '#e6e0d4', side * 0.72, 0.35, 1.02),
    part(cone(0.14, 0.1, 6), '#a7a195', side * 0.72, 0.45, 1.02),
  ]);
}
