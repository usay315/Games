// ギアのくつを、キャラにはかせる
//
// Tripo のキャラはくつまで1つの形なので、もとのくつを描かないようにして、新しいくつを足の骨に付ける。
// もとのくつとみなすのは、脚の骨に付いた頂点のうち、基準の姿勢（T ポーズ）で一定の高さより下の部分。
// その高さは CONFIG.gear.shoeCut で決め、材質のシェーダーで捨てる。基準の姿勢で判定するので、足が動いてもずれない。
//
// 新しいくつの大きさと向きは、足の頂点の位置から計算する。キャラごとに決める値はない。
// くつの GLB（CONFIG.gear.shoes の model）は、初めてはくときに読む。読みおわるまでは、もとのくつのまま。
// 読めなければ、図形を組み合わせた簡単なくつにする。
//
// 骨のないおばけには、floatShoes で、すその下に浮くくつを付ける。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';
import { lookOf } from './look.js';

// 骨の名前で、脚全体・足・つま先を見分ける
const LEG = /(Left|Right)(UpLeg|Leg|Foot|ToeBase|Toe_End)$/;
const FOOT = /(Left|Right)(Foot|ToeBase|Toe_End)$/;
const TOE = /(Left|Right)(ToeBase|Toe_End)$/;

// 材質のシェーダーに、もとのくつを捨てる処理を足す。もとの onBeforeCompile があれば、その後に処理する。
// U はキャラごとの値で、cut は捨てる高さ、on は捨てるかどうか（0 か 1）。
// 処理ずみの印は WeakSet に入れる。userData に入れると、材質を clone したときに印まで写ってしまう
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

// 片足の位置・大きさ・向きを測る。足の頂点が少なすぎるときは null を返す。
// rec は createShoes で調べたメッシュ、cut はもとのくつを捨てる高さ、fh は足の高さ。
// 返り値の B は、足の骨の座標での向き（r 右、u 上、f つま先）を並べた行列。
// box（足の範囲）・ring（切る高さの脚の範囲）・cutB（切る高さ）は、この向きの座標で表す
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
    // はき口の高さにある、すねの頂点。太ももは入れない
    if (y > cut - fh * 0.15 && y < cut + fh * 0.3 && !/UpLeg$/.test(n)) ring.push(v.clone());
  }
  if (foot.length < 8) return null;
  // 足の骨の座標を、すねの骨の座標に直す行列（基準の姿勢）。
  // はき口はすねの骨に付ける。足の骨に付けると、ひざを曲げたときにすねがはみ出す
  const li = names.findIndex((n) => n.endsWith(`${side}Leg`));
  const toLeg =
    li >= 0
      ? new THREE.Matrix4().multiplyMatrices(
          m.skeleton.boneInverses[li],
          new THREE.Matrix4().copy(m.skeleton.boneInverses[fi]).invert(),
        )
      : null;
  // 上の向きは、足の骨の座標で見たメッシュの +Y。
  // つま先の向きは、足の頂点の中心から、つま先の頂点の中心へ向かう向き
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
  const cutB = new THREE.Vector3(0, cut, 0).applyMatrix4(toM).applyMatrix4(Bi).y;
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

// 図形を組み合わせて、簡単なくつを片足分作る。d は CONFIG.gear.shoes の1つ、M は measure の返り値。
// 返り値は [足の骨に付けるくつ, すねの骨に付けるはき口]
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
  add(ball, up, C.x, b.min.y + H * 0.52, C.z + L * 0.02, W, H * 1.05, L); // 足の甲
  add(ball, sole, C.x, b.min.y + H * 0.12, C.z + L * 0.02, W * 1.06, H * 0.3, L * 1.06); // 底
  // はき口。切る高さの脚より少し太く、少し上まで伸ばして、切り口を隠す。太さは足の大きさを上限にする
  const R = M.ring;
  const rc = R ? R.getCenter(new THREE.Vector3()) : new THREE.Vector3(C.x, b.max.y + H * 0.5, C.z - L * 0.15);
  const rs = R ? R.getSize(new THREE.Vector3()) : new THREE.Vector3(W * 0.6, 0, L * 0.4);
  const rad = Math.min(Math.max(rs.x, rs.z) * 0.5 * 1.18 + 0.002, Math.max(W, L) * 0.45);
  const y0 = b.min.y + H * 0.45;
  const y1 = (R ? R.max.y : rc.y) + H * 0.08;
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
  addC(new THREE.TorusGeometry(rad * 1.02, rad * 0.16, 8, 20), sole, rc.x, y1, rc.z).rotation.x = Math.PI / 2; // はき口のふち
  deco(d, add, addC, sole, { C, W, H, L, b, rc, rad, y1 });
  bake(g);
  bake(gc);
  if (M.toLeg) gc.applyMatrix4(M.toLeg);
  else g.add(gc); // すねの骨がないときは足に付ける
  return [g, gc];
}

// くつの GLB を読み、{ parts, size, min, ctr } を Promise で返す。読めなければ null。
// 素材 id ごとに1回だけ読み、形と材質はどのキャラでも使い回す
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

// GLB のくつを片足分作る。S は shoeModel の結果、M は measure の返り値。
// GLB は、つま先が +Z、上が +Y、底が y=0 の左足。素材を build するときに、この向きにそろえてある
function modelShoe(S, M) {
  const g = new THREE.Group();
  g.quaternion.setFromRotationMatrix(M.B);
  const b = M.box;
  const F = b.getSize(new THREE.Vector3());
  const C = b.getCenter(new THREE.Vector3());
  const k = CONFIG.gear.shoeFit;
  const s = (F.z * k) / S.size.z; // 足の長さに合わせる
  // 幅は足より狭くしない。ただし、横に広げるのは長さの倍率の 1.25 倍まで
  const sx = Math.min(Math.max(s, (F.x * k) / S.size.x), s * 1.25);
  const base = b.min.y - F.y * 0.02;
  const top = M.cutB + F.y * CONFIG.gear.shoeTop;
  // 上の端が脚の切り口より上に来るまで、縦に伸ばす。上限は shoeTall 倍
  const sy = Math.min(Math.max(s, (top - base) / S.size.y), s * CONFIG.gear.shoeTall);
  const inner = new THREE.Group();
  inner.scale.set(sx * (M.side === 'Right' ? -1 : 1), sy, s); // 右足は左右を反転する
  inner.position.set(
    C.x - S.ctr.x * sx * (M.side === 'Right' ? -1 : 1),
    base - S.min.y * sy,
    C.z + F.z * 0.02 - S.ctr.z * s,
  );
  for (const p of S.parts) inner.add(new THREE.Mesh(p.geometry, lookOf(p.material)));
  g.add(inner);
  return g;
}

// くつの GLB を先に読んでおく。VS 画面の絵を撮るときに間に合わせるため
export function preloadShoes(d) {
  if (d?.model) shoeModel(d.model);
}

// 足がないおばけのくつ。すその下に浮かべる1足を作り、Promise で返す。GLB を読めないときは null。
// d は CONFIG.gear.shoes の1つ、len はくつの長さ（m）、x は中央から左右のくつまでの距離。
// 返り値の Group の子は2つで、つま先は +Z、底は y=0。+X が左足、-X が右足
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
        // GLB は左足なので、右足は左右を反転する
        const m = side < 0 ? -1 : 1;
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

// 簡単なくつの飾り。種類は d.deco で選び、accent は飾りの材質、最後の引数は buildShoe で求めた寸法。
//   spike 底のとげ、wing はき口の横の羽、spring かかとのばね、
//   star 横の星、jet かかとの噴射口、bolt 横の稲妻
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

// 部品を材質ごとに1つの形にまとめ、描画の回数を減らす。
// 足元には別に丸い影を描いているので、くつの影は落とさない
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

// キャラの体（createMixamoBody の holder）に、くつのはきかえを用意する。足の骨がなければ null を返す。
//
// set(d) の d は CONFIG.gear.shoes の1つ。null か std なら、もとのくつにもどす。
// 返り値の Promise は、くつを読みこんで付けおわると解決する。VS 画面の絵を撮る前に待つのに使う
export function createShoes(holder) {
  const meshes = [];
  holder.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.attributes.skinIndex) meshes.push(o);
  });
  if (!meshes.length) return null;
  // 足の頂点の、いちばん上といちばん下の高さ
  let footTop = -Infinity;
  let minY = Infinity;
  const recs = meshes.map((m) => {
    const g = m.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    const names = m.skeleton.bones.map((b) => b.name);
    // dom は頂点ごとの、最も強く付いている骨の番号。leg は脚の骨に付いた頂点が 1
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
    // 形は同じモデルのキャラどうしで使い回すので、属性がもうあれば作らない
    if (!g.attributes.aLeg) g.setAttribute('aLeg', new THREE.BufferAttribute(leg, 1));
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
  // くつの名前ごとの、骨に付けた物の配列。読んでいる間は Promise が入る
  const built = new Map();
  let cur = null;
  const show = () => {
    const objs = cur && built.get(cur);
    U.on.value = Array.isArray(objs) ? 1 : 0; // 読みおわるまではもとのくつ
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
      const id = d?.deco ? d.name : null; // 飾りのない std はもとのくつ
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
