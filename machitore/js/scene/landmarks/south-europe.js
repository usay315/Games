// フランスと南ヨーロッパの名所の3D：paris（エッフェル塔）、rome（コロッセオ）、athens（パルテノン神殿）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  FULL_TURN,
  bar,
  box,
  circlePoints,
  cylinder,
  disc,
  extrudedShape,
  frustum,
  plate,
  prism,
  rough,
  setRoughSeed,
  sphere,
  tree,
} from './landmark-shapes.js';

// ---------- パリのエッフェル塔 ----------

const EIFFEL = { iron: '#a8744a', lightIron: '#b58054', dark: '#8a5c38', deck: '#c79a63' };

// 塔を分ける段の高さ。下の4段は4本の足、その上は1本の柱
const EIFFEL_LEVELS = [0.08, 0.45, 0.85, 1.25, 1.7, 2.2, 2.75, 3.35, 4.0];
const EIFFEL_LEG_SECTIONS = 4;

// 高さ y での、塔の幅の半分
const eiffelHalfWidth = (y) => 0.05 + 0.92 * Math.exp(-y * 0.92);

// 塔の4つの面の向き
const FOUR_SIDES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

// 4本の足が上で1本になる鉄の塔。足もとは芝の広場
export function paris() {
  const lawn = [
    [-1.3, -1.3],
    [1.3, -1.3],
    [1.3, 1.3],
    [-1.3, 1.3],
  ];
  const trees = [
    [-1.1, 0.55],
    [-1.1, 1.05],
    [1.1, 0.55],
    [1.1, 1.05],
    [-1.1, -0.7],
    [1.1, -0.7],
    [-0.6, 1.12],
    [0.6, 1.12],
  ];
  return [
    part(plate(lawn, 0.05), '#a5dc7c'),
    part(box(0.5, 0.07, 2.6), '#f0e3c0', 0, 0.035, 0),
    part(box(2.6, 0.068, 0.5), '#f0e3c0', 0, 0.035, 0),
    ...eiffelLegs(),
    ...eiffelShaft(),
    ...eiffelArches(),
    ...eiffelDecks(),
    ...trees.flatMap(([x, z]) => tree(x, 0.04, z, 0.78)),
  ];
}

// 内側へ曲がりながら登る4本の足
function eiffelLegs() {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const thicknessAt = (y) => 0.26 * Math.exp(-y * 0.42) + 0.035;
  // 足の中心は、太さの分だけ内側に寄せる
  const legOffset = (y) => eiffelHalfWidth(y) - thicknessAt(y) * 0.4;
  const parts = [];
  for (const [sideX, sideZ] of corners) {
    for (let i = 0; i < EIFFEL_LEG_SECTIONS; i++) {
      const y = EIFFEL_LEVELS[i];
      const topY = EIFFEL_LEVELS[i + 1];
      const from = [sideX * legOffset(y), y, sideZ * legOffset(y)];
      const to = [sideX * legOffset(topY), topY, sideZ * legOffset(topY)];
      parts.push(bar(from, to, thicknessAt(y), i % 2 ? EIFFEL.iron : EIFFEL.lightIron, thicknessAt(topY)));
    }
  }
  return parts;
}

// 上の1本の柱と、4つの面の X 形の骨組み
function eiffelShaft() {
  const sections = [];
  const braces = [];
  for (let i = EIFFEL_LEG_SECTIONS; i + 1 < EIFFEL_LEVELS.length; i++) {
    const y = EIFFEL_LEVELS[i];
    const topY = EIFFEL_LEVELS[i + 1];
    const section = frustum(eiffelHalfWidth(topY) * 2, eiffelHalfWidth(y) * 2, topY - y);
    sections.push(part(section, i % 2 ? EIFFEL.lightIron : EIFFEL.iron, 0, (y + topY) / 2, 0));
    const width = eiffelHalfWidth(y) * 0.9;
    const topWidth = eiffelHalfWidth(topY) * 0.9;
    for (const turn of FOUR_SIDES) {
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const onSide = (x, height, z) => [x * cos + z * sin, height, z * cos - x * sin];
      braces.push(
        bar(onSide(-width, y, width * 1.13), onSide(topWidth, topY, topWidth * 1.13), 0.03, EIFFEL.dark),
        bar(onSide(width, y, width * 1.13), onSide(-topWidth, topY, topWidth * 1.13), 0.03, EIFFEL.dark),
      );
    }
  }
  return [...sections, ...braces];
}

// 足の間をつなぐ半円のアーチ
function eiffelArches() {
  return FOUR_SIDES.map((turn) =>
    part(
      new THREE.TorusGeometry(0.56, 0.04, 5, 14, Math.PI),
      EIFFEL.dark,
      Math.sin(turn) * 0.72,
      0.18,
      Math.cos(turn) * 0.72,
      {
        ry: turn,
      },
    ),
  );
}

// 3つの展望台と先端
function eiffelDecks() {
  const { iron, dark, deck } = EIFFEL;
  return [
    part(box(1.24, 0.12, 1.24), dark, 0, 0.88, 0),
    part(box(1.32, 0.05, 1.32), deck, 0, 0.96, 0),
    part(box(0.64, 0.1, 0.64), dark, 0, 1.72, 0),
    part(box(0.72, 0.045, 0.72), deck, 0, 1.79, 0),
    part(box(0.24, 0.12, 0.24), dark, 0, 4.04, 0),
    part(box(0.28, 0.04, 0.28), deck, 0, 4.11, 0),
    part(cylinder(0.06, 0.09, 0.2, 8), iron, 0, 4.22, 0),
    part(cylinder(0.012, 0.035, 0.5, 6), dark, 0, 4.55, 0),
  ];
}

// ---------- ローマのコロッセオ ----------

const COLOSSEUM = { stone: '#e6c79a', darkStone: '#d3ae7c', opening: '#6d5238' };

// 一周を分ける数と、壁1枚の幅
const COLOSSEUM_BAYS = 26;
const COLOSSEUM_BAY_WIDTH = 0.34;

// 楕円の外壁の bay 番目の位置と、外を向く角度。ratio は外壁に対する大きさ
function colosseumBay(bay, ratio = 1) {
  const radiusX = 1.36;
  const radiusZ = 1.08;
  const angle = (bay / COLOSSEUM_BAYS) * FULL_TURN;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return { x: sin * radiusX * ratio, z: cos * radiusZ * ratio, turn: Math.atan2(sin / radiusX, cos / radiusZ) };
}

const ellipsePoints = (radiusX, radiusZ) => circlePoints(1).map(([x, z]) => [x * radiusX, z * radiusZ]);

// アーチが並ぶ楕円の競技場。手前の壁は低く崩れ、奥の壁が高く残る
export function rome() {
  // 笠の形の松
  const umbrellaPines = [
    [-1.42, 0.72, 0.9],
    [1.45, 0.66, 0.9],
    [0.4, 1.45, 0.7],
  ];
  return [
    part(disc(1.68, 0.05), '#b9d98a'),
    part(plate(ellipsePoints(1.52, 1.24), 0.08), '#e9dcb8'),
    ...colosseumWall(),
    ...colosseumSeats(),
    part(plate(ellipsePoints(0.66, 0.5), 0.12), '#f3dda4'),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) => part(box(0.05, 0.05, 0.7), COLOSSEUM.opening, x, 0.13, 0)),
    ...umbrellaPines.flatMap(([x, z, size]) => [
      part(cylinder(0.03, 0.045, 0.4 * size, 5), '#7d5335', x, 0.22, z),
      part(sphere(0.24 * size, 8, 5), '#4f9a58', x, 0.5 * size, z, { s: [1.2, 0.5, 1.2] }),
    ]),
  ];
}

// 外壁の階の数。奥と左右は4階、左手前は3階、手前と右手前は2階
function colosseumFloors(x, z) {
  const isRightFront = x > 0.7 && z > 0;
  if (z < 0.42 && !isRightFront) return 4;
  if (z > 0.86 || x > 0) return 2;
  return 3;
}

// 外壁。1〜3階はアーチ、4階は小さな四角い窓
function colosseumWall() {
  const { stone, opening } = COLOSSEUM;
  const archOutline = [
    [-0.078, 0],
    [0.078, 0],
    [0.078, 0.16],
    [0.045, 0.215],
    [-0.045, 0.215],
    [-0.078, 0.16],
  ];
  const floorHeight = 0.31;
  const parts = [];
  for (let bay = 0; bay < COLOSSEUM_BAYS; bay++) {
    const { x, z, turn } = colosseumBay(bay);
    const floors = colosseumFloors(x, z);
    for (let floor = 0; floor < floors; floor++) {
      const y = 0.08 + floor * floorHeight;
      const hole =
        floor < 3
          ? part(extrudedShape(archOutline, 0.175).translate(0, 0, -0.0875), opening, x, y + 0.04, z, { ry: turn })
          : part(box(0.07, 0.08, 0.175), opening, x, y + 0.16, z, { ry: turn });
      parts.push(
        part(box(COLOSSEUM_BAY_WIDTH, floorHeight, 0.16), floor % 2 ? stone : '#edd3aa', x, y + 0.155, z, { ry: turn }),
        hole,
        part(box(COLOSSEUM_BAY_WIDTH * 1.04, 0.035, 0.2), '#f7e6c8', x, y + floorHeight, z, { ry: turn }),
      );
    }
  }
  return parts;
}

// 内側へ低くなる3段の観客席。いちばん外の段は、手前の所を作らない
function colosseumSeats() {
  const { stone, darkStone } = COLOSSEUM;
  // [外壁に対する大きさ, 高さ, 色]
  const tiers = [
    [0.84, 0.62, darkStone],
    [0.7, 0.44, stone],
    [0.56, 0.26, darkStone],
  ];
  const parts = [];
  for (const [ratio, height, color] of tiers) {
    for (let bay = 0; bay < COLOSSEUM_BAYS; bay++) {
      const { x, z, turn } = colosseumBay(bay, ratio);
      if (height > 0.5 && z > 0.6) continue;
      const width = COLOSSEUM_BAY_WIDTH * ratio * 1.02;
      parts.push(part(box(width, height, 0.2), color, x, 0.08 + height / 2, z, { ry: turn }));
    }
  }
  return parts;
}

// ---------- アテネのパルテノン神殿 ----------

const PARTHENON = { marble: '#fff4dc', shade: '#ecdcb8' };

// 柱の足もとの高さ、柱の高さ、前と後ろの柱の列の z
const PARTHENON_FLOOR = 0.845;
const COLUMN_HEIGHT = 0.74;
const PARTHENON_FRONT_Z = 0.42;
const PARTHENON_BACK_Z = -0.62;

// 丘の上に並ぶ柱と、一部が欠けた破風
export function athens() {
  setRoughSeed(61);
  const { marble, shade } = PARTHENON;
  // 倒れた柱の一部
  const fallenDrums = [
    [0.95, 0.86],
    [-0.7, 0.86],
    [1.05, 0.2],
  ];
  const trees = [
    [-1.32, 0.72, 1.1],
    [1.36, 0.66, 1.1],
    [1.25, -0.95, 1],
    [-1.25, -0.95, 1.1],
    [0.62, 1.38, 0.8],
  ];
  return [
    part(disc(1.62, 0.05), '#b9cf86'),
    part(rough(frustum(2.05, 2.7, 0.72, 1.5, 2.15), 0.16), '#c9b189', 0, 0.36, -0.1),
    part(frustum(1.94, 2.0, 0.07, 1.28, 1.34), shade, 0, 0.75, -0.1),
    part(frustum(1.84, 1.9, 0.07, 1.18, 1.24), marble, 0, 0.81, -0.1),
    ...parthenonColumns(),
    ...parthenonBeams(),
    ...parthenonPediments(),
    // 丘を登る石段
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      part(box(0.5, 0.12, 0.13), i % 2 ? marble : shade, 0, 0.1 + i * 0.12, 1.36 - i * 0.09),
    ),
    ...fallenDrums.map(([x, z]) => part(cylinder(0.075, 0.075, 0.16, 8), marble, x, 0.76, z, { rz: 1.57, ry: x })),
    ...trees.flatMap(([x, z, size]) => tree(x, 0.05, z, size, '#7f9f62')),
  ];
}

// 柱。前後に8本ずつ、左右の間に5本ずつ。右の3本目は折れて短い
function parthenonColumns() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const x = -0.8 + i * 0.2286;
    parts.push(...parthenonColumn(x, PARTHENON_FRONT_Z), ...parthenonColumn(x, PARTHENON_BACK_Z));
  }
  for (let i = 1; i < 6; i++) {
    const z = PARTHENON_FRONT_Z - i * 0.173;
    parts.push(...parthenonColumn(-0.8, z), ...parthenonColumn(0.8, z, i === 3));
  }
  return parts;
}

// 折れた柱は、低くして上の板をはぶく
function parthenonColumn(x, z, isBroken = false) {
  const height = isBroken ? 0.4 : COLUMN_HEIGHT;
  const shaft = part(cylinder(0.058, 0.076, height, 9), PARTHENON.marble, x, PARTHENON_FLOOR + height / 2, z);
  if (isBroken) return [shaft];
  return [shaft, part(box(0.18, 0.05, 0.18), PARTHENON.shade, x, PARTHENON_FLOOR + height + 0.02, z)];
}

// 柱の内側の部屋と、柱の上の横木、正面の飾り。右の横木は手前の分だけ残る
function parthenonBeams() {
  const { marble } = PARTHENON;
  const y = PARTHENON_FLOOR + COLUMN_HEIGHT + 0.1;
  return [
    part(box(0.86, 0.42, 0.52), '#e2cfa6', 0, PARTHENON_FLOOR + 0.21, -0.1),
    part(box(1.82, 0.12, 0.2), marble, 0, y, PARTHENON_FRONT_Z),
    part(box(1.82, 0.12, 0.2), marble, 0, y, PARTHENON_BACK_Z),
    part(box(0.2, 0.12, 0.86), marble, -0.81, y, -0.1),
    part(box(0.2, 0.12, 0.34), marble, 0.81, y, 0.24),
    ...Array.from({ length: 9 }, (_, i) => part(box(0.07, 0.08, 0.02), '#7ea6c4', -0.76 + i * 0.19, y, 0.525)),
  ];
}

// 三角の破風。前は右側が欠けていて、後ろは欠けていない
function parthenonPediments() {
  const { marble } = PARTHENON;
  const y = PARTHENON_FLOOR + COLUMN_HEIGHT + 0.16;
  const brokenOutline = [
    [-0.98, 0],
    [0.98, 0],
    [0.62, 0.13],
    [0.42, 0.12],
    [0.24, 0.25],
    [0, 0.34],
  ];
  // 破風の内側の、色の濃い面
  const innerOutline = [
    [-0.7, 0.07],
    [0.3, 0.07],
    [0.12, 0.2],
    [0, 0.25],
  ];
  return [
    part(extrudedShape(brokenOutline, 0.18).translate(0, 0, -0.09), marble, 0, y, PARTHENON_FRONT_Z),
    part(extrudedShape(innerOutline, 0.02), '#d9c493', 0, y + 0.02, 0.5),
    part(prism(1.96, 0.34, 0.16), marble, 0, y, PARTHENON_BACK_Z),
  ];
}
