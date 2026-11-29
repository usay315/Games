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
