// コートに置く目印のメッシュを作る。光らせたり縮めたりするのは js/game/just-timing.js の updateSigns
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';

// 左右のレーンの中心の x（m）。相手コートの幅を3等分している
export const LANE_X = (HALF_W * 2) / 3;

// 地面に寝かせた半透明の面。重なってもちらつかないように、y を少しずつ変えて置く
function flat(scene, geo, color, opacity, y = 0.02) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.visible = false;
  scene.add(m);
  return m;
}

export function createSigns(scene) {
  const r = CONFIG.player.sweetSpot;
  const target = flat(scene, new THREE.RingGeometry(r - 0.07, r + 0.07, 64), 0xffffff, 0.55, 0.021); // 打ちごろの距離を示す白い輪
  const approach = flat(scene, new THREE.RingGeometry(0.9, 1.0, 64), 0xffe14d, 0.95, 0.023); // 縮んで白い輪に重なる。scale が半径
  const burst = flat(scene, new THREE.RingGeometry(0.85, 1.0, 64), 0xffc21a, 0.9, 0.025); // ジャストのときに広がる輪

  // サーブを入れるサービスボックス
  const boxHi = flat(scene, new THREE.PlaneGeometry(HALF_W, CONFIG.court.serviceLine), 0xffef5a, 0.22, 0.012);

  // 相手コートの左・中央・右のレーン。チャンスのときに金色に光る。flash は、打った直後の光の残り（1〜0）
  const lanes = [-1, 0, 1].map((side) => {
    const mesh = flat(scene, new THREE.PlaneGeometry(LANE_X - 0.12, HALF_L - 1), 0xffffff, 0.05, 0.011);
    mesh.position.set(side * LANE_X, 0.011, -(HALF_L + 1) / 2);
    mesh.visible = true;
    return { side, mesh, flash: 0 };
  });

  return { target, approach, burst, boxHi, lanes };
}
