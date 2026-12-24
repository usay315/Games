// 空の色、もや、光と影
import * as THREE from 'three';

const { clamp } = THREE.MathUtils;

export function createLighting({ scene, renderer, low, isGlobe, projection }) {
  scene.background = new THREE.Color(isGlobe ? '#0b1a3f' : '#bfe9fb');
  if (!isGlobe) scene.fog = new THREE.Fog('#bfe9fb', 150, 420);
  const sky = new THREE.HemisphereLight(0xffffff, isGlobe ? 0x9fb4d8 : 0xbfd9c4, 2.0);
  const sun = new THREE.DirectionalLight(0xfff2d9, 2.1);
  scene.add(sky, sun, sun.target);
  if (!low) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 });
  }

  // カメラが見ている所に、光と影の範囲、もやの濃さを合わせる。axes は見ている所の向き、distance はカメラの距離
  function follow(center, axes, distance) {
    if (scene.fog) {
      scene.fog.near = distance * 1.7 + 40;
      scene.fog.far = distance * 4.2 + 160;
    }
    sun.position
      .copy(center)
      .addScaledVector(axes.up, 70)
      .addScaledVector(axes.east, -38)
      .addScaledVector(axes.north, 26);
    sun.target.position.copy(center);
    if (!low) fitShadowRange(clamp(distance * 0.95, 22, 120));
  }

  // 影の範囲を少しずつ変えると影のふちがちらつくので、差が大きくなったときだけ変える
  function fitShadowRange(size) {
    const range = sun.shadow.camera;
    if (Math.abs(range.right - size) <= size * 0.12) return;
    range.left = -size;
    range.right = size;
    range.top = size;
    range.bottom = -size;
    range.updateProjectionMatrix();
  }

  // 地図の全体を見ているときに影を消す、小さいもの（木、店、名所）
  const smallCasters = [];
  let isSmallShadowOn = true;
  // シーンの中から、影を消してよい小さいものを集める。materials は InstancedMesh のほかに対象にする材質
  function collectSmallCasters(materials) {
    scene.traverse((object) => {
      if (object.castShadow && (object.isInstancedMesh || materials.includes(object.material))) {
        smallCasters.push(object);
      }
    });
  }

  let framesDrawn = 0;
  // 描く直前に呼ぶ。止まっているものが多いので、影は2フレームに1回だけ描きなおす
  function updateShadows(distance) {
    // 境目で何度も切りかわらないように、消す距離より近づいてから戻す
    const isNear = distance <= projection.view.all * (isSmallShadowOn ? 0.68 : 0.6);
    if (isNear !== isSmallShadowOn) {
      isSmallShadowOn = isNear;
      for (const object of smallCasters) object.castShadow = isNear;
    }
    if (!low && framesDrawn++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
  }

  return { sun, follow, collectSmallCasters, updateShadows };
}
