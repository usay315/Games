// マスに落ちているお金の袋
import * as THREE from 'three';
import { moneyBagGeometry } from './models/props.js';
import { directionAt, orientationMatrix, pointAbove } from './projection.js';

const MAX_BAGS = 80;

export function createMoneyBags({ state, scene, map, unit }) {
  const bags = new THREE.InstancedMesh(
    moneyBagGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAX_BAGS,
  );
  bags.count = 0;
  bags.frustumCulled = false;
  bags.castShadow = true;
  scene.add(bags);

  // 袋のあるマス
  let nodes = [];

  const position = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  return {
    // 対戦の状態に合わせる
    sync() {
      nodes = Object.keys(state.drops).map(Number).slice(0, MAX_BAGS);
      bags.count = nodes.length;
    },
    has: (node) => nodes.includes(node),
    // 回しながら、小さく跳ねさせる
    update(time) {
      if (!nodes.length) return;
      nodes.forEach((node, i) => {
        const frame = map.nodeFrame[node];
        pointAbove(frame, (0.5 + Math.abs(Math.sin(time * 2.4 + i)) * 0.35) * unit, position);
        directionAt(frame, time * 1.8 + i, facing);
        bags.setMatrixAt(i, orientationMatrix(position, frame.up, facing, unit * 1.25, matrix));
      });
      bags.instanceMatrix.needsUpdate = true;
    },
  };
}
