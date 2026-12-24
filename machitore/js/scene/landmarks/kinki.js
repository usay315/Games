// 近畿の名所の3D：himeji（姫路城）、nara（東大寺の大仏）、kyoto（金閣）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  FULL_TURN,
  bar,
  box,
  cone,
  cylinder,
  disc,
  extrudedShape,
  frustum,
  hipRoof,
  icosahedron,
  octahedron,
  pine,
  placeParts,
  plate,
  pointAround,
  prism,
  sphere,
  starPoints,
  tree,
} from './landmark-shapes.js';

// ---------- 姫路城 ----------

const HIMEJI = { wall: '#ffffff', roof: '#8794a3', eave: '#e6ebf0', stone: '#c9c0ae' };

// 白い壁と灰色の屋根の五重の大天守、2つの小天守、手前の塀と門、桜
export function himeji() {
  const keep = himejiKeep({ x: 0.12, z: -0.25, baseWidth: 1.02, floors: 5, scale: 1, stoneHeight: 0.55 });
  const cherryTrees = [
    [-1.3, 0.75],
    [1.35, -0.45],
    [-1.2, -0.7],
    [1.3, 0.85],
    [-0.55, 1.2],
  ];
  return [
    part(disc(1.6, 0.07), '#9ad47a'),
    ...keep.parts,
    ...[-1, 1].map((side) =>
      part(cone(0.04, 0.13, 5), '#ffd23f', 0.12 + side * 0.19, keep.topY + 0.17, -0.25, { rz: side * 0.3 }),
    ),
    ...himejiKeep({ x: -0.95, z: 0.1, baseWidth: 0.5, floors: 3, scale: 0.85, stoneHeight: 0.4 }).parts,
    ...himejiKeep({ x: 1.05, z: 0.2, baseWidth: 0.44, floors: 2, scale: 0.85, stoneHeight: 0.36 }).parts,
    ...himejiGate(),
    ...cherryTrees.flatMap(([x, z]) => tree(x, 0.05, z, 0.95, '#ffb9d2')),
  ];
}

// 石垣の上に、上ほど小さい階を重ねた天守。scale は階の高さと飾りの倍率。topY は最上階の屋根の上の高さ
function himejiKeep({ x, z, baseWidth, floors, scale, stoneHeight }) {
  const { wall, roof, eave, stone } = HIMEJI;
  const base = frustum(baseWidth * 1.02, baseWidth * 1.34, stoneHeight, baseWidth * 0.86, baseWidth * 1.16);
  const parts = [part(base, stone, x, 0.05 + stoneHeight / 2, z)];
  const wallHeight = 0.27 * scale;
  let y = 0.05 + stoneHeight;
  let width = baseWidth;
  for (let floor = 0; floor < floors; floor++) {
    const isTop = floor === floors - 1;
    parts.push(part(box(width, wallHeight, width * 0.82), wall, x, y + wallHeight / 2, z));
    for (const column of width > 0.4 ? [-1, 0, 1] : [0]) {
      const windowX = x + column * width * 0.28;
      parts.push(
        part(box(0.05 * scale, 0.1 * scale, 0.02), '#4d5766', windowX, y + wallHeight * 0.45, z + width * 0.41),
      );
    }
    y += wallHeight;
    parts.push(
      hipRoof(width * 1.36, width * 1.18, (isTop ? 0.2 : 0.13) * scale, roof, x, y, z, isTop ? 0.5 : 0.74),
      hipRoof(width * 1.4, width * 1.22, 0.03 * scale, eave, x, y - 0.02 * scale, z, 1),
    );
    // 1階と3階の屋根の正面に付く、三角の破風
    if (floor === 0 || floor === 2) {
      parts.push(
        part(prism(width * 0.5, 0.2 * scale, 0.12), wall, x, y, z + width * 0.53),
        part(prism(width * 0.62, 0.25 * scale, 0.05), roof, x, y + 0.005, z + width * 0.5),
      );
    }
    y += (isTop ? 0.2 : 0.12) * scale;
    if (!isTop) width *= 0.83;
  }
  parts.push(part(prism(width * 0.62, 0.17 * scale, width * 0.66), roof, x, y - 0.03, z, { ry: Math.PI / 2 }));
  return { parts, topY: y };
}

// 手前の石垣と塀、門
function himejiGate() {
  const { wall, roof, stone } = HIMEJI;
  return [
    part(frustum(1.9, 2.1, 0.24, 0.2, 0.34), stone, 0, 0.17, 0.86),
    part(box(1.86, 0.2, 0.1), wall, 0, 0.38, 0.86),
    hipRoof(1.96, 0.26, 0.1, roof, 0, 0.47, 0.86),
    part(box(0.32, 0.4, 0.3), wall, 0.35, 0.3, 0.92),
    hipRoof(0.5, 0.46, 0.15, roof, 0.35, 0.5, 0.92),
    part(box(0.18, 0.22, 0.02), '#8a5f3c', 0.35, 0.2, 1.08),
  ];
}

// ---------- 奈良の大仏 ----------

const BUDDHA = { bronze: '#7f927c', shade: '#64765f', light: '#93a58e', hair: '#56687a' };

// 大仏の中心の z
const BUDDHA_Z = -0.3;

// 蓮の台に座る銅の大仏と金の光背、手前に鹿が2頭
export function nara() {
  const trees = [
    [-1.3, 0.35, 1.1],
    [1.36, -0.2, 1],
    [-1.12, 0.98, 0.7],
  ];
  return [
    part(disc(1.6, 0.07), '#9ad47a'),
    ...lotusPedestal(),
    ...buddhaHalo(),
    ...buddhaBody(),
    ...buddhaHead(),
    ...buddhaArms(),
    ...deer(0.98, 0.82, -1.0, 1.15, false),
    ...deer(-0.35, 1.08, 1.25, 1.1, true),
    ...trees.flatMap(([x, z, size]) => tree(x, 0.05, z, size)),
  ];
}

function lotusPedestal() {
  const petals = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * FULL_TURN;
    const color = i % 2 ? BUDDHA.light : '#778a74';
    return part(octahedron(0.2), color, ...pointAround(angle, 0.84, 0.36, BUDDHA_Z), {
      s: [0.95, 1.1, 0.5],
      rx: 0.5,
      ry: angle,
    });
  });
  return [
    part(cylinder(1.02, 1.1, 0.16, 16), '#cfc6b2', 0, 0.14, BUDDHA_Z),
    part(cylinder(0.88, 0.7, 0.24, 14), BUDDHA.shade, 0, 0.34, BUDDHA_Z),
    ...petals,
  ];
}

// 光背（後ろの金の輪）。縁はぎざぎざで、上側に小さな飾りが9つ並ぶ
function buddhaHalo() {
  const y = 1.45;
  const ornaments = Array.from({ length: 9 }, (_, i) => {
    const angle = -1.9 + i * 0.475;
    const x = Math.sin(angle) * 0.7;
    return part(octahedron(0.1), '#fff6d8', x, y + Math.cos(angle) * 0.7, BUDDHA_Z - 0.45, { s: [0.75, 1.15, 0.5] });
  });
  return [
    part(extrudedShape(starPoints(16, 1.15, 0.98), 0.05), '#e0a92e', 0, y, BUDDHA_Z - 0.56),
    part(new THREE.CircleGeometry(0.96, 20), '#f2c13f', 0, y, BUDDHA_Z - 0.49),
    part(new THREE.CircleGeometry(0.84, 20), '#ffe08a', 0, y, BUDDHA_Z - 0.47),
    ...ornaments,
  ];
}

// 組んだ足、胴、胸、首と、衣のひだ
function buddhaBody() {
  const { bronze, shade, light } = BUDDHA;
  const z = BUDDHA_Z;
  // ひだの [高さ, 半径]
  const folds = [
    [1.1, 0.38],
    [0.88, 0.48],
  ];
  return [
    part(sphere(0.62, 11, 6), bronze, 0, 0.66, z + 0.1, { s: [1.3, 0.4, 0.9] }),
    part(sphere(0.48, 10, 7), bronze, 0, 1.12, z - 0.04, { s: [1.08, 1.2, 0.74] }),
    part(sphere(0.3, 7, 5), light, 0, 1.24, z + 0.17, { s: [0.7, 1.1, 0.6] }),
    part(cylinder(0.13, 0.16, 0.18, 8), bronze, 0, 1.68, z),
    ...folds.map(([y, radius]) =>
      part(new THREE.TorusGeometry(radius, 0.028, 3, 8, 2.5), shade, 0.04, y + 0.12, z + 0.32 + (0.5 - radius) * 0.1, {
        rx: -0.25,
        rz: -2.82,
      }),
    ),
  ];
}

// 頭と髪、額の飾り、耳・目・まゆ、鼻、口
function buddhaHead() {
  const { bronze, shade, hair } = BUDDHA;
  const z = BUDDHA_Z;
  return [
    part(sphere(0.27, 10, 8), '#8a9d86', 0, 1.92, z + 0.03, { s: [0.98, 1.1, 0.98] }),
    part(new THREE.IcosahedronGeometry(0.295, 1), hair, 0, 2.02, z - 0.03, { s: [1, 0.86, 1] }),
    part(icosahedron(0.15), hair, 0, 2.29, z - 0.03),
    part(octahedron(0.03), '#ffe9a8', 0, 1.99, z + 0.3),
    ...[-1, 1].flatMap((side) => [
      part(box(0.055, 0.26, 0.09), bronze, side * 0.275, 1.85, z),
      part(box(0.1, 0.022, 0.02), '#2f3b36', side * 0.1, 1.91, z + 0.285),
      part(box(0.1, 0.018, 0.02), shade, side * 0.1, 1.965, z + 0.285),
    ]),
    part(frustum(0.035, 0.065, 0.1, 0.03, 0.05), bronze, 0, 1.87, z + 0.3),
    part(box(0.1, 0.022, 0.02), '#4d5c4c', 0, 1.785, z + 0.285),
  ];
}

// 右手（画面の左）は手のひらを前へ向けて上げ、左手はひざの上に置く
function buddhaArms() {
  const { bronze, light } = BUDDHA;
  const z = BUDDHA_Z;
  return [
    bar([-0.44, 1.4, z], [-0.6, 0.98, z + 0.22], 0.25, bronze, 0.22),
    bar([-0.6, 0.98, z + 0.2], [-0.46, 1.22, z + 0.56], 0.18, bronze, 0.14),
    part(box(0.17, 0.17, 0.06), light, -0.45, 1.34, z + 0.6),
    ...[0, 1, 2, 3].map((i) => part(box(0.034, 0.13, 0.045), light, -0.513 + i * 0.042, 1.48, z + 0.6)),
    part(box(0.04, 0.1, 0.05), light, -0.35, 1.38, z + 0.6, { rz: -0.5 }),
    bar([0.44, 1.4, z], [0.62, 0.94, z + 0.2], 0.25, bronze, 0.22),
    bar([0.62, 0.95, z + 0.16], [0.42, 0.9, z + 0.56], 0.18, bronze, 0.14),
    part(box(0.2, 0.06, 0.26), light, 0.36, 0.93, z + 0.66, { ry: -0.35 }),
  ];
}

// 角のある鹿。頭は +z の向きに組む。isBowing なら、頭を下げておじぎをする
function deer(x, z, turn, scale, isBowing) {
  const fur = '#c98a4e';
  const [headY, headZ] = isBowing ? [0.2, 0.3] : [0.47, 0.2];
  const legs = [-1, 1].flatMap((side) =>
    [-0.1, 0.1].map((legZ) => part(box(0.035, 0.2, 0.035), '#a86f3c', side * 0.06, 0.1, legZ)),
  );
  const antlers = [-1, 1].map((side) => {
    const tip = [side * 0.1, headY + (isBowing ? 0.1 : 0.2), headZ + (isBowing ? 0.14 : -0.02)];
    return bar([side * 0.03, headY + 0.04, headZ - 0.01], tip, 0.022, '#8a6a48');
  });
  const parts = [
    part(sphere(0.13, 6, 5), fur, 0, 0.27, 0, { s: [0.85, 0.85, 1.35] }),
    part(octahedron(0.055), '#ffffff', 0, 0.31, -0.17),
    ...legs,
    bar([0, 0.3, 0.12], [0, headY, headZ], 0.08, fur),
    part(box(0.09, 0.09, 0.16), fur, 0, headY, headZ + 0.04, { rx: isBowing ? 0.9 : 0.15 }),
    part(box(0.04, 0.035, 0.03), '#3a2a20', 0, headY - (isBowing ? 0.08 : 0.01), headZ + (isBowing ? 0.09 : 0.125)),
    ...antlers,
  ];
  return placeParts(parts, x, 0.06, z, turn, scale);
}

// ---------- 金閣 ----------

const KINKAKU = { gold: '#ffc933', lightGold: '#ffe17a', goldPost: '#e0a020', roof: '#8a6a4a' };

// 建物の中心の z
const KINKAKU_Z = -0.3;

// 池の前の三階建て。1階は木の色、2階と3階は金色で、屋根の上に鳳凰
export function kyoto() {
  const pond = Array.from({ length: 22 }, (_, i) => {
    const angle = (i / 22) * FULL_TURN;
    const radius = 1.22 + Math.sin(angle * 3) * 0.12;
    return [Math.sin(angle) * radius, Math.cos(angle) * radius * 0.72 + 0.42];
  });
  const shore = [
    [-0.86, -0.92],
    [0.9, -0.92],
    [0.86, 0.34],
    [-0.82, 0.34],
  ];
  return [
    part(disc(1.62, 0.05), '#8fd07a'),
    part(plate(pond, 0.08), '#56b9dd'),
    part(plate(shore, 0.17), '#cfc7b4'),
    ...kinkakuBuilding(),
    ...kinkakuPhoenix(),
    ...kinkakuGarden(),
  ];
}

function kinkakuBuilding() {
  const { gold, lightGold, goldPost, roof } = KINKAKU;
  const z = KINKAKU_Z;
  return [
    ...kinkakuFloor({ y: 0.17, width: 1.3, depth: 0.86, height: 0.42 }, '#b98a5e', '#6b4a30'),
    hipRoof(1.72, 1.24, 0.1, roof, 0, 0.6, z, 0.8),
    ...kinkakuFloor({ y: 0.68, width: 1.26, depth: 0.82, height: 0.38 }, gold, goldPost),
    ...[0.88, 0.8].map((y) => part(box(1.44, 0.03, 0.03), lightGold, 0, y, 0.18)),
    hipRoof(1.8, 1.3, 0.2, roof, 0, 1.08, z, 0.56),
    hipRoof(1.84, 1.34, 0.03, lightGold, 0, 1.06, z, 1),
    ...kinkakuFloor({ y: 1.27, width: 0.76, depth: 0.6, height: 0.34 }, gold, goldPost),
    hipRoof(1.14, 0.98, 0.26, roof, 0, 1.63, z, 0.12),
    hipRoof(1.18, 1.02, 0.03, lightGold, 0, 1.61, z, 1),
  ];
}

// 1つの階。壁と床、正面の5本の柱と、その間の4枚の障子
function kinkakuFloor({ y, width, depth, height }, wallColor, postColor) {
  const frontZ = KINKAKU_Z + depth / 2;
  const posts = [0, 1, 2, 3, 4].map((i) =>
    part(
      box(0.05, height, 0.03),
      postColor,
      -width / 2 + 0.03 + (i * (width - 0.06)) / 4,
      y + height / 2,
      frontZ + 0.01,
    ),
  );
  const screens = [0, 1, 2, 3].map((i) =>
    part(
      box(width * 0.15, height * 0.5, 0.02),
      '#fff6dc',
      -width * 0.36 + i * width * 0.24,
      y + height * 0.5,
      frontZ + 0.005,
    ),
  );
  return [
    part(box(width, height, depth), wallColor, 0, y + height / 2, KINKAKU_Z),
    part(box(width * 1.16, 0.05, depth * 1.2), postColor, 0, y + 0.02, KINKAKU_Z),
    ...posts,
    ...screens,
  ];
}

// 屋根の上の台と鳳凰
function kinkakuPhoenix() {
  const { gold, lightGold } = KINKAKU;
  return [
    part(cylinder(0.05, 0.07, 0.08, 8), gold, 0, 1.92, KINKAKU_Z),
    part(sphere(0.075, 8, 6), gold, 0, 2.06, KINKAKU_Z, { s: [0.8, 1, 1.3] }),
    part(cone(0.04, 0.16, 5), gold, 0, 2.16, -0.24),
    ...[-1, 1].map((side) =>
      part(frustum(0.03, 0.12, 0.2, 0.03, 0.03), lightGold, side * 0.11, 2.14, -0.32, { rz: -side * 0.6 }),
    ),
    part(cone(0.05, 0.2, 5), lightGold, 0, 2.14, -0.44, { rx: -0.7 }),
  ];
}

// 周りの松と、池の岩
function kinkakuGarden() {
  const pines = [
    [-1.2, -0.7, 1.5],
    [1.25, -0.62, 1.6],
    [-0.2, -1.25, 1.5],
    [0.7, -1.15, 1.3],
    [-1.35, 0.1, 1.1],
  ];
  // [x, z, 半径]。上に小さな茂みがのる
  const rocks = [
    [0.6, 0.86, 0.13],
    [-0.55, 1.0, 0.16],
    [-0.85, 0.62, 0.1],
  ];
  return [
    ...pines.flatMap(([x, z, size]) => pine(x, 0.05, z, size, '#3f9560')),
    ...rocks.flatMap(([x, z, radius]) => [
      part(icosahedron(radius), '#a9a294', x, 0.12, z),
      part(icosahedron(radius * 0.8), '#4fa35e', x, 0.12 + radius, z),
    ]),
  ];
}
