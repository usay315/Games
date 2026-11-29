// 目印づくり：白い的の輪、縮んでくる黄色い輪、ジャストの金色の広がる輪、3つのレーン、サービスボックス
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
  const r = PL.sweetSpot;
  const target = flat(scene, new THREE.RingGeometry(r - 0.07, r + 0.07, 64), 0xffffff, 0.55, 0.021);   // 的（ここに重なったらポン）
  const approach = flat(scene, new THREE.RingGeometry(0.9, 1.0, 64), 0xffe14d, 0.95, 0.023);           // 縮んでくる輪（scale＝半径）
  const burst = flat(scene, new THREE.RingGeometry(0.85, 1.0, 64), 0xffc21a, 0.9, 0.025);              // ジャストで広がる輪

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

  return { target, approach, burst, boxHi, lanes };
}
