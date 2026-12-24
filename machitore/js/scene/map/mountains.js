// 山。位置は地図ごとに決めておき、高い山には雪をかぶせる
import * as THREE from 'three';
import { orientationMatrix } from '../projection.js';

// [経度, 緯度, 大きさ, 雪があるか]。いちばん大きいのは、日本では富士山、世界ではエベレスト
const MOUNTAINS = {
  japan: [
    [138.73, 35.36, 2.6, 1],
    [137.65, 36.29, 1.7, 1],
    [137.6, 36.57, 1.6, 1],
    [138.2, 35.67, 1.7, 1],
    [137.82, 35.8, 1.4, 1],
    [138.37, 35.97, 1.2, 0],
    [142.86, 43.66, 1.7, 1],
    [142.75, 42.9, 1.3, 0],
    [141.0, 39.85, 1.2, 0],
    [140.05, 39.1, 1.2, 1],
    [140.44, 38.14, 1.0, 0],
    [140.07, 37.6, 1.0, 0],
    [139.0, 37.0, 1.2, 0],
    [138.5, 36.4, 1.1, 0],
    [136.77, 36.15, 1.2, 1],
    [135.9, 34.17, 1.1, 0],
    [133.54, 35.37, 1.1, 0],
    [133.12, 33.77, 1.1, 0],
    [134.1, 33.86, 1.0, 0],
    [131.1, 32.88, 1.2, 0],
    [130.86, 31.93, 1.0, 0],
    [145.12, 44.08, 1.0, 1],
    [140.81, 42.83, 1.1, 1],
    [140.3, 40.65, 1.0, 0],
  ],
  world: [
    [86.9, 27.98, 2.6, 1],
    [82, 29.5, 2.2, 1],
    [77, 34, 2, 1],
    [90, 31, 1.8, 1],
    [7.9, 46.2, 1.4, 1],
    [11, 46.8, 1.2, 1],
    [-70, -32.6, 2, 1],
    [-71, -15, 1.9, 1],
    [-78, -1.5, 1.7, 1],
    [-72, -45, 1.4, 1],
    [-68, -22, 1.8, 0],
    [-106, 39.5, 1.7, 1],
    [-113, 48, 1.6, 1],
    [-118, 53, 1.7, 1],
    [-151, 63, 1.8, 1],
    [37.35, -3.07, 1.8, 1],
    [138.73, 36, 1.3, 1],
    [59, 60, 1.1, 0],
    [-5, 32, 1.3, 0],
    [43, 42.7, 1.4, 1],
    [170, -43.6, 1.3, 1],
    [38.5, 11, 1.3, 0],
    [98, 38, 1.5, 0],
    [88, 49, 1.5, 1],
    [148, -36.5, 0.9, 0],
    [137, -4, 1.3, 0],
  ],
};

const BIG_MOUNTAIN_SIZE = 2.3; // 平らな地図で、これより大きい山は青くする
const NEAR_NODE = { flat: 0.18, sphere: 2 }; // マスからこの角度（度）より近い山は、小さくする

// 置いた山の一覧を返す
export function createMountains({ board, projection, sphere, scale, landTop, root }, clearance) {
  const mountains = MOUNTAINS[board.id]
    .map(([lon, lat, size, hasSnow]) => ({ lon, lat, size, hasSnow }))
    .filter(({ lon, lat, size }) => !clearance.isNearLandmark(lon, lat, 2.1 + size));
  const slopes = new THREE.InstancedMesh(
    slopeGeometry(),
    new THREE.MeshLambertMaterial({ color: 0x8fae7b, flatShading: true }),
    mountains.length,
  );
  const snowCaps = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.56, 0.68, 7).translate(0, 1.15, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    mountains.filter((mountain) => mountain.hasSnow).length,
  );
  const matrix = new THREE.Matrix4();
  let snowCapCount = 0;
  mountains.forEach((mountain, i) => {
    const { lon, lat, size } = mountain;
    const frame = projection.frame(lon, lat, landTop - 0.02);
    const shrink = clearance.isNearNode(lon, lat, sphere ? NEAR_NODE.sphere : NEAR_NODE.flat) ? 0.55 : 1;
    orientationMatrix(frame.p, frame.up, frame.north, size * scale * 1.25 * shrink, matrix);
    slopes.setMatrixAt(i, matrix);
    slopes.setColorAt(i, new THREE.Color(slopeColor(mountain, sphere)));
    if (mountain.hasSnow) {
      snowCaps.setMatrixAt(snowCapCount, matrix);
      snowCapCount++;
    }
  });
  slopes.castShadow = true;
  slopes.receiveShadow = true;
  snowCaps.castShadow = true;
  root.add(slopes, snowCaps);
  return mountains;
}

function slopeColor({ size, hasSnow }, sphere) {
  if (size > BIG_MOUNTAIN_SIZE && !sphere) return '#7f93c9';
  return hasSnow ? '#8aa0b8' : '#86b06f';
}

// 円すいの中ほどの頂点をずらして、山の形をいびつにする
function slopeGeometry() {
  const geometry = new THREE.ConeGeometry(1.25, 1.5, 7, 3).translate(0, 0.72, 0);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const isMiddle = y > 0.05 && y < 1.4;
    if (!isMiddle) continue;
    position.setX(i, position.getX(i) * (0.86 + ((i * 37) % 10) / 40));
    position.setZ(i, position.getZ(i) * (0.86 + ((i * 53) % 10) / 40));
  }
  geometry.computeVertexNormals();
  return geometry;
}
