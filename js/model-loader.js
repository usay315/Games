// 3Dモデル（.glb）を読みこみ、パーツ（グループ名つき）の形にする。骨へのくっつけは avatar.js がする
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadModelParts(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone();
    geometry.applyMatrix4(o.matrixWorld);
    parts.push({ group: o.name.split('__')[0], geometry }); // 名前は「グループ__パーツ名」
  });
  return parts;
}

// 骨の情報（extras.rig）と重み（_SKIN_IDX / _SKIN_W）を持つ1かたまりのモデル
// （Tripo などで作り、tools/tripo/rig_tripo.py で骨をつけたもの）
// 絵ごとに分かれた部分（体・顔など）は parts に入る。name は絵（マテリアル）の名前
export async function loadRiggedModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const parts = [];
  let rig = null;
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    g.setAttribute('skinIndex', g.getAttribute('_skin_idx')); g.deleteAttribute('_skin_idx');
    g.setAttribute('skinWeight', g.getAttribute('_skin_w')); g.deleteAttribute('_skin_w');
    rig = rig || o.userData.rig;
    parts.push({ name: o.material.name, geometry: g, map: o.material.map, normalMap: o.material.normalMap });
  });
  return { rig, parts };
}
