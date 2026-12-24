// 店の3D。同じ形の店を1つの InstancedMesh にまとめ、見えている分だけを描く
import * as THREE from 'three';
import { PLAYER_COLORS } from '../characters.js';
import { SHOP_GEOMETRIES, emptyPlotGeometry, shopGeometry, shopMaterial } from './models/shops.js';
import { orientationMatrix } from './projection.js';
import { SIGHT_GEOMETRIES } from './sights.js';
import { sightType } from './sights/sight-type.js';
import { createTownBuildings } from './town-buildings.js';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color('#ffffff');

// 店の形の名前。観光の店は、名前と絵文字に合う形を選ぶ
const shapeOf = (shop) => (shop.cat === 'sight' ? `sight:${sightType(shop.icon, shop.name)}` : shop.cat);

const shapeGeometry = (shape) =>
  shopGeometry(shape.startsWith('sight:') ? SIGHT_GEOMETRIES[shape.slice(6)]() : SHOP_GEOMETRIES[shape]());

// shopFrames・buildings は layoutShops() の返り値
export function createShopMeshes(context, { shopFrames, buildings }) {
  const { state, board, scene, camera, isGlobe, unit } = context;

  // 形ごとの店の組。count はその形の店の数、owned はそのうち持ち主がいる店の番号
  const groups = new Map();
  for (const shop of board.shops) {
    if (shop.cat === 'dream') continue;
    const shape = shapeOf(shop);
    if (!groups.has(shape)) groups.set(shape, { count: 0, owned: new Set(), mesh: null });
    groups.get(shape).count++;
  }
  const groupOfShop = board.shops.map((shop) => groups.get(shapeOf(shop)));
  const material = shopMaterial();
  for (const [shape, group] of groups) {
    const mesh = new THREE.InstancedMesh(shapeGeometry(shape), material, group.count);
    for (let i = 0; i < group.count; i++) {
      mesh.setMatrixAt(i, HIDDEN);
      mesh.setColorAt(i, WHITE);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    group.mesh = mesh;
  }

  const townBuildings = createTownBuildings(context, buildings);

  // 持ち主のいない店の土地
  const plots = new THREE.InstancedMesh(
    emptyPlotGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    board.shops.length,
  );
  plots.frustumCulled = false;
  plots.receiveShadow = true;
  scene.add(plots);

  // 店の番号ごとの、今の位置と色。plotMatrices は、持ち主がいる店では null
  const shopMatrices = board.shops.map(() => new THREE.Matrix4());
  const shopColors = board.shops.map(() => new THREE.Color(WHITE));
  const plotMatrices = board.shops.map(() => null);
  let hasChanged = true;

  // 店を今の持ち主と段階に合わせる。progress は建つ途中の割合で、1 で建ち終わる。はずみで 1 をこえることがある
  function setShop(index, progress = 1) {
    if (index === board.dream) {
      townBuildings.setDreamTower(progress);
      return;
    }
    const { o: owner, l: level } = state.shops[index];
    const { p, up, dir } = shopFrames[index];
    const { owned } = groupOfShop[index];
    hasChanged = true;
    if (owner < 0) {
      owned.delete(index);
      plotMatrices[index] ??= orientationMatrix(p, up, dir, unit * 0.95);
      return;
    }
    owned.add(index);
    plotMatrices[index] = null;
    const width = unit * (1.15 + (level - 1) * 0.34) * progress;
    const height = width * (1 + (level - 1) * 0.22) * (2 - Math.min(1.4, progress));
    orientationMatrix(p, up, dir, [width, height, width], shopMatrices[index]);
    shopColors[index].set(PLAYER_COLORS[owner]);
  }

  // ---------- 見えている店だけを描く ----------

  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const lastViewMatrix = new THREE.Matrix4();
  const bounds = new THREE.Sphere(new THREE.Vector3(), 5 * unit);
  const toCamera = new THREE.Vector3();

  const isInView = ({ p, up }) => {
    bounds.center.copy(p);
    if (!frustum.intersectsSphere(bounds)) return false;
    return !isGlobe || toCamera.copy(camera.position).sub(p).dot(up) > -2 * unit;
  };

  // 見えているものを InstancedMesh の前から詰め、描く数を減らす。描く直前に呼ぶ
  function packVisible() {
    camera.updateMatrixWorld();
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const isSameView = viewMatrix.elements.every((value, i) => Math.abs(value - lastViewMatrix.elements[i]) < 1e-3);
    if (!hasChanged && isSameView) return;
    hasChanged = false;
    lastViewMatrix.copy(viewMatrix);
    frustum.setFromProjectionMatrix(viewMatrix);
    for (const { mesh, owned } of groups.values()) packShops(mesh, owned);
    packPlots();
  }

  function packShops(mesh, owned) {
    let count = 0;
    for (const index of owned) {
      if (!isInView(shopFrames[index])) continue;
      mesh.setMatrixAt(count, shopMatrices[index]);
      mesh.setColorAt(count, shopColors[index]);
      count++;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    if (count) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  function packPlots() {
    let count = 0;
    plotMatrices.forEach((matrix, index) => {
      if (!matrix || !isInView(shopFrames[index])) return;
      plots.setMatrixAt(count, matrix);
      count++;
    });
    plots.count = count;
    plots.visible = count > 0;
    plots.instanceMatrix.needsUpdate = true;
  }

  return { setShop, packVisible, buildingMaterial: townBuildings.material };
}
