// 3Dキャラクター：骨（スケルトン）入りの人型モデルを作り、骨を動かしてアニメーションさせる。
// 骨の名前は VRM（VRoid Studio などで作れる3Dモデル）の人型に対応させてあるので（VRM_NAMES）、
// あとで .vrm のモデルを読みこんでも、同じ動きのプログラムで動かせる。
import * as THREE from 'three';

// 絵のスタイル（頭の大きさ・体の長さと太さ・目の大きさ・輪郭線の太さ・かげの段数）
export const STYLES = {
  sporty: { label: 'A スポーティ', note: 'すらっとした体つき（いまの形）', head: 1.0, len: 1.0, thick: 1.0, eye: 1.0, outline: 0.011, grad: [120, 200, 255] },
  pop: { label: 'B ポップ', note: '頭と目を大きく、まるっこく', head: 1.28, len: 0.9, thick: 1.18, eye: 1.2, outline: 0.013, grad: [140, 210, 255] },
  chibi: { label: 'C ちびキャラ', note: '2.5頭身のミニキャラ', head: 1.65, len: 0.7, thick: 1.35, eye: 1.4, outline: 0.015, grad: [150, 215, 255] },
  anime: { label: 'D アニメ', note: 'くっきり2色のかげ・太い輪郭線', head: 1.12, len: 1.02, thick: 0.95, eye: 1.3, outline: 0.018, grad: [110, 255] },
};

// キャラクター（タイプとステータス 1〜5：パワー＝球の速さ、スピード＝足の速さ、テクニック＝ジャストの取りやすさ）
export const CHARACTERS = {
  gaku: {
    name: 'ガク', type: 'パワー', stats: { power: 5, speed: 2, tech: 2 }, build: 1.2, height: 1.06, voice: 0.75,
    skin: 0xe4ae86, hair: 0x26262c, hairStyle: 'spiky', eye: 0x3a2618, headband: 0xffffff,
    shirt: 0xe23b3b, accent: 0x26262c, bottoms: 0x26262c, skirt: false,
    shoes: 0x26262c, shoeAccent: 0xe23b3b, racket: 0xe23b3b, band: 0xffffff,
  },
  haru: {
    name: 'ハル', type: 'スピード', stats: { power: 2, speed: 5, tech: 2 }, build: 0.9, height: 1.0, voice: 1.3,
    skin: 0xf6cfae, hair: 0xf2c14e, hairStyle: 'ponytail', eye: 0x2d5a8a,
    shirt: 0x7b5cff, accent: 0x4dd6ff, bottoms: 0xffffff, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x7b5cff, racket: 0x4dd6ff, band: 0x4dd6ff,
  },
  rin: {
    name: 'リン', type: 'テクニック', stats: { power: 2, speed: 2, tech: 5 }, build: 0.94, height: 0.96, voice: 1.2,
    skin: 0xffe0c7, hair: 0x23395b, hairStyle: 'bob', eye: 0x1f6b5c, visor: 0xffffff,
    shirt: 0x17a2a2, accent: 0xffffff, bottoms: 0x23395b, skirt: true,
    shoes: 0xffffff, shoeAccent: 0x17a2a2, racket: 0xffffff, band: 0x17a2a2,
  },
  yu: {
    name: 'ユウ', type: 'バランス', stats: { power: 3, speed: 3, tech: 3 }, build: 1.0, height: 1.0, voice: 1.0,
    skin: 0xffd9b8, hair: 0x5a3a22, hairStyle: 'short', eye: 0x4a2f1c,
    shirt: 0xff7a3d, accent: 0xffd23f, bottoms: 0x2f3e5c, skirt: false,
    shoes: 0xffffff, shoeAccent: 0xff7a3d, racket: 0xffb020, band: 0xffd23f,
  },
};
// いまのゲームで使うキャラ（キャラ選びを作るまでの仮）
export const PRESETS = { player: CHARACTERS.yu, cpu: CHARACTERS.haru };

// 骨：名前、親、親からの位置（メートル）。正面は -z、キャラの右手側が +x
// （体の長さ・太さはスタイルとキャラの体格で、組み立てるときに伸び縮みさせる）
const DEF = [
  ['hips', null, 0, 0.93, 0], ['spine', 'hips', 0, 0.1, 0], ['chest', 'spine', 0, 0.16, 0],
  ['neck', 'chest', 0, 0.2, 0], ['head', 'neck', 0, 0.09, 0],
  ['rUA', 'chest', 0.19, 0.13, 0], ['rLA', 'rUA', 0, -0.26, 0], ['rH', 'rLA', 0, -0.24, 0],
  ['lUA', 'chest', -0.19, 0.13, 0], ['lLA', 'lUA', 0, -0.26, 0], ['lH', 'lLA', 0, -0.24, 0],
  ['rUL', 'hips', 0.09, -0.05, 0], ['rLL', 'rUL', 0, -0.41, 0], ['rF', 'rLL', 0, -0.41, 0],
  ['lUL', 'hips', -0.09, -0.05, 0], ['lLL', 'lUL', 0, -0.41, 0], ['lF', 'lLL', 0, -0.41, 0],
];
export const VRM_NAMES = {
  hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
  rUA: 'rightUpperArm', rLA: 'rightLowerArm', rH: 'rightHand', lUA: 'leftUpperArm', lLA: 'leftLowerArm', lH: 'leftHand',
  rUL: 'rightUpperLeg', rLL: 'rightLowerLeg', rF: 'rightFoot', lUL: 'leftUpperLeg', lLL: 'leftLowerLeg', lF: 'leftFoot',
};
const NAMES = DEF.map((d) => d[0]);
const HEAD_R = 0.19;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// スタイルごとのアニメ調の陰影（段数）と輪郭線
const matCache = new Map();
function makeMats(S) {
  if (matCache.has(S)) return matCache.get(S);
  const grad = new THREE.DataTexture(new Uint8Array(S.grad), S.grad.length, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const outline = new THREE.MeshBasicMaterial({ color: 0x1d2a3a, side: THREE.BackSide });
  outline.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${S.outline.toFixed(4)};`);
  };
  const m = { grad, outline, toon: (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra }) };
  matCache.set(S, m);
  return m;
}
function addOutline(mesh, mat, skeleton) {
  const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, mat) : new THREE.Mesh(mesh.geometry, mat);
  if (mesh.isSkinnedMesh) { o.bind(skeleton, mesh.bindMatrix); o.frustumCulled = false; }
  o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale);
  mesh.parent.add(o);
}

// ---------- 顔（キャンバスに描いて、顔の前に貼る） ----------
function drawFace(g, W, H, st) {
  g.clearRect(0, 0, W, H);
  const es = st.eyeScale || 1, ink = '#2a1d17', cx = W / 2, ey = H * 0.53, ex = 54 * (1 + (es - 1) * 0.3); // 前髪にかからない高さ
  const e = st.expr, closed = st.blink && ['normal', 'focus', 'sad', 'surprised'].includes(e);
  g.lineCap = g.lineJoin = 'round';
  // ほほ
  g.fillStyle = `rgba(255,120,130,${e === 'happy' ? 0.45 : 0.28})`;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 84, H * 0.72, 20, 11, 0, 0, Math.PI * 2); g.fill(); }
  // まゆ（k＞0：内側が下がる＝きりっ、k＜0：内側が上がる＝こまり顔）
  g.strokeStyle = ink; g.lineWidth = 6;
  const [dy, k] = { focus: [4, 0.6], happy: [-6, -0.2], sad: [-4, -0.8], effort: [6, 1], surprised: [-12, -0.1] }[e] || [0, 0];
  for (const s of [-1, 1]) {
    const bx = cx + s * ex, by = H * 0.3 + dy;
    g.beginPath();
    g.moveTo(bx - s * 20, by + k * 12);
    g.quadraticCurveTo(bx, by - 8, bx + s * 20, by - k * 4);
    g.stroke();
  }
  // 目
  for (const s of [-1, 1]) {
    const x = cx + s * ex;
    if (closed || e === 'happy') {
      g.lineWidth = 6; g.beginPath();
      if (e === 'happy') { g.moveTo(x - 18, ey + 6); g.quadraticCurveTo(x, ey - 16, x + 18, ey + 6); }
      else { g.moveTo(x - 18, ey); g.quadraticCurveTo(x, ey + 10, x + 18, ey); }
      g.stroke();
      continue;
    }
    if (e === 'effort') {
      g.lineWidth = 7; g.beginPath();
      g.moveTo(x - s * 16, ey - 14); g.lineTo(x + s * 14, ey); g.lineTo(x - s * 16, ey + 14);
      g.stroke();
      continue;
    }
    const ry = (e === 'surprised' ? 34 : 30) * es, rx = (e === 'surprised' ? 25 : 23) * es;
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2); g.fill();
    const px = x + st.gx * 7, py = ey + st.gy * 6 + (e === 'sad' ? 6 : 0);
    g.fillStyle = st.eye; g.beginPath(); g.arc(px, py, (e === 'surprised' ? 13 : 18) * es, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#140d0a'; g.beginPath(); g.arc(px, py, 7 * es, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px - 5 * es, py - 6 * es, 4.5 * es, 0, Math.PI * 2); g.fill();
    // まぶた（集中・かなしいときは少し下がる）
    const lid = { focus: 0.35, sad: 0.45 }[e] || 0;
    g.fillStyle = st.skinCss;
    if (lid) g.fillRect(x - rx - 2, ey - ry - 2, rx * 2 + 4, ry * 2 * lid + 2);
    g.lineWidth = 5; g.strokeStyle = ink; g.beginPath();
    g.ellipse(x, ey, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  }
  // 口
  const my = H * 0.86;
  g.strokeStyle = ink; g.lineWidth = 5; g.fillStyle = '#b5313f';
  g.beginPath();
  if (e === 'happy') { g.moveTo(cx - 26, my - 6); g.quadraticCurveTo(cx, my + 34, cx + 26, my - 6); g.closePath(); g.fill(); g.stroke(); }
  else if (e === 'effort') { g.ellipse(cx, my + 4, 14, 18, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (e === 'surprised') { g.ellipse(cx, my + 2, 9, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (e === 'sad') { g.moveTo(cx - 16, my + 8); g.quadraticCurveTo(cx, my - 6, cx + 16, my + 8); g.stroke(); }
  else if (e === 'focus') { g.moveTo(cx - 12, my + 2); g.lineTo(cx + 12, my + 2); g.stroke(); }
  else { g.moveTo(cx - 16, my); g.quadraticCurveTo(cx, my + 12, cx + 16, my); g.stroke(); }
}

// ---------- ポーズ（骨ごとの回転 [x, y, z]、hipY＝腰の上下、roll/drop＝飛びこみの傾き・沈み） ----------
// 腕・脚：x＋＝前へ。右腕・右脚は z＋＝外側、左は z−＝外側。背骨・首・頭：x＋＝後ろへそる、y＋＝左を向く
const READY = {
  hipY: -0.05, roll: 0, drop: 0,
  hips: [0, 0, 0], spine: [-0.14, 0, 0], chest: [-0.05, 0, 0], neck: [0.08, 0, 0], head: [0.06, 0, 0],
  rUA: [0.55, 0, 0.2], rLA: [0.95, 0, 0], rH: [0.2, 0, 0], lUA: [0.6, 0, -0.28], lLA: [1.05, 0, 0], lH: [0, 0, 0],
  rUL: [0.38, 0, 0.1], rLL: [-0.7, 0, 0], rF: [0.32, 0, 0], lUL: [0.38, 0, -0.1], lLL: [-0.7, 0, 0], lF: [0.32, 0, 0],
};
const P = (o) => o;
const FORE = {
  tb: P({ hipY: -0.08, hips: [0, -0.55, 0], spine: [-0.15, -0.3, 0], chest: [-0.05, -0.7, 0], head: [0.05, 0.9, 0],
    rUA: [-0.55, 0, 0.95], rLA: [0.75, 0, 0], rH: [0.35, 0, 0], lUA: [1.35, 0, 0.35], lLA: [0.15, 0, 0],
    rUL: [0.3, 0, 0.18], rLL: [-0.8, 0, 0], rF: [0.5, 0, 0], lUL: [0.5, 0, -0.05], lLL: [-0.55, 0, 0], lF: [0.05, 0, 0] }),
  c: P({ hipY: -0.06, hips: [0, 0.25, 0], spine: [-0.15, 0.15, 0], chest: [-0.05, 0.35, 0], head: [0.1, -0.35, 0],
    rUA: [0.95, 0, 1.0], rLA: [0.3, 0, 0], rH: [0, 0, 0], lUA: [0.5, 0, -0.65], lLA: [0.6, 0, 0],
    rUL: [0.2, 0, 0.12], rLL: [-0.5, 0, 0], rF: [0.3, 0, 0], lUL: [0.45, 0, -0.08], lLL: [-0.5, 0, 0], lF: [0.05, 0, 0] }),
  ft: P({ hipY: -0.04, hips: [0, 0.5, 0], spine: [-0.1, 0.3, 0], chest: [-0.05, 0.7, 0], head: [0.1, -0.7, 0],
    rUA: [1.7, 0, -0.35], rLA: [1.6, 0, 0], rH: [0.3, 0, 0], lUA: [0.4, 0, -0.85], lLA: [1.2, 0, 0] }),
};
const BACK = {
  tb: P({ hipY: -0.08, hips: [0, 0.55, 0], spine: [-0.15, 0.35, 0], chest: [-0.05, 0.9, 0], head: [0.05, -1.1, 0],
    rUA: [0.7, 0, -1.15], rLA: [0.8, 0, 0], rH: [0.2, 0, 0], lUA: [0.9, 0, -0.2], lLA: [1.1, 0, 0],
    rUL: [0.5, 0, 0.05], rLL: [-0.55, 0, 0], rF: [0.05, 0, 0], lUL: [0.3, 0, -0.18], lLL: [-0.8, 0, 0], lF: [0.5, 0, 0] }),
  c: P({ hipY: -0.06, hips: [0, -0.1, 0], spine: [-0.15, -0.05, 0], chest: [-0.05, -0.15, 0], head: [0.1, 0.25, 0],
    rUA: [1.0, 0, 0.6], rLA: [0.1, 0, 0], lUA: [0.3, 0, -0.95], lLA: [0.4, 0, 0] }),
  ft: P({ hipY: -0.04, hips: [0, -0.3, 0], spine: [-0.1, -0.2, 0], chest: [-0.05, -0.5, 0], head: [0.1, 0.45, 0],
    rUA: [1.9, 0, 1.15], rLA: [0.3, 0, 0], rH: [0.2, 0, 0], lUA: [0.2, 0, -1.25], lLA: [0.3, 0, 0] }),
};
const SERVE = {
  trophy: P({ hipY: -0.13, hips: [0, -0.4, 0], spine: [0.2, -0.25, 0], chest: [0.12, -0.3, 0], neck: [0.2, 0, 0], head: [0.45, 0.5, 0],
    lUA: [2.95, 0, -0.1], lLA: [0.1, 0, 0], rUA: [0.3, 0, 1.45], rLA: [1.9, 0, 0], rH: [0.5, 0, 0],
    rUL: [0.5, 0, 0.12], rLL: [-1.0, 0, 0], rF: [0.5, 0, 0], lUL: [0.55, 0, -0.08], lLL: [-1.0, 0, 0], lF: [0.45, 0, 0] }),
  c: P({ hipY: 0.04, hips: [0, 0.1, 0], spine: [-0.1, 0.2, 0], chest: [-0.12, 0.35, 0], neck: [0.15, 0, 0], head: [0.35, 0, 0],
    rUA: [2.95, 0, 0.3], rLA: [0.1, 0, 0], rH: [0, 0, 0], lUA: [1.0, 0, -0.5], lLA: [0.5, 0, 0],
    rUL: [0.05, 0, 0.05], rLL: [-0.1, 0, 0], rF: [0.05, 0, 0], lUL: [0.1, 0, -0.05], lLL: [-0.15, 0, 0], lF: [0.05, 0, 0] }),
  ft: P({ hipY: -0.08, hips: [0, 0.4, 0], spine: [-0.35, 0.4, 0], chest: [-0.2, 0.5, 0], head: [-0.1, -0.3, 0],
    rUA: [0.9, 0, -0.8], rLA: [0.5, 0, 0], lUA: [0.3, 0, -0.35], lLA: [0.5, 0, 0], rUL: [0.65, 0, 0.05], rLL: [-0.6, 0, 0] }),
};
const DIVE = (s) => ({ roll: 1, drop: -0.32, hipY: 0, spine: [-0.1, 0, 0], head: [0.2, 0, s * 0.3],
  rUA: [1.3, 0, s > 0 ? 1.5 : -0.4], rLA: [0.2, 0, 0], lUA: [1.0, 0, s > 0 ? 0.3 : -1.5], lLA: [0.4, 0, 0],
  rUL: [-0.25, 0, 0.25], rLL: [-0.4, 0, 0], lUL: [-0.1, 0, -0.25], lLL: [-0.6, 0, 0] });
const CHEER = [
  P({ hipY: -0.12, lUA: [1.3, 0, -0.25], lLA: [2.1, 0, 0], rUA: [0.3, 0, 0.4], rLA: [0.6, 0, 0], spine: [-0.2, 0, 0] }),
  P({ hipY: 0.12, lUA: [2.9, 0, -0.35], lLA: [0.7, 0, 0], rUA: [0.4, 0, 0.6], rLA: [0.3, 0, 0], spine: [0.08, 0, 0], head: [0.35, 0, 0],
    rUL: [0.1, 0, 0.1], rLL: [-0.4, 0, 0], lUL: [0.3, 0, -0.1], lLL: [-1.0, 0, 0] }),
];
const SAD = P({ hipY: -0.02, spine: [-0.12, 0, 0], chest: [-0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.4, 0, 0],
  rUA: [0.15, 0, 0.1], rLA: [0.25, 0, 0], lUA: [0.1, 0, -0.08], lLA: [0.2, 0, 0],
  rUL: [0.1, 0, 0.05], rLL: [-0.2, 0, 0], rF: [0.1, 0, 0], lUL: [0.1, 0, -0.05], lLL: [-0.2, 0, 0], lF: [0.1, 0, 0] });

const mixPose = (a, b, e, base) => {
  const out = {};
  for (const k in base) {
    const va = a?.[k] ?? base[k], vb = b?.[k] ?? base[k];
    out[k] = Array.isArray(va) ? [va[0] + (vb[0] - va[0]) * e, va[1] + (vb[1] - va[1]) * e, va[2] + (vb[2] - va[2]) * e] : va + (vb - va) * e;
  }
  return out;
};
// keys：[[時間, ポーズ または null（＝ふだんの姿勢）], ...]
function sample(keys, time, base) {
  let i = 0;
  while (i < keys.length - 1 && time > keys[i + 1][0]) i++;
  const [t0, p0] = keys[i], [t1, p1] = keys[Math.min(i + 1, keys.length - 1)];
  const u = t1 > t0 ? clamp((time - t0) / (t1 - t0), 0, 1) : 1;
  return mixPose(p0, p1, u * u * (3 - 2 * u), base);
}
const addY = (pose, bone, dy) => (pose[bone] ? { ...pose, [bone]: [pose[bone][0], pose[bone][1] + dy, pose[bone][2]] } : pose);

// ---------- 組み立て ----------
export function createAvatar(p, S = STYLES.sporty) {
  const M = makeMats(S), toon = M.toon;
  const L = S.len * (p.height || 1);          // 体の長さ
  const T = S.thick * (p.build || 1);        // 体の太さ・肩はば
  const HS = S.head;                         // 頭の大きさ
  const rigid = (parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], line = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot);
    m.castShadow = true;
    parent.add(m);
    if (line) addOutline(m, M.outline);
    return m;
  };
  const group = (parent, scale, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.scale.setScalar(scale); g.position.set(...pos); parent.add(g); return g; };

  const root = new THREE.Group();
  const bones = {}, rest = {};
  const ankleH = 0.06 * T;
  for (const [n, parent, x, y, z] of DEF) {
    const b = new THREE.Bone();
    b.name = n;
    if (n === 'hips') b.position.set(0, 0.87 * L + ankleH, 0);
    else b.position.set(x * T, y * L, z);
    (parent ? bones[parent] : root).add(b);
    bones[n] = b;
  }
  root.updateMatrixWorld(true);
  const W = {};
  for (const n of NAMES) { W[n] = new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld); rest[n] = bones[n].position.clone(); }
  const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const C = (hex) => new THREE.Color(hex);
  const skin = C(p.skin), shirt = C(p.shirt), accent = C(p.accent), bottoms = C(p.bottoms), sock = C(0xffffff);
  const hy = W.hips.y, ry = (y) => hy + (y - 0.93) * L; // いまの形での高さ → この体での高さ

  // 体（胴・首・腕・脚）は1つのなめらかなメッシュにして、関節でしなやかに曲がるよう骨に重みをつける
  const acc = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
  const add = (geo, wFn, cFn) => {
    const pa = geo.attributes.position, na = geo.attributes.normal, base = acc.pos.length / 3, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      acc.pos.push(v.x, v.y, v.z); acc.nor.push(na.getX(i), na.getY(i), na.getZ(i));
      const [i0, w0, i1, w1] = wFn(v); acc.si.push(i0, i1, 0, 0); acc.sw.push(w0, w1, 0, 0);
      const c = cFn(v); acc.col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < geo.index.count; i++) acc.idx.push(base + geo.index.getX(i));
  };
  const tube = (A, B, r0, r1, iA, iB, iP, cFn) => {
    const dir = B.clone().sub(A), len = dir.length();
    const g = new THREE.CylinderGeometry(r1 * T, r0 * T, len, 18, 16, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    g.translate(A.x, A.y, A.z);
    const tOf = (v) => v.clone().sub(A).dot(dir) / (len * len);
    add(g, (v) => {
      const t = tOf(v), wEnd = smooth(0.72, 1.05, t), wStart = iP !== undefined ? smooth(0.2, -0.05, t) * 0.5 : 0;
      if (wEnd > 0) return [iA, 1 - wEnd, iB, wEnd];
      if (wStart > 0) return [iA, 1 - wStart, iP, wStart];
      return [iA, 1, 0, 0];
    }, (v) => cFn(tOf(v)));
  };
  const joint = (at, r, iA, iB, col) => {
    const g = new THREE.SphereGeometry(r * T, 16, 10);
    g.translate(at.x, at.y, at.z);
    add(g, () => [iA, 0.5, iB, 0.5], () => col);
  };
  // 胴：腰〜肩（ろくろで回した形を、前後に少しつぶす）。色の境目の前後に点を置いて、色をくっきり分ける
  const prof = [[0.001, 0.8], [0.12, 0.82], [0.15, 0.88], [0.1515, 0.918], [0.1515, 0.922], [0.152, 0.96], [0.142, 1.05], [0.145, 1.14], [0.157, 1.198], [0.157, 1.202], [0.16, 1.243], [0.16, 1.247], [0.168, 1.31], [0.13, 1.38], [0.06, 1.41], [0.001, 1.42]];
  const torso = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * T, ry(y))), 28);
  torso.scale(1, 1, 0.72);
  const yS = W.spine.y, yC = W.chest.y, yPants = ry(0.92), yLine0 = ry(1.2), yLine1 = ry(1.245);
  add(torso, (v) => {
    const y = v.y;
    if (y < yS - 0.05) return [I.hips, 1, 0, 0];
    if (y < yS + 0.05) { const w = smooth(yS - 0.05, yS + 0.05, y); return [I.hips, 1 - w, I.spine, w]; }
    if (y < yC - 0.04) return [I.spine, 1, 0, 0];
    if (y < yC + 0.06) { const w = smooth(yC - 0.04, yC + 0.06, y); return [I.spine, 1 - w, I.chest, w]; }
    return [I.chest, 1, 0, 0];
  }, (v) => (v.y < yPants ? bottoms : v.y > yLine0 && v.y < yLine1 ? accent : shirt));
  tube(new THREE.Vector3(0, ry(1.37), 0), new THREE.Vector3(0, W.head.y + 0.05 * HS, 0), 0.055, 0.05, I.neck, I.head, I.chest, () => skin);
  for (const s of ['r', 'l']) {
    const sleeve = (t) => (t < 0.38 ? shirt : t < 0.43 ? accent : skin);
    tube(W[s + 'UA'], W[s + 'LA'], 0.05, 0.042, I[s + 'UA'], I[s + 'LA'], I.chest, sleeve);
    tube(W[s + 'LA'], W[s + 'H'], 0.041, 0.033, I[s + 'LA'], I[s + 'H'], undefined, () => skin);
    joint(W[s + 'UA'], 0.054, I.chest, I[s + 'UA'], shirt);
    joint(W[s + 'LA'], 0.042, I[s + 'UA'], I[s + 'LA'], skin);
    tube(W[s + 'UL'], W[s + 'LL'], 0.078, 0.058, I[s + 'UL'], I[s + 'LL'], I.hips, (t) => (t < 0.3 && !p.skirt ? bottoms : skin));
    tube(W[s + 'LL'], W[s + 'F'], 0.056, 0.038, I[s + 'LL'], I[s + 'F'], undefined, (t) => (t > 0.8 ? sock : skin));
    joint(W[s + 'LL'], 0.058, I[s + 'UL'], I[s + 'LL'], skin);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(acc.si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(acc.sw, 4));
  geo.setIndex(acc.idx);
  const skeleton = new THREE.Skeleton(NAMES.map((n) => bones[n]));
  const body = new THREE.SkinnedMesh(geo, toon(0xffffff, { vertexColors: true }));
  body.castShadow = true;
  body.frustumCulled = false;
  root.add(body);
  body.bind(skeleton);
  addOutline(body, M.outline, skeleton);

  // 頭・顔・髪（頭まわりはまとめてスタイルの大きさにする）
  const skinMat = toon(p.skin), hairMat = toon(p.hair), accMat = toon(p.accent);
  const head = group(bones.head, HS), hc = [0, 0.15, 0], hs = [1, 1.04, 0.96];
  rigid(head, new THREE.SphereGeometry(HEAD_R, 32, 20), skinMat, hc, hs);
  const FW = 320, FH = 200, cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const fctx = cv.getContext('2d'), ftex = new THREE.CanvasTexture(cv);
  ftex.colorSpace = THREE.SRGBColorSpace;
  rigid(head, new THREE.SphereGeometry(HEAD_R * 1.012, 32, 20, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.3, Math.PI * 0.45),
    new THREE.MeshToonMaterial({ map: ftex, gradientMap: M.grad, transparent: true, depthWrite: false }), hc, hs, [0, 0, 0], false);
  rigid(head, new THREE.SphereGeometry(0.022, 10, 8), skinMat, [0, 0.095, -0.176], [1, 0.9, 1], [0, 0, 0], false); // 鼻
  for (const s of [-1, 1]) rigid(head, new THREE.SphereGeometry(0.042, 12, 8), skinMat, [s * HEAD_R * 0.98, 0.15, 0.01], [0.6, 1, 0.9]); // 耳
  const hairCap = (thetaLen) => rigid(head, new THREE.SphereGeometry(HEAD_R * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI * thetaLen), hairMat, [0, 0.165, 0.012], [1, 1.04, 0.98]);
  const bangs = (yTop, drop) => { for (const x of [-0.105, -0.035, 0.035, 0.105]) rigid(head, new THREE.SphereGeometry(0.066, 14, 10), hairMat, [x, yTop - Math.abs(x) * drop, -0.155], [1, 0.55, 0.5], [0, 0, -x * 2], false); };
  let tail = null;
  if (p.hairStyle === 'spiky') {
    // つんつん頭（短く立てた髪）
    hairCap(0.47);
    [[0, 0.36, 0.02, 0, 0], [0.08, 0.34, 0.03, 0, -0.5], [-0.08, 0.34, 0.03, 0, 0.5], [0.04, 0.33, 0.1, 0.6, -0.3], [-0.04, 0.33, 0.1, 0.6, 0.3], [0, 0.32, -0.08, -0.5, 0], [0.12, 0.28, -0.04, -0.2, -0.9], [-0.12, 0.28, -0.04, -0.2, 0.9]]
      .forEach(([x, y, z, rx, rz]) => rigid(head, new THREE.ConeGeometry(0.05, 0.13, 10), hairMat, [x, y, z], [1, 1, 1], [rx, 0, rz]));
    rigid(head, new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * 0.28), hairMat, [0, 0.15, 0.01], [1, 1.04, 0.98], [0, 0, 0], false);
  } else if (p.hairStyle === 'bob') {
    // ボブ（あごの近くまでの丸いショート）
    hairCap(0.55);
    rigid(head, new THREE.SphereGeometry(HEAD_R * 1.08, 24, 14, 0, Math.PI, Math.PI * 0.4, Math.PI * 0.42), hairMat, [0, 0.15, 0.012], [1.02, 1.04, 1], [0, 0, 0], false);
    for (const s of [-1, 1]) rigid(head, new THREE.SphereGeometry(0.075, 14, 10), hairMat, [s * 0.17, 0.08, 0.02], [0.7, 1.45, 1.1]);
    for (const x of [-0.11, -0.055, 0, 0.055, 0.11]) rigid(head, new THREE.SphereGeometry(0.06, 12, 8), hairMat, [x, 0.27, -0.16], [1, 0.62, 0.45], [0, 0, 0], false);
  } else {
    hairCap(0.52);
    rigid(head, new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * 0.33), hairMat, [0, 0.15, 0.01], [1, 1.04, 0.98], [0, 0, 0], false);
    bangs(0.275, 0.35);
    for (const s of [-1, 1]) rigid(head, new THREE.SphereGeometry(0.06, 12, 10), hairMat, [s * 0.172, 0.13, -0.035], [0.55, 1.35, 0.8], [0, 0, 0], false); // もみあげ
    if (p.hairStyle === 'ponytail') {
      tail = new THREE.Group();
      tail.position.set(0, 0.22, 0.17);
      head.add(tail);
      rigid(tail, new THREE.TorusGeometry(0.035, 0.014, 8, 16), accMat, [0, 0, 0.01], [1, 1, 1], [0, 0, 0], false);
      [[0.075, 0, -0.03, 0.06], [0.07, 0, -0.1, 0.1], [0.06, 0, -0.19, 0.115], [0.045, 0, -0.27, 0.11]].forEach(([r, x, y, z]) => rigid(tail, new THREE.SphereGeometry(r, 14, 10), hairMat, [x, y, z], [1, 1.25, 1]));
    } else {
      rigid(head, new THREE.SphereGeometry(0.05, 10, 8), hairMat, [0.03, 0.36, 0.02], [0.8, 1.3, 0.8], [0.3, 0, -0.4], false); // はねた髪
    }
  }
  if (p.headband) rigid(head, new THREE.TorusGeometry(HEAD_R * 1.04, 0.016, 8, 32), toon(p.headband), [0, 0.22, -0.005], [1, 1, 0.94], [Math.PI / 2 - 0.25, 0, 0], false);
  if (p.visor) {
    const vm = toon(p.visor);
    rigid(head, new THREE.TorusGeometry(HEAD_R * 1.08, 0.014, 8, 32), vm, [0, 0.235, 0], [1, 1, 0.95], [Math.PI / 2 - 0.15, 0, 0], false);
    rigid(head, new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24, 1, false, Math.PI / 2, Math.PI), vm, [0, 0.27, -0.15], [1, 1, 0.75], [-0.25, 0, 0]);
  }

  // 手・くつ・リストバンド・えり・スカート
  for (const s of ['r', 'l']) {
    const sx = s === 'r' ? 1 : -1, hand = group(bones[s + 'H'], T);
    rigid(hand, new THREE.SphereGeometry(0.046, 14, 10), skinMat, [0, -0.045, 0], [0.75, 1.1, 0.55]);
    rigid(hand, new THREE.SphereGeometry(0.018, 8, 6), skinMat, [-sx * 0.028, -0.03, -0.022], [1, 1.4, 1], [0, 0, 0], false);
    const foot = group(bones[s + 'F'], T), shoeMat = toon(p.shoes), soleMat = toon(0x3a3f4a);
    rigid(foot, new THREE.CapsuleGeometry(0.046, 0.13, 4, 12), shoeMat, [0, -0.012, -0.045], [1.05, 0.75, 1], [Math.PI / 2, 0, 0]);
    rigid(foot, new THREE.CapsuleGeometry(0.044, 0.13, 4, 12), soleMat, [0, -0.04, -0.045], [1.1, 0.3, 1.04], [Math.PI / 2, 0, 0], false);
    rigid(foot, new THREE.CapsuleGeometry(0.012, 0.08, 4, 8), toon(p.shoeAccent), [sx * 0.046, -0.005, -0.04], [1, 1, 1], [Math.PI / 2, 0, 0], false);
  }
  rigid(group(bones.rLA, T), new THREE.TorusGeometry(0.039, 0.014, 8, 18), toon(p.band), [0, -0.2 * L / T, 0], [1, 1, 1], [Math.PI / 2, 0, 0], false);
  rigid(group(bones.chest, T), new THREE.TorusGeometry(0.068, 0.016, 8, 20), accMat, [0, 0.2 * L / T, 0], [1, 0.8, 1], [Math.PI / 2, 0, 0], false);
  if (p.skirt) rigid(bones.hips, new THREE.CylinderGeometry(0.155 * T, 0.23 * T, 0.2 * L, 24, 1, true), toon(p.bottoms, { side: THREE.DoubleSide }), [0, -0.09 * L, 0], [1, 1, 0.8]);

  // ラケット（右手）：グリップ・フレーム・ガット
  const racket = new THREE.Group();
  racket.rotation.y = Math.PI / 2;
  bones.rH.add(racket);
  rigid(racket, new THREE.CylinderGeometry(0.017, 0.016, 0.2, 10), toon(0x2b2b33), [0, -0.12, 0]);
  for (const s of [-1, 1]) rigid(racket, new THREE.CylinderGeometry(0.009, 0.009, 0.13, 6), toon(p.racket), [s * 0.03, -0.27, 0], [1, 1, 1], [0, 0, s * 0.3], false);
  rigid(racket, new THREE.TorusGeometry(0.112, 0.012, 8, 32), toon(p.racket), [0, -0.46, 0], [1, 1.28, 1]);
  const sc = document.createElement('canvas');
  sc.width = sc.height = 64;
  const sg = sc.getContext('2d');
  sg.strokeStyle = 'rgba(255,255,255,0.9)'; sg.lineWidth = 1.5;
  for (let i = 4; i < 64; i += 7) { sg.beginPath(); sg.moveTo(i, 0); sg.lineTo(i, 64); sg.moveTo(0, i); sg.lineTo(64, i); sg.stroke(); }
  rigid(racket, new THREE.CircleGeometry(0.108, 28), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, side: THREE.DoubleSide, depthWrite: false }), [0, -0.46, 0], [1, 1.28, 1], [0, 0, 0], false);

  // ---------- 動き ----------
  let runPhase = 0, act = null, blinkT = 2, blinkOn = 0, faceOverride = null, faceTimer = 0, jumpT = 9, jumpH = 0;
  const face = { expr: 'normal', blink: false, gx: 0, gy: 0, eye: '#' + C(p.eye).getHexString(), skinCss: '#' + skin.getHexString(), eyeScale: S.eye };
  let faceKey = '';
  const tailState = { ax: 0, az: 0, vx: 0, vz: 0, prev: new THREE.Vector3() };
  const tmp = new THREE.Vector3();

  function locomotion(dt, info) {
    const yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const vx = info.vel.x, vz = info.vel.z, lx = c * vx - s * vz, lz = s * vx + c * vz;
    const speed = Math.hypot(lx, lz), a = clamp(speed / 5.5, 0, 1);
    runPhase += dt * (5 + speed * 2.0);
    const back = lz > 0.5 * speed && speed > 0.5;          // うしろに下がる
    const th = back ? 0 : clamp(Math.atan2(lx, -lz), -1.3, 1.3) * a; // 進む向きに下半身をひねる
    const sn = Math.sin(runPhase) * (back ? -1 : 1), cs = Math.cos(runPhase);
    const R = READY, m = (x, y) => x + (y - x) * a;
    const bob = (t) => 0.5 + 0.5 * Math.sin(t);
    return {
      hipY: m(R.hipY + Math.sin(info.time * 6) * 0.008, -0.02 + 0.04 * Math.abs(cs)), roll: 0, drop: 0,
      hips: [0, -th, 0], spine: [m(-0.14, -0.3), th * 0.5, 0], chest: [m(-0.05, -0.05), th * 0.5, 0], neck: [0.08, 0, 0], head: [m(0.06, 0.2), 0, 0],
      rUA: [m(0.55, -0.7 * sn + 0.25), 0, m(0.2, 0.15)], rLA: [m(0.95, 1.3), 0, 0], rH: [0.2, 0, 0],
      lUA: [m(0.6, 0.7 * sn + 0.25), 0, m(-0.28, -0.15)], lLA: [m(1.05, 1.3), 0, 0], lH: [0, 0, 0],
      rUL: [m(0.38, 0.8 * sn + 0.2), 0, m(0.1, 0.03)], rLL: [m(-0.7, -0.3 - 1.1 * bob(runPhase + 2.2)), 0, 0], rF: [m(0.32, 0.25), 0, 0],
      lUL: [m(0.38, -0.8 * sn + 0.2), 0, m(-0.1, -0.03)], lLL: [m(-0.7, -0.3 - 1.1 * bob(runPhase + 2.2 + Math.PI)), 0, 0], lF: [m(0.32, 0.25), 0, 0],
    };
  }

  function actionPose(base, dt) {
    if (!act) return base;
    act.t += dt;
    let pose, w;
    const d = act.def;
    if (d.pre && !act.hitAt) {
      pose = sample(d.pre, act.t, base);
      if (act.t > d.pre[d.pre.length - 1][0] + d.hold) api.hit(); // 当たらなくても振りきる
      w = smooth(0, 0.07, act.t);
    } else {
      const t = act.hitAt ? act.t - act.hitAt : act.t, keys = d.post || d.keys, end = keys[keys.length - 1][0];
      pose = sample(keys, t, base);
      w = act.hitAt ? 1 : smooth(0, 0.07, t);
      if (t >= end) { act = null; return base; }
    }
    return mixPose(base, pose, w, base);
  }

  const api = {
    root, bones, skeleton,
    // name：'fore' | 'back' | 'serve' | 'smash' | 'dive' | 'cheer' | 'sad' | 'split'
    act(name, o = {}) {
      if (name === 'split' && act && act.name !== 'split') return;
      const lane = o.lane || 0, vol = o.volley ? 0.5 : 1;
      let def;
      if (name === 'fore' || name === 'back') {
        const S = name === 'fore' ? FORE : BACK;
        const k = (pose) => (vol < 1 ? mixPose(READY, pose, vol, READY) : pose);
        def = { pre: [[0, null], [vol < 1 ? 0.1 : 0.18, k(S.tb)]], hold: 0.5,
          post: [[0, k(S.tb)], [0.07, addY(S.c, 'chest', -lane * 0.25)], [0.3, addY(k(S.ft), 'chest', -lane * 0.25)], [0.6, null]] };
      } else if (name === 'serve' || name === 'smash') {
        const pre = name === 'serve' ? 0.5 : 0.12;
        def = { pre: [[0, null], [pre, SERVE.trophy]], hold: name === 'serve' ? 1.2 : 0.35,
          post: [[0, SERVE.trophy], [0.08, SERVE.c], [0.35, SERVE.ft], [0.75, null]], face: 'effort' };
      } else if (name === 'dive') {
        const D = DIVE(o.side || 1);
        def = { keys: [[0, null], [0.15, D], [0.55, D], [0.9, null]], face: 'effort', side: o.side || 1 };
      } else if (name === 'cheer') {
        def = { keys: [[0, null], [0.15, CHEER[0]], [0.4, CHEER[1]], [0.6, CHEER[0]], [0.85, CHEER[1]], [1.3, null]], face: 'happy' };
      } else if (name === 'sad') {
        def = { keys: [[0, null], [0.3, SAD], [1.0, SAD], [1.4, null]], face: 'sad' };
      } else if (name === 'split') {
        def = { keys: [[0, null], [0.1, { hipY: 0.05 }], [0.22, { hipY: -0.1, rUL: [0.45, 0, 0.18], lUL: [0.45, 0, -0.18], rLL: [-0.9, 0, 0], lLL: [-0.9, 0, 0], rF: [0.45, 0, 0], lF: [0.45, 0, 0] }], [0.35, null]] };
      }
      act = { name, def, t: 0, hitAt: 0 };
    },
    // 当たった瞬間：テイクバックから振りぬきへ
    hit() { if (act && act.def.pre && !act.hitAt) act.hitAt = act.t || 1e-6; },
    setFace(expr, seconds = 1) { faceOverride = expr; faceTimer = seconds; },
    // ジャンプ（打つ瞬間にいきおいよく跳び上がり、0.6秒で着地）
    jump(h = 0.5) { jumpT = 0; jumpH = h; },
    // リプレイ用：いまの姿勢を記録・再生する
    snapshot() {
      const a = new Float32Array(7 + NAMES.length * 3);
      a.set([root.position.x, root.position.y, root.position.z, root.rotation.x, root.rotation.y, root.rotation.z, bones.hips.position.y]);
      NAMES.forEach((n, i) => { const r = bones[n].rotation; a[7 + i * 3] = r.x; a[8 + i * 3] = r.y; a[9 + i * 3] = r.z; });
      return a;
    },
    apply(a) {
      root.position.set(a[0], a[1], a[2]); root.rotation.set(a[3], a[4], a[5]); bones.hips.position.y = a[6];
      NAMES.forEach((n, i) => bones[n].rotation.set(a[7 + i * 3], a[8 + i * 3], a[9 + i * 3]));
    },
    // info = { vel, ball（ワールド座標）, rally（ラリー中か）, time }
    update(dt, info) {
      const base = locomotion(dt, info);
      const pose = actionPose(base, dt);
      // 頭と目でボールを追う
      root.updateMatrixWorld();
      tmp.copy(info.ball);
      root.worldToLocal(tmp);
      tmp.y -= 1.6;
      const look = clamp(Math.atan2(tmp.x, -tmp.z), -1.1, 1.1), up = clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -0.6, 0.7);
      const lw = act && ['dive', 'sad', 'cheer'].includes(act.name) ? 0 : 0.75;
      pose.head = [pose.head[0] + up * 0.5 * lw, pose.head[1] - look * 0.55 * lw, pose.head[2]];
      pose.neck = [pose.neck[0], pose.neck[1] - look * 0.3 * lw, pose.neck[2]];
      for (const n of NAMES) bones[n].rotation.set(pose[n][0], pose[n][1], pose[n][2]);
      bones.hips.position.y = rest.hips.y + pose.hipY;
      const side = act?.def.side || 1;
      root.rotation.z = -side * 1.25 * (pose.roll || 0);
      root.position.y += pose.drop || 0;
      if (jumpT < 0.6) { jumpT += dt; root.position.y += jumpH * (jumpT < 0.1 ? jumpT / 0.1 : Math.max(0, 1 - ((jumpT - 0.1) / 0.5) ** 2)); }

      // 表情・まばたき・目線
      if (faceTimer > 0) faceTimer -= dt; else faceOverride = null;
      face.expr = act?.def.face && (act.name !== 'serve' && act.name !== 'smash' || act.hitAt) ? act.def.face : faceOverride || (info.rally ? 'focus' : 'normal');
      blinkT -= dt;
      if (blinkT <= 0) { blinkOn = 0.12; blinkT = 2 + Math.random() * 3; }
      blinkOn -= dt;
      face.blink = blinkOn > 0;
      face.gx = Math.round(clamp(-tmp.x / 4, -1, 1) * 4) / 4;
      face.gy = Math.round(clamp(-tmp.y / 3, -1, 1) * 4) / 4;
      const key = `${face.expr}|${face.blink}|${face.gx}|${face.gy}`;
      if (key !== faceKey) { faceKey = key; drawFace(fctx, FW, FH, face); ftex.needsUpdate = true; }

      // ポニーテールのゆれ（頭の動きにおくれてついてくる）
      if (tail) {
        // 頭の動きをキャラの向きにそろえ、うしろにおくれるように揺らす
        head.getWorldPosition(tmp);
        const mx = tmp.x - tailState.prev.x, mz = tmp.z - tailState.prev.z;
        tailState.prev.copy(tmp);
        if (dt > 0) {
          const yaw = root.rotation.y, cy = Math.cos(yaw), sy = Math.sin(yaw);
          const lx = (cy * mx - sy * mz) / dt, lz = (sy * mx + cy * mz) / dt;
          tailState.vx += (-tailState.ax * 60 - tailState.vx * 8 + lz * 2.5) * dt;
          tailState.vz += (-tailState.az * 60 - tailState.vz * 8 - lx * 2.5) * dt;
          tailState.ax = clamp(tailState.ax + tailState.vx * dt, -0.8, 0.9);
          tailState.az = clamp(tailState.az + tailState.vz * dt, -0.8, 0.8);
        }
        tail.rotation.set(0.25 + tailState.ax, 0, tailState.az);
      }
    },
  };
  drawFace(fctx, FW, FH, face);
  ftex.needsUpdate = true;
  return api;
}
