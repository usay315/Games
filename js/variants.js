// ダーク・ゴールドのキャラ（チャンピオン・タワーのボス）
// ・新しいモデルは作らない。いまのキャラ（Tripo のモデル）に、色と光をかける（docs/modes-screens.md の「直すところ」5）
//   色：絵の色を少しうすめて、金色・むらさき色をかける（材質のシェーダーに少し足す）
//   ふちの光：体のふち（カメラから見て横を向いている面）が光る。ゆっくり明るく・暗く
//   まわりの光のつぶ：足もとから上へ、ゆっくりのぼる
//   光る目（ダーク）：顔は絵なので、頭の骨に小さな光る点を2つつける。場所は、モデルの顔の面から計算する
// ・こわすぎないよう、ダークは黒・赤ではなく、むらさき・ピンクの光（数字は CONFIG.variants）
// ・ボスのキャラは、ふつうのキャラとは別に作る（js/main.js の setChar。材質は1人ずつ別なので、ふつうのキャラの色は変わらない）
import * as THREE from 'three';
import { CONFIG } from './config.js';

// 光のつぶ・目の絵（まるい ぼかし）
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}

// 色・ふちの光の数字（シェーダーにわたす）。同じ種類のボスは同じものを使う（ゆっくり明るく・暗く を まとめて動かす）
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

const KINDS = ['isMeshLambertMaterial', 'isMeshToonMaterial', 'isMeshStandardMaterial', 'isMeshPhongMaterial'];
function paint(m, name) {
  const V = CONFIG.variants[name], U = uniformsOf(name);
  const n = m.clone(); // 材質は このキャラだけのものにする（ラケットなど、ほかの人と同じ材質を使っている物もあるので）
  n.emissive?.set(V.emissive);
  n.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform vec3 vTint;\nuniform vec3 vRim;\nuniform vec4 vK;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vTint, vK.x) * vK.y; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance += vRim * pow(rimF, vK.z) * vK.w; }`);
  };
  n.customProgramCacheKey = () => `variant-${name}`;
  return n;
}

// 顔の目の場所（キャラの根っこから見た位置）：頭の骨の少し上（顔のまん中）の高さで、顔の前の面にのせる
//   顔のはばは、その高さの 顔の前の面の 左右のはし。目は まん中から はば × eyes.x だけ左右
function findEyes(av, key, E) {
  const root = av.root, head = av.headBone || av.bones.head;
  root.updateMatrixWorld(true);
  const h = root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
  const y = h.y + (CONFIG.models.faceDY?.[key] ?? 0.17) + (E.y || 0);
  const pts = [], v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.attributes.position) return;
    const n = o.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v);
      v.applyMatrix4(o.matrixWorld);
      root.worldToLocal(v);
      if (Math.abs(v.y - y) < 0.025 && Math.abs(v.x - h.x) < 0.25 && v.z < h.z) pts.push(v.clone()); // 顔の前（キャラの正面は -Z）
    }
  });
  if (pts.length < 8) return null;
  // 顔の前の面だけ（髪の横・耳は入れない）：いちばん前の点から 3cm まで
  const zf = Math.min(...pts.map((p) => p.z)), face = pts.filter((p) => p.z < zf + 0.03);
  let x0 = Infinity, x1 = -Infinity;
  for (const p of face) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); }
  const cx = (x0 + x1) / 2, w = x1 - x0;
  return [-1, 1].map((s) => {
    const ex = cx + s * w * E.x;
    let z = Infinity;
    for (const p of pts) if (Math.abs(p.x - ex) < Math.max(0.008, w * 0.06)) z = Math.min(z, p.z);
    if (!Number.isFinite(z)) return null;
    return root.localToWorld(new THREE.Vector3(ex, y, z - 0.006)); // 顔の面の少し前
  }).filter(Boolean);
}

// av：createAvatar の返り値、name：'gold' | 'dark'、key：キャラ（CONFIG.models.faceDY の名前）
// 返り値：{ update(dt, t) }（毎フレーム。光のつぶ・ふちの光）
export function applyVariant(av, name, key) {
  const V = CONFIG.variants[name];
  if (!V) return null;
  // 色：体・服・ラケット（半とうめいの物・影・光の帯は そのまま）
  const done = new Map();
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

  // まわりの光のつぶ（キャラの根っこにつける。足もとから上へ）
  const S = V.spark, n = S.n;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seed = [];
  for (let i = 0; i < n; i++) seed.push({ a: Math.random() * Math.PI * 2, r: S.r * (0.55 + 0.45 * Math.random()), y: Math.random() * S.h, sp: S.speed * (0.7 + 0.6 * Math.random()), w: 0.6 + Math.random() * 1.4 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow(), size: S.size, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  av.root.add(pts);
  const base = new THREE.Color(S.color);

  // 光る目
  if (V.eyes) {
    const head = av.headBone || av.bones.head;
    const at = findEyes(av, key, V.eyes) || [];
    const sc = head.getWorldScale(new THREE.Vector3()).x || 1;
    for (const w of at) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: V.eyes.color, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      sp.scale.setScalar(V.eyes.size / sc);
      sp.position.copy(head.worldToLocal(w));
      sp.renderOrder = 3;
      head.add(sp);
    }
  }

  const U = uniformsOf(name);
  return {
    name,
    update(dt, t) {
      U.vK.value.w = V.rim.k * (1 - V.rim.pulse + V.rim.pulse * (0.5 + 0.5 * Math.sin(t * V.rim.speed)));
      for (let i = 0; i < n; i++) {
        const s = seed[i];
        s.y += s.sp * dt;
        if (s.y > S.h) { s.y -= S.h; s.a = Math.random() * Math.PI * 2; }
        const a = s.a + t * 0.6 * (i % 2 ? 1 : -1);
        pos[i * 3] = Math.cos(a) * s.r; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = Math.sin(a) * s.r;
        // 下で生まれて、上で消える（足し算の光なので、暗くすると うすくなる）。きらきら またたく
        const f = Math.min(1, s.y / 0.3) * Math.min(1, (S.h - s.y) / (S.h * 0.45)) * (0.65 + 0.35 * Math.sin(t * 6 * s.w + i));
        col[i * 3] = base.r * f; col[i * 3 + 1] = base.g * f; col[i * 3 + 2] = base.b * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
