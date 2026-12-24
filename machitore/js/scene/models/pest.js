// カラッポン：がま口の財布の形をしたおばけ。chibi・normal・giga の3段階で、大きさと色と顔が変わる
import * as THREE from 'three';
import { roundedBox, sphere } from '../shapes.js';

const LOOKS = {
  chibi: { scale: 0.62, color: 0x9fd0ff, brows: false, teeth: false },
  normal: { scale: 1, color: 0x8b5cf6, brows: true, teeth: false },
  giga: { scale: 2.1, color: 0xe2365a, brows: true, teeth: true },
};
const HALF_SPHERE = Math.PI / 2; // 球を上半分か下半分だけ作る角度
const BODY_Y = 1.05;
const HINGE_Z = 0.72; // 上あごは後ろの端を軸に開く。上あごの部品は、この分だけ前へずらす
const MOUTH_CLOSED = 0.12;

export function buildPest() {
  const materials = createMaterials();
  const upperJaw = buildUpperJaw(materials);
  const body = new THREE.Group();
  body.add(...buildLowerParts(materials), upperJaw.group);
  body.position.y = BODY_Y;
  body.traverse((object) => {
    if (object.isMesh) object.castShadow = true;
  });
  const group = new THREE.Group().add(body);

  // open は口の開き（0〜1）。targetOpen・targetScale へ、毎フレーム近づける
  const state = {
    open: MOUTH_CLOSED,
    targetOpen: MOUTH_CLOSED,
    scale: LOOKS.chibi.scale,
    targetScale: LOOKS.chibi.scale,
    time: Math.random() * 9,
    sleep: false,
    form: 'chibi',
  };
  const openMouthAfter = (ms, amount) => {
    setTimeout(() => {
      state.targetOpen = amount;
    }, ms);
  };
  return {
    group,
    st: state,
    form(form, now) {
      const look = LOOKS[form];
      state.form = form;
      state.targetScale = look.scale;
      if (now) state.scale = look.scale;
      materials.skin.color.set(look.color);
      for (const brow of upperJaw.brows) brow.visible = look.brows;
      for (const tooth of upperJaw.teeth) tooth.visible = look.teeth;
    },
    // 口を2回開け閉めする
    bite() {
      state.targetOpen = 1;
      openMouthAfter(260, 0.02);
      openMouthAfter(480, 0.85);
      openMouthAfter(700, MOUTH_CLOSED);
    },
    // baseScale：地図の縮尺
    update(dt, baseScale) {
      state.time += dt;
      state.open += (state.targetOpen - state.open) * Math.min(1, dt * 16);
      state.scale += (state.targetScale - state.scale) * Math.min(1, dt * 5);
      upperJaw.group.rotation.x = -state.open * 0.95;
      const bounce = Math.sin(state.time * (state.sleep ? 1.5 : 3.2));
      body.position.y = BODY_Y + (state.sleep ? 0 : Math.max(0, bounce) * 0.22);
      body.scale.set(1 + bounce * 0.03, 1 - bounce * 0.04, 1 + bounce * 0.03);
      body.rotation.z = Math.sin(state.time * 1.7) * 0.08;
      const isBlinking = state.sleep || state.time % 3.4 < 0.12;
      for (const eye of upperJaw.eyes) eye.scale.y = isBlinking ? 0.12 : 1;
      group.scale.setScalar(state.scale * baseScale);
    },
  };
}

const createMaterials = () => ({
  skin: new THREE.MeshLambertMaterial({ color: LOOKS.normal.color }),
  inner: new THREE.MeshLambertMaterial({ color: 0x3b1f5e, side: THREE.DoubleSide }),
  gold: new THREE.MeshLambertMaterial({ color: 0xffcf3f }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  black: new THREE.MeshBasicMaterial({ color: 0x1c1430 }),
  tongue: new THREE.MeshLambertMaterial({ color: 0xff6f91 }),
});

function placedMesh(geometry, material, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  return mesh;
}
// がま口の金具の輪
const rimMesh = (gold, z) =>
  placedMesh(new THREE.TorusGeometry(1, 0.075, 8, 28).rotateX(Math.PI / 2), gold, [0, 0, z], [1.08, 1, 0.86]);
// 口の中の面。facing が 1 なら下向き、-1 なら上向き
const mouthMesh = (inner, facing, z) =>
  placedMesh(new THREE.CircleGeometry(0.98, 24).rotateX((facing * Math.PI) / 2), inner, [0, 0, z], [1.06, 1, 0.84]);

function buildLowerParts({ skin, inner, gold, tongue }) {
  const lowerHalf = new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, HALF_SPHERE, HALF_SPHERE);
  const foot = (x) => placedMesh(sphere(0.26, 10, 8), gold, [x, -0.86, 0.18], [1, 0.55, 1.3]);
  const arm = (x) => {
    const mesh = placedMesh(sphere(0.2, 10, 8), skin, [x, -0.1, 0.35], [0.9, 1.5, 0.9]);
    mesh.rotation.z = x < 0 ? -0.7 : 0.7;
    return mesh;
  };
  return [
    placedMesh(lowerHalf, skin, [0, 0, 0], [1.08, 0.86, 0.86]),
    mouthMesh(inner, -1, 0),
    rimMesh(gold, 0),
    placedMesh(sphere(0.42, 12, 8), tongue, [0, 0.04, 0.42], [1, 0.28, 1.1]),
    foot(-0.4),
    foot(0.4),
    arm(-1.12),
    arm(1.12),
  ];
}

function buildUpperJaw({ skin, inner, gold, white, black }) {
  const upperHalf = new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, HALF_SPHERE);
  const eyes = [-0.36, 0.36].map((x) => {
    const eye = new THREE.Group().add(
      placedMesh(sphere(0.27, 14, 10), white, [0, 0, 0]),
      placedMesh(sphere(0.14, 10, 8), black, [0, 0, 0.18]),
      placedMesh(sphere(0.05, 6, 5), white, [0.05, 0.07, 0.29]),
    );
    eye.position.set(x, 0.44, 1.32);
    return eye;
  });
  const brows = [-0.36, 0.36].map((x) => {
    const brow = placedMesh(roundedBox(0.42, 0.1, 0.12, 0.04), black, [x, 0.76, 1.4]);
    brow.rotation.z = x < 0 ? -0.35 : 0.35;
    return brow;
  });
  const clasps = [-0.24, 0.24].map((x) => placedMesh(sphere(0.2, 12, 10), gold, [x, 0.92, HINGE_Z]));
  const teeth = [-0.5, -0.17, 0.17, 0.5].map((x) =>
    placedMesh(new THREE.ConeGeometry(0.12, 0.24, 6).rotateX(Math.PI), white, [
      x,
      -0.08,
      HINGE_Z + Math.sqrt(1 - x * x) * 0.78,
    ]),
  );
  const group = new THREE.Group().add(
    placedMesh(upperHalf, skin, [0, 0, HINGE_Z], [1.08, 0.82, 0.86]),
    mouthMesh(inner, 1, HINGE_Z),
    rimMesh(gold, HINGE_Z),
    ...eyes,
    ...brows,
    ...clasps,
    ...teeth,
  );
  group.position.z = -HINGE_Z;
  return { group, eyes, brows, teeth };
}
