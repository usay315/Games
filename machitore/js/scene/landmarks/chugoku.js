// 中国地方の名所の3D：hiroshima（宮島の大鳥居）、izumo（出雲大社の大しめ縄）
import { part } from '../models.js';
import {
  FULL_TURN,
  bar,
  box,
  cone,
  cylinder,
  disc,
  frustum,
  gableRoof,
  pine,
  prism,
  sphere,
  trianglesGeometry,
  waveLine,
} from './landmark-shapes.js';

// ---------- 宮島の大鳥居 ----------

// 浅い海に立つ朱色の鳥居と、小舟の人
export function hiroshima() {
  const waves = [
    [-1.15, 0.7, 0.3],
    [1.1, 0.85, -0.4],
    [0.2, 1.1, 0],
    [-0.4, -0.95, 0.2],
  ];
  return [
    part(cylinder(1.5, 1.62, 0.56, 28), '#efe0b2', 0, -0.285, 0),
    part(disc(1.5, 0.03), '#5fd0ee'),
    part(disc(1.05, 0.05), '#a8ecf4'),
    part(disc(0.62, 0.07, 16), '#d8f7f5'),
    ...toriiPillars(),
    ...toriiBeams(),
    ...waves.map(([x, z, turn]) => waveLine(x, 0.045, z, turn, 0.36)),
    part(frustum(0.2, 0.1, 0.1, 0.55, 0.36), '#a9794c', 1.12, 0.08, 0.35, { ry: 0.5 }),
    part(cone(0.09, 0.09, 8), '#ffe9a8', 1.12, 0.26, 0.35),
    part(sphere(0.055, 7, 6), '#ffd7b0', 1.12, 0.2, 0.35),
  ];
}

const TORII = { vermilion: '#f2552c', black: '#3b3f47' };

// 太い柱と、その前後の細い支えの柱
function toriiPillars() {
  const { vermilion, black } = TORII;
  return [-1, 1].flatMap((side) => {
    const x = side * 0.77;
    return [
      part(cylinder(0.115, 0.165, 1.9, 10), vermilion, side * 0.72, 0.98, 0, { rz: side * 0.055 }),
      part(cylinder(0.19, 0.2, 0.16, 10), black, x, 0.1, 0),
      ...[-0.48, 0.48].flatMap((z) => [
        part(cylinder(0.075, 0.09, 1.02, 8), vermilion, x, 0.5, z),
        part(box(0.17, 0.05, 0.17), black, x, 1.03, z),
        part(cylinder(0.1, 0.11, 0.12, 8), black, x, 0.08, z),
      ]),
      part(box(0.08, 0.08, 1.12), vermilion, side * 0.765, 0.8, 0),
      part(box(0.08, 0.08, 1.12), vermilion, side * 0.765, 0.42, 0),
    ];
  });
}

// 横木と額、両端が反った上の横木と屋根
function toriiBeams() {
  const { vermilion } = TORII;
  const parts = [
    part(box(1.94, 0.13, 0.13), vermilion, 0, 1.45, 0),
    part(box(0.24, 0.3, 0.1), '#2f7d5a', 0, 1.68, 0.02),
    part(box(0.17, 0.22, 0.12), '#ffd23f', 0, 1.68, 0.03),
  ];
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.2;
    const rise = (i / 5) ** 2 * 0.15;
    const tilt = (i / 5) * 0.14;
    parts.push(
      part(box(0.215, 0.13, 0.19), vermilion, x, 1.9 + rise, 0, { rz: tilt }),
      part(box(0.225, 0.075, 0.33), '#6d4a35', x * 1.03, 2.01 + rise, 0, { rz: tilt }),
    );
  }
  return parts;
}

// ---------- 出雲大社の大しめ縄 ----------

const IZUMO = {
  wood: '#a8744a',
  wall: '#e9cfa4',
  roof: '#7d6757',
  crossbeam: '#8a7059',
  straw: '#f7dc98',
  strawShade: '#b98d45',
};

// 社殿の中心の z
const SHRINE_Z = -0.32;

// 棟に X 形の千木がある社殿と、手前の太いしめ縄、周りの松
export function izumo() {
  const pines = [
    [-1.36, -0.55, 1.6],
    [1.36, -0.55, 1.6],
    [-0.9, -1.24, 1.8],
    [0.9, -1.24, 1.8],
    [-1.22, 1.0, 1],
    [1.22, 1.0, 1],
  ];
  return [
    part(disc(1.6, 0.06), '#9ad47a'),
    part(box(0.9, 0.03, 1.0), '#ece2cb', 0, 0.06, 1.05),
    part(box(2.1, 0.14, 1.36), '#cdc7bb', 0, 0.12, -0.28),
    ...shrineHall(),
    ...shrineRoof(),
    ...shimenawa(),
    ...pines.flatMap(([x, z, size]) => pine(x, 0.03, z, size, size > 1.2 ? '#38905a' : '#4aa86a')),
  ];
}

function shrineHall() {
  const { wood, wall } = IZUMO;
  const z = SHRINE_Z;
  return [
    part(box(1.72, 0.1, 1.12), '#c08a55', 0, 0.24, z),
    part(box(1.4, 0.62, 0.9), wall, 0, 0.58, z),
    ...[-0.7, -0.24, 0.24, 0.7].map((x) => part(cylinder(0.05, 0.05, 0.64, 7), wood, x, 0.58, z + 0.47)),
    part(box(0.42, 0.44, 0.02), '#6b4a30', 0, 0.48, z + 0.455),
    ...[-1, 1].map((side) => part(box(0.3, 0.3, 0.02), '#fff8e6', side * 0.47, 0.58, z + 0.455)),
  ];
}

// 切妻の屋根。棟の上に3本の丸太（鰹木）、前後の端に X 形の木（千木）
function shrineRoof() {
  const { wood, wall, roof, crossbeam } = IZUMO;
  const z = SHRINE_Z;
  const parts = [
    part(prism(1.5, 0.66, 1.0), wall, 0, 0.88, z),
    gableRoof(2.32, 0.98, 1.5, 0.2, roof, 0, 0.78, z),
    gableRoof(2.36, 1.0, 0.07, 0.13, '#c79a63', 0, 0.78, z + 0.76),
    part(box(0.07, 0.4, 0.04), wood, 0, 1.1, z + 0.52),
    part(box(0.9, 0.06, 0.04), wood, 0, 1.02, z + 0.52),
    part(box(0.2, 0.12, 1.6), '#5c4b40', 0, 1.76, z),
    ...[-0.42, 0, 0.42].map((dz) =>
      part(cylinder(0.065, 0.065, 0.5, 7), crossbeam, 0, 1.88, z + dz, { rz: Math.PI / 2 }),
    ),
  ];
  for (const dz of [-0.74, 0.76]) {
    for (const side of [-1, 1]) {
      parts.push(
        bar([side * 0.16, 1.58, z + dz], [-side * 0.34, 2.36, z + dz], 0.09, crossbeam),
        part(box(0.12, 0.05, 0.1), '#ffc933', -side * 0.345, 2.37, z + dz, { rz: side * 0.57 }),
      );
    }
  }
  return parts;
}

// しめ縄。下がりが3つ付き、左右の柱と上の横木につるす
function shimenawa() {
  const { wood, straw, strawShade } = IZUMO;
  const z = 0.74;
  return [
    ...twistedRope(z).map((positions, i) => part(trianglesGeometry(positions), i === 0 ? straw : strawShade)),
    ...[-0.62, 0, 0.62].flatMap((x) => [
      part(cylinder(0.09, 0.2, 0.36, 8), '#eccf86', x, 0.5, z),
      part(cylinder(0.12, 0.13, 0.05, 8), strawShade, x, 0.6, z),
    ]),
    ...[-1, 1].flatMap((side) => [
      part(cylinder(0.05, 0.06, 1.12, 7), wood, side * 1.2, 0.6, z),
      part(cylinder(0.1, 0.11, 0.1, 7), '#8f887c', side * 1.2, 0.1, z),
    ]),
    part(box(2.56, 0.08, 0.08), wood, 0, 1.17, z - 0.02),
  ];
}

// 中央が太く、ねじれた縄の表面。明るい所と、らせんの溝の三角形の座標を、別の配列で返す
function twistedRope(centerZ) {
  const halfLength = 1.24;
  const sides = 9; // 縄の断面の角の数。3つおきに溝が入り、3本の縄に見える
  const segments = 26;
  const twistPerSegment = 0.62;
  const radiusAt = (t) => 0.06 + 0.2 * Math.cos((t * Math.PI) / 2) ** 1.3;
  const vertex = (segment, side) => {
    const t = (segment / segments) * 2 - 1;
    const angle = (side / sides) * FULL_TURN + segment * twistPerSegment;
    const radius = radiusAt(t) * (side % 3 ? 1.06 : 0.8);
    const centerY = 0.9 - (1 - t * t) * 0.08;
    return [t * halfLength, centerY + Math.cos(angle) * radius, centerZ + Math.sin(angle) * radius];
  };
  // 四角形1つを三角形2つに分けるときの、頂点の [segment, side] のずれ
  const quadCorners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ];
  const strands = [];
  const grooves = [];
  for (let segment = 0; segment < segments; segment++) {
    for (let side = 0; side < sides; side++) {
      const target = side % 3 < 2 ? strands : grooves;
      for (const [ds, dside] of quadCorners) target.push(...vertex(segment + ds, side + dside));
    }
  }
  return [strands, grooves];
}
