// 飛びちる粒。コイン、紙ふぶき、湯気など、色を変えて使い回す
import * as THREE from 'three';

const { clamp } = THREE.MathUtils;

export const CONFETTI_COLORS = ['#ff4f9a', '#ffd23f', '#6ff7ff', '#8fe04a', '#ff7a3d', '#b89cff'];
const COIN_COLORS = ['#ffd23f', '#ffb52e'];
const GRAVITY = 20;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export function createParticles({ scene, unit, low }) {
  // 同時に出せる数。足りなくなったら、古い粒から使い回す
  const max = low ? 90 : 240;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 0.34, 0.05),
    new THREE.MeshLambertMaterial({ emissive: 0x222222 }),
    max,
  );
  mesh.frustumCulled = false;
  scene.add(mesh);

  // age は出てからの秒数、life は消えるまでの秒数
  const particles = Array.from({ length: max }, () => ({
    isActive: false,
    age: 0,
    life: 1,
    pos: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    up: new THREE.Vector3(),
    spin: 0,
    size: 1,
  }));
  particles.forEach((_, i) => mesh.setMatrixAt(i, HIDDEN));
  let nextIndex = 0;

  // frame の場所から count 個を噴き上げる。speed は飛び出す速さ、life は消えるまでの秒数、
  // h は飛び出す高さ。speed と h には unit を掛ける
  function spray(frame, count, { colors = COIN_COLORS, speed = 9, life = 1.1, size = 1, h = 1.2 } = {}) {
    for (let i = 0; i < count; i++) {
      const particle = particles[nextIndex];
      particle.isActive = true;
      particle.age = 0;
      particle.life = life * (0.7 + Math.random() * 0.6);
      particle.up.copy(frame.up);
      particle.pos.copy(frame.p).addScaledVector(frame.up, h * unit);
      const angle = Math.random() * 6.3;
      const spread = Math.random() * speed * 0.55;
      particle.velocity
        .copy(frame.up)
        .multiplyScalar(speed * (0.6 + Math.random() * 0.6))
        .addScaledVector(frame.east, Math.cos(angle) * spread)
        .addScaledVector(frame.north, Math.sin(angle) * spread)
        .multiplyScalar(unit);
      particle.spin = Math.random() * 6;
      particle.size = size * unit * (0.7 + Math.random() * 0.6);
      mesh.setColorAt(nextIndex, new THREE.Color(colors[i % colors.length]));
      nextIndex = (nextIndex + 1) % max;
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  function update(dt) {
    particles.forEach((particle, i) => {
      if (!particle.isActive) return;
      if (particle.age >= particle.life) {
        particle.isActive = false;
        mesh.setMatrixAt(i, HIDDEN);
        return;
      }
      particle.age += dt;
      particle.velocity.addScaledVector(particle.up, -GRAVITY * unit * dt);
      particle.pos.addScaledVector(particle.velocity, dt);
      const { age, spin } = particle;
      quaternion.setFromEuler(rotation.set(age * 9 + spin, age * 7, spin));
      // 消える前の 0.25 秒で小さくする
      scale.setScalar(particle.size * clamp((particle.life - age) * 4, 0, 1));
      mesh.setMatrixAt(i, matrix.compose(particle.pos, quaternion, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { spray, update };
}
