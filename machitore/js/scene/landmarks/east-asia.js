// 東アジアの名所の3D：beijing（万里の長城）、xian（兵馬俑）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  bar,
  box,
  cone,
  cylinder,
  disc,
  flatShape,
  frustum,
  icosahedron,
  octahedron,
  pine,
  rough,
  setRoughSeed,
  sphere,
} from './landmark-shapes.js';

// ---------- 万里の長城 ----------

// 長城が通る点 [x, y, z]。1つおきに見張り台を置く
const WALL_PATH = [
  [-1.35, 0.42, 0.55],
  [-1.05, 0.86, 0.1],
  [-0.72, 1.12, -0.28],
  [-0.3, 0.86, -0.12],
  [0.06, 0.82, 0.04],
  [0.42, 0.94, -0.18],
  [0.8, 1.32, -0.42],
  [1.12, 1.08, -0.2],
  [1.36, 0.62, 0.3],
];

// 緑の山の尾根をつなぐ長城と、5つの見張り台
export function beijing() {
  setRoughSeed(9);
  // [x, z, 半径, 高さ]
  const hills = [
    [-0.85, -0.45, 0.85, 1.0],
    [0.1, -0.2, 0.8, 0.72],
    [0.95, -0.55, 0.8, 1.3],
    [-0.2, 0.7, 0.75, 0.5],
    [1.05, 0.5, 0.6, 0.5],
  ];
  const pines = [
    [-1.2, 0.25, 1.0],
    [0.3, 0.42, 1.05],
    [-0.75, 0.3, 1.2],
    [1.45, 0.25, 0.8],
    [-1.55, 0.2, -0.2],
    [0.75, 0.3, 1.15],
  ];
  return [
    part(rough(frustum(1.9, 3.1, 0.34, 1.6, 2.7), 0.14), '#86c56c', 0, 0.16, 0),
    ...hills.map(([x, z, radius, height]) =>
      part(rough(cone(radius, height, 9), 0.1), height > 0.9 ? '#6fae5c' : '#7cbd63', x, height / 2 + 0.24, z),
    ),
    ...greatWall(),
    ...watchtower(WALL_PATH[0], 0.85),
    ...watchtower(WALL_PATH[2], 1.05),
    ...watchtower(WALL_PATH[4], 0.9),
    ...watchtower(WALL_PATH[6], 1.15),
    ...watchtower(WALL_PATH[8], 0.85),
    ...pines.flatMap(([x, y, z]) => pine(x, y, z, 1)),
  ];
}

// 点の間を4つに分けた壁と、両側の低い囲い
function greatWall() {
  const blocksPerSection = 4;
  const parts = [];
  for (let section = 0; section + 1 < WALL_PATH.length; section++) {
    const from = new THREE.Vector3(...WALL_PATH[section]);
    const to = new THREE.Vector3(...WALL_PATH[section + 1]);
    const turn = Math.atan2(to.x - from.x, to.z - from.z);
    const length = from.distanceTo(to) / blocksPerSection;
    for (let block = 0; block < blocksPerSection; block++) {
      const { x, y, z } = from.clone().lerp(to, (block + 0.5) / blocksPerSection);
      parts.push(part(box(0.2, 0.62, length * 1.12), block % 2 ? '#dcc9a2' : '#d2bd93', x, y - 0.12, z, { ry: turn }));
      for (const side of [-1, 1]) {
        const parapetX = x + Math.cos(turn) * 0.09 * side;
        const parapetZ = z - Math.sin(turn) * 0.09 * side;
        parts.push(part(box(0.045, 0.1, length * 0.55), '#c2ab7f', parapetX, y + 0.24, parapetZ, { ry: turn }));
      }
    }
  }
  return parts;
}

function watchtower([x, y, z], scale) {
  // 屋上の囲いの凸 [左右, 前後]
  const battlements = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [0, 1],
    [0, -1],
  ];
  const stone = '#cdb88c';
  return [
    part(frustum(0.36, 0.42, 0.72), stone, x, y + 0.05, z, { s: scale }),
    part(box(0.44, 0.06, 0.44), '#b9a272', x, y + 0.42 * scale, z, { s: scale }),
    ...battlements.map(([sideX, sideZ]) =>
      part(box(0.1, 0.1, 0.1), stone, x + sideX * 0.17 * scale, y + 0.5 * scale, z + sideZ * 0.17 * scale, {
        s: scale,
      }),
    ),
    part(box(0.1, 0.16, 0.02), '#5d4a35', x, y + 0.12 * scale, z + 0.205 * scale, { s: scale }),
  ];
}

// ---------- 西安の兵馬俑 ----------

const TERRACOTTA = { clays: ['#d9a27a', '#c98f69', '#e2b189'], dark: '#8a5a3f', armor: '#a8724f', eye: '#3a241a' };

// 3段の土の台に並ぶ兵士と2頭の馬
export function xian() {
  const [light, middle, pale] = TERRACOTTA.clays;
  const earth = '#e3c08f';
  return [
    part(disc(1.64, 0.05, 20), '#a9cf7c'),
    part(box(2.62, 0.08, 1.96), '#c99a6b', 0, 0.08, 0),
    part(box(2.62, 0.52, 0.6), '#d3a677', 0, 0.3, -0.68),
    part(box(2.62, 0.3, 0.6), '#cb9d6e', 0, 0.19, -0.09),
    part(box(2.74, 0.7, 0.1), earth, 0, 0.38, -1.02),
    ...[-1, 1].map((side) => part(box(0.12, 0.4, 2.06), earth, side * 1.31, 0.22, 0)),
    ...[-1, 1].flatMap((side) => [
      ...frontSoldier(side * 0.98, 0.12, 0.62, middle),
      ...terracottaHorse(side * 0.33, 0.12, 0.58, side < 0 ? middle : pale),
      ...frontSoldier(side * 0.66, 0.34, -0.08, light),
      ...rearSoldier(side * 0.98, 0.56, -0.68, pale),
      ...rearSoldier(side * 0.33, 0.56, -0.68, middle),
    ]),
    ...frontSoldier(0, 0.34, -0.08, pale),
    ...[-1.08, 1.05].map((x) => part(icosahedron(0.17), '#59b35a', x, 0.14, 1.18, { s: [1.2, 0.9, 1] })),
  ];
}

const terracottaEye = (x, y, z, width, turn) =>
  part(new THREE.PlaneGeometry(width, 0.05), TERRACOTTA.eye, x, y, z, { ry: turn });

// 前列と中列の兵士。腕と口まで作る
function frontSoldier(x, y, z, clay) {
  const mouth = [
    [-0.045, 0.014],
    [0, -0.02],
    [0.045, 0.014],
    [0, -0.003],
  ];
  return [
    ...soldierBody(x, y, z, clay, sphere(0.15, 8, 5), 0.144),
    ...[-1, 1].map((side) => bar([x + side * 0.16, y + 0.46, z], [x + side * 0.165, y + 0.25, z + 0.08], 0.085, clay)),
    part(flatShape(mouth), TERRACOTTA.eye, x, y + 0.565, z + 0.15),
  ];
}

// 奥の列の兵士。頭の面を減らし、腕と口をはぶく
const rearSoldier = (x, y, z, clay) => soldierBody(x, y, z, clay, sphere(0.14, 6, 4), 0.136);

// 兵士の体、よろい、頭、まげ、目。eyeZ は頭の中心から目までの奥行き
function soldierBody(x, y, z, clay, head, eyeZ) {
  return [
    part(cylinder(0.13, 0.2, 0.32, 6), clay, x, y + 0.16, z),
    part(frustum(0.29, 0.24, 0.21, 0.19), TERRACOTTA.armor, x, y + 0.38, z),
    part(head, clay, x, y + 0.61, z),
    part(octahedron(0.068), TERRACOTTA.dark, x + 0.045, y + 0.775, z - 0.02),
    ...[-1, 1].map((side) => terracottaEye(x + side * 0.055, y + 0.63, z + eyeZ, 0.034, side * 0.3)),
  ];
}

function terracottaHorse(x, y, z, clay) {
  const { dark } = TERRACOTTA;
  return [
    ...[-0.085, 0.085].flatMap((dx) =>
      [-0.17, 0.13].map((dz) => part(box(0.075, 0.28, 0.075), dark, x + dx, y + 0.14, z + dz)),
    ),
    part(sphere(0.19, 7, 5), clay, x, y + 0.38, z - 0.02, { s: [0.9, 0.85, 1.45] }),
    bar([x, y + 0.44, z + 0.13], [x, y + 0.7, z + 0.2], 0.18, clay, 0.14),
    part(frustum(0.12, 0.17, 0.32, 0.11, 0.15), clay, x, y + 0.68, z + 0.31, { rx: 2.2 }),
    part(box(0.05, 0.32, 0.09), dark, x, y + 0.7, z + 0.12, { rx: 0.25 }),
    ...[-1, 1].flatMap((side) => [
      part(cone(0.034, 0.11, 4), dark, x + side * 0.055, y + 0.86, z + 0.21),
      terracottaEye(x + side * 0.083, y + 0.73, z + 0.28, 0.04, side * 1.35),
    ]),
  ];
}
