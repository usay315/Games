// 体つきと、手づくりの骨。キャラの動きは、すべてこの骨の回転として計算する
import * as THREE from 'three';
import { CONFIG } from '../config.js';

// 体つき。head は頭、len は体の長さ、thick は太さ、eye は目の大きさ（倍率）。outline は輪郭線の太さ（m）、
// grad は陰影の段ごとの明るさ（0〜255）
export const STYLE = { head: 1.28, len: 0.9, thick: 1.18, eye: 1.2, outline: 0.013, grad: [140, 210, 255] };
// 頭の球の半径（m）。STYLE.head を掛ける前の値
export const HEAD_R = 0.19;

// キャラごとの体つき（倍率）。len は体の長さ、thick は体の太さと肩幅
export const bodySize = (p) => ({ len: STYLE.len * (p.height || 1), thick: STYLE.thick * (p.build || 1) });

// 骨の名前、親、親からの位置（m）。正面は -z、キャラの右手側が +x。
// r と l は右と左。UA は上腕、LA は前腕、H は手、UL は太もも、LL はすね、F は足。
// 長さと太さは、組み立てるときに STYLE とキャラの体格で伸び縮みさせる
const DEF = [
  ['hips', null, 0, 0.93, 0],
  ['spine', 'hips', 0, 0.1, 0],
  ['chest', 'spine', 0, 0.16, 0],
  ['neck', 'chest', 0, 0.2, 0],
  ['head', 'neck', 0, 0.09, 0],
  ['rUA', 'chest', 0.19, 0.13, 0],
  ['rLA', 'rUA', 0, -0.26, 0],
  ['rH', 'rLA', 0, -0.24, 0],
  ['lUA', 'chest', -0.19, 0.13, 0],
  ['lLA', 'lUA', 0, -0.26, 0],
  ['lH', 'lLA', 0, -0.24, 0],
  ['rUL', 'hips', 0.09, -0.05, 0],
  ['rLL', 'rUL', 0, -0.41, 0],
  ['rF', 'rLL', 0, -0.41, 0],
  ['lUL', 'hips', -0.09, -0.05, 0],
  ['lLL', 'lUL', 0, -0.41, 0],
  ['lF', 'lLL', 0, -0.41, 0],
];
export const BONE_NAMES = DEF.map(([name]) => name);

// 骨を作って root につける。返す bindPos は、組み立てたときの骨の位置（ワールド座標）
export function createSkeleton(root, p) {
  const { len, thick } = bodySize(p);
  const bones = {};
  for (const [name, parent, x, y, z] of DEF) {
    const bone = new THREE.Bone();
    bone.name = name;
    // 腰の高さは、脚の長さと足首の高さから決める
    if (name === 'hips') bone.position.set(0, (0.05 + 0.82) * len + 0.06 * thick, 0);
    else bone.position.set(x * thick, y * len, z);
    (parent ? bones[parent] : root).add(bone);
    bones[name] = bone;
  }
  if (p.body === 'ghost') {
    // おばけの腕は見えない。ラケットが体の後ろに隠れず横に浮くように、肩を広く、腕を長くする
    const { shoulder, arm } = CONFIG.models.ghost;
    for (const side of ['r', 'l']) {
      bones[`${side}UA`].position.x *= shoulder;
      bones[`${side}LA`].position.y *= arm;
      bones[`${side}H`].position.y *= arm;
    }
  }
  root.updateMatrixWorld(true);
  const bindPos = {};
  for (const name of BONE_NAMES) bindPos[name] = new THREE.Vector3().setFromMatrixPosition(bones[name].matrixWorld);
  return { bones, bindPos, skeleton: new THREE.Skeleton(BONE_NAMES.map((name) => bones[name])) };
}
