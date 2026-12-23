// ラケット。手の骨につける。素材（GLB）が読めていればそれを使い、なければ手づくりの形にする
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { addPart, toon } from './materials.js';

const ONE = [1, 1, 1];
const NO_TURN = [0, 0, 0];

// ラケットの GLB（素材 prop.racket）。js/game/roster.js が読みこんで渡す。null なら手づくりのラケットを使う。
// 原点はグリップの端、頭は -Y、面は Z を向く。ガットはない。この向きは tools/pipeline の optimize.align でそろえている
let model = null;
export function setRacketModel(m) {
  model = m?.gltf?.scene || m?.scene || m || null;
}

// ラケットを作って handBone につける。
//   group    ラケット全体
//   setColor ギアの色をかける
//   head     頭の中心の高さ cy と、高さの半分 b（m）
//   tip・throat・sweetSpot   位置を知るための目印。頭の先と、のどの間に光の帯（js/effects.js）を出す。
//                            芯は、腕を伸ばすときにボールへ合わせる点
export function createRacket(p, handBone) {
  const group = new THREE.Group();
  group.rotation.y = Math.PI / 2;
  handBone.add(group);
  const { frames, head } = model ? addModelRacket(group, p) : addHandmadeRacket(group, p);
  const tip = new THREE.Object3D();
  const throat = new THREE.Object3D();
  const sweetSpot = new THREE.Object3D();
  tip.position.set(0, head.cy - head.b, 0);
  throat.position.set(0, head.cy + head.b * 0.6, 0);
  sweetSpot.position.set(0, head.cy, 0);
  group.add(tip, throat, sweetSpot);
  // 頭の大きいキャラなので、本物の割合だとラケットが小さく見える。グリップを中心に大きくする
  group.scale.setScalar(CONFIG.anim.racketScale);
  return { group, setColor: createPainter(frames, p.racket ?? 0xffffff), head, tip, throat, sweetSpot };
}

// フレームの色を変える関数を返す。color を省くと、もとの色にもどす。
// ゴールドなどの色ちがいのキャラは、js/variants.js が材質を入れかえて、ラケットも同じ色にする。
// ギアの色はその材質では見えないので、色をかけるときだけ、もとの材質にもどす
function createPainter(frames, baseColor) {
  const parts = frames.map((mesh) => ({ mesh, plain: mesh.material, variant: null }));
  return (color) => {
    for (const part of parts) {
      if (part.mesh.material !== part.plain) part.variant = part.mesh.material;
      part.plain.color.set(color ?? baseColor);
      part.mesh.material = color == null && part.variant ? part.variant : part.plain;
    }
  };
}

// 白いフレームにキャラの色をかける。黒いグリップは、色をかけても黒いまま。ガットは別に足す
function addModelRacket(group, p) {
  const scene = model.clone(true);
  const frames = [];
  // a と b は頭の横と縦の半径（m）、k はそのうちガットを張る割合
  let head = { cy: -0.415, a: 0.154, b: 0.185, k: 0.9 };
  scene.traverse((o) => {
    if (o.userData?.racketHead) head = o.userData.racketHead;
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.color.set(p.racket ?? 0xffffff);
    frames.push(o);
    o.castShadow = true;
  });
  group.add(scene);
  addStrings(group, 1, [0, head.cy, 0], [head.a * head.k, head.b * head.k, 1]);
  return { frames, head };
}

function addHandmadeRacket(group, p) {
  addPart(group, new THREE.CylinderGeometry(0.017, 0.016, 0.2, 10), toon(0x2b2b33), [0, -0.12, 0]);
  const frame = toon(p.racket);
  const throats = [-1, 1].map((s) => {
    const shape = new THREE.CylinderGeometry(0.009, 0.009, 0.13, 6);
    return addPart(group, shape, frame, [s * 0.03, -0.27, 0], ONE, [0, 0, s * 0.3], false);
  });
  const ring = addPart(group, new THREE.TorusGeometry(0.112, 0.012, 8, 32), frame, [0, -0.46, 0], [1, 1.28, 1]);
  addStrings(group, 0.108, [0, -0.46, 0], [1, 1.28, 1]);
  return { frames: [...throats, ring], head: { cy: -0.46, b: 0.143 } };
}

function addStrings(group, radius, pos, scale) {
  addPart(
    group,
    new THREE.CircleGeometry(radius, 28),
    new THREE.MeshBasicMaterial({
      map: stringsTexture(),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    pos,
    scale,
    NO_TURN,
    false,
  );
}

// ガットの格子の絵。すべてのラケットで1枚を使い回す
let strings = null;
function stringsTexture() {
  if (strings) return strings;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 1.5;
  for (let i = 4; i < 64; i += 7) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 64);
    g.moveTo(0, i);
    g.lineTo(64, i);
    g.stroke();
  }
  strings = new THREE.CanvasTexture(canvas);
  return strings;
}

// ボールが当たったときのラケットの震え（CONFIG.hitFeel）。面の横の軸で小さく回し、だんだん弱める。
// 当たった瞬間が一番大きいので、ヒットストップの間は、しなった形で止まって見える
export function createRacketShake(racket) {
  const rest = racket.quaternion.clone();
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0, 0);
  let angle = 0;
  let t = 0;
  return {
    // amount は一番しなる角度（ラジアン）
    start(amount) {
      angle = amount;
      t = 0;
    },
    update(dt) {
      if (angle <= 0) return;
      const { flexDecay, flexHz } = CONFIG.hitFeel;
      t += dt;
      const k = Math.exp(-t / flexDecay);
      if (k < 0.03) {
        angle = 0;
        racket.quaternion.copy(rest);
        return;
      }
      turn.setFromAxisAngle(axis, angle * k * Math.cos(Math.PI * 2 * flexHz * t));
      racket.quaternion.copy(rest).multiply(turn);
    },
  };
}
