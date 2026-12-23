// くつの はきかえ（ギアの シューズ。12/14。docs/gear.md の 3）：Tripo の キャラは くつまで 1つの 形なので、
// ・もとの くつを 描かない：もとの 姿勢（T ポーズ）で、脚の 骨（UpLeg・Leg・Foot・ToeBase・Toe_End）に ついた 点の うち、
//   高さが「足の 点の いちばん上 ＋ 足の 高さ × CONFIG.gear.shoeCut」より 下の ところ（材質の シェーダーで すてる。足が 動いても ずれない）
// ・新しい くつ：足の 骨の 子に つける。大きさ・向きは、もとの 足の 点（足の 骨から 見た 場所）と、きる 高さの 脚の 太さから きめる
//   （キャラごとに 手で きめない）。はき口（collar）が きる 高さの 少し 上まで とどいて、脚の 切り口を かくす
// ・くつの 形は Tripo の くつ（CONFIG.gear.shoes の model。名前に 合う 形と もよう）。はじめて はく ときに 読み、読めるまでは もとの くつの まま。
//   足の 長さに 合わせて 大きさを きめ、上の はしが 脚の 切り口より 上に とどく ように たてに のばす（CONFIG.gear.shoeTop・shoeTall）。右足は 鏡うつし
// ・読めない ときは プログラムで 作った かんたんな くつ（上・底・はき口・かざり）
// ・骨の ない キャラ（おばけ）・足の 骨が ない キャラは null（はきかえない）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';
import { lookOf } from './look.js'; // VS-5：つやと ふちの 光（?vs=1）

const LEG = /(Left|Right)(UpLeg|Leg|Foot|ToeBase|Toe_End)$/;
const FOOT = /(Left|Right)(Foot|ToeBase|Toe_End)$/;
const TOE = /(Left|Right)(ToeBase|Toe_End)$/;

// 材質に「もとの くつを すてる」を 足す（前の onBeforeCompile の あとに）。U＝{ cut, on }（この キャラだけの 数）
// （userData は clone で うつるので、しるしは WeakSet に）
const PATCHED = new WeakSet();
function patchCut(m, U) {
  if (!m || PATCHED.has(m)) return;
  PATCHED.add(m);
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    sh.uniforms.uShoeCut = U.cut;
    sh.uniforms.uShoeOn = U.on;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aLeg;\nvarying float vShoeY;\nvarying float vShoeLeg;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShoeY = position.y; vShoeLeg = aLeg;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vShoeY;\nvarying float vShoeLeg;\nuniform float uShoeCut;\nuniform float uShoeOn;',
      )
      .replace('void main() {', 'void main() {\n  if (uShoeOn > 0.5 && vShoeLeg > 0.5 && vShoeY < uShoeCut) discard;');
  };
  m.customProgramCacheKey = function () {
    return `${prevKey.call(this)}|shoeCut`;
  };
  m.needsUpdate = true;
}

// 足の 測り（片足）：足の 骨・足の 骨から 見た 向き（r 右・u 上・f つまさき）・足の はこ（その 向きで）・きる 高さの 脚の 輪
function measure(rec, side, cut, fh) {
  const { m, dom, names } = rec;
  const fi = names.findIndex((n) => n.endsWith(`${side}Foot`));
  if (fi < 0) return null;
  const pos = m.geometry.attributes.position;
  const toM = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[fi], m.bindMatrix);
  const v = new THREE.Vector3();
  const foot = [];
  const ring = [];
  const cF = new THREE.Vector3();
  const cT = new THREE.Vector3();
  let nF = 0;
  let nT = 0;
  for (let i = 0; i < pos.count; i++) {
    const n = names[dom[i]] || '';
    if (!n.includes(side) || !LEG.test(n)) continue;
    const y = pos.getY(i);
    v.fromBufferAttribute(pos, i).applyMatrix4(toM);
    if (FOOT.test(n)) {
      foot.push(v.clone());
      if (TOE.test(n)) {
        cT.add(v);
        nT++;
      } else {
        cF.add(v);
        nF++;
      }
    }
    if (y > cut - fh * 0.15 && y < cut + fh * 0.3 && !/UpLeg$/.test(n)) ring.push(v.clone()); // はき口の 高さの すね（太ももは 入れない）
  }
  if (foot.length < 8) return null;
  // すねの 骨：はき口は すねに つける（ひざを まげても すねが はき口から 出ない）。もとの 姿勢で 足の 骨から すねの 骨へ うつす 行列
  const li = names.findIndex((n) => n.endsWith(`${side}Leg`));
  const toLeg =
    li >= 0
      ? new THREE.Matrix4().multiplyMatrices(
          m.skeleton.boneInverses[li],
          new THREE.Matrix4().copy(m.skeleton.boneInverses[fi]).invert(),
        )
      : null;
  // 上：もとの 姿勢の 上（メッシュの +y）を 足の 骨から 見た 向き・つまさき：つま先の 点の まん中 − 足の 点の まん中
  const u = new THREE.Vector3(0, 1, 0).transformDirection(toM);
  const f = nT && nF ? cT.multiplyScalar(1 / nT).sub(cF.multiplyScalar(1 / nF)) : new THREE.Vector3(0, 1, 0);
  f.addScaledVector(u, -f.dot(u)).normalize();
  if (!(f.lengthSq() > 0.5)) f.set(0, 0, 1).addScaledVector(u, -u.z).normalize();
  const r = new THREE.Vector3().crossVectors(u, f).normalize();
  const B = new THREE.Matrix4().makeBasis(r, u, f);
  const Bi = B.clone().invert();
  const box = new THREE.Box3();
  const rb = new THREE.Box3();
  for (const p of foot) box.expandByPoint(p.applyMatrix4(Bi));
  for (const p of ring) rb.expandByPoint(p.applyMatrix4(Bi));
  const cutB = new THREE.Vector3(0, cut, 0).applyMatrix4(toM).applyMatrix4(Bi).y; // きる 高さ（この 向きで）
  return {
    side,
    bone: m.skeleton.bones[fi],
    leg: li >= 0 ? m.skeleton.bones[li] : null,
    toLeg,
    B,
    box,
    cutB,
    ring: ring.length >= 4 ? rb : null,
  };
}

// くつを 1つ 作る（足の 骨から 見た 場所に）。d：CONFIG.gear.shoes の 1つ・M：measure の けっか
// 返り値：[くつ（足の 骨に つける）, はき口（すねの 骨に つける）]
function buildShoe(d, M) {
  const g = new THREE.Group();
  const gc = new THREE.Group();
  g.quaternion.setFromRotationMatrix(M.B);
  gc.quaternion.copy(g.quaternion);
  const b = M.box;
  const S = b.getSize(new THREE.Vector3());
  const C = b.getCenter(new THREE.Vector3());
  const k = CONFIG.gear.shoeFit;
  const W = S.x * k;
  const H = S.y;
  const L = S.z * k;
  const up = new THREE.MeshLambertMaterial({ color: d.color ?? 0xffffff });
  const sole = new THREE.MeshLambertMaterial({ color: d.sole ?? 0x333333 });
  const put =
    (to) =>
    (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      to.add(o);
      return o;
    };
  const add = put(g);
  const addC = put(gc);
  const ball = new THREE.SphereGeometry(0.5, 20, 14);
  add(ball, up, C.x, b.min.y + H * 0.52, C.z + L * 0.02, W, H * 1.05, L); // 上（まるい くつの 形）
  add(ball, sole, C.x, b.min.y + H * 0.12, C.z + L * 0.02, W * 1.06, H * 0.3, L * 1.06); // 底
  // はき口：きる 高さから 少し 上までの 脚より 少し 太く、その 上まで
  const R = M.ring;
  const rc = R ? R.getCenter(new THREE.Vector3()) : new THREE.Vector3(C.x, b.max.y + H * 0.5, C.z - L * 0.15);
  const rs = R ? R.getSize(new THREE.Vector3()) : new THREE.Vector3(W * 0.6, 0, L * 0.4);
  const rad = Math.min(Math.max(rs.x, rs.z) * 0.5 * 1.18 + 0.002, Math.max(W, L) * 0.45);
  const y0 = b.min.y + H * 0.45;
  const y1 = (R ? R.max.y : rc.y) + H * 0.08; // rad：足より 太くは しない
  addC(
    new THREE.CylinderGeometry(rad, rad * 1.08, 1, 18),
    up,
    rc.x,
    (y0 + y1) / 2,
    rc.z,
    1,
    y1 - y0,
    Math.max(1, (rs.z / Math.max(rs.x, 1e-4)) * 0.9),
  );
  addC(new THREE.TorusGeometry(rad * 1.02, rad * 0.16, 8, 20), sole, rc.x, y1, rc.z).rotation.x = Math.PI / 2; // はき口の ふち
  deco(d, add, addC, sole, { C, W, H, L, b, rc, rad, y1 });
  bake(g);
  bake(gc);
  if (M.toLeg) gc.applyMatrix4(M.toLeg);
  else g.add(gc); // すねの 骨が ない ときは 足に
  return [g, gc];
}

// Tripo の くつの 形（素材 id ごとに 1回だけ 読む。キャラが かわっても 形と 材質は 使い回す）→ { parts, size } | null
const MODELS = new Map();
function shoeModel(id) {
  if (!MODELS.has(id)) {
    MODELS.set(
      id,
      loadModel(id).then(
        (r) => {
          if (!r) return null;
          const parts = modelParts(r.gltf, { height: r.info.height });
          const box = new THREE.Box3();
          for (const p of parts) {
            p.geometry.computeBoundingBox();
            box.union(p.geometry.boundingBox);
          }
          return parts.length
            ? {
                parts,
                size: box.getSize(new THREE.Vector3()),
                min: box.min.clone(),
                ctr: box.getCenter(new THREE.Vector3()),
              }
            : null;
        },
        () => null,
      ),
    );
  }
  return MODELS.get(id);
}

// Tripo の くつを 1つ（足の 骨に つける）。形の 向き：つまさき ＋z・上 ＋y・底 y=0（道具の build で そろえてある）
function modelShoe(S, M) {
  const g = new THREE.Group();
  g.quaternion.setFromRotationMatrix(M.B);
  const b = M.box;
  const F = b.getSize(new THREE.Vector3());
  const C = b.getCenter(new THREE.Vector3());
  const k = CONFIG.gear.shoeFit;
  const s = (F.z * k) / S.size.z; // 足の 長さに 合わせる
  const sx = Math.min(Math.max(s, (F.x * k) / S.size.x), s * 1.25); // はばは 足より せまく しない（のばすのは 少しだけ）
  const base = b.min.y - F.y * 0.02;
  const top = M.cutB + F.y * CONFIG.gear.shoeTop;
  const sy = Math.min(Math.max(s, (top - base) / S.size.y), s * CONFIG.gear.shoeTall); // 上の はしが 脚の 切り口より 上に
  const inner = new THREE.Group();
  inner.scale.set(sx * (M.side === 'Right' ? -1 : 1), sy, s); // 右足は 鏡うつし（左右 1足に なる）
  inner.position.set(
    C.x - S.ctr.x * sx * (M.side === 'Right' ? -1 : 1),
    base - S.min.y * sy,
    C.z + F.z * 0.02 - S.ctr.z * s,
  );
  for (const p of S.parts) inner.add(new THREE.Mesh(p.geometry, lookOf(p.material)));
  g.add(inner);
  return g;
}

// 先に 読んで おく（G-3）：はいて いる くつは 起動の あとに 読む。VS の 絵を 撮る ときに まにあう ように
export function preloadShoes(d) {
  if (d?.model) shoeModel(d.model);
}

// おばけ（足が ない）の くつ（G-3）：すその 下に 浮く 1足。d：CONFIG.gear.shoes の 1つ・len：くつの 長さ（m）・x：左右の はなれ
//   → Promise<Group | null>（子は 2つ。つまさき ＋z・底 y=0 の 向きで、左足は ＋x・右足は −x に 鏡うつし）。Tripo の くつが 読めない ときは null（はかない）
export function floatShoes(d, len, x) {
  if (!d?.model) return Promise.resolve(null);
  return shoeModel(d.model).then(
    (S) => {
      if (!S) return null;
      const g = new THREE.Group();
      const s = len / S.size.z;
      for (const side of [-1, 1]) {
        const one = new THREE.Group();
        const inner = new THREE.Group();
        const m = side < 0 ? -1 : 1; // 右足（−x）は 鏡うつし（Tripo の くつは 左足）
        inner.scale.set(s * m, s, s);
        inner.position.set(-S.ctr.x * s * m, -S.min.y * s, -S.ctr.z * s);
        for (const p of S.parts) inner.add(new THREE.Mesh(p.geometry, lookOf(p.material)));
        one.add(inner);
        one.position.x = side * x;
        g.add(one);
      }
      return g;
    },
    () => null,
  );
}

// かざり：spike（底の とげ）・wing（はき口の よこの つばさ）・spring（かかとの ばね）・star（よこの 星）・jet（かかとの ふんしゃ口）・bolt（よこの いなずま）
function deco(d, add, addC, accent, { C, W, H, L, b, rc, rad, y1 }) {
  if (d.deco === 'spike') {
    const cone = new THREE.ConeGeometry(Math.min(W, L) * 0.08, H * 0.25, 6);
    for (const [x, z] of [
      [-0.25, 0.3],
      [0.25, 0.3],
      [-0.25, -0.2],
      [0.25, -0.2],
      [0, 0.05],
    ]) {
      add(cone, accent, C.x + x * W, b.min.y - H * 0.04, C.z + z * L).rotation.x = Math.PI;
    }
  } else if (d.deco === 'wing') {
    const w = new THREE.SphereGeometry(0.5, 12, 8);
    for (const s of [-1, 1]) {
      const o = addC(
        w,
        accent,
        rc.x + s * (rad + W * 0.12),
        y1 - H * 0.15,
        rc.z - L * 0.05,
        W * 0.08,
        H * 0.7,
        L * 0.55,
      );
      o.rotation.x = -0.6;
    }
  } else if (d.deco === 'spring') {
    const t = new THREE.TorusGeometry(Math.min(W, L) * 0.22, Math.min(W, L) * 0.05, 6, 16);
    for (let i = 0; i < 3; i++) {
      add(t, accent, C.x, b.min.y - H * (0.02 + i * 0.12), C.z - L * 0.28).rotation.x = Math.PI / 2;
    }
  } else if (d.deco === 'star') {
    const st = new THREE.OctahedronGeometry(Math.min(W, H) * 0.22);
    const glow = new THREE.MeshBasicMaterial({ color: 0xfff27a });
    for (const s of [-1, 1]) add(st, glow, C.x + s * W * 0.5, b.min.y + H * 0.55, C.z);
  } else if (d.deco === 'jet') {
    add(
      new THREE.CylinderGeometry(rad * 0.45, rad * 0.6, H * 0.5, 12),
      accent,
      rc.x,
      b.min.y + H * 0.6,
      C.z - L * 0.55,
    ).rotation.x = Math.PI / 2;
    add(
      new THREE.SphereGeometry(rad * 0.4, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8a2a }),
      rc.x,
      b.min.y + H * 0.6,
      C.z - L * 0.62,
    );
  } else if (d.deco === 'bolt') {
    const y = new THREE.MeshBasicMaterial({ color: d.sole ?? 0xffd31a });
    const bx = new THREE.BoxGeometry(1, 1, 1);
    for (const s of [-1, 1]) {
      add(bx, y, C.x + s * W * 0.49, b.min.y + H * 0.62, C.z + L * 0.12, W * 0.04, H * 0.14, L * 0.4).rotation.x = 0.5;
      add(bx, y, C.x + s * W * 0.49, b.min.y + H * 0.42, C.z - L * 0.12, W * 0.04, H * 0.14, L * 0.4).rotation.x = 0.5;
    }
  }
}

// 部品を 材質ごとに 1つの 形に まとめる（描く 回数を へらす：くつ 1足で 4〜5回）。影は 出さない（足元の 丸い 影が ある）
function bake(grp) {
  const by = new Map();
  for (const o of grp.children) {
    o.updateMatrix();
    const geo = o.geometry.clone().applyMatrix4(o.matrix);
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(geo);
  }
  grp.clear();
  for (const [mat, geos] of by) grp.add(new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat));
}

// キャラ（Tripo の 骨入りの 体 holder）に くつの しくみを つける。set(d)：d＝CONFIG.gear.shoes の 1つ（std・null は もとの くつ）
//   set は Promise を 返す（Tripo の くつを 読みおわって はいたら おわる。VS の 絵を 撮る 前に 待つ）
export function createShoes(holder) {
  const meshes = [];
  holder.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.attributes.skinIndex) meshes.push(o);
  });
  if (!meshes.length) return null;
  let footTop = -Infinity;
  let minY = Infinity;
  const recs = meshes.map((m) => {
    const g = m.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    const names = m.skeleton.bones.map((b) => b.name);
    const dom = new Int16Array(pos.count);
    const leg = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      let best = 0;
      let bw = -1;
      for (let j = 0; j < 4; j++) {
        const w = sw.getComponent(i, j);
        if (w > bw) {
          bw = w;
          best = si.getComponent(i, j);
        }
      }
      dom[i] = best;
      const n = names[best] || '';
      if (LEG.test(n)) leg[i] = 1;
      if (FOOT.test(n)) {
        const y = pos.getY(i);
        footTop = Math.max(footTop, y);
        minY = Math.min(minY, y);
      }
    }
    if (!g.attributes.aLeg) g.setAttribute('aLeg', new THREE.BufferAttribute(leg, 1)); // 同じ 形の ほかの キャラにも 同じ 数（形は 使い回し）
    return { m, dom, names };
  });
  if (!Number.isFinite(footTop) || footTop <= minY) return null;
  const fh = footTop - minY;
  const U = { cut: { value: footTop + fh * CONFIG.gear.shoeCut }, on: { value: 0 } };
  const feet = [];
  for (const side of ['Left', 'Right']) {
    for (const r of recs) {
      const M = measure(r, side, U.cut.value, fh);
      if (M) {
        feet.push(M);
        break;
      }
    }
  }
  if (feet.length < 2) return null;
  const built = new Map(); // くつの id → [左, 右（と はき口）]。読んで いる 間は Promise
  let cur = null;
  const show = () => {
    const objs = cur && built.get(cur);
    U.on.value = Array.isArray(objs) ? 1 : 0; // 読みおわる までは もとの くつ
    for (const [id, os] of built) if (Array.isArray(os)) for (const o of os) o.visible = id === cur;
  };
  const simple = (d) =>
    feet.flatMap((M) => {
      const [s, c] = buildShoe(d, M);
      M.bone.add(s);
      if (M.toLeg) M.leg.add(c);
      return M.toLeg ? [s, c] : [s];
    });
  return {
    cut: U.cut.value,
    set(d) {
      const id = d?.deco ? d.name : null; // いつもの（かざりなし）は もとの くつ
      if (id === cur) return Promise.resolve(built.get(id));
      cur = id;
      if (id) {
        for (const m of meshes) for (const mt of [].concat(m.material)) patchCut(mt, U);
        if (!built.has(id)) {
          if (d.model) {
            built.set(
              id,
              shoeModel(d.model)
                .then((S) =>
                  S
                    ? feet.map((M) => {
                        const o = modelShoe(S, M);
                        M.bone.add(o);
                        return o;
                      })
                    : null,
                )
                .catch((e) => {
                  console.warn('くつ：', d.model, e?.message || e);
                  return null;
                })
                .then((objs) => {
                  built.set(id, objs || simple(d));
                  show();
                }),
            );
          } else built.set(id, simple(d));
        }
      }
      show();
      return Promise.resolve(id ? built.get(id) : null);
    },
  };
}
