// 季節に合わせて舞い落ちる、雪、花びら、落ち葉。日本の地図だけで出す
import * as THREE from 'three';

const SNOW = { color: '#ffffff', speed: 3.4, size: 1 };
const PETALS = { color: '#ffb3cf', speed: 2.2, size: 1.1 };
const LEAVES = { color: '#ff9a3d', speed: 2.4, size: 1.2 };
// 舞うものがない月は書かない
const BY_MONTH = { 12: SNOW, 1: SNOW, 2: SNOW, 3: PETALS, 4: PETALS, 10: LEAVES, 11: LEAVES };

// 落ちはじめる高さ。ここから 0 まで落ちたら、上から落としなおす
const FALL_HEIGHT = 30;

export function createSeasonWeather({ scene, low, isGlobe }, cameraControl) {
  const count = low ? 40 : 130;
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.3, 0.3),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    count,
  );
  // 1枚ごとの、カメラのまわりでの場所（x・y・z は 0〜1）と、揺れのずれ
  const flakes = Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: Math.random(),
    phase: Math.random() * 6,
  }));
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  let kind = null;

  function setMonth(month) {
    kind = (!isGlobe && BY_MONTH[month]) || null;
    mesh.count = kind ? count : 0;
    if (kind) mesh.material.color.set(kind.color);
  }

  const position = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  // カメラの近くだけに降らせる。範囲と大きさは、カメラの距離に合わせる
  function update(time) {
    if (!kind) return;
    const { center, distance } = cameraControl;
    const width = distance * 1.5;
    scale.setScalar(kind.size * distance * 0.016);
    flakes.forEach(({ x, y, z, phase }, i) => {
      const fallen = y * FALL_HEIGHT - time * kind.speed * (0.7 + phase * 0.08);
      const height = ((fallen % FALL_HEIGHT) + FALL_HEIGHT) % FALL_HEIGHT;
      const drift = Math.sin(time * 0.5 + phase) * 0.03;
      position.set(
        center.x + (((x + drift) % 1) - 0.5) * width,
        height * distance * 0.028,
        center.z + (z - 0.5) * width,
      );
      quaternion.setFromEuler(rotation.set(time * 1.3 + phase, time + phase, 0));
      mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { setMonth, update };
}
