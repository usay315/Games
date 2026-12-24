// まちの店を全部そろえたプレイヤーの印。まちの上で回る、持ち主の色の星
import * as THREE from 'three';
import { PLAYER_COLORS } from '../characters.js';
import { directionAt, orientationMatrix, pointAbove } from './projection.js';
import { starGeometry } from './shapes.js';

const WHITE = new THREE.Color('#ffffff');

export function createTownStars({ game, state, board, scene, map, unit }) {
  const stars = new THREE.InstancedMesh(
    starGeometry(0.6, 0.27, 0.16),
    new THREE.MeshLambertMaterial({ emissive: 0x443300 }),
    board.townIds.length,
  );
  stars.frustumCulled = false;
  stars.count = 0;
  scene.add(stars);

  // 星のあるまちのマス
  let nodes = [];

  // 今の店の持ち主に合わせる
  function sync() {
    nodes = [];
    for (const townId of board.townIds) {
      const owner = state.players.findIndex((player) => game.isTownStar(townId, player.i));
      if (owner < 0) continue;
      stars.setColorAt(nodes.length, new THREE.Color(PLAYER_COLORS[owner]).lerp(WHITE, 0.15));
      nodes.push(board.towns[townId].node);
    }
    stars.count = nodes.length;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
  }

  const position = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  function update(time) {
    if (!nodes.length) return;
    nodes.forEach((node, i) => {
      const frame = map.nodeFrame[node];
      pointAbove(frame, (3.4 + Math.sin(time * 2 + i) * 0.2) * unit, position);
      directionAt(frame, time * 1.4 + i, facing);
      stars.setMatrixAt(i, orientationMatrix(position, frame.up, facing, unit, matrix));
    });
    stars.instanceMatrix.needsUpdate = true;
  }

  return { sync, update };
}
