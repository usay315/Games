// 目印づくり：足元の輪、縮む輪、ここに立つマーク、3つのレーン、サービスボックス
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';

const PL = CONFIG.player;
export const LANE_X = (HALF_W * 2) / 3; // レーンのまん中の位置（左右）

function flat(scene, geo, color, opacity, y = 0.02) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.visible = false;
  scene.add(m);
  return m;
}

function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '900 88px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(29,42,58,0.9)';
  g.strokeText(text, 64, 68);
  g.fillStyle = '#ffffff';
  g.fillText(text, 64, 68);
  return new THREE.CanvasTexture(c);
}

export function createSigns(scene, labels) {
  const footOuter = flat(scene, new THREE.RingGeometry(PL.reach - 0.06, PL.reach, 48), 0xffffff, 0.3);
  const footJust = flat(scene, new THREE.RingGeometry(PL.sweetSpot - PL.justTol, PL.sweetSpot + PL.justTol, 48), 0x3dff8a, 0.25, 0.021);
  const approach = flat(scene, new THREE.RingGeometry(0.92, 1.0, 64), 0xffffff, 0.9, 0.023); // scale＝半径

  // ここに立つ（足あとマーク）
  const stand = new THREE.Group();
  const footMat = new THREE.MeshBasicMaterial({ color: 0x4dabff, transparent: true, opacity: 0.85, depthWrite: false });
  for (const x of [-0.13, 0.13]) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), footMat);
    f.scale.set(1, 1.7, 1);
    f.rotation.x = -Math.PI / 2;
    f.position.set(x, 0.025, x > 0 ? -0.05 : 0.05);
    stand.add(f);
  }
  const standRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.42, 32), footMat);
  standRing.rotation.x = -Math.PI / 2;
  standRing.position.y = 0.025;
  stand.add(standRing);
  stand.visible = false;
  scene.add(stand);

  // 足元の矢印（足あとの方向を指す）。グループを回して向きを変える
  const arrowShape = new THREE.Shape();
  [[0, 0.5], [0.3, 0.1], [0.12, 0.1], [0.12, -0.35], [-0.12, -0.35], [-0.12, 0.1], [-0.3, 0.1]].forEach(([x, y], i) => (i ? arrowShape.lineTo(x, y) : arrowShape.moveTo(x, y)));
  const arrowMesh = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), footMat);
  arrowMesh.rotation.x = -Math.PI / 2;
  arrowMesh.position.set(0, 0.03, -1.3);
  const standArrow = new THREE.Group();
  standArrow.add(arrowMesh);
  standArrow.visible = false;
  scene.add(standArrow);

  const boxHi = flat(scene, new THREE.PlaneGeometry(HALF_W, CONFIG.court.serviceLine), 0xffef5a, 0.22, 0.012);

  const lanes = [-1, 0, 1].map((l, i) => {
    const m = flat(scene, new THREE.PlaneGeometry(LANE_X - 0.12, HALF_L - 1), 0xffffff, 0.05, 0.011);
    m.position.set(l * LANE_X, 0.011, -(HALF_L + 1) / 2);
    m.visible = true;
    const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(labels[i]), transparent: true, depthTest: false }));
    lab.scale.setScalar(1.3);
    lab.position.set(l * LANE_X, 3.0, -HALF_L - 0.5);
    scene.add(lab);
    return { l, m, lab, flash: 0 };
  });

  return { footOuter, footJust, approach, stand, standArrow, boxHi, lanes };
}
