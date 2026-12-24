// さいころ。地図の手前に重ねて描くため、別のシーンとカメラを持つ
import * as THREE from 'three';
import { easeOut } from './animation.js';
import { disposeObjects } from './dispose.js';
import { DIE_ROTATIONS, buildDie } from './models/dice.js';

const { clamp } = THREE.MathUtils;

// 個数ごとのさいころの大きさ。多いほど小さくして、画面に収める
function dieSize(count) {
  if (count === 1) return 1.8;
  return count <= 3 ? 1.45 : 1.15;
}

// skin はさいころの色（models/dice.js の buildDie に渡す）
export function createDice({ renderer, animation }, skin) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.z = 13;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8e4ff, 2.5));
  const light = new THREE.DirectionalLight(0xffffff, 1.6);
  light.position.set(-3, 6, 8);
  scene.add(light);

  const dice = [];
  let isVisible = false;

  // values の目が出るように投げる。止まったところで onLand() を呼ぶ
  async function roll(values, onLand) {
    isVisible = true;
    while (dice.length < values.length) {
      const die = buildDie(skin);
      scene.add(die);
      dice.push(die);
    }
    const count = values.length;
    dice.forEach((die, i) => {
      die.visible = i < count;
    });
    const size = dieSize(count);
    const throws = values.map((value, i) => ({
      die: dice[i],
      face: DIE_ROTATIONS[value],
      spinX: 5 + Math.random() * 6,
      spinY: 4 + Math.random() * 7,
      x: (i - (count - 1) / 2) * size * 1.35,
      delay: i * 0.03,
    }));
    await animation.tween(
      640,
      (t) => {
        for (const item of throws) tumble(item, size, clamp(t * 1.12 - item.delay, 0, 1));
      },
      easeOut(2.2),
    );
    onLand?.();
    // 止まったあと、一度だけふくらむ
    await animation.tween(140, (t) => {
      for (const { die } of throws) die.scale.setScalar(size * (1 + Math.sin(t * Math.PI) * 0.18));
    });
  }

  // 投げている途中の1こを置く。t が 1 のとき、face の向きで止まる
  function tumble({ die, face, spinX, spinY, x }, size, t) {
    const remaining = 1 - t;
    const bounce = Math.abs(Math.cos(t * Math.PI * 2.5)) * remaining * 3.4;
    die.position.set(x * (0.6 + t * 0.4), 0.7 + bounce, 0);
    die.scale.setScalar(size * (0.5 + 0.5 * t));
    die.rotation.set(face[0] + remaining * spinX * 2, face[1] + remaining * spinY * 2, remaining * 5);
  }

  async function hide() {
    await animation.tween(160, (t) => {
      dice.forEach((die) => die.scale.setScalar(Math.max(0.001, 1.6 * (1 - t))));
    });
    isVisible = false;
  }

  return {
    roll,
    hide,
    isVisible: () => isVisible,
    // 縦長の画面では、さいころがはみ出さないように離れる
    resize(aspect, isPortrait) {
      camera.aspect = aspect;
      camera.position.z = isPortrait ? 19 : 13;
      camera.updateProjectionMatrix();
    },
    // 地図を描いたあとに呼ぶ
    draw() {
      if (!isVisible) return;
      renderer.clearDepth();
      renderer.render(scene, camera);
    },
    dispose: () => disposeObjects(scene),
  };
}
