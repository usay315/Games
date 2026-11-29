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
export async function loadRiggedModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  let mesh = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const g = mesh.geometry;
  g.setAttribute('skinIndex', g.getAttribute('_skin_idx')); g.deleteAttribute('_skin_idx');
  g.setAttribute('skinWeight', g.getAttribute('_skin_w')); g.deleteAttribute('_skin_w');
  return { rig: mesh.userData.rig, geometry: g, map: mesh.material.map };
}
