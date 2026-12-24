// 目的地の旗と、目的地を決めるルーレットの光
import * as THREE from 'three';
import { buildFlag } from './models/props.js';
import { orientationMatrix, pointAbove } from './projection.js';

const { clamp } = THREE.MathUtils;

export function createGoalFlag({ game, state, scene, map, unit }) {
  const flag = buildFlag();
  flag.group.visible = false;
  flag.group.matrixAutoUpdate = false;
  scene.add(flag.group);

  return {
    // 今の目的地に立てる。目的地がまだ秘密のあいだは隠す
    sync() {
      flag.group.visible = game.goalKnown();
      if (!flag.group.visible) return;
      const { p, up, north } = map.nodeFrame[state.goal];
      const position = p.clone().addScaledVector(north, 0.7 * unit);
      orientationMatrix(position, up, north.clone().negate(), unit, flag.group.matrix);
    },
    update(time) {
      if (flag.group.visible) flag.update(time);
    },
  };
}

// まちを順に照らす輪と、まっすぐ立つ光の柱
export function createGoalRoulette({ scene, map, unit, animation }, cameraControl) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.5, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xffe14d,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    }),
  );
  ring.renderOrder = 19;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 1.1, 9, 12, 1, true).translate(0, 4.5, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfff3a0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  for (const mesh of [ring, beam]) {
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }

  function placeLight(node, isLast) {
    const frame = map.nodeFrame[node];
    // 遠くから見ているときも目立つように、カメラの距離に合わせて大きくする
    const size = unit * clamp(cameraControl.distance / 46, 1, 3.4);
    const position = pointAbove(frame, 0.4 * unit, new THREE.Vector3());
    orientationMatrix(position, frame.up, frame.north, size * (isLast ? 1.35 : 1), ring.matrix);
    orientationMatrix(frame.p, frame.up, frame.north, [size, size * 0.8, size], beam.matrix);
  }

  // nodes のまちを順に照らし、だんだん遅くして goal で止める。
  // 1つ照らすたびに onLight(何番目か, 最後か) を呼ぶ
  return async function spin(goal, nodes, onLight) {
    ring.visible = true;
    beam.visible = true;
    const sequence = [...nodes, goal];
    for (const [i, node] of sequence.entries()) {
      const isLast = i === sequence.length - 1;
      placeLight(node, isLast);
      onLight?.(i, isLast);
      await animation.wait(60 + 260 * (i / sequence.length) ** 3);
    }
    await animation.wait(180);
    ring.visible = false;
    beam.visible = false;
  };
}
