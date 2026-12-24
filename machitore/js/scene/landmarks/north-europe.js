// イギリス・オランダ・アイスランドの名所の3D：london（タワーブリッジ）、amsterdam（風車）、reykjavik（間欠泉）
import { part } from '../models.js';
import {
  bar,
  box,
  circlePoints,
  cone,
  cylinder,
  disc,
  frustum,
  icosahedron,
  lathe,
  octahedron,
  plate,
  pointAround,
  prism,
  rough,
  setRoughSeed,
  snowyPeak,
  sphere,
  waveLine,
} from './landmark-shapes.js';

// ---------- ロンドンのタワーブリッジ ----------

const TOWER_BRIDGE = {
  stone: '#efe0bd',
  trim: '#d9c79c',
  blue: '#58aee6',
  roof: '#6d86a6',
  road: '#5b6675',
  gold: '#ffd23f',
};

// 主塔の中心の x（左右対称）と、道の高さ
const BRIDGE_TOWER_X = 0.6;
const BRIDGE_ROAD_Y = 0.5;

// 2つのとがった塔と、中央が開いたはね橋、青いつり橋、バスと船
export function london() {
  const waves = [
    [-0.55, 1.05, 0.2],
    [0.62, 1.12, -0.2],
    [-0.95, 0.7, 0.1],
    [1.0, 0.66, -0.1],
    [-0.5, -1.0, 0.1],
    [0.55, -0.9, 0],
  ];
  return [
    part(cylinder(1.62, 1.7, 0.56, 28), '#8fc7e4', 0, -0.285, 0),
    part(disc(1.62, 0.03), '#4fb4ea'),
    ...bridgeTower(-1),
    ...bridgeTower(1),
    ...bridgeWalkways(),
    ...bridgeSideSpan(-1),
    ...bridgeSideSpan(1),
    ...londonBus(),
    ...londonShip(),
    ...waves.map(([x, z, turn]) => waveLine(x, 0.045, z, turn)),
  ];
}

// 主塔。side は -1 が左、1 が右
function bridgeTower(side) {
  const { stone, trim, roof, gold } = TOWER_BRIDGE;
  const x = side * BRIDGE_TOWER_X;
  // 水の流れを分ける、前後のとがった土台
  const pier = [
    [-0.26, 0.3],
    [0, 0.52],
    [0.26, 0.3],
    [0.26, -0.3],
    [0, -0.52],
    [-0.26, -0.3],
  ].map(([dx, z]) => [x + dx, z]);
  const cornerTurrets = [-1, 1].flatMap((sideX) =>
    [-1, 1].flatMap((sideZ) => [
      part(cylinder(0.065, 0.065, 1.5, 6), '#f8edd2', x + sideX * 0.21, 1.03, sideZ * 0.21),
      part(cone(0.09, 0.28, 6), roof, x + sideX * 0.21, 1.92, sideZ * 0.21),
      part(octahedron(0.034), gold, x + sideX * 0.21, 2.07, sideZ * 0.21),
    ]),
  );
  const gables = [-1, 1].flatMap((front) => [
    part(prism(0.24, 0.24, 0.04), stone, x, 1.67, front * 0.23),
    part(box(0.12, 0.2, 0.02), '#4f6b8a', x, 1.2, front * 0.215),
    part(box(0.12, 0.16, 0.02), '#4f6b8a', x, 1.54, front * 0.215),
  ]);
  return [
    part(plate(pier, 0.3), '#b9b0a0'),
    part(box(0.42, 1.36, 0.42), stone, x, 0.96, 0),
    part(box(0.48, 0.05, 0.48), trim, x, 0.98, 0),
    part(box(0.48, 0.05, 0.48), trim, x, 1.4, 0),
    part(box(0.5, 0.06, 0.5), trim, x, 1.66, 0),
    part(frustum(0.05, 0.44, 0.46), roof, x, 1.92, 0),
    part(cone(0.03, 0.18, 5), gold, x, 2.22, 0),
    ...cornerTurrets,
    ...gables,
    // 道が通る口
    part(box(0.02, 0.3, 0.2), '#4a5568', x - side * 0.212, BRIDGE_ROAD_Y + 0.16, 0),
    part(box(0.02, 0.3, 0.2), '#4a5568', x + side * 0.212, BRIDGE_ROAD_Y + 0.16, 0),
  ];
}

// 2つの塔の上をつなぐ、前後2本の渡り廊下
function bridgeWalkways() {
  const topY = 1.6;
  const bottomY = 1.46;
  return [-0.12, 0.12].flatMap((z) => [
    part(box(0.8, 0.06, 0.08), '#ffffff', 0, topY, z),
    part(box(0.8, 0.05, 0.08), TOWER_BRIDGE.blue, 0, bottomY, z),
    ...[0, 1, 2, 3].map((i) =>
      bar(
        [-0.39 + i * 0.195, i % 2 ? topY : bottomY, z],
        [-0.195 + i * 0.195, i % 2 ? bottomY : topY, z],
        0.03,
        '#d5ecf9',
      ),
    ),
  ]);
}

// 片側の、はね上がった道、塔の外の道と小さな塔、つり橋のケーブル
function bridgeSideSpan(side) {
  const { stone, trim, blue, roof, road } = TOWER_BRIDGE;
  const y = BRIDGE_ROAD_Y;
  const hingeX = side * 0.38;
  const tiltAngle = 0.72;
  const leafLength = 0.36;
  const tipX = hingeX - side * Math.cos(tiltAngle) * leafLength;
  const rise = Math.sin(tiltAngle) * leafLength;
  return [
    // 棒を前後に引きのばして、道の幅にする
    bar([hingeX, y, 0], [tipX, y + rise, 0], 0.05, road).scale(1, 1, 6.4),
    bar([hingeX, y + 0.03, 0], [tipX, y + 0.03 + rise, 0], 0.03, '#e9f3fa').scale(1, 1, 8),
    part(box(0.66, 0.08, 0.34), road, side * 1.12, y, 0),
    part(box(0.66, 0.09, 0.03), blue, side * 1.12, y + 0.06, 0.18),
    part(box(0.66, 0.09, 0.03), blue, side * 1.12, y + 0.06, -0.18),
    part(box(0.24, 0.78, 0.42), stone, side * 1.42, 0.41, 0),
    part(box(0.28, 0.05, 0.46), trim, side * 1.42, 0.82, 0),
    part(frustum(0.05, 0.26, 0.24, 0.12, 0.42), roof, side * 1.42, 0.96, 0),
    ...bridgeCable(side, -0.18),
    ...bridgeCable(side, 0.18),
  ];
}

// 主塔から小さな塔へたれる青いケーブルと、道をつる白い線
function bridgeCable(side, z) {
  // t は 0 が主塔、1 が小さな塔
  const cablePoint = (t) => [side * (0.8 + t * 0.58), 1.42 - Math.sin(t * Math.PI * 0.5) * 0.86 + t * t * 0.24, z];
  return [
    ...[0, 1, 2, 3, 4].map((i) => bar(cablePoint(i / 5), cablePoint((i + 1) / 5), 0.055, TOWER_BRIDGE.blue)),
    ...[0.22, 0.45, 0.68].map((t) => {
      const point = cablePoint(t);
      return bar(point, [point[0], BRIDGE_ROAD_Y + 0.08, z], 0.02, '#ffffff');
    }),
  ];
}

// 赤い二階建てのバス
function londonBus() {
  const x = 1.1;
  const z = 0.02;
  return [
    part(box(0.3, 0.2, 0.15), '#f0382e', x, BRIDGE_ROAD_Y + 0.17, z),
    part(box(0.31, 0.04, 0.155), '#dff4ff', x, BRIDGE_ROAD_Y + 0.15, z),
    part(box(0.31, 0.04, 0.155), '#dff4ff', x, BRIDGE_ROAD_Y + 0.225, z),
  ];
}

// 開いた橋を通る船
function londonShip() {
  return [
    part(frustum(0.3, 0.16, 0.16, 0.76, 0.5), '#2f5fc4', 0, 0.12, 0.66),
    part(box(0.24, 0.03, 0.6), '#fff3dc', 0, 0.2, 0.66),
    part(box(0.18, 0.15, 0.22), '#ffffff', 0, 0.28, 0.54),
    part(cylinder(0.05, 0.05, 0.16, 7), '#ff5d4a', 0, 0.42, 0.52),
    part(cylinder(0.012, 0.012, 0.36, 4), '#8a5f3c', 0, 0.38, 0.84),
  ];
}

// ---------- オランダの風車 ----------

// 水路のほとりに並ぶ3つの風車とチューリップ畑、小舟と橋
export function amsterdam() {
  const canal = [
    [-1.42, 0.42],
    [1.42, 0.12],
    [1.36, 0.6],
    [-1.3, 0.9],
  ];
  return [
    part(disc(1.62, 0.05), '#8fd07a'),
    part(plate(canal, 0.07), '#56b4e0'),
    ...windmill(0.12, -0.35, 1.28, 0.5),
    ...windmill(-1.05, -0.62, 0.74, 0.2),
    ...windmill(1.15, -0.8, 0.66, 0.9),
    ...tulipField(),
    part(frustum(0.14, 0.07, 0.07, 0.42, 0.28), '#c8543a', -0.55, 0.12, 0.62, { ry: 1.75 }),
    ...[-2, -1, 0, 1, 2].map((i) =>
      part(box(0.1, 0.03, 0.42), '#fff3dc', 0.75 + i * 0.09, 0.15 + (1 - (i / 2) ** 2) * 0.07, 0.36, { ry: 0.1 }),
    ),
  ];
}

// 風車。sailTurn は羽根の傾き
function windmill(x, z, scale, sailTurn) {
  // 風車の足もとを原点とした座標に部品を置く
  const place = (geometry, color, dy, dz, rotation = {}) =>
    part(geometry, color, x, 0.05 + dy * scale, z + dz * scale, { ...rotation, s: scale });
  return [
    place(cylinder(0.44, 0.5, 0.34, 8), '#a5573c', 0.17, 0),
    place(cylinder(0.26, 0.45, 0.98, 8), '#8a6a4a', 0.82, 0),
    place(cylinder(0.58, 0.58, 0.04, 12), '#fff3dc', 0.36, 0),
    place(cylinder(0.05, 0.29, 0.3, 8), '#5e4a38', 1.46, 0),
    place(box(0.14, 0.14, 0.34), '#3a6a4a', 1.4, 0.24),
    place(box(0.15, 0.22, 0.02), '#2f7d5a', 0.13, 0.49),
    place(box(0.12, 0.13, 0.02), '#ffffff', 0.7, 0.4, { rx: -0.19 }),
    place(box(0.12, 0.12, 0.02), '#ffffff', 1.02, 0.33, { rx: -0.19 }),
    place(cylinder(0.07, 0.07, 0.12, 8), '#ffd23f', 1.4, 0.44, { rx: 1.57 }),
    ...[0, 1, 2, 3].flatMap((i) => windmillSail(x, z, scale, sailTurn + i * 1.5708)),
  ];
}

// 羽根1枚。軸の棒、6本の横木、外側の縁、帆の布
function windmillSail(x, z, scale, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const latticeColor = '#c79a63';
  // 羽根の付け根から along だけ先、across だけ横の点
  const point = (along, across) => [
    x + (sin * along + cos * across) * scale,
    0.05 + (1.4 + cos * along - sin * across) * scale,
    z + 0.48 * scale,
  ];
  const slats = [0, 1, 2, 3, 4, 5].map((i) => {
    const along = 0.24 + i * 0.145;
    return bar(point(along, 0), point(along, 0.22), 0.022 * scale, latticeColor);
  });
  return [
    bar(point(0, 0), point(0.98, 0), 0.05 * scale, '#7d5335'),
    ...slats,
    bar(point(0.22, 0.22), point(0.97, 0.22), 0.025 * scale, latticeColor),
    part(box(0.17 * scale, 0.72 * scale, 0.012), '#fff6e2', ...point(0.6, 0.11), { rz: -angle }),
  ];
}

// 列ごとに色のちがうチューリップ。地面の円からはみ出す所には植えない
function tulipField() {
  const rowColors = ['#ffd23f', '#ff9ad0', '#ff8a3d', '#b48cff'];
  return rowColors.flatMap((color, row) =>
    Array.from({ length: 11 }, (_, i) => [-0.92 + i * 0.18 + row * 0.02, 0.94 + row * 0.14])
      .filter(([x, z]) => Math.hypot(x, z) <= 1.5)
      .flatMap(([x, z]) => [
        part(box(0.02, 0.1, 0.02), '#4a9f55', x, 0.1, z),
        part(cone(0.05, 0.09, 5), color, x, 0.18, z, { rx: Math.PI }),
      ]),
  );
}

// ---------- アイスランドの間欠泉 ----------

const GEYSER = { white: '#ffffff', spray: '#8fd6f4' };

// 噴き出し口の中心の z
const GEYSER_Z = 0.12;

// 青い池から噴き上がるお湯と、見物の人、後ろに雪山。湯気は stage.js が SMOKE_POINTS の位置から出す
export function reykjavik() {
  setRoughSeed(121);
  const mountains = [
    { x: -0.98, z: -0.98, height: 0.95, radius: 0.52 },
    { x: -0.2, z: -1.22, height: 1.2, radius: 0.6 },
    { x: 0.72, z: -1.1, height: 0.9, radius: 0.52 },
  ];
  const snow = { color: '#6f8496', roughness: 0.1, capRatio: 0.5, capY: 0.76 };
  // [x, z, 半径]
  const rocks = [
    [-0.95, 0.42, 0.13],
    [1.02, 0.3, 0.16],
    [0.35, 1.08, 0.09],
    [-1.22, -0.2, 0.12],
  ];
  return [
    part(cylinder(1.62, 1.7, 0.56, 24), '#c9b79a', 0, -0.285, 0),
    part(disc(1.62, 0.05, 24), '#9cc873'),
    ...geyserPool(),
    ...mountains.flatMap((mountain) => snowyPeak(mountain, snow)),
    ...geyserColumn(),
    ...geyserSplash(),
    ...geyserVisitors(),
    ...rocks.map(([x, z, radius]) => part(rough(icosahedron(radius), 0.04), '#8d8f92', x, 0.09, z)),
  ];
}

// 不ぞろいな形の砂地と、縁から中心へ色が濃くなる池
function geyserPool() {
  const sand = circlePoints(1.12, 16).map(([x, z], i) => [
    x * (1 + (i % 3) * 0.05),
    z * (1 + (i % 2) * 0.06) + GEYSER_Z,
  ]);
  // [半径, 高さ, 色]
  const rings = [
    [0.72, 0.095, '#f6eed8'],
    [0.57, 0.11, '#7fd8ee'],
    [0.38, 0.125, '#3fa9dc'],
  ];
  return [
    part(plate(sand, 0.075), '#dcc8a4'),
    ...rings.map(([radius, height, color]) => {
      const outline = circlePoints(radius, 16).map(([x, z]) => [x, z + GEYSER_Z]);
      return part(plate(outline, height), color);
    }),
  ];
}

// お湯の柱と、その表面の水色の筋
function geyserColumn() {
  const profile = [
    [0.3, 0],
    [0.15, 0.18],
    [0.12, 0.7],
    [0.2, 1.45],
    [0.24, 1.78],
    [0, 2.02],
  ];
  const streaks = [0, 1, 2, 3, 4].map((i) => {
    const angle = i * 1.2566;
    return bar(pointAround(angle, 0.1, 0.2, GEYSER_Z), pointAround(angle, 0.2, 1.6, GEYSER_Z), 0.05, GEYSER.spray);
  });
  return [part(lathe(profile, 9), '#e6f7ff', 0, 0.1, GEYSER_Z), ...streaks];
}

// てっぺんのしぶきの玉、落ちるしずく、根もとのしぶき
function geyserSplash() {
  const { white, spray } = GEYSER;
  // [x, y, 噴き出し口からの z, 半径]
  const puffs = [
    [0, 2.06, 0, 0.21],
    [-0.2, 1.88, 0.06, 0.18],
    [0.21, 1.84, 0.04, 0.19],
    [0.02, 1.78, 0.2, 0.17],
  ];
  const drops = Array.from({ length: 9 }, (_, i) => {
    const position = pointAround(i * 0.698 + 0.2, 0.34 + (i % 3) * 0.08, 1.6 - (i % 4) * 0.28, GEYSER_Z);
    return part(octahedron(0.05), i % 2 ? spray : white, ...position, { s: [0.8, 1.6, 0.8] });
  });
  const baseFoam = [0, 1, 2, 3, 4].map((i) =>
    part(icosahedron(0.13), white, ...pointAround(i * 1.2566 + 0.5, 0.3, 0.15, GEYSER_Z), { s: [1.2, 0.8, 1.2] }),
  );
  return [
    ...puffs.map(([x, y, dz, radius]) => part(sphere(radius, 7, 5), white, x, y, dz + GEYSER_Z)),
    ...drops,
    ...baseFoam,
  ];
}

// とがった帽子の見物の人
function geyserVisitors() {
  return [
    [-0.74, 1.08, '#ff5d4a'],
    [-0.5, 1.22, '#ffd23f'],
    [0.78, 1.04, '#4a8dff'],
  ].flatMap(([x, z, color]) => [
    part(cylinder(0.05, 0.08, 0.22, 6), color, x, 0.16, z),
    part(sphere(0.068, 6, 4), '#ffd7b0', x, 0.33, z),
    part(cone(0.07, 0.1, 6), color, x, 0.4, z),
  ]);
}
