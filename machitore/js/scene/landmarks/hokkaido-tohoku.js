// 北海道・東北の名所の3D：hakodate（五稜郭）、sapporo（時計台）、yamagata（山寺）、aizuwakamatsu（鶴ヶ城）
import * as THREE from 'three';
import { part } from '../models.js';
import {
  box,
  cone,
  cylinder,
  disc,
  extrudedShape,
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
  sphere,
  starPoints,
  tree,
} from './landmark-shapes.js';

// ---------- 五稜郭 ----------

// 星の角の1つを手前に向ける
const FORT_TURN = Math.PI;

// 星形の堀と石垣、桜、中央の奉行所、手前の橋
export function hakodate() {
  return [
    part(plate(starPoints(5, 1.72, 1.12, FORT_TURN), 0.05), '#d9e7b8'),
    part(plate(starPoints(5, 1.6, 1.0, FORT_TURN), 0.08), '#4fb4ea'),
    part(plate(starPoints(5, 1.34, 0.82, FORT_TURN), 0.26), '#b9bfc4'),
    part(plate(starPoints(5, 1.24, 0.74, FORT_TURN), 0.32), '#7ecb62'),
    part(plate(starPoints(5, 0.98, 0.58, FORT_TURN), 0.33), '#e9dcae'),
    ...hakodateTrees(),
    ...magistrateOffice(),
    part(box(0.13, 0.05, 0.5), '#c79a63', 0, 0.3, 1.02),
  ];
}

// 星の角ごとの桜と、その内側の桜・緑の木
function hakodateTrees() {
  const corners = (radius, turn) => starPoints(5, radius, 0, turn).filter((_, i) => i % 2 === 0);
  return [
    ...corners(1.03, FORT_TURN).flatMap(([x, z]) => tree(x, 0.3, z, 1.05, '#ffb3cf')),
    ...corners(0.66, FORT_TURN + 0.62).flatMap(([x, z], i) => tree(x, 0.3, z, 0.72, i % 2 ? '#ffc4da' : '#5fbf5a')),
  ];
}

function magistrateOffice() {
  const wall = '#fff6e2';
  return [
    part(box(0.78, 0.2, 0.36), wall, 0, 0.43, 0.02),
    hipRoof(0.94, 0.52, 0.17, '#5b6675', 0, 0.53, 0.02),
    part(box(0.3, 0.2, 0.3), wall, 0, 0.44, 0.22),
    hipRoof(0.42, 0.4, 0.14, '#5b6675', 0, 0.54, 0.24),
    part(box(0.17, 0.24, 0.17), wall, 0, 0.8, 0.02),
    hipRoof(0.3, 0.3, 0.12, '#4d5766', 0, 0.92, 0.02, 0.2),
    part(box(0.12, 0.14, 0.02), '#8a5f3c', 0, 0.41, 0.38),
  ];
}

// ---------- 札幌の時計台 ----------

const CLOCK_TOWER = { wall: '#fffdf4', roof: '#d9493c', glass: '#4b6378', trim: '#e4dccb', stone: '#b7b0a4' };

// 白い板壁と赤い屋根の建物、玄関、中央の時計の塔、庭
export function sapporo() {
  return [
    part(disc(1.55, 0.07), '#9ad47a'),
    part(box(0.5, 0.03, 1.1), '#f0e3c0', 0, 0.075, 0.92),
    ...clockTowerHall(),
    ...clockTowerPorch(),
    ...clockTowerTop(),
    ...clockTowerGarden(),
  ];
}

function clockTowerHall() {
  const { wall, roof, glass, stone } = CLOCK_TOWER;
  const z = -0.28;
  const parts = [
    part(box(2.1, 0.12, 1.02), stone, 0, 0.12, z),
    part(box(2.0, 0.76, 0.92), wall, 0, 0.52, z),
    part(prism(0.92, 0.42, 1.98), wall, 0, 0.9, z, { ry: Math.PI / 2 }),
    gableRoof(1.24, 0.56, 2.24, 0.1, roof, 0, 0.86, z, Math.PI / 2),
    part(box(2.26, 0.05, 0.08), '#a8352c', 0, 1.42, z),
  ];
  for (const side of [-1, 1]) {
    for (const x of [0.45, 0.68, 0.9]) {
      for (const y of [0.36, 0.7]) parts.push(part(box(0.13, 0.21, 0.02), glass, side * x, y, z + 0.465));
    }
  }
  for (const side of [-1, 1]) {
    for (const dz of [-0.24, 0.24]) parts.push(part(box(0.02, 0.24, 0.14), glass, side * 1.005, 0.55, z + dz));
  }
  return parts;
}

// 手前に出た玄関。三角の壁に赤い星がある
function clockTowerPorch() {
  const { wall, roof, stone } = CLOCK_TOWER;
  const star = starPoints(5, 0.1, 0.04).map(([x, z]) => [x, -z]);
  return [
    part(box(0.62, 0.72, 0.42), wall, 0, 0.46, 0.36),
    part(prism(0.62, 0.28, 0.42), wall, 0, 0.82, 0.36),
    gableRoof(0.84, 0.38, 0.56, 0.08, roof, 0, 0.78, 0.37),
    part(box(0.22, 0.36, 0.02), '#8a5f3c', 0, 0.28, 0.575),
    part(box(0.36, 0.05, 0.14), stone, 0, 0.1, 0.64),
    part(extrudedShape(star, 0.02), roof, 0, 0.9, 0.57),
  ];
}

function clockTowerTop() {
  const { wall, roof, trim } = CLOCK_TOWER;
  const y = 2;
  const z = -0.06;
  const clockFace = () => [
    part(new THREE.CircleGeometry(0.33, 20), '#3a4252', 0, 0, 0.376),
    part(new THREE.CircleGeometry(0.275, 20), '#ffffff', 0, 0, 0.385),
    part(box(0.045, 0.23, 0.02), '#1f2737', 0, 0.09, 0.395),
    part(box(0.17, 0.045, 0.02), '#1f2737', 0.065, 0, 0.395),
  ];
  return [
    part(box(0.6, 1.06, 0.6), wall, 0, 1.25, z),
    part(box(0.8, 0.06, 0.8), trim, 0, 1.62, z),
    part(box(0.74, 0.72, 0.74), wall, 0, y, z),
    part(box(0.86, 0.06, 0.86), trim, 0, 2.38, z),
    part(frustum(0.1, 0.96, 0.42), roof, 0, 2.61, z),
    part(cylinder(0.015, 0.02, 0.26, 5), '#6b7280', 0, 2.93, z),
    part(sphere(0.045, 6, 5), '#ffd23f', 0, 3.07, z),
    // 時計は、前・右・左の3面。後ろ（2）は見えないので付けない
    ...[0, 1, 3].flatMap((quarter) => placeParts(clockFace(), 0, y, z, (quarter * Math.PI) / 2)),
  ];
}

function clockTowerGarden() {
  const trees = [
    [-1.18, 0.62, 1.15],
    [1.2, 0.6, 1.05],
    [-0.72, 1.05, 0.8],
    [1.3, -0.5, 0.9],
  ];
  return [
    ...trees.flatMap(([x, z, size]) => tree(x, 0.05, z, size)),
    ...pine(-1.35, 0.05, -0.4, 1.4),
    ...[-0.42, 0.42].flatMap((x) =>
      [0.75, 1.0].map((z) => part(icosahedron(0.07), z < 0.9 ? '#ff8fb8' : '#ffd85c', x, 0.11, z)),
    ),
  ];
}

// ---------- 山寺 ----------

// 岩の崖の上の2つのお堂と、崖を折れて登る石段
export function yamagata() {
  setRoughSeed(11);
  return [
    part(rough(cylinder(0.85, 1.6, 0.62, 11), 0.16), '#7fae68', 0, 0.28, 0),
    part(rough(frustum(0.95, 1.7, 1.2, 0.8, 1.35), 0.26), '#a59a8c', -0.32, 1.05, -0.35),
    part(rough(frustum(0.62, 1.0, 0.9, 0.55, 0.9), 0.2), '#b3a796', 0.55, 1.0, -0.3),
    part(rough(icosahedron(0.36), 0.12), '#978c7e', 0.92, 0.72, 0.34),
    part(rough(icosahedron(0.28), 0.1), '#a59a8c', -1.02, 0.66, 0.4),
    ...cliffSteps(),
    ...cliffHall(-0.36, 1.72, -0.3, 0.6, true),
    ...cliffHall(0.56, 1.5, -0.32, 0.36, false),
    ...yamagataPines(),
  ];
}

// 曲がり角の点をつなぐ石段。1区間に7段
function cliffSteps() {
  const corners = [
    [0.62, 0.12, 1.3],
    [0.35, 0.62, 0.72],
    [-0.3, 0.86, 0.5],
    [0.12, 1.32, 0.16],
    [0.42, 1.48, 0.0],
  ];
  const stepCount = 7;
  const parts = [];
  for (let i = 0; i + 1 < corners.length; i++) {
    const from = corners[i];
    const to = corners[i + 1];
    for (let step = 0; step < stepCount; step++) {
      const position = from.map((v, axis) => v + (to[axis] - v) * (step / stepCount));
      parts.push(part(box(0.3, 0.12, 0.17), step % 2 ? '#e8e2d5' : '#d5cdbd', ...position));
    }
  }
  return parts;
}

// お堂。y は床の高さ。hasStilts なら、崖に張り出した床を柱で支える
function cliffHall(x, y, z, width, hasStilts) {
  const stilts = hasStilts ? [-0.36, 0, 0.36] : [];
  return [
    ...stilts.map((dx) => part(box(0.05, 0.5, 0.05), '#6b4a30', x + dx * width * 1.5, y - 0.24, z + 0.2)),
    part(box(width * 1.3, 0.06, 0.58), '#8a5f3c', x, y, z + 0.02),
    part(box(width, 0.3, 0.38), '#a8744a', x, y + 0.17, z),
    part(box(width * 0.7, 0.18, 0.02), '#fff3dc', x, y + 0.17, z + 0.2),
    hipRoof(width * 1.5, 0.74, 0.22, '#5e554d', x, y + 0.32, z),
    part(prism(width * 0.9, 0.2, 0.5), '#6e645a', x, y + 0.5, z),
  ];
}

function yamagataPines() {
  return [
    [-1.2, 0.3, -0.5, 1.5],
    [-1.25, 0.2, 0.25, 1.2],
    [-0.72, 0.5, 0.75, 1.3],
    [1.15, 0.35, -0.35, 1.5],
    [1.2, 0.15, 0.6, 1.1],
    [-0.2, 0.2, 1.05, 1.1],
    [0.2, 1.3, -0.85, 1.4],
    [-0.9, 1.2, -0.75, 1.3],
    [1.0, 0.1, 1.05, 1],
  ].flatMap(([x, y, z, size]) => pine(x, y, z, size, z > 0.5 ? '#4aa86a' : '#38905a'));
}

// ---------- 会津若松の鶴ヶ城 ----------

const TSURUGA = { wall: '#ffffff', roof: '#cc5138', eave: '#f3dccb', stone: '#c4baa6', glass: '#4d5766' };

// 赤い瓦と白い壁の五重の天守、走長屋と隅の櫓、手前に赤べこ
export function aizuwakamatsu() {
  const trees = [
    [1.32, 0.25, 1, '#ff9d4a'],
    [-0.35, 1.2, 0.85, '#ffb35c'],
    [-1.3, -0.65, 1, '#ff9d4a'],
  ];
  return [
    part(disc(1.6, 0.07), '#9ad47a'),
    ...tsurugaKeep(),
    ...tsurugaCorridor(),
    ...akabeko(),
    ...trees.flatMap(([x, z, size, color]) => tree(x, 0.05, z, size, color)),
    ...pine(1.3, 0.05, -0.75, 1.3),
    ...pine(1.35, 0.05, 0.72, 1),
  ];
}

function tsurugaKeep() {
  const { wall, roof, eave, stone, glass } = TSURUGA;
  const x = 0.18;
  const z = -0.32;
  const wallHeights = [0.3, 0.27, 0.25, 0.23, 0.24];
  const parts = [part(frustum(1.26, 1.72, 0.66, 1.06, 1.46), stone, x, 0.36, z)];
  let y = 0.69;
  let width = 1.2;
  wallHeights.forEach((height, floor) => {
    const isTop = floor === wallHeights.length - 1;
    parts.push(part(box(width, height, width * 0.84), wall, x, y + height / 2, z));
    for (const column of [-1, 0, 1]) {
      parts.push(part(box(0.07, 0.1, 0.02), glass, x + column * width * 0.3, y + height * 0.5, z + width * 0.42));
    }
    y += height;
    parts.push(
      hipRoof(width * 1.36, width * 1.2, isTop ? 0.2 : 0.13, roof, x, y, z, isTop ? 0.5 : 0.76),
      hipRoof(width * 1.4, width * 1.24, 0.03, eave, x, y - 0.02, z, 1),
    );
    if (floor === 1 || floor === 3) {
      parts.push(
        part(prism(width * 0.42, 0.18, 0.1), wall, x, y, z + width * 0.54),
        part(prism(width * 0.56, 0.24, 0.05), roof, x, y, z + width * 0.51),
      );
    }
    y += isTop ? 0.19 : 0.12;
    if (!isTop) width *= 0.8;
  });
  // 棟と、両端のしゃちほこ
  parts.push(
    part(prism(width * 0.66, 0.18, width * 0.74), roof, x, y - 0.02, z, { ry: Math.PI / 2 }),
    ...[-1, 1].map((side) =>
      part(cone(0.035, 0.11, 5), '#e9eef2', x + side * width * 0.33, y + 0.18, z, { rz: side * 0.3 }),
    ),
  );
  return parts;
}

// 走長屋と、その手前の端に立つ櫓
function tsurugaCorridor() {
  const { wall, roof, eave, stone, glass } = TSURUGA;
  const x = -1.05;
  return [
    part(frustum(0.36, 0.56, 0.4, 1.3, 1.5), stone, x, 0.24, 0.2),
    part(box(0.3, 0.22, 1.2), wall, x, 0.54, 0.2),
    part(prism(0.46, 0.2, 1.3), roof, x, 0.64, 0.2),
    part(box(0.42, 0.42, 0.42), wall, x, 0.62, 0.8),
    hipRoof(0.62, 0.62, 0.22, roof, x, 0.83, 0.8, 0.3),
    hipRoof(0.64, 0.64, 0.03, eave, x, 0.81, 0.8, 1),
    part(box(0.1, 0.1, 0.02), glass, x, 0.66, 1.02),
  ];
}

// 赤べこ（会津の牛の置物）。頭は +x の向きに組む
function akabeko() {
  const red = '#ee3f30';
  const legs = [-0.17, 0.17].flatMap((x) => [-0.09, 0.09].map((z) => part(box(0.09, 0.22, 0.09), red, x, 0.11, z)));
  const parts = [
    part(sphere(0.2, 9, 7), red, 0, 0.3, 0, { s: [1.45, 0.92, 0.95] }),
    ...legs,
    part(sphere(0.135, 8, 6), red, 0.33, 0.42, 0, { s: [1.05, 0.95, 1] }),
    part(box(0.04, 0.1, 0.13), '#fff6e2', 0.46, 0.39, 0),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      part(cone(0.03, 0.11, 5), '#3a3f4a', 0.31, 0.57, side * 0.07),
      part(box(0.05, 0.045, 0.02), '#1f2737', 0.4, 0.45, side * 0.108),
      part(cylinder(0.085, 0.085, 0.03, 8), '#fff6e2', -0.08, 0.34, side * 0.178, { rx: Math.PI / 2 }),
      part(cylinder(0.055, 0.055, 0.04, 8), '#2a2f3a', -0.08, 0.34, side * 0.18, { rx: Math.PI / 2 }),
    );
  }
  return placeParts(parts, 0.62, 0.07, 0.98, -0.5);
}
