// 手づくりの体の、頭・顔・髪・頭につける小物
import * as THREE from 'three';
import { clamp } from '../util.js';
import { createFaceTexture } from './face-texture.js';
import { addGroup, addPart, toon, toonMaterials } from './materials.js';
import { HEAD_R, STYLE } from './skeleton.js';

const ONE = [1, 1, 1];
const NO_TURN = [0, 0, 0];
// 頭の球の中心と、縦横の比
const CENTER = [0, 0.15, 0];
const RATIO = [1, 1.04, 0.96];

// 頭のグループを作る。中の部品は、まとめて STYLE.head 倍になる。
// skin と accent は、ほかの部品にも使う肌の色と差し色の材質。face は顔の絵（js/avatar/face-texture.js）。
// handmade が false（骨入りのモデルとおばけ）なら、モデルに顔が描いてあるので、頭と顔の部品は足さない
export function createHead(p, bones, handmade) {
  const skin = toon(p.skin);
  const accent = toon(p.accent);
  const head = addGroup(bones.head, STYLE.head);
  if (handmade) addPart(head, new THREE.SphereGeometry(HEAD_R, 32, 20), skin, CENTER, RATIO);
  const face = createFaceTexture();
  if (handmade) {
    addPart(
      head,
      new THREE.SphereGeometry(HEAD_R * 1.012, 32, 20, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.3, Math.PI * 0.45),
      new THREE.MeshToonMaterial({
        map: face.texture,
        gradientMap: toonMaterials().grad,
        transparent: true,
        depthWrite: false,
      }),
      CENTER,
      RATIO,
      NO_TURN,
      false,
    );
  }
  return { head, skin, accent, face };
}

// 鼻・耳・髪・鉢巻き・サンバイザーを足す。ポニーテールなら、揺らすためのグループを返す。ほかは null
export function addHeadParts(p, { head, skin, accent }) {
  // 顔のまわりだけ別の色にする（ゴリラなど）
  if (p.faceSkin) {
    addPart(
      head,
      new THREE.SphereGeometry(HEAD_R * 1.006, 32, 20, Math.PI * 1.14, Math.PI * 0.72, Math.PI * 0.33, Math.PI * 0.5),
      toon(p.faceSkin),
      CENTER,
      RATIO,
      NO_TURN,
      false,
    );
  }
  if (p.nose !== false) {
    addPart(head, new THREE.SphereGeometry(0.022, 10, 8), skin, [0, 0.095, -0.176], [1, 0.9, 1], NO_TURN, false);
  }
  if (p.ears !== false) {
    for (const s of [-1, 1]) {
      addPart(head, new THREE.SphereGeometry(0.042, 12, 8), skin, [s * HEAD_R * 0.98, 0.15, 0.01], [0.6, 1, 0.9]);
    }
  }
  const tail = addHair(p, head, accent);
  if (p.headband) {
    addPart(
      head,
      new THREE.TorusGeometry(HEAD_R * 1.04, 0.016, 8, 32),
      toon(p.headband),
      [0, 0.22, -0.005],
      [1, 1, 0.94],
      [Math.PI / 2 - 0.25, 0, 0],
      false,
    );
  }
  if (p.visor) addVisor(p, head);
  return tail;
}

function addVisor(p, head) {
  const mat = toon(p.visor);
  // 髪がないときは、頭に沿うように小さく低くする。同じ大きさだと、浮いた輪に見える
  const bald = p.hairStyle === 'none';
  addPart(
    head,
    new THREE.TorusGeometry(HEAD_R * (bald ? 0.99 : 1.08), bald ? 0.02 : 0.014, 8, 32),
    mat,
    [0, bald ? 0.21 : 0.235, 0],
    [1, 1, 0.95],
    [Math.PI / 2 - 0.15, 0, 0],
    false,
  );
  addPart(
    head,
    new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24, 1, false, Math.PI / 2, Math.PI),
    mat,
    [0, 0.27, -0.15],
    [1, 1, 0.75],
    [-0.25, 0, 0],
  );
}

// ---------- 髪 ----------

// 髪型（p.hairStyle）に合わせて髪を足す。'none' は髪なしで、頭の小物は js/avatar/outfit.js の addExtras で作る。
// ポニーテールなら、揺らすためのグループを返す。ほかは null
function addHair(p, head, accent) {
  const color = new THREE.Color(p.hair);
  const mat = toon(0xffffff, { vertexColors: true });
  // 髪の部品を1つ足す。色は、すべての頂点に髪の色を入れる
  const piece = (geo, pos, scale, rot, outlined, parent = head) => {
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    addPart(parent, geo, mat, pos, scale, rot, outlined);
  };
  if (p.hairStyle === 'none') return null;
  return (HAIR[p.hairStyle] ?? HAIR.short)(piece, head, accent) ?? null;
}

// 髪型ごとの作り方。piece は addHair の中の、髪の部品を1つ足す関数
const HAIR = {
  // 短い髪。頭の上に、はねた髪が1つある
  short(piece) {
    addShortBase(piece);
    piece(new THREE.SphereGeometry(0.05, 10, 8), [0.03, 0.36, 0.02], [0.8, 1.3, 0.8], [0.3, 0, -0.4], false);
  },
  ponytail(piece, head, accent) {
    addShortBase(piece);
    const tail = new THREE.Group();
    tail.position.set(0, 0.22, 0.17);
    head.add(tail);
    addPart(tail, new THREE.TorusGeometry(0.035, 0.014, 8, 16), accent, [0, 0, 0.01], ONE, NO_TURN, false);
    for (const [r, x, y, z] of [
      [0.075, 0, -0.03, 0.06],
      [0.07, 0, -0.1, 0.1],
      [0.06, 0, -0.19, 0.115],
      [0.045, 0, -0.27, 0.11],
    ]) {
      piece(new THREE.SphereGeometry(r, 14, 10), [x, y, z], [1, 1.25, 1], NO_TURN, true, tail);
    }
    return tail;
  },
  // 短く立てた髪
  spiky(piece) {
    addCap(piece, 0.47);
    for (const [x, y, z, rx, rz] of [
      [0, 0.36, 0.02, 0, 0],
      [0.08, 0.34, 0.03, 0, -0.5],
      [-0.08, 0.34, 0.03, 0, 0.5],
      [0.04, 0.33, 0.1, 0.6, -0.3],
      [-0.04, 0.33, 0.1, 0.6, 0.3],
      [0, 0.32, -0.08, -0.5, 0],
      [0.12, 0.28, -0.04, -0.2, -0.9],
      [-0.12, 0.28, -0.04, -0.2, 0.9],
    ]) {
      piece(new THREE.ConeGeometry(0.05, 0.13, 10), [x, y, z], ONE, [rx, 0, rz], true);
    }
    addBackHair(piece, 0.28);
  },
  // 大きなとげを放射状に
  spikyXL(piece) {
    addCap(piece, 0.46);
    for (const dir of [
      [0, 1, 0.15],
      [0.42, 0.88, 0.1],
      [-0.42, 0.88, 0.1],
      [0.2, 0.8, 0.55],
      [-0.2, 0.8, 0.55],
      [0.55, 0.75, 0.35],
      [-0.55, 0.75, 0.35],
      [0, 0.55, 0.85],
      [0.4, 0.45, 0.8],
      [-0.4, 0.45, 0.8],
    ]) {
      addSpike(piece, dir, 0.058, 0.18, 0.95);
    }
    // 前髪
    addSpike(piece, [0.3, 0.45, -0.85], 0.045, 0.12, 1.02);
    addSpike(piece, [-0.3, 0.45, -0.85], 0.045, 0.12, 1.02);
    addBackHair(piece, 0.3);
    addSideburns(piece);
  },
  // ウルフカット。襟足と横に、下向きの房を段にして並べる
  wolf(piece) {
    addCap(piece, 0.5);
    addBackHair(piece, 0.36);
    for (const [x, y, z, rz] of [
      [-0.1, 0.03, 0.15, 0.25],
      [0, 0.0, 0.17, 0],
      [0.1, 0.03, 0.15, -0.25],
      [-0.17, 0.06, 0.05, 0.35],
      [0.17, 0.06, 0.05, -0.35],
      [-0.15, 0.04, 0.11, 0.3],
      [0.15, 0.04, 0.11, -0.3],
    ]) {
      const rx = Math.PI - (z > 0.12 ? 0.35 : 0);
      piece(new THREE.ConeGeometry(0.05, 0.17, 10), [x, y, z], ONE, [rx, 0, rz], true);
    }
    for (const [x, y, rz] of [
      [-0.11, 0.255, 0.35],
      [-0.04, 0.265, 0.12],
      [0.04, 0.262, -0.1],
      [0.11, 0.25, -0.35],
    ]) {
      piece(new THREE.ConeGeometry(0.045, 0.14, 10), [x, y, -0.165], [1.35, 1, 0.6], [Math.PI + 0.3, 0, rz], false);
    }
    addSideburns(piece);
  },
  // ゆるいパーマ。小さな玉を頭のまわりに並べる
  perm(piece) {
    addCap(piece, 0.5);
    for (let i = 0; i < 30; i++) {
      const y = 1 - (i / 29) * 1.25;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const angle = i * 2.399;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      if (y < -0.25 || (z < -0.35 && y < 0.55)) continue; // 顔の前と下は空けておく
      const pos = [x * HEAD_R * 1.08, 0.15 + y * HEAD_R * 1.1, z * HEAD_R * 1.05];
      piece(new THREE.SphereGeometry(0.058, 12, 9), pos, ONE, NO_TURN, true);
    }
    addBangs(piece, 0.28, 0.3);
  },
  // ボブ。あごの近くまでの丸い髪
  bob(piece) {
    addCap(piece, 0.55);
    piece(
      new THREE.SphereGeometry(HEAD_R * 1.08, 24, 14, 0, Math.PI, Math.PI * 0.4, Math.PI * 0.42),
      [0, 0.15, 0.012],
      [1.02, 1.04, 1],
      NO_TURN,
      false,
    );
    for (const s of [-1, 1]) {
      piece(new THREE.SphereGeometry(0.075, 14, 10), [s * 0.17, 0.08, 0.02], [0.7, 1.45, 1.1], NO_TURN, true);
    }
    for (const x of [-0.11, -0.055, 0, 0.055, 0.11]) {
      piece(new THREE.SphereGeometry(0.06, 12, 8), [x, 0.27, -0.16], [1, 0.62, 0.45], NO_TURN, false);
    }
  },
};

function addShortBase(piece) {
  addCap(piece, 0.52);
  addBackHair(piece, 0.33);
  addBangs(piece, 0.275, 0.35);
  addSideburns(piece);
}

// 頭の上をおおう髪。depth はおおう深さで、0.5 なら頭の半分まで
function addCap(piece, depth) {
  piece(
    new THREE.SphereGeometry(HEAD_R * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI * depth),
    [0, 0.165, 0.012],
    [1, 1.04, 0.98],
    NO_TURN,
    true,
  );
}
// 頭の後ろの髪。length は下へ伸ばす長さ（1 で半周）
function addBackHair(piece, length) {
  piece(
    new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * length),
    [0, 0.15, 0.01],
    [1, 1.04, 0.98],
    NO_TURN,
    false,
  );
}
// 頭から dir の向きに生えるとげ。r は太さ、h は長さ（m）、out は根元の位置（頭の半径の何倍か）
function addSpike(piece, dir, r, h, out) {
  const d = new THREE.Vector3(...dir).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const e = new THREE.Euler().setFromQuaternion(turn);
  const distance = HEAD_R * out + h * 0.4;
  piece(
    new THREE.ConeGeometry(r, h, 10),
    [d.x * distance, 0.15 + d.y * distance * 1.04, d.z * distance * 0.98],
    ONE,
    [e.x, e.y, e.z],
    true,
  );
}
// 前髪。y は真ん中の高さ、drop は外側をどれだけ下げるか
function addBangs(piece, y, drop) {
  for (const x of [-0.105, -0.035, 0.035, 0.105]) {
    piece(
      new THREE.SphereGeometry(0.066, 14, 10),
      [x, y - Math.abs(x) * drop, -0.155],
      [1, 0.55, 0.5],
      [0, 0, -x * 2],
      false,
    );
  }
}
// もみあげ
function addSideburns(piece) {
  for (const s of [-1, 1]) {
    piece(new THREE.SphereGeometry(0.06, 12, 10), [s * 0.172, 0.13, -0.035], [0.55, 1.35, 0.8], NO_TURN, false);
  }
}

// ポニーテールの揺れ。頭の動きに、ばねで遅れてついてくる。hand は利き手（右 1、左 -1）
export function createTailSway({ tail, head, root, hand }) {
  const prev = new THREE.Vector3();
  const now = new THREE.Vector3();
  // 傾き（ラジアン）とその速さ。x は前後、z は左右
  const tilt = { x: 0, z: 0, vx: 0, vz: 0 };
  return (dt) => {
    head.getWorldPosition(now);
    const mx = now.x - prev.x;
    const mz = now.z - prev.z;
    prev.copy(now);
    if (dt > 0) {
      const c = Math.cos(root.rotation.y);
      const s = Math.sin(root.rotation.y);
      // キャラから見た頭の速度。lx は右、lz は後ろが正
      const lx = ((c * mx - s * mz) / dt) * hand;
      const lz = (s * mx + c * mz) / dt;
      tilt.vx += (-tilt.x * 60 - tilt.vx * 8 + lz * 2.5) * dt;
      tilt.vz += (-tilt.z * 60 - tilt.vz * 8 - lx * 2.5) * dt;
      tilt.x = clamp(tilt.x + tilt.vx * dt, -0.8, 0.9);
      tilt.z = clamp(tilt.z + tilt.vz * dt, -0.8, 0.8);
    }
    tail.rotation.set(0.25 + tilt.x, 0, tilt.z);
  };
}
