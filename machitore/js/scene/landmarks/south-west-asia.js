// 南・西アジアの名所の3D：newdelhi（タージマハル）、cappadocia（きのこ岩と気球）
import { part } from '../models.js';
import {
  FULL_TURN,
  box,
  cone,
  cylinder,
  disc,
  flatShape,
  lathe,
  octahedron,
  plate,
  rough,
  setRoughSeed,
  tree,
} from './landmark-shapes.js';

// ---------- アーグラのタージマハル ----------

const TAJ = { marble: '#fffdf6', trim: '#efe6dc', shade: '#a9b4cf', gold: '#ffc933' };

// 建物の中心の z、床の高さ、壁の高さ
const TAJ_Z = -0.42;
const TAJ_FLOOR = 0.28;
const TAJ_WALL = 0.72;

// 大きなドームと4つの小さなドーム、四隅の塔、手前のまっすぐな長い池
export function newdelhi() {
  return [
    part(disc(1.64, 0.05, 20), '#8fd07a'),
    part(box(2.36, 0.07, 1.5), '#d9835c', 0, 0.075, TAJ_Z),
    part(box(2.0, 0.17, 1.3), TAJ.marble, 0, 0.18, TAJ_Z),
    part(box(2.05, 0.03, 1.35), TAJ.trim, 0, 0.27, TAJ_Z),
    ...tajWalls(),
    ...tajMainDome(),
    ...[-1, 1].flatMap((sideX) =>
      [-1, 1].flatMap((sideZ) => [...tajSmallDome(sideX, sideZ), ...tajMinaret(sideX, sideZ)]),
    ),
    ...tajPool(),
  ];
}

// 先のとがったアーチの面
const pointedArch = (width, height, color, x, y, z) => {
  const outline = [
    [-width / 2, 0],
    [width / 2, 0],
    [width / 2, height * 0.62],
    [width * 0.27, height * 0.86],
    [0, height],
    [-width * 0.27, height * 0.86],
    [-width / 2, height * 0.62],
  ];
  return part(flatShape(outline), color, x, y, z);
};

// 角を切った四角（八角形）の本体と、前・右・左の面の門とアーチ
function tajWalls() {
  const { marble, trim, shade } = TAJ;
  const octagon = [
    [-0.36, -0.5],
    [0.36, -0.5],
    [0.54, -0.32],
    [0.54, 0.32],
    [0.36, 0.5],
    [-0.36, 0.5],
    [-0.54, 0.32],
    [-0.54, -0.32],
  ];
  const roofOutline = octagon.map(([x, z]) => [x * 1.05, z * 1.05]);
  const parts = [
    part(plate(octagon, TAJ_WALL), marble, 0, TAJ_FLOOR, TAJ_Z),
    part(plate(roofOutline, 0.04), trim, 0, TAJ_FLOOR + TAJ_WALL, TAJ_Z),
  ];
  // 上下2段の小さなアーチの高さ
  const archRows = [0.05, 0.39];
  // 90度ごとの面。後ろ（2）は見えないので作らない
  for (const quarter of [0, 1, 3]) {
    const isFront = quarter === 0;
    const wallZ = isFront ? 0.5 : 0.54;
    const face = [
      part(box(0.42, TAJ_WALL + 0.12, 0.08), marble, 0, (TAJ_WALL + 0.12) / 2, wallZ),
      pointedArch(0.29, 0.68, shade, 0, 0, wallZ + 0.044),
      pointedArch(0.15, 0.38, '#6f7da3', 0, 0, wallZ + 0.05),
    ];
    if (isFront) {
      for (const side of [-1, 1]) {
        for (const y of archRows) face.push(pointedArch(0.1, 0.26, shade, side * 0.288, y, wallZ + 0.006));
      }
    }
    parts.push(...face.map((g) => g.rotateY((quarter * Math.PI) / 2).translate(0, TAJ_FLOOR, TAJ_Z)));
  }
  // 斜めに切った角のアーチ
  for (const side of [-1, 1]) {
    for (const y of archRows) {
      const arch = pointedArch(0.13, 0.26, shade, 0, y, 0.012);
      parts.push(arch.rotateY(side * 0.785).translate(side * 0.45, TAJ_FLOOR, TAJ_Z + 0.41));
    }
  }
  return parts;
}

// 断面 [半径, y] を scale 倍したドーム
const tajDome = (profile, scale, segments, x, y, z) =>
  part(
    lathe(
      profile.map(([radius, height]) => [radius * scale, height * scale]),
      segments,
    ),
    TAJ.marble,
    x,
    y,
    z,
  );

const SMALL_DOME_PROFILE = [
  [0.8, 0],
  [1.05, 0.5],
  [0.7, 1.15],
  [0, 1.9],
];

// 中央の大きなドームと、上の金の飾り
function tajMainDome() {
  const { marble, trim, gold } = TAJ;
  const roofY = TAJ_FLOOR + TAJ_WALL;
  const profile = [
    [0.84, 0],
    [1, 0.32],
    [1.02, 0.6],
    [0.88, 0.95],
    [0.58, 1.28],
    [0.24, 1.52],
    [0, 1.78],
  ];
  return [
    part(cylinder(0.29, 0.3, 0.2, 10), marble, 0, roofY + 0.12, TAJ_Z),
    part(cylinder(0.325, 0.325, 0.035, 10), trim, 0, roofY + 0.22, TAJ_Z),
    tajDome(profile, 0.36, 14, 0, roofY + 0.23, TAJ_Z),
    part(cone(0.024, 0.2, 5), gold, 0, roofY + 0.95, TAJ_Z),
    part(octahedron(0.045), gold, 0, roofY + 0.89, TAJ_Z),
  ];
}

// 屋根の四隅の小さなドーム
function tajSmallDome(sideX, sideZ) {
  const x = sideX * 0.37;
  const z = TAJ_Z + sideZ * 0.3;
  const roofY = TAJ_FLOOR + TAJ_WALL;
  return [
    part(cylinder(0.085, 0.085, 0.14, 6), TAJ.shade, x, roofY + 0.1, z),
    tajDome(SMALL_DOME_PROFILE, 0.115, 7, x, roofY + 0.16, z),
  ];
}

// 台の四隅の細い塔。本物と同じように、少し外へ傾ける
function tajMinaret(sideX, sideZ) {
  const x = sideX * 0.9;
  const z = TAJ_Z + sideZ * 0.55;
  const balconies = [0.74, 1.12, 1.47].map((y) => {
    const width = 0.17 - y * 0.03;
    return part(box(width, 0.045, width), TAJ.trim, x + sideX * (y - 0.88) * 0.025, y, z, { ry: 0.785 });
  });
  return [
    part(cylinder(0.058, 0.085, 1.24, 7), TAJ.marble, x, 0.88, z, { rz: -sideX * 0.025 }),
    ...balconies,
    tajDome(SMALL_DOME_PROFILE, 0.078, 7, x + sideX * 0.016, 1.49, z),
  ];
}

// 手前の池と、左右の道・糸杉・花壇
function tajPool() {
  return [
    part(box(0.5, 0.05, 1.12), TAJ.marble, 0, 0.06, 0.94),
    part(box(0.36, 0.06, 1.0), '#4fb9ee', 0, 0.062, 0.94),
    part(box(0.12, 0.062, 0.86), '#a9e3fb', 0, 0.063, 0.92),
    ...[-1, 1].flatMap((side) => [
      part(box(0.14, 0.03, 1.1), '#e7a07c', side * 0.33, 0.055, 0.92),
      ...[0.52, 0.92, 1.32].map((z) => part(cone(0.09, 0.38, 6), '#3f9560', side * 0.52, 0.24, z)),
      part(box(0.32, 0.06, 0.26), side > 0 ? '#ff9ac0' : '#ffd23f', side * 0.86, 0.06, 0.62),
      ...tree(side * 1.24, 0.04, 0.74, 0.9),
    ]),
  ];
}

// ---------- カッパドキアのきのこ岩と気球 ----------

// 帽子をかぶったような岩が6つと、空の気球が3つ
export function cappadocia() {
  setRoughSeed(91);
  const trees = [
    [-1.2, 0.5, 0.8, '#8fb45f'],
    [0.72, 0.98, 0.75, '#ffb35c'],
    [-0.02, 1.2, 0.7, '#8fb45f'],
    [1.2, -0.7, 0.9, '#8fb45f'],
  ];
  return [
    part(disc(1.62, 0.05, 24), '#ecd49c'),
    part(rough(cylinder(0.95, 1.4, 0.16, 11), 0.08), '#e2c389', -0.05, 0.1, -0.25),
    ...mushroomRock({ x: -0.12, z: -0.42, height: 1.36, radius: 0.34, openings: 3 }),
    ...mushroomRock({ x: 0.64, z: -0.3, height: 1.0, radius: 0.28, openings: 3 }),
    ...mushroomRock({ x: -0.86, z: -0.2, height: 0.9, radius: 0.26, openings: 1 }),
    ...mushroomRock({ x: 0.24, z: 0.46, height: 0.58, radius: 0.2, openings: 1 }),
    ...mushroomRock({ x: -0.46, z: 0.66, height: 0.42, radius: 0.17, openings: 0 }),
    ...mushroomRock({ x: 1.12, z: 0.32, height: 0.5, radius: 0.18, openings: 0 }),
    ...balloon(0.5, 2.36, -0.05, 0.95, ['#ff5d5a', '#ffd23f']),
    ...balloon(-0.84, 2.0, -0.1, 0.74, ['#4a8dff', '#ffffff']),
    ...balloon(1.22, 1.66, -0.35, 0.6, ['#35b57a', '#fff3c9']),
    ...trees.flatMap(([x, z, size, color]) => tree(x, 0.04, z, size, color)),
  ];
}

// 明るい岩の柱に、茶色のかさがのった岩。openings は、岩を掘った家の入り口と窓の数（0〜3）
function mushroomRock({ x, z, height, radius, openings }) {
  // 中央の低い丘の上にある岩は、その分だけ高く置く
  const y = Math.hypot(x, z) < 0.9 ? 0.12 : 0.04;
  const column = [
    [radius * 1.35, 0],
    [radius, height * 0.28],
    [radius * 0.8, height * 0.6],
    [radius * 0.52, height],
  ];
  const cap = [
    [radius * 0.45, 0],
    [radius * 1.06, radius * 0.12],
    [radius * 0.86, radius * 0.52],
    [0, radius * 1.15],
  ];
  // [x のずれ, y のずれ, 幅, 高さ]。1つ目が入り口、あとが窓
  const holes = [
    [0, 0.1, 0.14, 0.2],
    [-0.09, 0.4, 0.08, 0.1],
    [0.1, 0.46, 0.08, 0.1],
  ].slice(0, openings);
  return [
    part(rough(lathe(column, 8), radius * 0.2), '#f8e8c6', x, y, z),
    part(rough(lathe(cap, 8), radius * 0.16), '#a8735a', x, y + height - 0.02, z),
    ...holes.map(([dx, dy, holeWidth, holeHeight]) =>
      part(box(holeWidth, holeHeight, 0.08), '#7d5335', x + dx, y + dy, z + radius * (1.2 - (dy * 0.75) / height)),
    ),
  ];
}

// 2色の縞の気球と、かご
function balloon(x, y, z, scale, colors) {
  const profile = [
    [0.1, -0.42],
    [0.27, -0.2],
    [0.41, 0.08],
    [0.38, 0.3],
    [0, 0.52],
  ];
  const gores = 10;
  const stripes = Array.from({ length: gores }, (_, i) =>
    part(lathe(profile, 1, (i / gores) * FULL_TURN, FULL_TURN / gores), i % 2 ? colors[0] : colors[1], x, y, z, {
      s: scale,
    }),
  );
  return [
    ...stripes,
    part(box(0.17, 0.13, 0.17), '#a9794c', x, y - 0.66 * scale, z, { s: scale }),
    ...[-1, 1].map((side) =>
      part(box(0.015, 0.2, 0.1), '#8a5f3c', x + side * 0.07 * scale, y - 0.5 * scale, z, { s: scale }),
    ),
  ];
}
