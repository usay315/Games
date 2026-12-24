// さいころと、出た目を手前に向ける回転
import * as THREE from 'three';
import { createCanvasTexture } from '../canvas-texture.js';
import { roundedBox } from '../shapes.js';

const FACE_SIZE = 128;
const FULL_CIRCLE = Math.PI * 2;
// 目の数ごとの、点の中心の位置
const DOTS = {
  1: [[64, 64]],
  2: [
    [36, 36],
    [92, 92],
  ],
  3: [
    [32, 32],
    [64, 64],
    [96, 96],
  ],
  4: [
    [36, 36],
    [92, 36],
    [36, 92],
    [92, 92],
  ],
  5: [
    [34, 34],
    [94, 34],
    [64, 64],
    [34, 94],
    [94, 94],
  ],
  6: [
    [38, 30],
    [38, 64],
    [38, 98],
    [90, 30],
    [90, 64],
    [90, 98],
  ],
};
// 面の並びは three.js の +x・-x・+y・-y・+z・-z。向かい合う面の和は7
const FACE_VALUES = [3, 4, 1, 6, 2, 5];

const faceTexture = (value, { bg = '#fffdf6', dot = '#22304f', one = '#ff4d5e' }) =>
  createCanvasTexture(FACE_SIZE, FACE_SIZE, (context) => {
    context.fillStyle = bg;
    context.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
    context.fillStyle = value === 1 ? one : dot;
    for (const [x, y] of DOTS[value]) {
      context.beginPath();
      context.arc(x, y, value === 1 ? 24 : 14, 0, FULL_CIRCLE);
      context.fill();
    }
  });

/** @param {{ bg?: string, dot?: string, one?: string } | null} skin 着せかえの色：地、点、1の目の点 */
export function buildDie(skin = null) {
  const materials = FACE_VALUES.map((value) => new THREE.MeshLambertMaterial({ map: faceTexture(value, skin ?? {}) }));
  return new THREE.Mesh(roundedBox(1, 1, 1, 0.14, 4), materials);
}

// 目がカメラの側（+z）を向く回転（ラジアン）
export const DIE_ROTATIONS = {
  2: [0, 0, 0],
  5: [0, Math.PI, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
  1: [Math.PI / 2, 0, 0],
  6: [-Math.PI / 2, 0, 0],
};
