// 店のほかにまちに建つ建物。カプセル屋、じぶんのえき、ゆめのタワー
import * as THREE from 'three';
import { shopGeometry } from './models/shops.js';
import { orientationMatrix } from './projection.js';
import { capsuleShopGeometry } from './sights/capsule-shop.js';
import { dreamTowerGeometry, dreamTowerSiteGeometry } from './sights/dream-tower.js';
import { myStationGeometry } from './sights/my-station.js';

const MY_STATION_COLOR = '#ff5d73';

// buildings は layoutShops() が決めた置き場所
export function createTownBuildings({ game, scene, unit }, buildings) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const framesOf = (kind) => buildings.filter((building) => building.kind === kind);

  function addBuilding(geometry, { p, up, dir }, scale) {
    const mesh = new THREE.Mesh(geometry, material);
    orientationMatrix(p, up, dir, scale, mesh.matrix);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function addCapsuleShops(frames) {
    if (!frames.length) return;
    const mesh = new THREE.InstancedMesh(capsuleShopGeometry(), material, frames.length);
    const matrix = new THREE.Matrix4();
    frames.forEach(({ p, up, dir }, i) => {
      mesh.setMatrixAt(i, orientationMatrix(p, up, dir, unit * 1.25, matrix));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  addCapsuleShops(framesOf('store'));
  for (const frame of framesOf('mine')) addBuilding(paintedStationGeometry(), frame, unit * 1.6);
  const [dreamFrame] = framesOf('dream');
  const dreamTower = dreamFrame && {
    site: addBuilding(dreamTowerSiteGeometry(), dreamFrame, unit * 1.5),
    tower: addBuilding(dreamTowerGeometry(), dreamFrame, unit * 1.7),
  };

  // 工事中と完成した姿を切りかえる。progress は建つ途中の割合で、1 で建ち終わる
  function setDreamTower(progress) {
    const isBuilt = game.isDreamTowerBuilt();
    dreamTower.site.visible = !isBuilt;
    dreamTower.tower.visible = isBuilt;
    const { p, up, dir } = dreamFrame;
    const size = unit * 1.7;
    const width = size * (2 - Math.min(1.5, progress));
    orientationMatrix(p, up, dir, [width, size * Math.max(0.01, progress), width], dreamTower.tower.matrix);
  }

  return { material, setDreamTower };
}

// 持ち主の色を塗る部分を、決まった色にする
function paintedStationGeometry() {
  const parts = myStationGeometry();
  const colors = parts.tint.attributes.color;
  const color = new THREE.Color(MY_STATION_COLOR);
  for (let i = 0; i < colors.count; i++) color.toArray(colors.array, i * 3);
  return shopGeometry(parts);
}
