// 手づくりの体の、手・靴・服の飾り・小物
import * as THREE from 'three';
import { addGroup, addPart, toon } from './materials.js';
import { HEAD_R, bodySize } from './skeleton.js';

const ONE = [1, 1, 1];
const NO_TURN = [0, 0, 0];
const LYING = [Math.PI / 2, 0, 0]; // 縦の部品を前後に寝かせる
const UP = new THREE.Vector3(0, 1, 0);

// 手・靴・リストバンド・襟・スカートを足す。おばけには手と靴がないので、スカートと小物だけにする。
// parts は createHead（js/avatar/head.js）が返す頭のグループと、肌と差し色の材質
export function addOutfit(p, bones, parts) {
  const { len, thick } = bodySize(p);
  const ghost = p.body === 'ghost';
  if (!ghost) {
    for (const side of ['r', 'l']) {
      const s = side === 'r' ? 1 : -1;
      addHand(addGroup(bones[`${side}H`], thick), s, parts.skin);
      addShoe(addGroup(bones[`${side}F`], thick), s, p);
    }
    // リストバンド
    addPart(
      addGroup(bones.rLA, thick),
      new THREE.TorusGeometry(0.039, 0.014, 8, 18),
      toon(p.band),
      [0, (-0.2 * len) / thick, 0],
      ONE,
      LYING,
      false,
    );
  }
  const chest = addGroup(bones.chest, thick);
  // 首のつけねの高さ
  const neckY = (0.2 * len) / thick;
  if (!ghost) {
    // 襟
    addPart(
      chest,
      new THREE.TorusGeometry(0.068, 0.016, 8, 20),
      parts.accent,
      [0, neckY, 0],
      [1, 0.8, 1],
      LYING,
      false,
    );
  }
  if (p.skirt) {
    addPart(
      bones.hips,
      new THREE.CylinderGeometry(0.155 * thick, 0.23 * thick, 0.2 * len, 24, 1, true),
      toon(p.bottoms, { side: THREE.DoubleSide }),
      [0, -0.09 * len, 0],
      [1, 1, 0.8],
    );
  }
  addExtras(p, bones, parts.head, chest, neckY);
}

// 手のひらと親指。s は右手なら 1、左手なら -1
function addHand(hand, s, skin) {
  addPart(hand, new THREE.SphereGeometry(0.046, 14, 10), skin, [0, -0.045, 0], [0.75, 1.1, 0.55]);
  addPart(hand, new THREE.SphereGeometry(0.018, 8, 6), skin, [-s * 0.028, -0.03, -0.022], [1, 1.4, 1], NO_TURN, false);
}

// 靴の本体、底、外側の線
function addShoe(foot, s, p) {
  const mat = toon(p.shoes);
  const lineMat = toon(p.shoeAccent);
  addPart(foot, new THREE.CapsuleGeometry(0.046, 0.13, 4, 12), mat, [0, -0.012, -0.045], [1.05, 0.75, 1], LYING);
  addPart(
    foot,
    new THREE.CapsuleGeometry(0.044, 0.13, 4, 12),
    toon(0x3a3f4a),
    [0, -0.04, -0.045],
    [1.1, 0.3, 1.04],
    LYING,
    false,
  );
  addPart(foot, new THREE.CapsuleGeometry(0.012, 0.08, 4, 8), lineMat, [s * 0.046, -0.005, -0.04], ONE, LYING, false);
}

// ---------- 小物（js/characters.js の extras） ----------

// head の中では、頭の中心が [0, 0.15, 0]、半径が HEAD_R。chest は胸のグループ、neckY はその中での首のつけねの高さ
function addExtras(p, bones, head, chest, neckY) {
  const extras = p.extras || [];
  if (extras.includes('bandTails') && p.headband) addBandTails(p, head);
  if (extras.includes('scarf')) addScarf(p, chest, neckY);
  if (extras.includes('tail') && p.tail) addTail(p, bones.hips);
  if (extras.includes('backSpikes')) addBackSpikes(p, bones, head, neckY);
  if (extras.includes('robotHead')) addRobotHead(p, head);
  if (extras.includes('chestStar')) addChestStar(p, chest, neckY);
}

// 鉢巻きの結び目と、後ろに流れる2本の帯
function addBandTails(p, head) {
  const mat = toon(p.headband);
  addPart(head, new THREE.SphereGeometry(0.032, 10, 8), mat, [0, 0.262, 0.19], [1.3, 0.9, 0.8], NO_TURN, false);
  for (const s of [-1, 1]) {
    addPart(head, new THREE.BoxGeometry(0.05, 0.22, 0.012), mat, [s * 0.05, 0.17, 0.255], ONE, [-0.6, 0, s * 0.35]);
  }
}

// マフラー。後ろに短い端が出る
function addScarf(p, chest, neckY) {
  const mat = toon(p.scarf ?? p.accent);
  addPart(chest, new THREE.TorusGeometry(0.082, 0.034, 10, 22), mat, [0, neckY - 0.01, 0.005], [1, 1, 0.9], LYING);
  addPart(chest, new THREE.BoxGeometry(0.06, 0.16, 0.02), mat, [0.04, neckY - 0.09, 0.1], ONE, [-0.35, 0, 0.2]);
}

// 恐竜のしっぽ。後ろへ、少し下へ伸びる円すい。
// p.tail の len は長さ、r は根元の太さ（m）、up は上向きの傾き（負なら下向き）
function addTail(p, hips) {
  const { color, len, r, up } = p.tail;
  const group = addGroup(hips, bodySize(p).thick);
  const mat = toon(color);
  addPart(
    group,
    new THREE.ConeGeometry(r, len, 14),
    mat,
    [0, -0.04 + up * len * 0.5, 0.1 + len * 0.45],
    [1, 1, 0.85],
    [Math.atan2(len, -up * len), 0, 0],
  );
}

// 恐竜の丸いとげ。頭の後ろから背中まで
function addBackSpikes(p, bones, head, neckY) {
  const { thick } = bodySize(p);
  const mat = toon(p.spikes ?? p.accent);
  for (const [dir, r, h] of [
    [[0, 1, 0.2], 0.05, 0.09],
    [[0, 0.75, 0.66], 0.05, 0.09],
    [[0, 0.3, 0.95], 0.045, 0.08],
  ]) {
    // 頭の表面に、外向きに立てる
    const d = new THREE.Vector3(...dir).normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d));
    const out = 0.97 + h * 2;
    addPart(
      head,
      new THREE.ConeGeometry(r, h, 10),
      mat,
      [d.x * HEAD_R * out, 0.15 + d.y * HEAD_R * out * 1.04, d.z * HEAD_R * out * 0.96],
      [1, 1, 0.55],
      [e.x, e.y, e.z],
    );
  }
  const chest = addGroup(bones.chest, thick);
  const spine = addGroup(bones.spine, thick);
  for (const [parent, y, z] of [
    [chest, neckY * 0.72, 0.13],
    [chest, neckY * 0.3, 0.15],
    [spine, 0.06, 0.15],
  ]) {
    addPart(parent, new THREE.ConeGeometry(0.04, 0.08, 10), mat, [0, y, z], [1, 1, 0.55], [Math.PI / 2 - 0.25, 0, 0]);
  }
}

// ロボの耳（丸い板）と、頭の上のアンテナ
function addRobotHead(p, head) {
  const mat = toon(p.accent);
  const white = toon(0xffffff);
  const sideways = [0, 0, Math.PI / 2];
  for (const s of [-1, 1]) {
    const pos = [s * HEAD_R * 0.98, 0.15, 0.01];
    addPart(head, new THREE.CylinderGeometry(0.065, 0.065, 0.05, 22), mat, pos, ONE, sideways);
    addPart(head, new THREE.CylinderGeometry(0.035, 0.035, 0.056, 16), white, pos, ONE, sideways, false);
  }
  addPart(head, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), mat, [0, 0.39, 0.02], ONE, NO_TURN, false);
  addPart(
    head,
    new THREE.SphereGeometry(0.026, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xff5a6a }),
    [0, 0.445, 0.02],
  );
}

// 胸の星
function addChestStar(p, chest, neckY) {
  const front = -0.168 * 0.72 - 0.004; // 胸の表面
  addPart(
    chest,
    starGeometry(0.075, 0.032),
    toon(p.accent, { side: THREE.DoubleSide }),
    [0, neckY - 0.13, front - 0.012],
    ONE,
    [0, Math.PI, 0],
    false,
  );
}
// 5つの角の星。平らな形で、正面は +z
function starGeometry(outer, inner) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    if (i) shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else shape.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  return new THREE.ShapeGeometry(shape);
}
