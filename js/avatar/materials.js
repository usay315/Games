// 手づくりの体の材質と、部品を足す関数
import * as THREE from 'three';
import { STYLE } from './skeleton.js';

let shared = null;
// 全キャラで使い回す、陰影の段の絵 grad と、輪郭線の材質 outline。輪郭線は、裏面だけを少し膨らませて描く
export function toonMaterials() {
  if (shared) return shared;
  const grad = new THREE.DataTexture(new Uint8Array(STYLE.grad), STYLE.grad.length, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const outline = new THREE.MeshBasicMaterial({ color: 0x1d2a3a, side: THREE.BackSide });
  outline.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize(normal) * ${STYLE.outline.toFixed(4)};`,
    );
  };
  shared = { grad, outline };
  return shared;
}

// 段のついた陰影の材質
export const toon = (color, extra = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: toonMaterials().grad, ...extra });

// mesh と同じ形を、輪郭線の材質でもう1つ重ねる。骨入りのメッシュには skeleton も渡す
export function addOutline(mesh, skeleton) {
  const { outline } = toonMaterials();
  const line = skeleton ? new THREE.SkinnedMesh(mesh.geometry, outline) : new THREE.Mesh(mesh.geometry, outline);
  if (skeleton) {
    line.bind(skeleton, mesh.bindMatrix);
    line.frustumCulled = false;
  }
  line.position.copy(mesh.position);
  line.quaternion.copy(mesh.quaternion);
  line.scale.copy(mesh.scale);
  mesh.parent.add(line);
}

// 動かない部品を1つ足す。outlined が true なら輪郭線と影もつける。鼻などの小さな部品は、影が見えないので false にする
export function addPart(parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], outlined = true) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rot);
  mesh.castShadow = outlined;
  parent.add(mesh);
  if (outlined) addOutline(mesh);
  return mesh;
}

// 部品をまとめるグループを足す。scale は中の部品の大きさ
export function addGroup(parent, scale) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  parent.add(group);
  return group;
}
