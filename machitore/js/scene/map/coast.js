// 海岸：砂の色の崖、浅い海、波打ち際の白い泡
import * as THREE from 'three';
import { addMesh, overlayMaterial, ribbonGeometry, subdivideLine } from './ribbon.js';

const CLIFF_STEP = 5; // 球で崖を分ける角度（度）
const CLIFF_BOTTOM = -0.5; // 海面の下まで伸ばす
const CLIFF_TOP_COLOR = new THREE.Color('#f3e2b3');
const CLIFF_BOTTOM_COLOR = new THREE.Color('#d9b978');

export function createCoast(context) {
  const { mapShape, projection, scale, root, time } = context;
  addMesh(root, cliffGeometry(context), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const shallows = ribbonGeometry(projection, mapShape.coast, 3.4 * scale, 0.03);
  addMesh(root, shallows, overlayMaterial({ color: 0x8ff0e6, opacity: 0.4 }), -2);
  const foamMaterial = overlayMaterial({ color: 0xffffff, opacity: 0.5 });
  addMesh(root, ribbonGeometry(projection, mapShape.coast, 1.7 * scale, 0.05), foamMaterial, -1);
  return {
    update() {
      foamMaterial.opacity = 0.38 + Math.sin(time.value * 1.4) * 0.14;
    },
  };
}

function cliffGeometry({ mapShape, projection, sphere, landTop }) {
  const positions = [];
  const colors = [];
  const normals = [];
  const addWall = (from, to) => {
    const topFrom = projection.pos(...from, landTop);
    const topTo = projection.pos(...to, landTop);
    const bottomFrom = projection.pos(...from, CLIFF_BOTTOM);
    const bottomTo = projection.pos(...to, CLIFF_BOTTOM);
    const normal = topTo
      .clone()
      .sub(topFrom)
      .cross(projection.up(...from))
      .normalize();
    for (const [vertex, color] of [
      [topFrom, CLIFF_TOP_COLOR],
      [bottomFrom, CLIFF_BOTTOM_COLOR],
      [topTo, CLIFF_TOP_COLOR],
      [topTo, CLIFF_TOP_COLOR],
      [bottomFrom, CLIFF_BOTTOM_COLOR],
      [bottomTo, CLIFF_BOTTOM_COLOR],
    ]) {
      positions.push(...vertex);
      colors.push(...color);
      normals.push(...normal);
    }
  };
  for (const line of mapShape.coast) {
    const points = subdivideLine(line, sphere ? CLIFF_STEP : Infinity);
    for (let i = 0; i + 1 < points.length; i++) addWall(points[i], points[i + 1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}
