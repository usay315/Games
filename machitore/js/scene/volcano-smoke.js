// 火山のランドマークの上に出るけむり
import * as THREE from 'three';
import { SMOKE_POINTS } from './landmarks.js';
import { orientationMatrix } from './projection.js';

const PUFFS = 7;

// 火山がない地図では null を返す
export function createVolcanoSmoke({ scene }, landmarks) {
  const volcano = landmarks.find((landmark) => SMOKE_POINTS[landmark.town]);
  if (!volcano) return null;

  const puffs = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.34, 1),
    new THREE.MeshLambertMaterial({ color: 0xf1eeec, flatShading: true }),
    PUFFS,
  );
  puffs.frustumCulled = false;
  scene.add(puffs);

  const { frame, scale } = volcano;
  // けむりの出る所。ランドマークの大きさに対する割合
  const [ventX, ventY] = SMOKE_POINTS[volcano.town];
  const position = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  let time = 0;

  function update(dt) {
    time += dt * 0.16;
    for (let i = 0; i < PUFFS; i++) {
      // 出てから消えるまでの進み具合。出るときに広がり、消えるときに縮む
      const age = (time + i / PUFFS) % 1;
      const size = scale * (0.35 + age * 1.25) * Math.min(1, age * 7) * Math.min(1, (1 - age) * 3.2);
      position
        .copy(frame.p)
        .addScaledVector(frame.up, scale * (ventY + age * 2.1))
        .addScaledVector(frame.north, scale * ventY * 0.2)
        .addScaledVector(frame.east, scale * (ventX + age * age * 1.5 + Math.sin(i * 2.4) * 0.09));
      puffs.setMatrixAt(i, orientationMatrix(position, frame.up, frame.north, Math.max(0.0001, size), matrix));
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  return { update };
}
