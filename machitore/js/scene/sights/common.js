// 観光の型で共通の土台・木・色
import { lathe, openCone, part } from '../shapes.js';

export const LIT_WINDOW = '#fff1b0';
export const STEEL = '#8795a8';

// 八角形の土台
export const ground = (color, height = 0.07) =>
  part(lathe({ sides: 8, turn: Math.PI / 8 }, [0.52, 0], [0.52 * 0.96, height]), color, 0, 0, 0, {
    s: [1.02, 1, 1.02],
  });

// もみの木。葉を2段に重ねる
export const fir = (x, y, z, size = 1, color = '#3f9d62') => [
  part(openCone(0.13 * size, 0.24 * size, 5), color, x, y + 0.06 * size, z),
  part(openCone(0.1 * size, 0.2 * size, 5), color, x, y + 0.2 * size, z),
];
