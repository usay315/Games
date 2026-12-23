// マイせんしゅの パーツ（K-3b・docs/kids-wishes.md）：Tripo の 体（骨入り）に、あたま・かお・せなか・こしの パーツを つける
// ・体の 形から はかる（体ごとに 手で きめない）：もとの 姿勢（T ポーズ）で、点が いちばん 強く ついて いる 骨ごとに 点を わける
//   あたま（Head・HeadTop_End）：目の 高さの はば・まん中の てっぺん・目の 高さの 顔の 前
//   むね（Spine1・Spine2）：せなかの いちばん うしろ・高さ　　こし（Hips）：おしりの いちばん うしろ・高さ（たれる かみ・しっぽは のぞく）
//   体の はば：むねの 高さで、腕・頭・首の 骨の 点を のぞいた はば（せなか・こしの パーツの 大きさの もと）
// ・パーツは その 骨の 子に つける（体が 動いても ついていく）。大きさは 頭・むね・こしの はばに 合わせる（CONFIG.my.parts の fit）
// ・パーツの 形（prop.my_*）は えらんだ ときだけ 読む（loadMyPart）。読みおわった ものだけ つける（つける ときは 待たない）
// ・もとの 姿勢の 空間を、つまさきの 向きが 前（+z）に なる ように まわして（上 +y）場所を きめ、骨から 見た 場所に なおして つける
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';
import { lookOf } from './look.js'; // VS-5：つやと ふちの 光（?vs=1）

const HEAD = /(Head|HeadTop_End)$/;
const CHEST = /(Spine1|Spine2)$/;
const HIPS = /Hips$/;
const ARMS = /(Arm|Hand|Shoulder|Head|Neck)/;
const LIMBS = /(Arm|Hand|Head|Neck)/; // Hand は 指（LeftHandIndex1 など）も
const SLOT_BONE = { head: 'head', face: 'head', back: 'chest', hip: 'hips' };

// パーツの 形（素材 id ごとに 1回だけ 読む）→ { parts, size, min, ctr } | null
const CACHE = new Map();
export function loadMyPart(name) {
  const id = `prop.my_${name}`;
  if (!CACHE.has(id)) {
    CACHE.set(
      id,
      loadModel(id)
        .then(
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
        )
        .then((v) => {
          CACHE.set(id, v);
          return v;
        }),
    );
  }
  const v = CACHE.get(id);
  return v instanceof Promise ? v : Promise.resolve(v);
}
const ready = (name) => {
  const v = CACHE.get(`prop.my_${name}`);
  return v && !(v instanceof Promise) ? v : null;
};

// 体を はかる → { head, chest, hips }（それぞれ { bone, toBone（もとの 空間 → 骨の 中）, … }）
function measure(holder, eyeAt) {
  const meshes = [];
  holder.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.attributes.skinIndex) meshes.push(o);
  });
  const P = { head: [], chest: [], hips: [], body: [], trunk: [] };
  const bone = {};
  const v = new THREE.Vector3();
  // 前の 向き：もとの 空間で つまさきの 骨 − 足の 骨（体は 骨ごと yaw で まわして あるので、もとの 空間では 横を 向いて いる）
  //   その 向きが +z に なる ように まわして はかる（Q）。骨の 中への 行列は Q を もどしてから
  const Q = new THREE.Matrix4();
  const Qi = new THREE.Matrix4();
  const sk = meshes[0]?.skeleton;
  if (sk) {
    const at = (re) => {
      const i = sk.bones.findIndex((b) => re.test(b.name));
      return i < 0
        ? null
        : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert());
    };
    const f = new THREE.Vector3();
    for (const side of ['Left', 'Right']) {
      const a = at(new RegExp(`${side}Foot$`));
      const b = at(new RegExp(`${side}ToeBase$`));
      if (a && b) f.add(b.sub(a));
    }
    f.y = 0;
    if (f.lengthSq() > 1e-8) {
      Q.makeRotationY(-Math.atan2(f.x, f.z));
      Qi.copy(Q).invert();
    }
  }
  for (const m of meshes) {
    const g = m.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    const names = m.skeleton.bones.map((b) => b.name);
    const want = (re) => names.findIndex((n) => re.test(n) && !/End$/.test(n));
    const idx = {
      head: want(/Head$/),
      chest: want(/Spine2$/) >= 0 ? want(/Spine2$/) : want(/Spine1$/),
      hips: want(HIPS),
    };
    for (const [k, i] of Object.entries(idx)) {
      if (i >= 0 && !bone[k]) {
        bone[k] = { bone: m.skeleton.bones[i], toBone: m.skeleton.boneInverses[i].clone().multiply(Qi) };
      }
    }
    const toQ = new THREE.Matrix4().multiplyMatrices(Q, m.bindMatrix);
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
      const n = names[best] || '';
      const k = HEAD.test(n) ? 'head' : CHEST.test(n) ? 'chest' : HIPS.test(n) ? 'hips' : null;
      const q = v.fromBufferAttribute(pos, i).applyMatrix4(toQ).clone();
      if (k) P[k].push(q);
      if (!ARMS.test(n)) P.body.push(q); // 体の はば 用（腕・肩・頭・首を 入れない）
      if (!LIMBS.test(n)) P.trunk.push(q); // せなかの いちばん うしろ 用（肩は 入れる）
    }
  }
  if (!bone.head || P.head.length < 20) return null;
  const box = (ps) => ps.reduce((b, p) => b.expandByPoint(p), new THREE.Box3());
  const near = (ps, f) => ps.filter(f);
  // あたま：頭の 骨（首の 上）を まん中に して はかる。下に たれる かみ（ツインテール）・よこや うしろに はねる かみは はばに 入れない
  const bp = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(bone.head.toBone).invert());
  const hh = Math.max(box(P.head).max.y - bp.y, 1e-3);
  const cx = bp.x;
  const pts = near(P.head, (p) => p.y > bp.y - hh * 0.35);
  const hb = box(pts);
  const col = (ps) => near(ps, (p) => Math.abs(p.x - cx) < hh * 0.25); // まん中の たて列
  const mid = col(pts);
  const top = mid.length ? Math.max(...mid.map((p) => p.y)) : hb.max.y;
  const hy = top - hb.min.y;
  const eyeY = hb.min.y + hy * eyeAt;
  const band = near(pts, (p) => Math.abs(p.y - eyeY) < hy * 0.08);
  const bc = col(band);
  const zb = bc.length > 4 ? box(bc) : hb;
  const cz = (zb.min.z + zb.max.z) / 2;
  const fr = near(band, (p) => p.z > cz); // 顔の 前の 半分で はばを はかる
  const w = fr.length > 4 ? 2 * Math.max(...fr.map((p) => Math.abs(p.x - cx))) : hb.max.x - hb.min.x;
  const out = { head: { ...bone.head, w, cx, cz, top, eyeY, front: zb.max.z, h: hy } };
  // せなか・おしりの いちばん うしろ：その 高さの 体の 点を うしろから 見て いき、横に 体の はばの 半分ちかく ひろがる ところ
  //   （せなかに たれる かみ・しっぽの ような ほそい 物は 入れない）
  const backAt = (y, w) => {
    const band = near(P.trunk, (p) => Math.abs(p.y - y) < 0.03);
    if (!band.length) return null;
    const z0 = Math.min(...band.map((p) => p.z));
    const z1 = Math.max(...band.map((p) => p.z));
    for (let z = z0; z < z1; z += 0.01) {
      const sl = near(band, (p) => p.z >= z && p.z < z + 0.015);
      if (sl.length && Math.max(...sl.map((p) => p.x)) - Math.min(...sl.map((p) => p.x)) >= w * 0.45) {
        return Math.min(...sl.map((p) => p.z));
      }
    }
    return z0;
  };
  if (bone.hips && P.hips.length > 20) {
    const pb = box(P.hips);
    out.hips = {
      ...bone.hips,
      w: pb.max.x - pb.min.x,
      cx,
      y: (pb.min.y + pb.max.y) / 2,
      h: pb.max.y - pb.min.y,
      back: pb.min.z,
    };
  }
  if (bone.chest && P.chest.length > 20) {
    const cb = box(P.chest);
    const torso = near(P.chest, (p) => Math.abs(p.x - cx) < (cb.max.x - cb.min.x) * 0.3); // 腕の つけねを 入れない
    const tb = torso.length > 8 ? box(torso) : cb;
    const y = (tb.min.y + tb.max.y) / 2;
    // はば：むねの 高さの 体（腕・肩・頭・首の 骨の 点を のぞく。T ポーズの 腕は 入らない）
    const wb = box(near(P.body, (p) => Math.abs(p.y - y) < 0.02));
    const w = wb.isEmpty() ? (out.hips?.w ?? tb.max.x - tb.min.x) : wb.max.x - wb.min.x;
    out.chest = { ...bone.chest, w, cx, y, h: tb.max.y - tb.min.y, back: backAt(y, w) ?? tb.min.z };
    // こしの パーツも 体の はばに 合わせる（スカートや ズボンの ふくらみで かわらない）
    if (out.hips) {
      out.hips.w = w;
      out.hips.back = backAt(out.hips.y, w) ?? out.hips.back;
    }
  }
  return out;
}

// パーツ 1つを 作る（骨の 子に つける 形）。S：形・D：CONFIG.my.parts の 1つ（slot つき）・B：measure の けっか
//   パーツの 向き：yaw・rx（度）で まわした あとに、あたまは 下の まん中・かおは うしろの まん中・せなか／こしは 前の まん中（at：top 上／bottom 下）を 体に つける
//   （せなか・こしの パーツは yaw 180 で、かざりの 面が うしろ −z を 向く）
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
function build(S, D, B) {
  const R = B[SLOT_BONE[D.slot]];
  if (!R) return null;
  _e.set(THREE.MathUtils.degToRad(D.rx || 0), THREE.MathUtils.degToRad(D.yaw || 0), 0, 'YXZ');
  const rot = new THREE.Matrix4().makeRotationFromEuler(_e);
  const rb = new THREE.Box3(S.min, S.min.clone().add(S.size)).applyMatrix4(rot);
  const rs = rb.getSize(new THREE.Vector3());
  const rc = rb.getCenter(new THREE.Vector3());
  const a =
    D.slot === 'head'
      ? new THREE.Vector3(rc.x, rb.min.y, rc.z)
      : D.slot === 'face'
        ? new THREE.Vector3(rc.x, rc.y, rb.min.z)
        : new THREE.Vector3(rc.x, D.at === 'top' ? rb.max.y : D.at === 'bottom' ? rb.min.y : rc.y, rb.max.z);
  // 大きさ：はかった はば × fit を、パーツの はば（by：x はば・y 高さ・z 長さ）に
  const s = (R.w * D.fit * (D.slot === 'head' ? B.hat : 1)) / Math.max(rs[D.by || 'x'], 1e-4);
  // 場所（もとの 空間）
  const p =
    D.slot === 'head'
      ? new THREE.Vector3(R.cx, R.top - rs.y * s * (D.sink ?? 0.3), R.cz)
      : D.slot === 'face'
        ? new THREE.Vector3(R.cx, R.eyeY, R.front)
        : new THREE.Vector3(R.cx, D.at === 'top' ? R.y + R.h * 0.5 : R.y, R.back);
  p.x += (D.x || 0) * R.w;
  p.y += ((D.y || 0) + (D.slot === 'head' ? B.hatUp : 0)) * R.h;
  p.z += (D.z || 0) * R.w;
  // 形の 行列：骨の 中 ← もとの 空間（場所・大きさ）← まわす ← つける 点を 原点に
  const local = new THREE.Matrix4()
    .makeTranslation(p.x, p.y, p.z)
    .multiply(_m.makeScale(s, s, s))
    .multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z))
    .multiply(rot);
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  g.matrix.multiplyMatrices(R.toBone, local);
  g.matrixWorldNeedsUpdate = true;
  for (const q of S.parts) {
    const o = new THREE.Mesh(q.geometry, lookOf(q.material));
    o.castShadow = true;
    g.add(o);
  }
  g.name = `myPart.${D.slot}`;
  R.bone.add(g);
  return g;
}

// 体（Tripo の 骨入りの 体 holder）に パーツの しくみを つける。set(sel)：sel＝{ head, face, back, hip }（なし は 'none'）
//   body：CONFIG.my.bodies の 1つ（eyeAt・hat・hatUp）。読みおわって いる パーツだけ つける（まだの ものは loadMyPart で 読んでから、もう一度 set）
export function createMyParts(holder, body = {}) {
  const B = measure(holder, body.eyeAt ?? CONFIG.my.eyeAt);
  if (!B) return null;
  B.hat = body.hat ?? 1;
  B.hatUp = body.hatUp ?? 0; // あたまの パーツを 大きく・上に（かみが 多い 体）
  const made = new Map(); // 'slot.name' → Group
  return (holder.userData.myParts = {
    // 動作確認用（撮る 道具が はかった 値を 見る）
    measure: B,
    set(sel = {}) {
      for (const g of made.values()) g.visible = false;
      for (const slot of ['head', 'face', 'back', 'hip']) {
        const name = sel[slot];
        if (!name || name === 'none') continue;
        const key = `${slot}.${name}`;
        let g = made.get(key);
        if (!g) {
          const S = ready(name);
          const D = CONFIG.my.parts[name];
          if (!S || !D) continue;
          g = build(S, { slot, ...D }, B);
          if (!g) continue;
          made.set(key, g);
        }
        g.visible = true;
      }
    },
  });
}
