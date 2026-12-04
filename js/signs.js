// 目印づくり：白い的の輪、縮んでくる黄色い輪、ジャストの金色の広がる輪、3つのレーン（チャンスで金色に光る床だけ。文字は出さない）、サービスボックス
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

export function createSigns(scene) {
  const r = PL.sweetSpot;
  const target = flat(scene, new THREE.RingGeometry(r - 0.07, r + 0.07, 64), 0xffffff, 0.55, 0.021);   // 的（ここに重なったらポン）
  const approach = flat(scene, new THREE.RingGeometry(0.9, 1.0, 64), 0xffe14d, 0.95, 0.023);           // 縮んでくる輪（scale＝半径）
  const burst = flat(scene, new THREE.RingGeometry(0.85, 1.0, 64), 0xffc21a, 0.9, 0.025);              // ジャストで広がる輪

  const boxHi = flat(scene, new THREE.PlaneGeometry(HALF_W, CONFIG.court.serviceLine), 0xffef5a, 0.22, 0.012);

  const lanes = [-1, 0, 1].map((l, i) => {
    const m = flat(scene, new THREE.PlaneGeometry(LANE_X - 0.12, HALF_L - 1), 0xffffff, 0.05, 0.011);
    m.position.set(l * LANE_X, 0.011, -(HALF_L + 1) / 2);
    m.visible = true;
    return { l, m, flash: 0 };
  });

  return { target, approach, burst, boxHi, lanes };
}
