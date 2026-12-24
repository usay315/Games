// ゆめのタワーの3D：完成した塔と、工事中の塔
import { GLASS, GOLD, NAVY, WHITE } from '../palette.js';
import { ball, bar, box, bulgingStar, dome, lathe, mergeParts, openBox, openCone, pane, part } from '../shapes.js';
import { STEEL } from './common.js';

const BLUE = '#5fc8ff';
const PINK = '#ff7fb8';
const MINT = '#5fdcc0';
const PURPLE = '#a87bff';
const FOOT_COLORS = [PINK, '#ffc93c', MINT, PURPLE];

// 塔のまわりに浮かぶ輪
const hoop = (radius, width, sides) =>
  lathe(
    { sides, lid: false },
    [radius - width, 0.02],
    [radius, -0.03],
    [radius + width, 0.02],
    [radius, 0.07],
    [radius - width, 0.02],
  );
// 斜めに支える柱と、その根もとの小さな塔
const leg = (footColor, i) => {
  const angle = Math.PI / 4 + (i * Math.PI) / 2;
  const x = Math.sin(angle);
  const z = Math.cos(angle);
  const foot = lathe({ sides: 6 }, [0.14, 0], [0.13, 0.1], [0, 0.25]);
  return [
    bar([x * 0.54, 0.08, z * 0.54], [x * 0.17, 1.0, z * 0.17], 0.1, WHITE, 0.05),
    part(foot, footColor, x * 0.54, 0.08, z * 0.54),
  ];
};
const tube = (...profile) => lathe({ sides: 8, lid: false }, ...profile);
const deck = (...profile) => lathe({ sides: 10, lid: false }, ...profile);

export const dreamTowerGeometry = () =>
  mergeParts([
    part(lathe({ sides: 12 }, [0.74, 0], [0.71, 0.08]), '#8fdcff'),
    part(lathe({ sides: 12 }, [0.62, 0.08], [0.58, 0.13]), WHITE),
    part(dome(0.3, 0.3, 8), '#ff9ccc', 0, 0.12, 0),
    ...FOOT_COLORS.flatMap(leg),
    part(tube([0.2, 0.3], [0.15, 0.95]), BLUE),
    part(tube([0.15, 0.95], [0.14, 1.35]), WHITE),
    part(tube([0.14, 1.35], [0.18, 1.75]), BLUE),
    part(hoop(0.52, 0.09, 12), PINK, 0, 1.02, 0, { rx: 0.1, rz: -0.14 }),
    ...[0.5, 2.1, 3.7, 5.3].map((angle) =>
      part(ball(0.075, 4), GOLD, Math.sin(angle) * 0.52, 1.05 - Math.sin(angle) * 0.07, Math.cos(angle) * 0.52),
    ),
    part(hoop(0.34, 0.065, 10), MINT, 0, 1.42, 0, { rx: 0.08, rz: 0.16 }),
    part(deck([0.17, 1.72], [0.4, 1.85]), PURPLE),
    part(deck([0.4, 1.85], [0.4, 1.95]), '#fff1a0'),
    part(deck([0.43, 1.95], [0.3, 2.06]), PURPLE),
    part(lathe({ sides: 8 }, [0.3, 2.06], [0.18, 2.18], [0, 2.24]), '#d9f4ff'),
    part(lathe({ sides: 4 }, [0.05, 2.2], [0.03, 2.42]), WHITE),
    part(bulgingStar(0.33, 0.15, 0.12), GOLD, 0, 2.6, 0, { rx: -0.55 }),
  ]);

const SCAFFOLD_ORANGE = '#ff9d2e';
const CONE_ORANGE = '#ff6b3d';
const CRANE_YELLOW = '#ffcf33';
const TOWER_X = -0.1;
const SCAFFOLD_HALF = 0.36; // 足場の幅の半分

function scaffoldParts() {
  const PLANK = '#e0b070';
  const half = SCAFFOLD_HALF;
  const left = TOWER_X - half;
  const right = TOWER_X + half;
  const front = half + 0.03;
  return [
    ...[left, right].flatMap((x) =>
      [-half, half].map((z) => part(openBox(0.05, 1.2, 0.05), SCAFFOLD_ORANGE, x, 0.66, z)),
    ),
    ...[0.56, 1.04].flatMap((y) => [
      part(box(half * 2 + 0.1, 0.035, 0.13), PLANK, TOWER_X, y, half),
      ...[left, right].map((x) => part(box(0.13, 0.035, half * 2), PLANK, x, y, 0)),
    ]),
    bar([left, 0.08, front], [right, 0.54, front], 0.022, SCAFFOLD_ORANGE),
    bar([right, 0.58, front], [left, 1.02, front], 0.022, SCAFFOLD_ORANGE),
  ];
}

// 星を塔の上へつり上げるクレーン
const craneParts = () => [
  part(openBox(0.26, 0.14, 0.26), NAVY, 0.5, 0.13, -0.24),
  part(openBox(0.11, 1.7, 0.11), CRANE_YELLOW, 0.5, 0.98, -0.24),
  part(openBox(0.22, 0.19, 0.22), WHITE, 0.5, 1.78, -0.19),
  part(pane(0.16, 0.1), GLASS, 0.5, 1.79, -0.075),
  part(box(1.2, 0.1, 0.1), CRANE_YELLOW, 0.1, 1.94, -0.24),
  part(box(0.2, 0.2, 0.18), STEEL, 0.7, 1.86, -0.24),
  part(openCone(0.07, 0.26, 4, Math.PI / 4), CRANE_YELLOW, 0.5, 1.97, -0.24),
  bar([0.5, 2.2, -0.24], [-0.4, 1.98, -0.24], 0.014, NAVY, 0.014, 3),
  part(openBox(0.025, 0.3, 0.025), NAVY, -0.36, 1.74, -0.24),
  part(bulgingStar(0.25, 0.11, 0.09), GOLD, -0.36, 1.46, -0.22, { rx: -0.45 }),
];

export const dreamTowerSiteGeometry = () =>
  mergeParts([
    part(lathe({ sides: 8, turn: Math.PI / 8 }, [0.76, 0], [0.73, 0.08]), '#dcbc8c'),
    part(tube([0.3, 0.06], [0.26, 0.4]), WHITE, TOWER_X, 0, 0),
    part(lathe({ sides: 8 }, [0.26, 0.4], [0.2, 1.12]), BLUE, TOWER_X, 0, 0),
    ...scaffoldParts(),
    ...craneParts(),
    ...[-0.34, 0.0].map((x) => part(openCone(0.08, 0.2, 5), CONE_ORANGE, x, 0.07, 0.56)),
    part(openBox(0.3, 0.18, 0.03), WHITE, 0.38, 0.26, 0.5, { rx: -0.3 }),
    part(pane(0.24, 0.06), CONE_ORANGE, 0.38, 0.265, 0.522, { rx: -0.3 }),
  ]);
