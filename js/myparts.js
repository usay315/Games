// マイせんしゅのパーツ（頭・顔・背中・腰）を、体のモデルに付ける
//
// 付ける位置と大きさは、体の頂点を測って決める。体ごとに用意する数字は、CONFIG.my.bodies の補正だけ。
// 基準の姿勢（T ポーズ）の頂点を、最も強く付いている骨ごとに分け、頭・胸・腰の幅や前後の位置を調べる。
// パーツは骨の子にするので、体と一緒に動く。
//
// パーツの GLB（prop.my_*）は、使うものだけを loadMyPart で先に読む。付けるときは待たず、読みおわったものだけを付ける。
//
// 位置の計算は、基準の姿勢を、つま先が +Z、上が +Y を向くように回した座標でする（以下「測定用の座標」）。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';
import { lookOf } from './look.js';

// 骨の名前で、頂点が体のどこにあるかを見分ける
const HEAD = /(Head|HeadTop_End)$/;
const CHEST = /(Spine1|Spine2)$/;
const HIPS = /Hips$/;
const ARMS = /(Arm|Hand|Shoulder|Head|Neck)/;
// 指の骨（LeftHandIndex1 など）も Hand に含まれる
const LIMBS = /(Arm|Hand|Head|Neck)/;
// パーツの種類ごとの、付ける場所
const SLOT_BONE = { head: 'head', face: 'head', back: 'chest', hip: 'hips' };

// パーツの GLB を読み、{ parts, size, min, ctr } を Promise で返す。読めなければ null。素材 id ごとに1回だけ読む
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
// 読みおわったパーツを返す。まだのときと、読めなかったときは null
const ready = (name) => {
  const v = CACHE.get(`prop.my_${name}`);
  return v && !(v instanceof Promise) ? v : null;
};

// 体を測り、{ head, chest, hips } を返す。頭を測れなければ null。eyeAt は頭の中の目の高さ（下の端が 0、上の端が 1）。
// それぞれに、骨（bone）、測定用の座標から骨の座標への行列（toBone）、幅（w）、位置が入る
function measure(holder, eyeAt) {
  const meshes = [];
  holder.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.attributes.skinIndex) meshes.push(o);
  });
  const P = { head: [], chest: [], hips: [], body: [], trunk: [] };
  const bone = {};
  const v = new THREE.Vector3();
  // Q は、測定用の座標へ回す行列。体のモデルは骨ごと横を向いているので、足の骨からつま先の骨への向きを調べ、
  // それが +Z になるように回す。toBone では、Q を逆に掛けてもどす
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
      if (!ARMS.test(n)) P.body.push(q); // 幅を測る用。肩や首は入れない
      if (!LIMBS.test(n)) P.trunk.push(q); // 背中を測る用。肩は入れる
    }
  }
  if (!bone.head || P.head.length < 20) return null;
  const box = (ps) => ps.reduce((b, p) => b.expandByPoint(p), new THREE.Box3());
  const near = (ps, f) => ps.filter(f);
  // 頭。頭の骨（首の上にある）を中心に測る。
  // 下に垂れた髪（ツインテールなど）や、横や後ろにはねた髪は、幅に入れない
  const bp = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(bone.head.toBone).invert());
  const hh = Math.max(box(P.head).max.y - bp.y, 1e-3);
  const cx = bp.x;
  const pts = near(P.head, (p) => p.y > bp.y - hh * 0.35);
  const hb = box(pts);
  const col = (ps) => near(ps, (p) => Math.abs(p.x - cx) < hh * 0.25); // 中央の縦の列
  const mid = col(pts);
  const top = mid.length ? Math.max(...mid.map((p) => p.y)) : hb.max.y;
  const hy = top - hb.min.y;
  const eyeY = hb.min.y + hy * eyeAt;
  const band = near(pts, (p) => Math.abs(p.y - eyeY) < hy * 0.08);
  const bc = col(band);
  const zb = bc.length > 4 ? box(bc) : hb;
  const cz = (zb.min.z + zb.max.z) / 2;
  const fr = near(band, (p) => p.z > cz); // 幅は顔の前半分で測る
  const w = fr.length > 4 ? 2 * Math.max(...fr.map((p) => Math.abs(p.x - cx))) : hb.max.x - hb.min.x;
  const out = { head: { ...bone.head, w, cx, cz, top, eyeY, front: zb.max.z, h: hy } };
  // 高さ y で切った体の、背中や尻の位置（最も後ろの z）。
  // 後ろから薄く切って順に見ていき、横幅が体の幅 w の 45% 以上になった所を背中とみなす。
  // 背中に垂れた髪やしっぽのような、細いものを除くため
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
    const torso = near(P.chest, (p) => Math.abs(p.x - cx) < (cb.max.x - cb.min.x) * 0.3); // 腕のつけねを入れない
    const tb = torso.length > 8 ? box(torso) : cb;
    const y = (tb.min.y + tb.max.y) / 2;
    // 幅は、胸の高さにある体の頂点で測る。腕・肩・頭・首の頂点は入れない
    const wb = box(near(P.body, (p) => Math.abs(p.y - y) < 0.02));
    const w = wb.isEmpty() ? (out.hips?.w ?? tb.max.x - tb.min.x) : wb.max.x - wb.min.x;
    out.chest = { ...bone.chest, w, cx, y, h: tb.max.y - tb.min.y, back: backAt(y, w) ?? tb.min.z };
    // 腰のパーツの大きさも胸の幅に合わせる。スカートやズボンのふくらみで変わらないようにするため
    if (out.hips) {
      out.hips.w = w;
      out.hips.back = backAt(out.hips.y, w) ?? out.hips.back;
    }
  }
  return out;
}

// パーツを1つ作って骨に付ける。S は loadMyPart の結果、D は CONFIG.my.parts の1つに slot を足したもの、B は measure の返り値。
//
// パーツを D.yaw と D.rx（度）で回してから、次の点を体に合わせる。
//   頭          下の面の中央
//   顔          後ろの面の中央
//   背中・腰    前の面の中央。D.at が 'top' なら上の端、'bottom' なら下の端
// 背中と腰のパーツは yaw を 180 にして、飾りの面を後ろ（-Z）へ向ける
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
  // パーツの側の、体に合わせる点
  const a =
    D.slot === 'head'
      ? new THREE.Vector3(rc.x, rb.min.y, rc.z)
      : D.slot === 'face'
        ? new THREE.Vector3(rc.x, rc.y, rb.min.z)
        : new THREE.Vector3(rc.x, D.at === 'top' ? rb.max.y : D.at === 'bottom' ? rb.min.y : rc.y, rb.max.z);
  // パーツの寸法（D.by が 'x' なら幅、'y' なら高さ、'z' なら長さ）が、測った幅の fit 倍になる拡大率
  const s = (R.w * D.fit * (D.slot === 'head' ? B.hat : 1)) / Math.max(rs[D.by || 'x'], 1e-4);
  // 体の側の、パーツを付ける位置（測定用の座標）
  const p =
    D.slot === 'head'
      ? new THREE.Vector3(R.cx, R.top - rs.y * s * (D.sink ?? 0.3), R.cz)
      : D.slot === 'face'
        ? new THREE.Vector3(R.cx, R.eyeY, R.front)
        : new THREE.Vector3(R.cx, D.at === 'top' ? R.y + R.h * 0.5 : R.y, R.back);
  p.x += (D.x || 0) * R.w;
  p.y += ((D.y || 0) + (D.slot === 'head' ? B.hatUp : 0)) * R.h;
  p.z += (D.z || 0) * R.w;
  // 回す、合わせる点を原点へ移す、拡大する、体の位置へ動かす、の順に掛ける。最後に toBone で骨の座標に直す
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

// 体（createMixamoBody の holder）に、パーツを付ける準備をする。体を測れなければ null を返す。
// body は CONFIG.my.bodies の1つで、eyeAt・hat・hatUp を使う。
//
// set(sel) の sel は { head, face, back, hip } で、値はパーツの名前（付けないときは 'none'）。
// まだ読んでいないパーツは付かないので、loadMyPart を待ってから、もう一度 set を呼ぶ
export function createMyParts(holder, body = {}) {
  const B = measure(holder, body.eyeAt ?? CONFIG.my.eyeAt);
  if (!B) return null;
  // 髪の多い体では、頭のパーツを大きくして（hat）、上へずらす（hatUp）
  B.hat = body.hat ?? 1;
  B.hatUp = body.hatUp ?? 0;
  const made = new Map(); // キーは「slot.name」
  return (holder.userData.myParts = {
    // 測った値。動作を確認するときに見る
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
