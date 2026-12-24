// 観光の型：遊ぶ所と動物
import { CREAM, GOLD, NAVY, WHITE, WOOD } from '../palette.js';
import {
  ball,
  bar,
  box,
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
import { ground } from './common.js';

const PINK = '#ff7fae';

// 舞台：屋根と幕、踊る人、大きな音符。劇場・音楽・祭りの店
export const festival = () => {
  const noteHead = { s: [1.2, 0.85, 0.7], rz: 0.3 };
  const musicNote = mergeParts([
    part(ball(0.105, 6), GOLD, 0, 0, 0, noteHead),
    part(ball(0.105, 6), GOLD, 0.34, 0.06, 0, noteHead),
    part(box(0.045, 0.42, 0.05), GOLD, 0.095, 0.21, 0),
    part(box(0.045, 0.42, 0.05), GOLD, 0.435, 0.27, 0),
    part(box(0.4, 0.1, 0.05), GOLD, 0.265, 0.43, 0, { rz: 0.17 }),
  ]);
  musicNote.scale(0.86, 0.86, 0.86).rotateX(-0.5).translate(-0.17, 0.75, -0.2);
  return {
    body: mergeParts([
      part(openBox(0.96, 0.14, 0.9), '#c98a4b', 0, 0.07, 0.03),
      part(openBox(0.82, 0.02, 0.5), '#ffe6b5', 0, 0.15, 0.17),
      part(openBox(0.84, 0.4, 0.1), '#5a48a6', 0, 0.34, -0.3),
      ...[-0.24, 0, 0.24].map((x) => part(ball(0.05, 4), '#fff1b0', x, 0.52, 0.04)),
      part(openCone(0.12, 0.24, 5), PINK, 0.02, 0.15, 0.24),
      part(ball(0.075, 5), '#ffe0c2', 0.02, 0.42, 0.24),
      musicNote,
    ]),
    tint: mergeParts([
      part(frustum(0.8, 0.16, 0.98, 0.42, 0.13), WHITE, 0, 0.605, -0.18),
      ...[-1, 1].map((side) => part(frustum(0.26, 0.12, 0.16, 0.12, 0.42), WHITE, 0.37 * side, 0.35, -0.08)),
    ]),
  };
};

// 遊園地：観覧車とテント
export const park = () => {
  const GONDOLAS = [PINK, GOLD, '#5fc8ff', '#8fdc6a', '#b58cff', '#ff9d4a', PINK, '#5fc8ff'];
  const radius = 0.4;
  const y = 0.66; // 観覧車の中心
  const z = -0.14;
  const wheelRim = lathe(
    { sides: 8, lid: false },
    [radius + 0.05, -0.03],
    [radius + 0.05, 0.03],
    [radius - 0.05, 0.03],
  ).rotateX(Math.PI / 2);
  const gondola = (color, i) => {
    const angle = (i / GONDOLAS.length) * Math.PI * 2;
    return part(openBox(0.13, 0.13, 0.14), color, Math.sin(angle) * radius, y + Math.cos(angle) * radius - 0.03, z);
  };
  return {
    body: mergeParts([
      ground('#ffe6b0'),
      ...[0, Math.PI / 2].map((rz) => part(box(0.03, radius * 2, 0.03), '#f4f7fb', 0, y, z, { rz })),
      ...[-1, 1].map((side) => bar([0.26 * side, 0.05, z + 0.12], [0, y, z + 0.08], 0.035, '#8fa3bd')),
      part(openCylinder(0.07, 0.07, 0.1, 6).rotateX(Math.PI / 2), GOLD, 0, y, z + 0.07),
      ...GONDOLAS.map(gondola),
      part(openCylinder(0.2, 0.2, 0.14, 6), '#fff8ea', 0.2, 0.13, 0.26),
      part(pane(0.1, 0.12), PINK, 0.2, 0.12, 0.44),
    ]),
    tint: mergeParts([
      part(wheelRim, WHITE, 0, y, z),
      part(openCone(0.27, 0.24, 6), WHITE, 0.2, 0.19, 0.26),
      part(openCone(0.13, 0.14, 5), WHITE, -0.26, 0.17, 0.3),
      part(openCylinder(0.09, 0.09, 0.12, 5), WHITE, -0.26, 0.12, 0.3),
    ]),
  };
};

// 動物：キリン、ペンギン、小屋と柵
export const animal = () => {
  const YELLOW = '#ffc93c';
  const SPOT = '#b9722c';
  const x = 0.2; // キリンの位置
  const z = 0.12;
  const giraffe = [
    part(openBox(0.36, 0.18, 0.2), YELLOW, x, 0.35, z),
    ...[
      [-0.13, -0.06],
      [0.13, -0.06],
      [-0.13, 0.06],
      [0.13, 0.06],
    ].map(([legX, legZ]) => part(openBox(0.06, 0.24, 0.06), YELLOW, x + legX, 0.17, z + legZ)),
    bar([x + 0.12, 0.38, z], [x + 0.17, 0.88, z], 0.085, YELLOW, 0.065),
    part(box(0.22, 0.13, 0.13), YELLOW, x + 0.21, 0.92, z),
    part(openBox(0.05, 0.1, 0.05), SPOT, x + 0.15, 1.02, z),
    part(pane(0.09, 0.09), SPOT, x - 0.08, 0.36, z + 0.105),
    part(pane(0.09, 0.09), SPOT, x + 0.06, 0.33, z + 0.105),
    part(pane(0.24, 0.1).rotateX(-Math.PI / 2), SPOT, x - 0.03, 0.445, z),
    part(pane(0.07, 0.12), SPOT, x + 0.15, 0.62, z + 0.063),
    part(pane(0.04, 0.04), NAVY, x + 0.23, 0.94, z + 0.07),
  ];
  const penguin = [
    part(lathe({ sides: 6 }, [0.11, 0], [0.12, 0.14], [0.085, 0.28], [0, 0.35]), '#2f3f66', -0.24, 0.07, 0.24),
    part(ball(0.1, 5), WHITE, -0.24, 0.2, 0.29),
    part(openCone(0.035, 0.09, 4).rotateX(1.3), '#ff9d2e', -0.24, 0.34, 0.31),
  ];
  return {
    body: mergeParts([
      ground('#86d267'),
      part(openBox(0.4, 0.24, 0.36), CREAM, -0.22, 0.18, -0.18),
      part(pane(0.16, 0.17), WOOD, -0.22, 0.15, 0.005),
      ...giraffe,
      ...penguin,
    ]),
    tint: mergeParts([
      part(gable(0.54, 0.24, 0.48), WHITE, -0.22, 0.3, -0.18),
      part(openBox(0.74, 0.05, 0.05), WHITE, 0.02, 0.18, 0.45),
      ...[-0.32, 0.02, 0.36].map((postX) => part(openBox(0.06, 0.18, 0.06), WHITE, postX, 0.14, 0.45)),
    ]),
  };
};
