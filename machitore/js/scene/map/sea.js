// 海面。日本は平らな面、世界は球
import * as THREE from 'three';
import { SEA_FRAGMENT_SHADER, SEA_VERTEX_SHADER, shaderDefines } from './shaders.js';
import { addMesh } from './ribbon.js';

const PLANE_SIZE = 1400;

export function createSea({ projection, sphere, root, time }) {
  const uniforms = {
    uTime: time,
    uDeepColor: { value: new THREE.Color('#2f9fe8') },
    uShallowColor: { value: new THREE.Color('#5fd0f2') },
    uHorizonColor: { value: new THREE.Color('#bfe9fb') },
    uCameraPosition: { value: new THREE.Vector3() },
    uFar: { value: 200 },
  };
  const material = new THREE.ShaderMaterial({
    defines: shaderDefines(sphere),
    uniforms,
    vertexShader: SEA_VERTEX_SHADER,
    fragmentShader: SEA_FRAGMENT_SHADER,
  });
  const geometry = sphere
    ? new THREE.SphereGeometry(projection.RAD, 96, 64)
    : new THREE.PlaneGeometry(PLANE_SIZE, PLANE_SIZE).rotateX(-Math.PI / 2);
  addMesh(root, geometry, material, -5);
  return {
    deepColor: uniforms.uDeepColor.value,
    shallowColor: uniforms.uShallowColor.value,
    update(cameraPosition, cameraDistance) {
      uniforms.uCameraPosition.value.copy(cameraPosition);
      uniforms.uFar.value = Math.max(190, cameraDistance * 2.2);
    },
  };
}
