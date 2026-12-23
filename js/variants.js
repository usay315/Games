// ゴールド・ダーク・きょだい・ぼうそうの見た目。タワーのボス、へんしんチケット、色ちがいで使う
//
// 新しいモデルは作らず、もとのキャラに次のものを足す。数字は CONFIG.variants にある。
//   色            もとの色を薄め、金色や紫などを掛ける（材質のシェーダーに足す）
//   ふちの光      体の輪郭が、ゆっくり明るくなったり暗くなったりする
//   光のつぶ      足元から上へのぼる。ぼうそうでは、頭から出る湯気になる
//   光る目        ダークだけ。頭の骨に、光る点を2つ付ける
//   おこりマーク  ぼうそうだけ。頭の横に出す
// きょだいは、体を大きくするだけで色は変えない。ダークは、怖くなりすぎないように、黒や赤ではなく紫とピンクの光にする。
//
// 足の速さや届く距離などの強さは、ここでは変えない。CONFIG.variants の mods を、js/game/actors.js の setChar が掛ける。
import * as THREE from 'three';
import { CONFIG } from './config.js';

// 光のつぶと目に使う、ぼかした丸の絵
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}

// シェーダーに渡す値。同じ種類のキャラどうしで共有し、ふちの光の明暗をまとめて動かす。
// vK は、もとの色を薄める割合、明るさ、ふちの光の細さ（大きいほど細い）、ふちの光の強さ
const shared = {};
function uniformsOf(name) {
  if (shared[name]) return shared[name];
  const V = CONFIG.variants[name];
  return (shared[name] = {
    vTint: { value: new THREE.Color(V.tint) },
    vRim: { value: new THREE.Color(V.rim.color) },
    vK: { value: new THREE.Vector4(V.desat, V.bright, V.rim.pow, V.rim.k) },
  });
}

// 色を掛けられる材質の種類
const KINDS = ['isMeshLambertMaterial', 'isMeshToonMaterial', 'isMeshStandardMaterial', 'isMeshPhongMaterial'];
// 材質を複製し、色とふちの光を足して返す
function paint(m, name) {
  const V = CONFIG.variants[name];
  const U = uniformsOf(name);
  // マイせんしゅのパーツのように、ほかのキャラと材質を共有しているものがあるので、複製してから変える
  const n = m.clone();
  n.emissive?.set(V.emissive);
  // onBeforeCompile は clone では写らないので、もとの処理（js/face.js など）を先に呼ぶ
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  const chained = prev !== THREE.Material.prototype.onBeforeCompile;
  n.onBeforeCompile = function (sh, r) {
    if (chained) prev.call(this, sh, r);
    Object.assign(sh.uniforms, U);
    // color_fragment の直前に入れる。テクスチャと表情の絵を合わせた色に掛けるため
    sh.fragmentShader = `uniform vec3 vTint;\nuniform vec3 vRim;\nuniform vec4 vK;\n${sh.fragmentShader
      .replace(
        '#include <color_fragment>',
        `{ float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vTint, vK.x) * vK.y; }
  #include <color_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  { float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance += vRim * pow(rimF, vK.z) * vK.w; }`,
      )}`;
  };
  n.customProgramCacheKey = function () {
    return chained ? `${prevKey.call(this)}|variant-${name}` : `variant-${name}`;
  };
  return n;
}

// 光る目を付ける位置を、左右の順にワールド座標で返す。顔が見つからなければ null。
// 高さは、頭の骨から faceDY だけ上（顔の中央）に E.y を足したもの。
// その高さで顔の左右の端を調べ、中央から顔の幅の E.x 倍だけ左右に離す
function findEyes(av, key, E) {
  const root = av.root;
  const head = av.headBone || av.bones.head;
  root.updateMatrixWorld(true);
  const h = root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
  const y = h.y + (CONFIG.models.faceDY?.[key] ?? 0.17) + (E.y || 0);
  const pts = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const n = o.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v);
      v.applyMatrix4(o.matrixWorld);
      root.worldToLocal(v);
      // 顔の前の側だけを集める。キャラの正面は -Z
      if (Math.abs(v.y - y) < 0.025 && Math.abs(v.x - h.x) < 0.25 && v.z < h.z) pts.push(v.clone());
    }
  });
  if (pts.length < 8) return null;
  // 最も前の点から 3 cm までを顔の面とする。髪の横や耳を入れないため
  const zf = Math.min(...pts.map((p) => p.z));
  const face = pts.filter((p) => p.z < zf + 0.03);
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const p of face) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
  }
  const cx = (x0 + x1) / 2;
  const w = x1 - x0;
  return [-1, 1]
    .map((s) => {
      const ex = cx + s * w * E.x;
      let z = Infinity;
      for (const p of pts) if (Math.abs(p.x - ex) < Math.max(0.008, w * 0.06)) z = Math.min(z, p.z);
      if (!Number.isFinite(z)) return null;
      return root.localToWorld(new THREE.Vector3(ex, y, z - 0.006)); // 顔の面より少し前
    })
    .filter(Boolean);
}

// ぼうそうの頭に出す、おこりマークの絵。まんがの怒りの印の形で、4本の曲線に白いふちを付ける。
// 絵文字は端末によって形が違うので、canvas で描く
let markTex = null;
function angerMark(color) {
  if (markTex) return markTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.translate(64, 64);
  g.lineCap = 'round';
  for (const [w, c] of [
    [26, '#ffffff'],
    [14, `#${new THREE.Color(color).getHexString()}`],
  ]) {
    for (let k = 0; k < 4; k++) {
      g.save();
      g.rotate((k * Math.PI) / 2);
      g.beginPath();
      g.moveTo(14, 46);
      g.quadraticCurveTo(16, 16, 46, 14);
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
      g.restore();
    }
  }
  markTex = new THREE.CanvasTexture(cv);
  markTex.colorSpace = THREE.SRGBColorSpace;
  return markTex;
}

// 頭の骨の位置と、頭の頂上の高さを返す（どちらも root から見た値）。頂上は、頭の骨の近くにある頂点から求める
function headTop(av) {
  const root = av.root;
  const head = av.headBone || av.bones.head;
  root.updateMatrixWorld(true);
  const h = root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
  let top = h.y;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const n = o.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 3) {
      o.getVertexPosition(i, v);
      v.applyMatrix4(o.matrixWorld);
      root.worldToLocal(v);
      if (v.y > top && Math.abs(v.x - h.x) < 0.3 && Math.abs(v.z - h.z) < 0.3) top = v.y;
    }
  });
  return { head: h, top };
}

// キャラの見た目を変える。av は createAvatar の返り値、name は CONFIG.variants の名前、
// key はキャラの名前（CONFIG.models.faceDY を引くのに使う）。
// 返り値の update(dt, t) を毎フレーム呼ぶと、光のつぶとふちの光が動く。t は経過時間（秒）
export function applyVariant(av, name, key) {
  const V = CONFIG.variants[name];
  if (!V) return null;
  if (V.size) av.setSize(V.size);
  // 体・服・ラケットに色を掛ける。半透明の物・影・光の帯は変えない。きょだいには tint がないので、何もしない
  const done = new Map();
  if (V.tint != null) {
    av.root.traverse((o) => {
      if (!o.isMesh || o.isPoints || o.isSprite) return;
      const mats = [].concat(o.material);
      const out = mats.map((m) => {
        if (!m || m.transparent || !KINDS.some((k) => m[k])) return m;
        if (!done.has(m)) done.set(m, paint(m, name));
        return done.get(m);
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
  }

  const HT = V.mark || V.spark?.from === 'head' ? headTop(av) : null;
  // 光のつぶ。root に付け、足元からのぼらせる。ぼうそうでは、頭の頂上から出す
  const S = V.spark || { n: 0, size: 0, r: 0, h: 1, speed: 0, color: 0 };
  const n = S.n;
  const y0 = S.from === 'head' ? HT.top - 0.08 : 0;
  const cx = S.from === 'head' ? HT.head.x : 0;
  const cz = S.from === 'head' ? HT.head.z : 0;
  const C = S.steam ? 4 : 3; // 湯気には透明度も使う
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * C);
  const seed = [];
  for (let i = 0; i < n; i++) {
    seed.push({
      a: Math.random() * Math.PI * 2,
      r: S.r * (0.55 + 0.45 * Math.random()),
      y: Math.random() * S.h,
      sp: S.speed * (0.7 + 0.6 * Math.random()),
      w: 0.6 + Math.random() * 1.4,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, C));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      map: glow(),
      size: S.size,
      vertexColors: true,
      transparent: true,
      blending: S.steam ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  if (n) av.root.add(pts);
  const base = new THREE.Color(S.color);

  // 光る目
  if (V.eyes) {
    const head = av.headBone || av.bones.head;
    const at = findEyes(av, key, V.eyes) || [];
    const sc = head.getWorldScale(new THREE.Vector3()).x || 1;
    for (const w of at) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow(),
          color: V.eyes.color,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sp.scale.setScalar(V.eyes.size / sc);
      sp.position.copy(head.worldToLocal(w));
      sp.renderOrder = 3;
      // js/avatar.js はこの印を見て、表情の絵が目を閉じている間は消す
      sp.userData.faceEye = true;
      head.add(sp);
    }
  }

  // おこりマーク。頭の頂上の少し横に出し、頭の骨に付ける。頭に隠れないよう、いつも手前に描く
  let mark = null;
  if (V.mark) {
    const head = av.headBone || av.bones.head;
    const at = av.root.localToWorld(new THREE.Vector3(HT.head.x + V.mark.x, HT.top + V.mark.y, HT.head.z));
    const sc = head.getWorldScale(new THREE.Vector3()).x || 1;
    mark = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: angerMark(V.mark.color),
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    mark.userData.base = V.mark.size / sc;
    mark.scale.setScalar(mark.userData.base);
    mark.position.copy(head.worldToLocal(at));
    mark.renderOrder = 3;
    head.add(mark);
  }

  const U = V.rim ? uniformsOf(name) : null;
  return {
    name,
    update(dt, t) {
      if (U) U.vK.value.w = V.rim.k * (1 - V.rim.pulse + V.rim.pulse * (0.5 + 0.5 * Math.sin(t * V.rim.speed)));
      if (mark) mark.scale.setScalar(mark.userData.base * (1 + 0.18 * Math.abs(Math.sin(t * 5))));
      for (let i = 0; i < n; i++) {
        const s = seed[i];
        s.y += s.sp * dt;
        if (s.y > S.h) {
          s.y -= S.h;
          s.a = Math.random() * Math.PI * 2;
        }
        const a = s.a + t * 0.6 * (i % 2 ? 1 : -1);
        const rr = S.steam ? s.r * (1 + (1.5 * s.y) / S.h) : s.r; // 湯気は上で広がる
        pos[i * 3] = cx + Math.cos(a) * rr;
        pos[i * 3 + 1] = y0 + s.y;
        pos[i * 3 + 2] = cz + Math.sin(a) * rr;
        if (S.steam) {
          // 湯気は色を変えず、下で濃く、上で薄くする
          const f = Math.min(1, s.y / (S.h * 0.15)) * Math.min(1, (S.h - s.y) / (S.h * 0.6));
          col[i * 4] = base.r;
          col[i * 4 + 1] = base.g;
          col[i * 4 + 2] = base.b;
          col[i * 4 + 3] = 0.75 * f;
          continue;
        }
        // 下で現れ、上で消える。加算合成なので、色を暗くすると薄く見える。またたきも加える
        const f =
          Math.min(1, s.y / 0.3) * Math.min(1, (S.h - s.y) / (S.h * 0.45)) * (0.65 + 0.35 * Math.sin(t * 6 * s.w + i));
        col[i * 3] = base.r * f;
        col[i * 3 + 1] = base.g * f;
        col[i * 3 + 2] = base.b * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
