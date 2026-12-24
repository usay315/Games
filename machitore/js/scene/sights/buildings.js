// 観光の型：建物を見る所
import { CREAM, GLASS, GOLD, NAVY, WHITE, WOOD } from '../palette.js';
import {
  ball,
  bar,
  box,
  bulgingStar,
  dome,
  frustum,
  gable,
  lathe,
  mergeParts,
  openBox,
  openCone,
  openCylinder,
  pane,
  part,
} from '../shapes.js';
import { LIT_WINDOW, STEEL, ground } from './common.js';

// 塔：しま模様の鉄塔と展望台
export const tower = () => {
  const profile = [
    [0.4, 0.07],
    [0.235, 0.36],
    [0.17, 0.56],
    [0.125, 0.8],
    [0.09, 1.04],
  ];
  const section = (i) => lathe({ sides: 4, turn: Math.PI / 4, lid: false }, profile[i], profile[i + 1]);
  const legs = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, z]) => bar([x * 0.29, 0.05, z * 0.29], [x * 0.15, 0.38, z * 0.15], 0.075, WHITE, 0.06));
  return {
    body: mergeParts([
      ground('#dfe6ea'),
      part(section(1), WHITE),
      part(section(3), WHITE),
      part(openCylinder(0.2, 0.15, 0.09, 8), GLASS, 0, 0.6, 0),
      part(openCylinder(0.13, 0.13, 0.07, 6), GLASS, 0, 1.06, 0),
      part(openCone(0.03, 0.26, 4), GOLD, 0, 1.17, 0),
    ]),
    tint: mergeParts([
      ...legs,
      part(openBox(0.4, 0.07, 0.4), WHITE, 0, 0.37, 0),
      part(section(2), WHITE),
      part(lathe({ sides: 8 }, [0.23, 0], [0.12, 0.09]), WHITE, 0, 0.645, 0),
      part(openCone(0.16, 0.12, 6), WHITE, 0, 1.095, 0),
    ]),
  };
};

// 城：石垣、白い壁、3段の屋根、金の飾り
export const castle = () => {
  const WALL = '#fffdf6';
  return {
    body: mergeParts([
      part(frustum(0.86, 0.8, 1, 0.94, 0.18), '#b4bcc4', 0, 0.09, 0),
      part(openBox(0.7, 0.3, 0.62), WALL, 0, 0.33, 0),
      part(openBox(0.54, 0.28, 0.46), WALL, 0, 0.65, 0),
      part(openBox(0.38, 0.24, 0.3), WALL, 0, 0.93, 0),
      part(pane(0.18, 0.18), WOOD, 0, 0.27, 0.315),
      ...[-0.23, 0.23].map((x) => part(pane(0.1, 0.09), NAVY, x, 0.31, 0.315)),
      ...[-0.13, 0.13].map((x) => part(pane(0.09, 0.08), NAVY, x, 0.63, 0.235)),
      part(pane(0.14, 0.07), NAVY, 0, 0.92, 0.155),
      ...[-1, 1].map((side) => part(openCone(0.055, 0.18, 4), GOLD, 0.17 * side, 1.17, 0, { rz: -0.35 * side })),
    ]),
    tint: mergeParts([
      part(frustum(0.56, 0.48, 0.84, 0.75, 0.11), WHITE, 0, 0.505, 0),
      part(frustum(0.4, 0.32, 0.67, 0.58, 0.11), WHITE, 0, 0.815, 0),
      part(gable(0.44, 0.19, 0.52), WHITE, 0, 1.03, 0, { ry: Math.PI / 2 }),
      part(gable(0.26, 0.13, 0.16), WHITE, 0, 0.46, 0.31),
    ]),
  };
};

// 寺と庭：三重の塔、桜の木、朱色の門
export const temple = () => {
  const VERMILION = '#f0583f';
  const storeys = [0, 1, 2];
  const storeyWall = (i) =>
    part(openBox(0.34 - i * 0.05, 0.22, 0.34 - i * 0.05), VERMILION, -0.17, 0.17 + i * 0.3, -0.14);
  const storeyRoof = (i) => {
    const topWidth = 0.2 - i * 0.08;
    const eavesWidth = 0.56 - i * 0.07;
    return part(frustum(topWidth, topWidth, eavesWidth, eavesWidth, 0.13), WHITE, -0.17, 0.335 + i * 0.3, -0.14);
  };
  return {
    body: mergeParts([
      ground('#a9db7e'),
      ...storeys.map(storeyWall),
      part(openCone(0.035, 0.26, 4), GOLD, -0.17, 1.03, -0.14),
      bar([0.28, 0.05, 0.02], [0.3, 0.36, 0.02], 0.045, '#7d5335'),
      part(ball(0.23, 6), '#ff9cc4', 0.28, 0.47, 0.0),
      part(ball(0.15, 5), '#ffc4dc', 0.4, 0.36, 0.15),
      part(openBox(0.18, 0.05, 0.34), '#efe3c4', -0.17, 0.06, 0.3),
      ...[-0.29, -0.05].map((x) => part(openBox(0.05, 0.22, 0.05), VERMILION, x, 0.17, 0.38)),
      part(box(0.4, 0.06, 0.07), VERMILION, -0.17, 0.3, 0.38),
    ]),
    tint: mergeParts([...storeys.map(storeyRoof), part(openBox(0.24, 0.07, 0.14), WHITE, 0.24, 0.1, 0.35)]),
  };
};

// 遺跡：ピラミッドと、柱の並ぶ神殿
export const ruins = () => ({
  body: mergeParts([
    ground('#f6e3ac'),
    part(lathe({ sides: 4, turn: Math.PI / 4, lid: false }, [0.62, 0], [0.24, 0.4]), '#eabb58', -0.12, 0.06, -0.14),
    part(openBox(0.56, 0.09, 0.3), '#fff6e2', 0.2, 0.1, 0.3),
    ...[-0.01, 0.13, 0.27, 0.41].map((x) => part(openCylinder(0.042, 0.05, 0.3, 6), WHITE, x, 0.29, 0.36)),
    part(openBox(0.46, 0.3, 0.08), '#d3ab6c', 0.2, 0.29, 0.22),
    part(openBox(0.12, 0.1, 0.12), '#fff6e2', -0.3, 0.11, 0.36, { ry: 0.5 }),
    part(openCylinder(0.05, 0.055, 0.2, 6), WHITE, -0.3, 0.24, 0.36),
  ]),
  tint: mergeParts([
    part(gable(0.62, 0.19, 0.26), WHITE, 0.2, 0.44, 0.3),
    part(openCone(0.25, 0.27, 4, Math.PI / 4), WHITE, -0.12, 0.46, -0.14),
    part(openBox(0.14, 0.05, 0.14), WHITE, -0.3, 0.36, 0.36),
  ]),
});

// 博物館：柱の並ぶ館、丸い屋根、前に緑の恐竜
export const museum = () => {
  const WALL = '#fff8ea';
  const DINOSAUR = '#46b857';
  const z = 0.3; // 恐竜の位置
  const dinosaur = [
    part(ball(0.155, 6), DINOSAUR, 0.02, 0.28, z, { s: [1.4, 0.95, 0.9] }),
    bar([0.14, 0.3, z], [0.3, 0.64, z], 0.095, DINOSAUR, 0.06),
    part(box(0.21, 0.11, 0.13), DINOSAUR, 0.35, 0.67, z),
    part(pane(0.035, 0.035), NAVY, 0.36, 0.69, z + 0.067),
    bar([-0.1, 0.27, z], [-0.46, 0.13, z + 0.04], 0.11, DINOSAUR, 0.01),
    ...[
      [-0.06, -0.08],
      [-0.06, 0.08],
      [0.12, -0.08],
      [0.12, 0.08],
    ].map(([legX, legZ]) => part(openBox(0.075, 0.14, 0.06), '#38a048', legX, 0.13, z + legZ)),
  ];
  return {
    body: mergeParts([
      ground('#dbe2ea'),
      part(openBox(0.88, 0.36, 0.36), WALL, 0, 0.25, -0.2),
      part(openBox(0.94, 0.05, 0.42), '#e2d3b2', 0, 0.44, -0.2),
      ...[-0.33, -0.11, 0.11, 0.33].map((x) => part(pane(0.13, 0.22), GLASS, x, 0.24, -0.015)),
      part(openCylinder(0.2, 0.22, 0.1, 8), WALL, 0, 0.5, -0.2),
      part(openCone(0.03, 0.12, 4), GOLD, 0, 0.83, -0.2),
      ...dinosaur,
    ]),
    tint: mergeParts([
      part(dome(0.24, 0.28, 8), WHITE, 0, 0.55, -0.2),
      ...[-1, 1].map((side) => part(frustum(0.2, 0.3, 0.27, 0.38, 0.06), WHITE, 0.32 * side, 0.495, -0.2)),
    ]),
  };
};

// 競技場：ぐるりと囲む客席、芝生、照明
export const stadium = () => {
  const GRASS = '#4cc060';
  const ring = (geometry, color) => part(geometry, color, 0, 0, 0, { s: [1, 1, 0.92] });
  return {
    body: mergeParts([
      ring(lathe({ sides: 12, lid: false }, [0.5, 0], [0.54, 0.3]), '#e4e9ef'),
      ring(lathe({ sides: 12, lid: false }, [0.41, 0.3], [0.3, 0.06]), '#c6d2e0'),
      ring(lathe({ sides: 12 }, [0.32, 0.07]), GRASS),
      part(pane(0.025, 0.5).rotateX(-Math.PI / 2), WHITE, 0, 0.076, 0),
      part(lathe({ sides: 6 }, [0.075, 0.08]), WHITE),
      part(lathe({ sides: 6 }, [0.055, 0.084]), GRASS),
      ...[-1, 1].flatMap((side) => [
        part(openBox(0.035, 0.36, 0.035), STEEL, 0.4 * side, 0.5, -0.3),
        part(box(0.2, 0.12, 0.05), '#fff3a6', 0.4 * side, 0.72, -0.28, { rx: 0.25 }),
      ]),
    ]),
    tint: mergeParts([
      ring(lathe({ sides: 12, lid: false }, [0.55, 0.28], [0.55, 0.33], [0.39, 0.4], [0.39, 0.32]), WHITE),
    ]),
  };
};

// そのほか：小さな町並みと星の看板。土産物や町歩きの店
export const other = () => ({
  body: mergeParts([
    ground('#e6d8bf'),
    part(openBox(0.4, 0.3, 0.44), CREAM, -0.24, 0.21, -0.06),
    part(openBox(0.36, 0.46, 0.4), '#c9694e', 0.22, 0.29, -0.1),
    part(pane(0.13, 0.2), WOOD, -0.3, 0.16, 0.165),
    part(pane(0.12, 0.12), GLASS, -0.13, 0.22, 0.165),
    part(pane(0.13, 0.17), WOOD, 0.22, 0.15, 0.105),
    ...[0.13, 0.31].map((x) => part(pane(0.1, 0.12), LIT_WINDOW, x, 0.4, 0.105)),
    part(openBox(0.04, 0.4, 0.04), WOOD, 0.02, 0.26, 0.36),
    part(bulgingStar(0.18, 0.085, 0.06), GOLD, 0.02, 0.54, 0.36, { rx: -0.7 }),
    part(openBox(0.16, 0.12, 0.12), '#ff8fb8', 0.34, 0.12, 0.3),
    part(ball(0.05, 5), '#8fdc6a', 0.31, 0.21, 0.3),
    part(ball(0.05, 5), '#5fc8ff', 0.39, 0.21, 0.3),
  ]),
  tint: mergeParts([
    part(gable(0.5, 0.24, 0.54), WHITE, -0.24, 0.36, -0.06),
    part(gable(0.46, 0.24, 0.5), WHITE, 0.22, 0.52, -0.1),
    part(openBox(0.42, 0.04, 0.16), WHITE, 0.22, 0.3, 0.17, { rx: 0.25 }),
  ]),
});
