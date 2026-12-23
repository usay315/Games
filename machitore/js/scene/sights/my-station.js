// 自分の駅の3D：時計塔のある駅舎と、手前のホームと線路。店と同じく body と tint に分ける
import { CREAM, GLASS, GOLD, NAVY, WHITE, WOOD } from '../palette.js';
import { ball, box, gable, lathe, mergeParts, openBox, openCylinder, pane, part, slab } from '../shapes.js';

export const myStationGeometry = () => {
  const archedDoor = slab(0.02, [-0.09, 0], [0.09, 0], [0.09, 0.15], [0.05, 0.21], [-0.05, 0.21], [-0.09, 0.15]);
  const platform = [
    part(openBox(1.1, 0.07, 0.86), '#e6dccb', 0, 0.035, -0.05),
    part(openBox(1.16, 0.04, 0.2), '#a58a6c', 0, 0.02, 0.44),
    ...[-0.42, -0.21, 0, 0.21, 0.42].map((x) => part(openBox(0.07, 0.03, 0.2), WOOD, x, 0.05, 0.44)),
    ...[0.39, 0.49].map((z) => part(openBox(1.16, 0.03, 0.025), '#c3ccd8', 0, 0.075, z)),
    part(openBox(1.1, 0.02, 0.05), GOLD, 0, 0.08, 0.3),
  ];
  const clock = [
    part(openCylinder(0.125, 0.125, 0.03, 10).rotateX(Math.PI / 2), GOLD, 0, 0.54, 0.1),
    part(lathe({ sides: 10 }, [0.1, 0]).rotateX(Math.PI / 2), WHITE, 0, 0.54, 0.118),
    part(pane(0.02, 0.08), NAVY, 0, 0.57, 0.122),
    part(pane(0.06, 0.02), NAVY, 0.025, 0.54, 0.122),
  ];
  return {
    body: mergeParts([
      ...platform,
      part(openBox(0.92, 0.34, 0.42), CREAM, 0, 0.24, -0.16),
      part(openBox(0.96, 0.07, 0.46), '#c9694e', 0, 0.1, -0.16),
      part(openBox(0.32, 0.62, 0.34), CREAM, 0, 0.38, -0.08),
      part(archedDoor, WOOD, 0, 0.07, 0.1),
      ...[-0.34, 0.34].map((x) => part(pane(0.17, 0.15), GLASS, x, 0.25, 0.056)),
      ...clock,
      part(openBox(0.025, 0.24, 0.025), WHITE, 0, 1.03, -0.08),
      part(ball(0.035, 4), GOLD, 0, 1.17, -0.08),
    ]),
    tint: mergeParts([
      part(gable(0.56, 0.2, 1.04), WHITE, 0, 0.41, -0.16, { ry: Math.PI / 2 }),
      part(lathe({ sides: 4, turn: Math.PI / 4 }, [0.29, 0], [0.19, 0.12], [0, 0.32]), WHITE, 0, 0.68, -0.08),
      part(box(0.19, 0.11, 0.03), WHITE, 0.105, 1.09, -0.08),
      ...[-1, 1].map((side) => part(openBox(0.3, 0.035, 0.18), WHITE, 0.34 * side, 0.37, 0.12, { rx: 0.2 })),
      part(openBox(0.28, 0.035, 0.1), WHITE, 0, 0.32, 0.13, { rx: 0.2 }),
    ]),
  };
};
