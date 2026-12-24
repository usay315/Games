// 店の建物。観光の店は sights.js の型を使う
// 種類ごとに、色の決まった body と、持ち主の色で塗る tint（白）の2つを作る。前は +z、幅と奥行きは約1
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREAM, GLASS, GOLD, WHITE, WOOD } from '../palette.js';
import { box, cylinder, gable, mergeParts, part, sphere } from '../shapes.js';

export const SHOP_GEOMETRIES = {
  // 畑と納屋
  farm: () => ({
    body: mergeParts([
      part(box(0.95, 0.06, 0.8), WOOD, 0, 0.03, 0),
      ...[-0.3, -0.1, 0.1, 0.3].flatMap((z) =>
        [-0.36, -0.2, -0.04].map((x) => part(sphere(0.075, 6, 5), '#5fbf4a', x, 0.11, z)),
      ),
      part(box(0.34, 0.3, 0.42), CREAM, 0.27, 0.2, 0),
      part(box(0.12, 0.17, 0.02), WOOD, 0.27, 0.13, 0.22),
    ]),
    tint: mergeParts([part(gable(0.44, 0.24, 0.5), WHITE, 0.27, 0.35, 0)]),
  }),
  // 桟橋と漁船
  fish: () => ({
    body: mergeParts([
      part(box(0.95, 0.07, 0.34), '#c99a63', 0, 0.12, -0.24),
      ...[-0.4, 0, 0.4].map((x) => part(cylinder(0.04, 0.04, 0.3, 6), WOOD, x, 0.06, -0.1)),
      part(sphere(0.2, 10, 6), WHITE, 0, 0.15, 0.2, { s: [1.9, 0.55, 0.85] }),
      part(box(0.2, 0.16, 0.2), '#dff4ff', -0.08, 0.28, 0.2),
      part(cylinder(0.015, 0.015, 0.42, 5), WOOD, 0.14, 0.4, 0.2),
    ]),
    tint: mergeParts([
      part(box(0.26, 0.05, 0.26), WHITE, -0.08, 0.385, 0.2),
      part(box(0.2, 0.13, 0.015), WHITE, 0.25, 0.53, 0.2),
      part(box(0.3, 0.2, 0.26), WHITE, -0.28, 0.26, -0.24),
    ]),
  }),
  // ひさしのある食堂
  food: () => ({
    body: mergeParts([
      part(box(0.74, 0.44, 0.56), CREAM, 0, 0.22, 0),
      part(box(0.3, 0.2, 0.02), GLASS, -0.15, 0.24, 0.285),
      part(box(0.16, 0.3, 0.02), WOOD, 0.2, 0.15, 0.285),
      part(box(0.8, 0.05, 0.62), '#c98a4b', 0, 0.46, 0),
    ]),
    tint: mergeParts([
      part(box(0.82, 0.05, 0.26), WHITE, 0, 0.42, 0.38),
      part(box(0.5, 0.22, 0.07), WHITE, 0, 0.6, 0.12),
      part(cylinder(0.11, 0.08, 0.05, 10), WHITE, 0, 0.75, 0.12),
    ]),
  }),
  // 煙突のある工場
  make: () => ({
    body: mergeParts([
      part(box(0.9, 0.36, 0.56), '#e8edf3', 0, 0.18, 0),
      ...[-0.28, 0, 0.28].map((x) => part(box(0.14, 0.12, 0.02), GLASS, x, 0.2, 0.285)),
      part(cylinder(0.07, 0.09, 0.62, 8), '#c3ccd8', 0.32, 0.5, -0.16),
      part(cylinder(0.07, 0.09, 0.5, 8), '#c3ccd8', 0.12, 0.45, -0.16),
      part(cylinder(0.075, 0.075, 0.07, 8), '#ff6b5e', 0.32, 0.74, -0.16),
    ]),
    tint: mergeParts([-0.3, 0, 0.3].map((x) => part(gable(0.3, 0.17, 0.58), WHITE, x, 0.36, 0))),
  }),
  // 2段の楼閣。ゲームでは使わず、tools/machitore/sights.html が大きさの比較に使う
  sight: () => ({
    body: mergeParts([
      part(box(0.8, 0.1, 0.8), '#cfd6de', 0, 0.05, 0),
      part(box(0.56, 0.24, 0.56), '#fff8ea', 0, 0.22, 0),
      part(box(0.38, 0.22, 0.38), '#fff8ea', 0, 0.5, 0),
      part(box(0.14, 0.16, 0.02), WOOD, 0, 0.18, 0.29),
      part(sphere(0.05, 6, 5), GOLD, 0, 0.89, 0),
    ]),
    tint: mergeParts([
      part(new THREE.ConeGeometry(0.56, 0.18, 4, 1), WHITE, 0, 0.42, 0, { ry: Math.PI / 4 }),
      part(new THREE.ConeGeometry(0.42, 0.26, 4, 1), WHITE, 0, 0.73, 0, { ry: Math.PI / 4 }),
    ]),
  }),
  // 丸い天文台とアンテナ
  tech: () => ({
    body: mergeParts([
      part(cylinder(0.4, 0.42, 0.24, 14), '#f2f6fb', 0, 0.12, 0),
      part(cylinder(0.05, 0.08, 0.7, 8), '#dfe6ee', 0, 0.55, 0),
      part(cylinder(0.41, 0.41, 0.06, 14), GLASS, 0, 0.16, 0),
    ]),
    tint: mergeParts([
      part(new THREE.SphereGeometry(0.34, 14, 7, 0, 7, 0, Math.PI / 2), WHITE, 0, 0.24, 0),
      part(sphere(0.11, 8, 6), WHITE, 0, 0.94, 0),
      part(new THREE.TorusGeometry(0.2, 0.03, 6, 14), WHITE, 0, 0.76, 0, { rx: Math.PI / 2 }),
    ]),
  }),
};

// だれも買っていない店の場所に置く立て札
export const emptyPlotGeometry = () =>
  mergeParts([
    part(box(0.62, 0.05, 0.5), '#f4ead0', 0, 0.025, 0),
    part(cylinder(0.02, 0.02, 0.34, 5), '#a9794c', 0, 0.18, 0),
    part(box(0.34, 0.18, 0.03), WHITE, 0, 0.36, 0),
  ]);

// body と tint を1つの形にまとめる。頂点の属性 aTint が1の所だけ、持ち主の色で塗られる
export function shopGeometry({ body, tint }) {
  setTintAmount(body, 0);
  setTintAmount(tint, 1);
  const geometry = mergeGeometries([body, tint]);
  body.dispose();
  tint.dispose();
  return geometry;
}
function setTintAmount(geometry, amount) {
  const amounts = new Float32Array(geometry.attributes.position.count).fill(amount);
  geometry.setAttribute('aTint', new THREE.BufferAttribute(amounts, 1));
}

// three.js の標準では instanceColor が全体にかかるので、aTint の割合だけかかるようにする
const TINTED_COLOR_VERTEX = `vColor = color;
#ifdef USE_INSTANCING_COLOR
vColor *= mix(vec3(1.), instanceColor, aTint);
#endif`;
export function shopMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  material.onBeforeCompile = (shader) => {
    const vertexShader = shader.vertexShader.replace('#include <color_vertex>', TINTED_COLOR_VERTEX);
    shader.vertexShader = `attribute float aTint;\n${vertexShader}`;
  };
  return material;
}
