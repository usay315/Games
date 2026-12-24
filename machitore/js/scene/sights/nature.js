// 観光の型：海・川・温泉・山・雪
import { NAVY, WHITE, WOOD } from '../palette.js';
import {
  ball,
  bar,
  box,
  dome,
  gable,
  lathe,
  mergeParts,
  openBox,
  openCone,
  openCylinder,
  pane,
  part,
  slab,
} from '../shapes.js';
import { LIT_WINDOW, fir, ground } from './common.js';

const TIMBER = '#d8a066';
const water = (color) => part(lathe({ sides: 10 }, [0.54, 0], [0.52, 0.08]), color);

// 海：潮を吹くクジラと、砂浜のパラソル。水族館・ダイビング・サーフィンの店
export const beach = () => {
  const WHALE = '#2f5fd0';
  const SPRAY = '#e8f8ff';
  const whaleTail = slab(0.08, [0, -0.06], [0.22, 0.1], [0.05, 0.1], [0, 0.04], [-0.05, 0.1], [-0.22, 0.1]);
  return {
    body: mergeParts([
      water('#45baf5'),
      part(lathe({ sides: 7 }, [0.33, 0], [0.27, 0.1]), '#ffe5a3', 0.2, 0.02, 0.1),
      part(openBox(0.035, 0.44, 0.035), WHITE, 0.24, 0.3, -0.02),
      part(openCone(0.05, 0.09, 5), WHITE, 0.24, 0.62, -0.02),
      part(openBox(0.1, 0.04, 0.24), '#ff8fb8', 0.36, 0.13, 0.26, { ry: 0.5 }),
      part(dome(0.24, 0.26, 8), WHALE, -0.22, 0.05, 0.16, { s: [1, 1, 1.05] }),
      bar([-0.24, 0.12, -0.06], [-0.24, 0.34, -0.26], 0.1, WHALE, 0.05),
      part(whaleTail, WHALE, -0.24, 0.39, -0.28, { rx: -0.6 }),
      ...[-1, 1].map((side) => part(ball(0.035, 4), WHITE, -0.22 + 0.13 * side, 0.18, 0.35)),
      part(openCylinder(0.02, 0.025, 0.14, 4), SPRAY, -0.22, 0.36, 0.16),
      ...[-0.07, 0.07].map((x) => part(ball(0.075, 5), SPRAY, -0.22 + x, 0.46, 0.16)),
    ]),
    tint: mergeParts([
      part(lathe({ sides: 8 }, [0.33, 0], [0.24, 0.12], [0, 0.2]), WHITE, 0.24, 0.45, -0.02),
      part(openBox(0.2, 0.03, 0.16), WHITE, 0.12, 0.13, 0.32),
    ]),
  };
};

// 船：帆かけ船と、後ろに木の太鼓橋
export const boat = () => {
  // 橋を3つのまっすぐな板でつなぐ。[始まりの x, y, 終わりの x, y]
  const bridge = [
    [-0.5, 0.1, -0.24, 0.26],
    [-0.24, 0.26, 0.24, 0.26],
    [0.24, 0.26, 0.5, 0.1],
  ].flatMap(([x1, y1, x2, y2]) => {
    const length = Math.hypot(x2 - x1, y2 - y1);
    const slope = { rz: Math.atan2(y2 - y1, x2 - x1) };
    return [
      part(box(length + 0.02, 0.05, 0.2), '#b9783f', (x1 + x2) / 2, (y1 + y2) / 2, -0.32, slope),
      part(openBox(length, 0.05, 0.03), '#e8523a', (x1 + x2) / 2, (y1 + y2) / 2 + 0.09, -0.23, slope),
    ];
  });
  return {
    body: mergeParts([
      water('#3db2f0'),
      ...bridge,
      part(slab(0.24, [-0.36, 0.17], [-0.24, 0], [0.24, 0], [0.36, 0.17]), WOOD, 0, 0.06, 0.18),
      part(openBox(0.64, 0.03, 0.18), '#ffe1a8', 0, 0.225, 0.18),
      bar([0, 0.2, 0.28], [0, 1.0, -0.02], 0.026, '#f4f7fb'),
      part(pane(0.5, 0.03), WHITE, 0, 0.1, 0.42, { rx: -1.2 }),
    ]),
    tint: mergeParts([
      part(slab(0.05, [0.03, 0], [0.4, 0], [0.03, 0.72]), WHITE, 0, 0.29, 0.26, { rx: -0.36 }),
      part(slab(0.05, [-0.03, 0], [-0.03, 0.6], [-0.34, 0]), WHITE, 0, 0.29, 0.26, { rx: -0.36 }),
      part(openBox(0.68, 0.05, 0.26), WHITE, 0, 0.2, 0.18),
      part(box(0.2, 0.11, 0.03), WHITE, 0.1, 1.0, -0.02, { rx: -0.36 }),
    ]),
  };
};

// 温泉：岩風呂、湯気、木の宿
export const onsen = () => {
  const bathShape = { s: [1.15, 1, 0.78] };
  return {
    body: mergeParts([
      ground('#b8dd8c'),
      part(openBox(0.8, 0.28, 0.32), TIMBER, 0, 0.2, -0.26),
      ...[-0.26, 0.26].map((x) => part(pane(0.2, 0.14), LIT_WINDOW, x, 0.2, -0.095)),
      part(pane(0.14, 0.2), WOOD, 0, 0.17, -0.095),
      part(lathe({ sides: 9 }, [0.36, 0.05], [0.31, 0.15], [0.26, 0.11]), '#9aa3ab', 0, 0, 0.2, bathShape),
      part(lathe({ sides: 9 }, [0.27, 0.118]), '#7fe3ea', 0, 0, 0.2, bathShape),
      part(ball(0.09, 5), '#8b949d', -0.35, 0.12, 0.3),
      part(ball(0.075, 5), '#aab2ba', 0.36, 0.12, 0.27),
      ...[
        [-0.11, 0.28, 0.24, 0.085],
        [-0.15, 0.5, 0.2, 0.125],
        [0.14, 0.32, 0.2, 0.085],
        [0.19, 0.52, 0.18, 0.11],
      ].map(([x, y, z, radius]) => part(ball(radius, 5), WHITE, x, y, z)),
    ]),
    tint: mergeParts([
      part(gable(0.46, 0.2, 0.96), WHITE, 0, 0.34, -0.26, { ry: Math.PI / 2 }),
      part(gable(0.34, 0.2, 0.34), WHITE, 0, 0.4, -0.2),
      part(pane(0.22, 0.09), WHITE, 0, 0.25, -0.085),
    ]),
  };
};

// 山：雪をかぶった山、洞窟の入口、ロープウェイ、山小屋
export const mountain = () => {
  const mountainside = lathe({ sides: 7, turn: 0.3, lid: false }, [0.47, 0], [0.34, 0.3], [0.17, 0.66]);
  const caveMouth = slab(0.1, [-0.1, 0], [0.1, 0], [0.1, 0.12], [0.05, 0.2], [-0.05, 0.2], [-0.1, 0.12]);
  return {
    body: mergeParts([
      ground('#7fc267'),
      part(mountainside, '#8d7b68', -0.08, 0.06, -0.1),
      part(lathe({ sides: 7, turn: 0.3 }, [0.18, 0], [0.1, 0.18], [0, 0.32]), WHITE, -0.08, 0.7, -0.1),
      part(lathe({ sides: 6, turn: 0.6 }, [0.25, 0], [0.13, 0.26], [0, 0.42]), '#a3927d', 0.3, 0.05, -0.2),
      part(caveMouth, '#2d2538', -0.16, 0.06, 0.29),
      part(openBox(0.24, 0.15, 0.2), '#c98a4b', 0.27, 0.13, 0.25),
      part(pane(0.08, 0.1), LIT_WINDOW, 0.27, 0.12, 0.355),
      bar([-0.02, 0.98, 0.0], [0.47, 0.5, 0.2], 0.014, NAVY, 0.014, 3),
      part(openBox(0.04, 0.46, 0.04), '#5d6b80', 0.47, 0.28, 0.2),
      ...fir(-0.4, 0.05, 0.26, 0.9),
    ]),
    tint: mergeParts([
      part(box(0.2, 0.15, 0.15), WHITE, 0.21, 0.66, 0.1),
      part(openBox(0.04, 0.09, 0.03), WHITE, 0.21, 0.76, 0.1),
      part(gable(0.36, 0.19, 0.3), WHITE, 0.27, 0.2, 0.25),
      part(openBox(0.025, 0.24, 0.025), WHITE, -0.08, 1.08, -0.1),
      part(box(0.24, 0.13, 0.03), WHITE, 0.04, 1.15, -0.1),
    ]),
  };
};

// 雪：雪だるま、三角屋根の山小屋、もみの木
export const snow = () => {
  const FIR = '#3a9a72';
  return {
    body: mergeParts([
      ground('#f7fcff', 0.09),
      part(gable(0.44, 0.44, 0.34), TIMBER, -0.21, 0.08, -0.16),
      part(pane(0.13, 0.19), LIT_WINDOW, -0.21, 0.19, 0.012),
      part(ball(0.21, 7), WHITE, 0.17, 0.25, 0.16),
      part(ball(0.17, 7), WHITE, 0.17, 0.56, 0.16),
      part(openCone(0.04, 0.16, 4).rotateX(1.2), '#ff8a2e', 0.17, 0.56, 0.29),
      ...[-1, 1].map((side) => part(pane(0.045, 0.06), NAVY, 0.17 + 0.07 * side, 0.62, 0.315)),
      ...[-1, 1].map((side) => bar([0.17 + 0.16 * side, 0.3, 0.18], [0.17 + 0.33 * side, 0.45, 0.2], 0.022, WOOD)),
      ...fir(0.38, 0.07, -0.26, 1.6, FIR),
      part(openCone(0.085, 0.13, 5), WHITE, 0.38, 0.63, -0.26),
      ...fir(-0.38, 0.07, 0.24, 1.1, FIR),
    ]),
    tint: mergeParts([
      ...[-1, 1].map((side) =>
        part(box(0.07, 0.6, 0.42), WHITE, -0.21 + 0.15 * side, 0.34, -0.16, { rz: 0.46 * side }),
      ),
      part(lathe({ sides: 6 }, [0.17, 0], [0.12, 0.05], [0.1, 0.18]), WHITE, 0.17, 0.66, 0.14),
      part(openCylinder(0.155, 0.165, 0.07, 7), WHITE, 0.17, 0.405, 0.16),
    ]),
  };
};
