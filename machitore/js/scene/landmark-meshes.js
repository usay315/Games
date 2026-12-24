// ランドマークの3D。つながる店に持ち主がいると、足もとの輪がその色になる
import * as THREE from 'three';
import { PLAYER_COLORS } from '../characters.js';
import { linear } from './animation.js';
import { landmarkGeometry, landmarkMaterial } from './landmarks.js';
import { orientationMatrix } from './projection.js';

const material = landmarkMaterial(0.34);
const ringGeometry = new THREE.TorusGeometry(1.92, 0.1, 6, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0);

export function createLandmarkMeshes({ state, board, scene, map, isGlobe, unit, animation }, cameraControl) {
  // 上から見ても正面が分かるように、上のほうを少し奥へずらす
  const lean = new THREE.Matrix4().makeShear(0, 0, 0, isGlobe ? -0.42 : -0.2, 0, 0);

  // stretch は縦の伸びちぢみ。1 がふつうの形で、縦に伸びた分だけ横を細くする
  function place(landmark, stretch = 1) {
    const { p, up, north } = landmark.frame;
    const height = landmark.scale * stretch;
    const width = landmark.scale * (2 - stretch) ** 0.5;
    orientationMatrix(p, up, north.clone().negate(), [width, height, width], landmark.mesh.matrix).multiply(lean);
  }

  const landmarks = map.marks.map((mark) => {
    const mesh = new THREE.Mesh(landmarkGeometry(mark.town), material);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshLambertMaterial({ color: 0xffffff }));
    ring.matrixAutoUpdate = false;
    ring.visible = false;
    scene.add(mesh, ring);
    const landmark = {
      ...mark,
      mesh,
      ring,
      scale: unit * (isGlobe ? 1.55 : 1.05) * (mark.size || 1),
      // つながる店の番号。店がないまちでは -1
      shopId: board.nodes[mark.node].shops[mark.shop] ?? -1,
    };
    place(landmark);
    orientationMatrix(mark.frame.p, mark.frame.up, mark.frame.north, landmark.scale, ring.matrix);
    return landmark;
  });

  // 足もとの輪を、今の店の持ち主に合わせる
  function syncOwners() {
    for (const { shopId, ring } of landmarks) {
      const owner = shopId >= 0 ? state.shops[shopId].o : -1;
      ring.visible = owner >= 0;
      if (owner >= 0) ring.material.color.set(PLAYER_COLORS[owner]);
    }
  }

  async function bounce(landmark) {
    await animation.tween(700, (t) => place(landmark, 1 + Math.sin(t * Math.PI * 3) * 0.16 * (1 - t)), linear);
    place(landmark);
  }

  return {
    landmarks,
    material,
    syncOwners,
    bounce,
    landmarkOf: (townId) => landmarks.find((landmark) => landmark.town === townId) || null,
    landmarkOfShop: (shopId) => landmarks.find((landmark) => landmark.shopId === shopId) || null,
    // 画面の点(x, y)の近くにあるランドマーク。なければ null
    landmarkAt: (x, y, maxDistance = 44) =>
      cameraControl.pickClosest(x, y, landmarks, (landmark) => cameraControl.project(landmark.frame, 1), maxDistance),
  };
}
