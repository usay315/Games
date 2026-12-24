// canvas に描いた絵を、three.js のテクスチャにする
import * as THREE from 'three';

/** @param {(context: CanvasRenderingContext2D) => void} draw */
export function createCanvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
