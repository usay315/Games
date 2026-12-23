// カプセル屋の3D：透明な玉にカプセルが入った自動販売機
import { GOLD, NAVY, WHITE } from '../palette.js';
import { ball, box, dome, frustum, lathe, mergeParts, openBox, openCylinder, pane, part } from '../shapes.js';

const RED = '#f5394c';
const CAPSULE_COLORS = ['#ff5a6a', GOLD, '#4fc3ff', '#7fd957', '#b58cff', '#ff9d4a', '#ff8fc4'];
const GLOBE_Y = 0.88;
const GLOBE_RADIUS = 0.4;
const CAPSULE_DISTANCE = GLOBE_RADIUS * 0.91; // 玉の中心からの距離
// 玉の表面のどこに置くか。[横の角度, 縦の角度]（ラジアン）
const CAPSULE_ANGLES = [
  [-0.92, -0.3],
  [-0.32, -0.42],
  [0.32, -0.42],
  [0.92, -0.3],
  [-0.62, 0.12],
  [0, 0.06],
  [0.62, 0.12],
  [-0.3, 0.5],
  [0.34, 0.48],
];

const capsuleInGlobe = ([yaw, pitch], i) => {
  const geometry = lathe({ sides: 5 }, [0.108, 0], [0.062, 0.085]);
  geometry.rotateX(Math.PI / 2 - pitch).rotateY(yaw); // 外を向ける
  return part(
    geometry,
    CAPSULE_COLORS[(i * 3) % CAPSULE_COLORS.length],
    Math.sin(yaw) * Math.cos(pitch) * CAPSULE_DISTANCE,
    GLOBE_Y + Math.sin(pitch) * CAPSULE_DISTANCE,
    Math.cos(yaw) * Math.cos(pitch) * CAPSULE_DISTANCE,
  );
};

export const capsuleShopGeometry = () => {
  const globe = lathe(
    { sides: 10, lid: false },
    [GLOBE_RADIUS * 0.68, -GLOBE_RADIUS * 0.72],
    [GLOBE_RADIUS, 0],
    [GLOBE_RADIUS * 0.66, GLOBE_RADIUS * 0.74],
  );
  return mergeParts([
    part(lathe({ sides: 8, turn: Math.PI / 8 }, [0.46, 0], [0.44, 0.07]), '#ffe1a8'),
    part(frustum(0.54, 0.48, 0.66, 0.6, 0.44), RED, 0, 0.29, 0),
    part(openCylinder(0.36, 0.33, 0.07, 8), WHITE, 0, 0.54, 0),
    part(globe, '#d9f4ff', 0, GLOBE_Y, 0),
    part(pane(0.07, 0.16), WHITE, -0.27, GLOBE_Y + 0.17, 0.27, { rx: -0.35, ry: -0.7 }),
    ...CAPSULE_ANGLES.map(capsuleInGlobe),
    part(lathe({ sides: 8 }, [0.29, 0], [0.26, 0.08], [0, 0.16]), RED, 0, GLOBE_Y + 0.28, 0),
    part(ball(0.065, 4), GOLD, 0, GLOBE_Y + 0.47, 0),
    part(openCylinder(0.14, 0.14, 0.05, 6).rotateX(Math.PI / 2), WHITE, 0, 0.37, 0.285),
    part(box(0.22, 0.065, 0.06), GOLD, 0, 0.37, 0.33, { rz: 0.5 }),
    part(openBox(0.26, 0.14, 0.05), NAVY, 0, 0.14, 0.3),
    part(dome(0.085, 0.09, 5), CAPSULE_COLORS[2], 0.02, 0.08, 0.38),
  ]);
};
