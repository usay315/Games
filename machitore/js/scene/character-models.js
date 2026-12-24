// キャラの3Dモデルの読みこみ。テニスと同じ assets/ のファイルを使う。一度読んだモデルは、遊びなおしても使い回す
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CHARACTERS } from '../characters.js';

const DRACO_PATH = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/';

let gltfLoader = null;
const models = {};

// キャラのモデルを読む。読めなかったときは null になり、キャラなしで遊べる
export function loadCharacterModel(id) {
  models[id] ??= new Promise((resolve) => {
    gltfLoader ??= createLoader();
    gltfLoader.load(
      new URL(`../../../assets/models/chars/${CHARACTERS[id].file}.glb`, import.meta.url).href,
      (gltf) => {
        gltf.scene.traverse(simplifyMesh);
        resolve(gltf);
      },
      undefined,
      (error) => {
        console.warn(`キャラのモデルを読めなかった：${id}`, error);
        resolve(null);
      },
    );
  });
  return models[id];
}

// tools/machitore/pack.mjs が、下の loader.register の行と上の assets の場所を書きかえる。変えるときは両方を直す
function createLoader() {
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO_PATH));
  // 使うのは色の画像だけ。凹凸とつやの画像は読まないので、KTX2 を展開する部品もいらない
  loader.register(({ json }) => {
    for (const material of json.materials || []) {
      delete material.normalTexture;
      delete material.occlusionTexture;
      if (material.pbrMetallicRoughness) delete material.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    return { name: 'colorOnly' };
  });
  return loader;
}

// 軽い材質に替える
function simplifyMesh(object) {
  if (!object.isMesh) return;
  const { map, color } = object.material;
  object.material = new THREE.MeshLambertMaterial({ map, color });
  object.castShadow = true;
  object.frustumCulled = false;
}
