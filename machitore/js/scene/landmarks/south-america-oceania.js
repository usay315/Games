// 南アメリカとオセアニアの名所の3D：cusco（マチュピチュ）、easterisland（モアイ）、sydney（オペラハウス）
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  frustum,
  icosahedron,
  palm,
  placeParts,
  plate,
  prism,
  rough,
  setRoughSeed,
  sphere,
  tree,
  trianglesGeometry,
} from './landmark-shapes.js';

// ---------- マチュピチュ ----------

const MACHU_PICCHU = { stone: '#c9c1b1', darkStone: '#aca496', slope: '#8a9c6e', lawn: '#93df70' };

// とがった山を背に、段々畑と屋根のない石の家が並ぶ遺跡。手前にラマ
export function cusco() {
  setRoughSeed(17);
  const trees = [
    [-1.42, 0.3, 0.5, 1],
    [-1.2, 0.36, 0.9, 0.8],
    [1.45, 0.3, -0.1, 0.9],
  ];
  // [x, y, z, 半径]
  const clouds = [
    [-1.35, 0.98, -0.5, 0.2],
    [-1.12, 0.9, -0.4, 0.15],
    [1.2, 1.1, -0.9, 0.2],
    [0.96, 1.18, -0.96, 0.16],
    [1.42, 0.66, 0.55, 0.17],
  ];
  return [
    ...machuPicchuMountains(),
    ...machuPicchuTerraces(),
    ...machuPicchuPlaza(),
    ...stoneHouse(-0.82, 0.93, 0.24, 0.4, 0.3, 0.1),
    ...stoneHouse(-0.3, 0.93, 0.26, 0.36, 0.28, -0.05),
    ...stoneHouse(-0.86, 0.93, -0.18, 0.36, 0.28, 0.05),
    ...stoneHouse(0.3, 1.0, -0.34, 0.44, 0.3, 0),
    ...stoneHouse(0.86, 1.0, -0.36, 0.4, 0.3, -0.1),
    ...stoneHouse(-0.36, 0.93, -0.2, 0.34, 0.26, 0.1),
    // 右の家が立つ段
    part(box(1.5, 0.24, 0.5), MACHU_PICCHU.slope, 0.58, 0.88, -0.36),
    part(box(1.46, 0.03, 0.48), MACHU_PICCHU.lawn, 0.58, 0.995, -0.36),
    // 広場から段々畑へ下りる石段
    ...[0, 1, 2, 3, 4, 5].map((i) => part(box(0.16, 0.06, 0.12), '#e6dfd0', -0.02, 0.9 - i * 0.1, 0.36 + i * 0.13)),
    ...llama(),
    ...trees.flatMap(([x, y, z, size]) => tree(x, y, z, size, '#4fae5b')),
    ...clouds.map(([x, y, z, radius]) => part(icosahedron(radius), '#ffffff', x, y, z, { s: [1.5, 0.7, 1] })),
  ];
}

// 土台と、後ろのとがった山々
function machuPicchuMountains() {
  return [
    part(rough(cylinder(1.5, 1.74, 0.3, 13), 0.08), '#7cbd63', 0, 0.13, 0),
    part(rough(cylinder(0.4, 0.72, 0.9, 9), 0.14), '#6aa95c', -0.3, 0.95, -0.95),
    part(rough(cylinder(0.2, 0.4, 0.66, 8), 0.12), '#5f9a58', -0.32, 1.7, -0.98),
    part(rough(cone(0.21, 0.32, 7), 0.07), '#78b566', -0.33, 2.15, -0.98),
    part(rough(cylinder(0.16, 0.5, 0.95, 7), 0.12), '#74b264', 0.5, 0.92, -1.05),
    part(rough(cylinder(0.13, 0.42, 0.7, 7), 0.1), '#74b264', -1.0, 0.85, -0.8),
    part(rough(frustum(0.2, 0.3, 0.6, 0.1, 0.16), 0.08), '#a39a86', -0.2, 1.5, -0.66),
  ];
}

const terraceGrass = (i) => (i % 2 ? '#8fdc6a' : '#a4e57c');

// 右の手前へ下りる6段の段々畑
function machuPicchuTerraces() {
  const { stone, darkStone } = MACHU_PICCHU;
  return [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const y = 1.0 - i * 0.14;
    const z = i * 0.2;
    const width = 1.44 - i * 0.12;
    return [
      part(box(width, 0.24, 0.42), i % 2 ? darkStone : stone, 0.5, y - 0.12, z),
      part(box(width - 0.02, 0.03, 0.4), terraceGrass(i), 0.5, y + 0.005, z),
    ];
  });
}

// 左の芝の広場と、その手前の3段の畑
function machuPicchuPlaza() {
  const { stone, darkStone, slope, lawn } = MACHU_PICCHU;
  return [
    part(rough(frustum(1.9, 2.3, 0.62, 0.6, 1.1), 0.06), slope, 0, 0.58, -0.36),
    part(box(1.14, 0.06, 0.94), lawn, -0.52, 0.9, 0.0),
    part(box(1.2, 0.3, 0.06), stone, -0.52, 0.78, 0.5),
    ...[0, 1, 2].flatMap((i) => {
      const x = -0.5 + i * 0.06;
      const z = 0.62 + i * 0.2;
      return [
        part(box(1.2 - i * 0.16, 0.24, 0.24), i % 2 ? stone : darkStone, x, 0.61 - i * 0.14, z),
        part(box(1.18 - i * 0.16, 0.03, 0.22), terraceGrass(i), x, 0.735 - i * 0.14, z),
      ];
    }),
  ];
}

// 屋根がなく、左右に三角の壁が残る石の家
function stoneHouse(x, y, z, width, depth, turn) {
  const { stone, darkStone } = MACHU_PICCHU;
  const parts = [
    part(box(width, 0.2, 0.05), stone, 0, 0.1, depth / 2),
    part(box(width, 0.2, 0.05), darkStone, 0, 0.1, -depth / 2),
    ...[-1, 1].flatMap((side) => [
      part(box(0.05, 0.2, depth), stone, (side * width) / 2, 0.1, 0),
      part(prism(depth, 0.19, 0.05), '#ddd6c8', (side * width) / 2, 0.2, 0, { ry: Math.PI / 2 }),
    ]),
    part(box(0.08, 0.13, 0.02), '#5d564b', 0, 0.075, depth / 2 + 0.022),
    part(box(width * 0.94, 0.02, depth * 0.94), '#8a7f6e', 0, 0.02, 0),
  ];
  return placeParts(parts, x, y, z, turn);
}

// 背に赤い布をかけた白いラマ
function llama() {
  const wool = '#fff6e6';
  const legs = [-1, 1].flatMap((side) =>
    [-0.11, 0.11].map((z) => part(box(0.05, 0.22, 0.05), '#efe0c6', side * 0.07, 0.1, z)),
  );
  const parts = [
    part(sphere(0.15, 8, 6), wool, 0, 0.3, 0, { s: [0.85, 0.9, 1.4] }),
    ...legs,
    bar([0, 0.34, 0.15], [0, 0.64, 0.22], 0.11, wool, 0.09),
    part(box(0.11, 0.12, 0.17), wool, 0, 0.67, 0.26),
    part(box(0.07, 0.05, 0.03), '#6b4a30', 0, 0.65, 0.35),
    ...[-1, 1].flatMap((side) => [
      part(cone(0.025, 0.1, 4), wool, side * 0.035, 0.77, 0.21),
      part(box(0.02, 0.025, 0.025), '#1f2737', side * 0.057, 0.69, 0.29),
    ]),
    part(box(0.27, 0.05, 0.2), '#ff5d7a', 0, 0.42, 0),
    part(box(0.275, 0.04, 0.06), '#ffd23f', 0, 0.425, 0),
    part(icosahedron(0.06), wool, 0, 0.36, -0.22),
  ];
  return placeParts(parts, -0.78, 0.3, 1.1, 0.75, 1.15);
}

// ---------- イースター島のモアイ ----------

// 石の台に並ぶ5体のモアイ。左から2体目は赤い石の帽子をかぶる
export function easterisland() {
  setRoughSeed(3);
  // [x, z, 半径]
  const rocks = [
    [-0.9, 0.95, 0.09],
    [0.5, 1.15, 0.11],
    [1.2, 0.8, 0.08],
    [-0.3, 1.25, 0.07],
  ];
  return [
    part(disc(1.6, 0.08), '#9fd67a'),
    part(rough(frustum(2.5, 2.8, 0.22, 0.62, 0.9), 0.06), '#8b857c', 0, 0.18, -0.15),
    part(rough(frustum(2.7, 2.9, 0.1, 0.5, 0.7), 0.05), '#a39c91', 0, 0.1, 0.42),
    ...moai(-1.05, 0.98, '#9a948a'),
    ...moai(-0.52, 1.12, '#a7a196', true),
    ...moai(0.03, 1.24, '#9a948a'),
    ...moai(0.58, 1.08, '#aaa499'),
    ...moai(1.09, 0.95, '#979187'),
    ...rocks.map(([x, z, radius]) => part(rough(icosahedron(radius), 0.03), '#8b857c', x, 0.1, z)),
    ...palm(-1.25, 0.06, 0.62, 1),
    ...palm(1.38, 0.06, -0.55, 1.15),
  ];
}

// モアイ1体。体と腕、頭とまゆ・鼻・口・あご、目と耳
function moai(x, scale, stone, hasHat = false) {
  const shade = '#6f6a63';
  // 台の上の足もとを原点とした座標に部品を置く
  const place = (geometry, color, dx, dy, dz) =>
    part(geometry, color, x + dx * scale, 0.28 + dy * scale, -0.15 + dz * scale, { s: scale });
  const parts = [
    place(frustum(0.4, 0.46, 0.56, 0.26, 0.32), stone, 0, 0.28, 0),
    place(box(0.09, 0.44, 0.2), stone, -0.24, 0.28, 0.02),
    place(box(0.09, 0.44, 0.2), stone, 0.24, 0.28, 0.02),
    place(box(0.3, 0.05, 0.05), shade, 0, 0.1, 0.17),
    place(frustum(0.32, 0.36, 0.62, 0.26, 0.3), stone, 0, 0.86, 0.03),
    place(box(0.34, 0.08, 0.1), stone, 0, 1.03, 0.17),
    place(frustum(0.07, 0.12, 0.3, 0.05, 0.13), stone, 0, 0.86, 0.2),
    place(box(0.19, 0.05, 0.08), stone, 0, 0.67, 0.17),
    place(box(0.17, 0.018, 0.03), shade, 0, 0.7, 0.2),
    place(frustum(0.26, 0.22, 0.12, 0.12, 0.1), stone, 0, 0.59, 0.14),
    ...[-1, 1].flatMap((side) => [
      place(box(0.09, 0.055, 0.02), '#4d4943', side * 0.095, 0.965, 0.178),
      place(box(0.05, 0.38, 0.12), stone, side * 0.2, 0.84, 0.0),
    ]),
  ];
  if (hasHat) {
    parts.push(
      place(cylinder(0.2, 0.22, 0.2, 10), '#b5523b', 0, 1.27, 0.02),
      place(cylinder(0.1, 0.13, 0.08, 8), '#a3452f', 0, 1.41, 0.02),
    );
  }
  return parts;
}

// ---------- シドニーのオペラハウス ----------

// 海に突き出た台の上に、貝がらのような白い屋根が8枚。海にヨットが2隻
export function sydney() {
  const parts = [
    ...operaPodium(),
    // [x, z, 大きさ, 傾き, 後ろ向きか]
    ...[
      [-0.52, 0.56, 0.98, 0.06, false],
      [-0.55, 0.02, 1.22, 0.06, false],
      [-0.58, -0.4, 0.8, 0.06, true],
      [0.5, 0.52, 0.82, -0.08, false],
      [0.52, 0.06, 1.0, -0.08, false],
      [0.54, -0.32, 0.68, -0.08, true],
      [0.86, -0.9, 0.42, -0.2, false],
      [0.84, -0.98, 0.36, -0.2, true],
    ].flatMap(([x, z, scale, tilt, facesBack]) => operaShell(x, z, scale, (facesBack ? Math.PI : 0) + tilt)),
    ...sydneyYacht(1.62, 0.55, '#ffffff'),
    ...sydneyYacht(-1.2, 1.55, '#ffd23f'),
  ];
  // +z を向けて組んだ全体を回し、帆の並びが斜め横から見えるようにする
  return parts.map((geometry) => geometry.rotateY(-1.12));
}

// 2段の台と、後ろの大階段
function operaPodium() {
  const lowerOutline = [
    [-1.35, -1.25],
    [1.15, -1.25],
    [1.3, 0.7],
    [0.75, 1.5],
    [-0.75, 1.5],
    [-1.35, 0.7],
  ];
  const upperOutline = [
    [-1.2, -1.1],
    [1.02, -1.1],
    [1.14, 0.62],
    [0.66, 1.28],
    [-0.66, 1.28],
    [-1.2, 0.62],
  ];
  const stair = '#f3d9c8';
  return [
    part(plate(lowerOutline, 0.2), '#d9a58c'),
    part(plate(lowerOutline, 0.56), '#c99480', 0, -0.56, 0),
    part(plate(upperOutline, 0.3), '#e8c0a8'),
    part(box(1.5, 0.08, 0.18), stair, 0, 0.12, -1.3),
    ...[0, 1, 2, 3].map((i) => part(box(1.3, 0.06, 0.09), stair, -0.05, 0.04 + i * 0.07, -1.52 + i * 0.09)),
  ];
}

// 屋根の面の上の点。side は左（-1）か右（1）の面
// along は 0 が後ろ・1 が前の先端。up は 0 が足もと・1 が左右の面の合わさる背
function shellPoint(along, up, side) {
  const angle = along * 1.42;
  const ridgeY = 0.1 + Math.sin(angle) * 1.02;
  const ridgeZ = -0.62 + (1 - Math.cos(angle)) * 1.12;
  const footX = 0.46 * side;
  const footZ = -0.34 + along * 0.3;
  const bulge = Math.sin(up * Math.PI) * 0.2;
  const t = up ** 0.86;
  return [
    footX + (0 - footX) * t + side * bulge * 0.95,
    ridgeY * t + bulge * 0.35,
    footZ + (ridgeZ - footZ) * t - bulge * 0.12,
  ];
}

// 貝がらの屋根1枚と、開いた口のガラスの面
function operaShell(x, z, scale, turn) {
  const placement = { s: scale, ry: turn };
  return [
    part(trianglesGeometry(shellSurface()), '#ffffff', x, 0.3, z, placement),
    part(trianglesGeometry(shellGlass()), '#7a5a52', x, 0.3, z, placement),
  ];
}

// 左右のふくらんだ面の三角形。どちらも外側が表になるように、頂点の順番を左右で変える
function shellSurface() {
  const alongSteps = 9;
  const upSteps = 6;
  const positions = [];
  for (const side of [-1, 1]) {
    const order = side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (let i = 0; i < alongSteps; i++) {
      for (let j = 0; j < upSteps; j++) {
        const corners = [
          shellPoint(i / alongSteps, j / upSteps, side),
          shellPoint((i + 1) / alongSteps, j / upSteps, side),
          shellPoint((i + 1) / alongSteps, (j + 1) / upSteps, side),
          shellPoint(i / alongSteps, (j + 1) / upSteps, side),
        ];
        for (const corner of order) positions.push(...corners[corner]);
      }
    }
  }
  return positions;
}

// 前の口より少し奥で、左右の面の間をふさぐ三角形
function shellGlass() {
  const glassAlong = 0.72;
  const rows = [0, 0.2, 0.45, 0.7, 0.95].map((up) => [shellPoint(glassAlong, up, -1), shellPoint(glassAlong, up, 1)]);
  return rows.slice(1).flatMap(([upperLeft, upperRight], i) => {
    const [left, right] = rows[i];
    return [...left, ...right, ...upperRight, ...left, ...upperRight, ...upperLeft];
  });
}

function sydneyYacht(x, z, sailColor) {
  return [
    part(frustum(0.16, 0.07, 0.09, 0.42, 0.26), '#ff6b6b', x, 0.05, z),
    part(prism(0.26, 0.42, 0.015), sailColor, x, 0.12, z, { ry: 1.1 }),
  ];
}
