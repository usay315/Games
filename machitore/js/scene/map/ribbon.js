// 地図の上に貼る帯。県境・国境、海岸、線路の線に使う
import * as THREE from 'three';

const SPHERE_STEP = 3; // 球では、線をこの角度（度）より短く分けて、球の丸みに沿わせる

// 折れ線 [[経度, 緯度], …] の点を増やして、点の間を maxStep（度）以下にする
export function subdivideLine(line, maxStep) {
  const points = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [lon, lat] = line[i];
    const deltaLon = line[i + 1][0] - lon;
    const deltaLat = line[i + 1][1] - lat;
    const count = Math.max(1, Math.ceil(Math.hypot(deltaLon, deltaLat) / maxStep));
    for (let k = 0; k < count; k++) points.push([lon + (deltaLon * k) / count, lat + (deltaLat * k) / count]);
  }
  points.push(line.at(-1));
  return points;
}

// uv の v は、線の始まりからの長さ
export function ribbonGeometry(projection, lines, width, height, maxStep = projection.sphere ? SPHERE_STEP : Infinity) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (const line of lines) {
    const points = subdivideLine(line, maxStep);
    const centers = points.map(([lon, lat]) => projection.pos(lon, lat, height));
    let length = 0;
    centers.forEach((center, i) => {
      const previous = centers[i - 1] ?? center;
      const next = centers[i + 1] ?? center;
      const up = projection.up(...points[i]);
      const direction = next.clone().sub(previous).normalize();
      const side = new THREE.Vector3().crossVectors(up, direction).normalize();
      side.multiplyScalar(width / 2);
      length += center.distanceTo(previous);
      const vertex = positions.length / 3;
      positions.push(center.x + side.x, center.y + side.y, center.z + side.z);
      positions.push(center.x - side.x, center.y - side.y, center.z - side.z);
      normals.push(up.x, up.y, up.z, up.x, up.y, up.z);
      uvs.push(0, length, 1, length);
      if (i > 0) indices.push(vertex - 2, vertex, vertex - 1, vertex - 1, vertex, vertex + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

// 地面のすぐ上に貼る、半透明の材質
export const overlayMaterial = (options) =>
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...options });

export function addMesh(root, geometry, material, renderOrder = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = renderOrder;
  root.add(mesh);
  return mesh;
}
