// 地球のまわりの大気の光と、背景の星
import * as THREE from 'three';
import { ATMOSPHERE_FRAGMENT_SHADER, ATMOSPHERE_VERTEX_SHADER } from './shaders.js';

const STAR_COUNT = 900;
const STAR_DISTANCE = 420;
const STAR_DEPTH = 160;

export function addSky({ projection, root }) {
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(projection.RAD * 1.13, 64, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
    }),
  );
  const starPositions = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const direction = new THREE.Vector3().randomDirection();
    starPositions.push(...direction.multiplyScalar(STAR_DISTANCE + Math.random() * STAR_DEPTH));
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85 }),
  );
  root.add(atmosphere, stars);
}
