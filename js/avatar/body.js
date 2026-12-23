// 手づくりの体の、胴・首・腕・脚。1つのメッシュにして、関節の近くの頂点には2つの骨の重みをつけ、滑らかに曲げる
import * as THREE from 'three';
import { smoothstep } from '../util.js';
import { addOutline, toon } from './materials.js';
import { BONE_NAMES, STYLE, bodySize } from './skeleton.js';

const BONE = Object.fromEntries(BONE_NAMES.map((name, i) => [name, i]));

// 体を作って root につける
export function addBody(root, p, { bindPos, skeleton }) {
  const { len, thick } = bodySize(p);
  // 身長 1.0 の体での高さを、この体での高さに直す
  const height = (y) => bindPos.hips.y + (y - 0.93) * len;
  const torso = torsoGeometry(height, thick);
  if (p.body === 'ghost') return; // おばけには胴・腕・脚がない。胴の形も使わない

  const skin = new THREE.Color(p.skin);
  const shirt = new THREE.Color(p.shirt);
  const accent = new THREE.Color(p.accent);
  const bottoms = new THREE.Color(p.bottoms);
  const sock = new THREE.Color(0xffffff);
  const shape = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [], index: [] };
  const tube = (from, to, r0, r1, bones, colorAt) => addTube(shape, from, to, r0 * thick, r1 * thick, bones, colorAt);
  const joint = (at, r, a, b, color) => addJoint(shape, at, r * thick, a, b, color);

  addGeometry(
    shape,
    torso,
    (v) => torsoWeight(v.y, bindPos),
    ({ y }) => {
      if (y < height(0.92)) return bottoms;
      return y > height(1.2) && y < height(1.245) ? accent : shirt;
    },
  );
  tube(
    new THREE.Vector3(0, height(1.37), 0),
    new THREE.Vector3(0, bindPos.head.y + 0.05 * STYLE.head, 0),
    0.055,
    0.05,
    { own: BONE.neck, next: BONE.head, root: BONE.chest },
    () => skin,
  );
  // 腕と脚の色。t は根元から先への割合。半そで、そで口の線、靴下
  const upperArm = (t) => {
    if (t < 0.38) return shirt;
    return t < 0.43 ? accent : skin;
  };
  const thigh = (t) => (!p.skirt && t < 0.3 ? bottoms : skin);
  const shin = (t) => (t > 0.8 ? sock : skin);
  for (const s of ['r', 'l']) {
    const [shoulder, elbow, wrist] = [`${s}UA`, `${s}LA`, `${s}H`];
    const [hip, knee, ankle] = [`${s}UL`, `${s}LL`, `${s}F`];
    const arm = { own: BONE[shoulder], next: BONE[elbow], root: BONE.chest };
    const leg = { own: BONE[hip], next: BONE[knee], root: BONE.hips };
    tube(bindPos[shoulder], bindPos[elbow], 0.05, 0.042, arm, upperArm);
    tube(bindPos[elbow], bindPos[wrist], 0.041, 0.033, { own: BONE[elbow], next: BONE[wrist] }, () => skin);
    joint(bindPos[shoulder], 0.054, BONE.chest, BONE[shoulder], shirt);
    joint(bindPos[elbow], 0.042, BONE[shoulder], BONE[elbow], skin);
    tube(bindPos[hip], bindPos[knee], 0.078, 0.058, leg, thigh);
    tube(bindPos[knee], bindPos[ankle], 0.056, 0.038, { own: BONE[knee], next: BONE[ankle] }, shin);
    joint(bindPos[knee], 0.058, BONE[hip], BONE[knee], skin);
  }

  const body = new THREE.SkinnedMesh(toGeometry(shape), toon(0xffffff, { vertexColors: true }));
  body.castShadow = true;
  body.frustumCulled = false;
  root.add(body);
  body.bind(skeleton);
  addOutline(body, skeleton);
}

// 胴（腰から肩）の [半径, 高さ]。色の境目がにじまないよう、境目のすぐ上と下に点を置く
const TORSO = [
  [0.001, 0.8],
  [0.12, 0.82],
  [0.15, 0.88],
  [0.1515, 0.918],
  [0.1515, 0.922],
  [0.152, 0.96],
  [0.142, 1.05],
  [0.145, 1.14],
  [0.157, 1.198],
  [0.157, 1.202],
  [0.16, 1.243],
  [0.16, 1.247],
  [0.168, 1.31],
  [0.13, 1.38],
  [0.06, 1.41],
  [0.001, 1.42],
];
// TORSO を回転させた形を、前後に少しつぶす
function torsoGeometry(height, thick) {
  const geo = new THREE.LatheGeometry(
    TORSO.map(([r, y]) => new THREE.Vector2(r * thick, height(y))),
    28,
  );
  return geo.scale(1, 1, 0.72);
}
// 胴の高さ y の頂点につける重み。腰 → 背骨 → 胸の順に切りかわる
function torsoWeight(y, bindPos) {
  const spineY = bindPos.spine.y;
  const chestY = bindPos.chest.y;
  if (y < spineY - 0.05) return [BONE.hips, 1, 0, 0];
  if (y < spineY + 0.05) {
    const w = smoothstep(spineY - 0.05, spineY + 0.05, y);
    return [BONE.hips, 1 - w, BONE.spine, w];
  }
  if (y < chestY - 0.04) return [BONE.spine, 1, 0, 0];
  if (y < chestY + 0.06) {
    const w = smoothstep(chestY - 0.04, chestY + 0.06, y);
    return [BONE.spine, 1 - w, BONE.chest, w];
  }
  return [BONE.chest, 1, 0, 0];
}

// from から to への筒。r0 と r1 は両端の半径（m）。bones は、この部分の骨 own、先の骨 next、根元の側の骨 root の番号。
// root を省くと、根元の側は曲げない
function addTube(shape, from, to, r0, r1, bones, colorAt) {
  const dir = to.clone().sub(from);
  const length = dir.length();
  const geo = new THREE.CylinderGeometry(r1, r0, length, 18, 16, true);
  geo.translate(0, length / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  geo.translate(from.x, from.y, from.z);
  // 根元から先への割合
  const along = (v) => v.clone().sub(from).dot(dir) / (length * length);
  const weightAt = (v) => {
    const t = along(v);
    const end = smoothstep(0.72, 1.05, t);
    if (end > 0) return [bones.own, 1 - end, bones.next, end];
    const start = bones.root === undefined ? 0 : smoothstep(0.2, -0.05, t) * 0.5;
    if (start > 0) return [bones.own, 1 - start, bones.root, start];
    return [bones.own, 1, 0, 0];
  };
  addGeometry(shape, geo, weightAt, (v) => colorAt(along(v)));
}

// 関節をふさぐ、半径 r の球。骨 a と b に半分ずつついていく
function addJoint(shape, at, r, a, b, color) {
  const geo = new THREE.SphereGeometry(r, 16, 10);
  geo.translate(at.x, at.y, at.z);
  addGeometry(
    shape,
    geo,
    () => [a, 0.5, b, 0.5],
    () => color,
  );
}

// 形 geo を shape に足す。weightAt は頂点ごとの [骨1, 重み1, 骨2, 重み2]、colorAt は頂点の色を返す
function addGeometry(shape, geo, weightAt, colorAt) {
  const { position, normal } = geo.attributes;
  const first = shape.position.length / 3;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    shape.position.push(v.x, v.y, v.z);
    shape.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
    const [bone0, w0, bone1, w1] = weightAt(v);
    shape.skinIndex.push(bone0, bone1, 0, 0);
    shape.skinWeight.push(w0, w1, 0, 0);
    const c = colorAt(v);
    shape.color.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < geo.index.count; i++) shape.index.push(first + geo.index.getX(i));
}

function toGeometry(shape) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(shape.position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(shape.normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shape.color, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(shape.skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(shape.skinWeight, 4));
  geo.setIndex(shape.index);
  return geo;
}
