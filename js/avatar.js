// 3Dキャラクター：骨（スケルトン）入りの人型モデルを作り、骨を動かしてアニメーションさせる。
// 骨の名前は VRM（VRoid Studio などで作れる3Dモデル）の人型に対応させてあるので（VRM_NAMES）、
// あとで .vrm のモデルを読みこんでも、同じ動きのプログラムで動かせる。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createMixamoBody } from './mixamo.js';
import { createFeet } from './feet.js';
import { createFace } from './face.js';
import { createShoes, floatShoes } from './shoes.js';
import { createMyParts } from './myparts.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTERS } from './characters.js';
import { bodyMaterial } from './look.js';

export { CHARACTERS };
// 足を 地面に 止める（VS-2・js/feet.js）：CONFIG.anim.feet.on か、URL の ?vs=1（見本の スイッチ）。?vs=0 で いつも 止めない
const VS = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('vs') : null;
const FEET_ON = VS === '1' ? true : VS === '0' ? false : !!CONFIG.anim.feet?.on;
// 待つ 間の くせ（VS-3b・CONFIG.quirk）：同じ スイッチ
const QUIRK_ON = VS === '1' ? true : VS === '0' ? false : !!CONFIG.quirk?.on;
const FEET_ACTS = new Set(['fore', 'back', 'split', 'quirk']); // 足を 止めて よい 動き（quirk＝待つ 間の くせ も。ほかの 動き：飛びこみ・サーブ・ポーズ などは 動きの まま）
const LEG_NAMES = ['rUL', 'rLL', 'rF', 'lUL', 'lLL', 'lF'];

// 絵のスタイル（頭の大きさ・体の長さと太さ・目の大きさ・輪郭線の太さ・かげの段数）
export const STYLES = {
  sporty: { label: 'A スポーティ', note: 'すらっとした体つき（いまの形）', head: 1.0, len: 1.0, thick: 1.0, eye: 1.0, outline: 0.011, grad: [120, 200, 255] },
  pop: { label: 'B ポップ', note: '頭と目を大きく、まるっこく', head: 1.28, len: 0.9, thick: 1.18, eye: 1.2, outline: 0.013, grad: [140, 210, 255] },
  chibi: { label: 'C ちびキャラ', note: '2.5頭身のミニキャラ', head: 1.65, len: 0.7, thick: 1.35, eye: 1.4, outline: 0.015, grad: [150, 215, 255] },
  anime: { label: 'D アニメ', note: 'くっきり2色のかげ・太い輪郭線', head: 1.12, len: 1.02, thick: 0.95, eye: 1.3, outline: 0.018, grad: [110, 255] },
  street: { label: 'ストリート', note: '頭は大きく、脚は長めの約4頭身', head: 1.28, len: 0.95, leg: 1.2, thick: 1.1, eye: 1.25, outline: 0.014, grad: [130, 205, 255] },
};

// キャラクター10人の表は js/characters.js（ここからも export して、道具のページが前と同じに読めるようにする）
// いまのゲームで使うキャラ（キャラ選びを作るまでの仮）
export const PRESETS = { player: CHARACTERS.yu, cpu: CHARACTERS.haru };

// ユウの新デザイン2案（ストリート×ポップ、ネオン系＋黒）
const NEON = { yellow: 0xd7ff1f, pink: 0xff2e88, mint: 0x2affc6, orange: 0xff8a00, black: 0x17171f };
export const YU_VARIANTS = {
  A: {
    ...CHARACTERS.yu, label: 'A クール', note: 'ウルフカット・つり目・パーカー・ヘッドホン',
    hairStyle: 'wolf', hair: 0x1c2233, hair2: NEON.mint, eye: 0x24406e, eyeShape: 'tsuri', grin: true, boldBrow: true,
    top: 'hoodie', shirt: NEON.yellow, accent: NEON.black, bottoms: NEON.black, loose: 1.12, sleeve: 'long',
    socks: 'high', sock: 0xffffff, sockStripe: NEON.mint, shoeStyle: 'hightop', shoes: NEON.black, shoeAccent: NEON.mint, sole: 0xffffff,
    headphones: { band: NEON.black, cups: NEON.pink }, racket: NEON.black, stickers: [NEON.pink, NEON.mint, NEON.yellow, NEON.orange], band: NEON.pink,
  },
  B: {
    ...CHARACTERS.yu, label: 'B ポップ', note: 'キャップ＋ツンツン・まる目・ジャージ',
    hairStyle: 'spikyXL', hair: 0x3a2418, hair2: NEON.orange, eye: 0x5a3b1e, eyeShape: 'round', grin: true, boldBrow: true,
    cap: { color: NEON.pink, brim: NEON.black },
    top: 'jersey', shirt: NEON.black, accent: NEON.yellow, bottoms: NEON.black, loose: 1.08, sleeve: 'long',
    socks: 'high', sock: NEON.pink, sockStripe: 0xffffff, shoeStyle: 'hightop', shoes: 0xffffff, shoeAccent: NEON.pink, sole: NEON.black,
    racket: NEON.yellow, stickers: [NEON.pink, NEON.mint, 0xffffff, NEON.orange], band: NEON.yellow,
  },
};
export const HAIR_SAMPLES = [['wolf', 'ウルフ'], ['spikyXL', 'ツンツン'], ['buns', 'お団子'], ['perm', 'ゆるパーマ']];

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
// Tripo で作ったラケット（素材 prop.racket）。main.js が読みこんだら setRacketModel で入れる。ないときは手づくりのラケット
// GLB は道具（tools/pipeline の optimize.align: long・hollow）で、原点＝グリップの端・頭が -Y・面が Z・ガットなしにそろえてある
let RACKET_GLB = null;
export function setRacketModel(m) { RACKET_GLB = m?.gltf?.scene || m?.scene || m || null; }

// ガット：透ける格子の絵（ラケットごとに使い回す）
let stringTex = null;
function racketStrings() {
  if (stringTex) return stringTex;
  const sc = document.createElement('canvas');
  sc.width = sc.height = 64;
  const sg = sc.getContext('2d');
  sg.strokeStyle = 'rgba(255,255,255,0.9)'; sg.lineWidth = 1.5;
  for (let i = 4; i < 64; i += 7) { sg.beginPath(); sg.moveTo(i, 0); sg.lineTo(i, 64); sg.moveTo(0, i); sg.lineTo(64, i); sg.stroke(); }
  return (stringTex = new THREE.CanvasTexture(sc));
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
  if (st.style === 'screen') return drawScreenFace(g, W, H, st);
  const es = st.eyeScale || 1, ink = '#2a1d17', cx = W / 2, ey = H * 0.53, ex = 54 * (1 + (es - 1) * 0.3); // 前髪にかからない高さ
  const e = st.expr, closed = st.blink && ['normal', 'focus', 'sad', 'surprised'].includes(e);
  const shape = st.eyeShape || 'normal';
  g.lineCap = g.lineJoin = 'round';
  // ほほ
  g.fillStyle = `rgba(255,120,130,${e === 'happy' ? 0.45 : 0.28})`;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 84, H * 0.72, 20, 11, 0, 0, Math.PI * 2); g.fill(); }
  // まゆ（k＞0：内側が下がる＝きりっ、k＜0：内側が上がる＝こまり顔）
  g.strokeStyle = ink; g.lineWidth = st.boldBrow ? 10 : 6;
  const [dy, k0] = { focus: [4, 0.6], happy: [-6, -0.2], sad: [-4, -0.8], effort: [6, 1], surprised: [-12, -0.1] }[e] || [0, 0];
  const k = k0 + (shape === 'tsuri' ? 0.35 : 0);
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
    const big = e === 'surprised';
    const ry = (big ? 34 : 30) * es * (shape === 'round' ? 1.05 : shape === 'tsuri' ? 0.85 : 1);
    const rx = (big ? 25 : 23) * es * (shape === 'normal' ? 1 : 1.22);
    g.save();
    g.beginPath();
    if (shape === 'tsuri') {
      // 目じり（外側）が上がったアーモンド形
      g.moveTo(x - s * rx, ey + ry * 0.25);
      g.quadraticCurveTo(x - s * rx * 0.1, ey - ry * 1.25, x + s * rx, ey - ry * 0.45);
      g.quadraticCurveTo(x + s * rx * 0.3, ey + ry * 1.1, x - s * rx, ey + ry * 0.25);
    } else g.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
    g.closePath();
    g.fillStyle = '#ffffff'; g.fill();
    g.clip();
    const px = x + st.gx * 7, py = ey + st.gy * 6 + (e === 'sad' ? 6 : 0);
    const ir = (big ? 13 : shape === 'round' ? 21 : 18) * es;
    g.fillStyle = st.eye; g.beginPath(); g.arc(px, py, ir, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#140d0a'; g.beginPath(); g.arc(px, py, ir * 0.42, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px - ir * 0.3, py - ir * 0.36, ir * 0.27, 0, Math.PI * 2); g.fill();
    if (shape === 'round') { g.beginPath(); g.arc(px + ir * 0.35, py + ir * 0.35, ir * 0.13, 0, Math.PI * 2); g.fill(); }
    // まぶた（集中・かなしいときは少し下がる）
    const lid = { focus: 0.35, sad: 0.45 }[e] || 0;
    if (lid) { g.fillStyle = st.skinCss; g.fillRect(x - rx * 1.3, ey - ry * 1.4, rx * 2.6, ry * 2 * lid + ry * 0.4); }
    g.restore();
    g.lineWidth = shape === 'normal' ? 5 : 7; g.strokeStyle = ink; g.beginPath();
    if (shape === 'tsuri') { g.moveTo(x - s * rx, ey + ry * 0.2); g.quadraticCurveTo(x - s * rx * 0.1, ey - ry * 1.25, x + s * rx * 1.15, ey - ry * 0.6); }
    else g.ellipse(x, ey, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
  }
  // 口（grin：歯を見せて笑う）
  const my = H * 0.86;
  g.strokeStyle = ink; g.lineWidth = 5; g.fillStyle = '#b5313f';
  const smile = (w, h) => {
    g.beginPath(); g.moveTo(cx - w, my - 6); g.quadraticCurveTo(cx, my + h, cx + w, my - 6); g.closePath(); g.fill();
    if (st.grin) { g.save(); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(cx - w, my - 8, w * 2, h * 0.3); g.restore(); }
    g.stroke();
  };
  g.beginPath();
  if (e === 'happy') smile(st.grin ? 30 : 26, 34);
  else if (e === 'normal' && st.grin) smile(19, 20);
  else if (e === 'effort') { g.ellipse(cx, my + 4, 14, 18, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (e === 'surprised') { g.ellipse(cx, my + 2, 9, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (e === 'sad') { g.moveTo(cx - 16, my + 8); g.quadraticCurveTo(cx, my - 6, cx + 16, my + 8); g.stroke(); }
  else if (e === 'focus') { g.moveTo(cx - 12, my + 2); g.lineTo(cx + 12, my + 2); g.stroke(); }
  else if (st.style === 'cat') { g.moveTo(cx - 20, my - 2); g.quadraticCurveTo(cx - 10, my + 12, cx, my); g.quadraticCurveTo(cx + 10, my + 12, cx + 20, my - 2); g.stroke(); } // ねこの口（ω）
  else { g.moveTo(cx - 16, my); g.quadraticCurveTo(cx, my + 12, cx + 16, my); g.stroke(); }
  if (st.style === 'cat') { // ひげ（3本ずつ）
    g.lineWidth = 3; g.strokeStyle = 'rgba(42,29,23,.75)';
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(cx + s * 100, H * 0.76 + k * 9); g.lineTo(cx + s * 150, H * 0.74 + k * 17); g.stroke(); }
  }
}

// ロボの顔：こい色の画面に、光る目と口（表情は形でかえる）。④ ロボマルの ふきだし（js/navi.js）でも 使う
export function drawScreenFace(g, W, H, st) {
  const cx = W / 2, ey = H * 0.5, ex = 56, e = st.expr, closed = st.blink && ['normal', 'focus', 'sad', 'surprised'].includes(e);
  g.fillStyle = '#152640';
  g.beginPath(); g.roundRect(cx - 150, H * 0.12, 300, H * 0.84, 46); g.fill();
  g.strokeStyle = 'rgba(120,200,255,.55)'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = g.fillStyle = st.eye; g.shadowColor = st.eye; g.shadowBlur = 18; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 12;
  for (const s of [-1, 1]) {
    const x = cx + s * ex;
    g.beginPath();
    if (e === 'happy') { g.moveTo(x - 22, ey + 10); g.quadraticCurveTo(x, ey - 22, x + 22, ey + 10); g.stroke(); }
    else if (closed) { g.moveTo(x - 22, ey); g.lineTo(x + 22, ey); g.stroke(); }
    else if (e === 'effort') { g.moveTo(x - s * 18, ey - 16); g.lineTo(x + s * 16, ey); g.lineTo(x - s * 18, ey + 16); g.stroke(); }
    else if (e === 'sad') { g.moveTo(x - 20, ey + (s > 0 ? -8 : 8)); g.lineTo(x + 20, ey + (s > 0 ? 8 : -8)); g.stroke(); }
    else { const r = e === 'surprised' ? 26 : 20; g.roundRect(x - r * 0.8, ey - r * (e === 'focus' ? 0.6 : 1.2), r * 1.6, r * (e === 'focus' ? 1.2 : 2.4), 10); g.fill(); }
  }
  g.lineWidth = 8; g.beginPath();
  const my = H * 0.8;
  if (e === 'happy') { g.moveTo(cx - 28, my - 6); g.quadraticCurveTo(cx, my + 18, cx + 28, my - 6); }
  else if (e === 'surprised' || e === 'effort') g.ellipse(cx, my, 10, 12, 0, 0, Math.PI * 2);
  else if (e === 'sad') { g.moveTo(cx - 18, my + 6); g.quadraticCurveTo(cx, my - 8, cx + 18, my + 6); }
  else { g.moveTo(cx - 16, my); g.lineTo(cx + 16, my); }
  g.stroke();
  g.shadowBlur = 0;
}

// ---------- ポーズ（骨ごとの回転 [x, y, z]、hipY＝腰の上下、roll/pv/gnd/air＝飛びこみ：体の傾き・腰を軸にする量・地面に合わせる量・宙の高さ） ----------
// 腕・脚：x＋＝前へ。右腕・右脚は z＋＝外側、左は z−＝外側。背骨・首・頭：x＋＝後ろへそる、y＋＝左を向く
// 待つ構え（レディポジション）：足を肩はばより広く・ひざを曲げて腰を落とす・上体を前へ・ラケットは体の前で先を上に（左手はのどに。js の IK で）
// 腰の下がり（hipY）は、脚の角度から足が地面につく値：0.82 − 0.41 ×（cos 太もも ＋ cos すね）× cos ひらき
const READY = {
  hipY: -0.146, roll: 0, pv: 0, gnd: 0, air: 0,
  hips: [0, 0, 0], spine: [-0.3, 0, 0], chest: [-0.08, 0, 0], neck: [0.12, 0, 0], head: [0.2, 0, 0],
  rUA: [0.45, 0.1, 0.12], rLA: [1.25, 0, 0], rH: [1.0, 0, 0], lUA: [0.55, 0, -0.1], lLA: [1.3, 0, 0], lH: [0, 0, 0],
  rUL: [0.62, 0, 0.2], rLL: [-1.15, 0, 0], rF: [0.53, 0, -0.15], lUL: [0.62, 0, -0.2], lLL: [-1.15, 0, 0], lF: [0.53, 0, 0.15],
};
// サーブを打つ前（トスの前）：少しだけひざを曲げて立つ。ラケットを持たない手はボールを持つ（js の IK で、ボールの場所へ）
const SERVE_WAIT = {
  hipY: -0.05, roll: 0, pv: 0, gnd: 0, air: 0,
  hips: [0, 0, 0], spine: [-0.14, 0, 0], chest: [-0.05, 0, 0], neck: [0.08, 0, 0], head: [0.06, 0, 0],
  rUA: [0.55, 0, 0.2], rLA: [0.95, 0, 0], rH: [0.2, 0, 0], lUA: [0.6, 0, -0.28], lLA: [1.05, 0, 0], lH: [0, 0, 0],
  rUL: [0.38, 0, 0.1], rLL: [-0.7, 0, 0], rF: [0.32, 0, 0], lUL: [0.38, 0, -0.1], lLL: [-0.7, 0, 0], lF: [0.32, 0, 0],
};
const P = (o) => o;
// フォア（右きき）：ため（腰より肩を大きくひねる・ラケットは頭の高さで後ろ）→ 当たる（前足に体重・胸はネットへ）
// → 振りぬき（胸が左を向き、ラケットは左の肩の上まで）。over＝当たった直後の通り道
const FORE = {
  tb: P({ hipY: -0.1, hips: [0, -0.5, 0], spine: [-0.12, -0.3, 0], chest: [-0.05, -0.6, 0], neck: [0.08, 0.35, 0], head: [0.05, 0.55, 0],
    rUA: [-0.25, 0, 1.05], rLA: [1.35, 0, 0], rH: [-0.2, 0, 0], lUA: [1.35, 0, 0.45], lLA: [0.2, 0, 0],
    rUL: [0.32, 0, 0.18], rLL: [-0.85, 0, 0], rF: [0.5, 0, 0], lUL: [0.45, 0, -0.06], lLL: [-0.5, 0, 0], lF: [0.05, 0, 0] }),
  c: P({ hipY: -0.08, hips: [0, 0.35, 0], spine: [-0.22, 0.15, 0], chest: [-0.06, 0.22, 0], neck: [0.08, -0.15, 0], head: [0.12, -0.25, 0],
    rUA: [0.85, 0, 0.8], rLA: [0.35, 0, 0], rH: [0.1, 0, 0.6], lUA: [0.45, 0, -0.7], lLA: [0.95, 0, 0],
    rUL: [0.12, 0, 0.12], rLL: [-0.45, 0, 0], rF: [0.55, 0, 0], lUL: [0.5, 0, -0.08], lLL: [-0.45, 0, 0], lF: [0.05, 0, 0] }),
  ft: P({ hipY: -0.05, hips: [0, 0.7, 0], spine: [-0.12, 0.4, 0], chest: [-0.05, 0.95, 0], neck: [0.08, -0.4, 0], head: [0.1, -0.7, 0],
    rUA: [1.75, 0, -0.5], rLA: [1.45, 0, -0.95], rH: [0.25, 0, 0], lUA: [0.4, 0, -0.75], lLA: [1.6, 0, 0],
    rUL: [-0.05, 0, 0.12], rLL: [-0.75, 0, 0], rF: [0.95, 0, 0], lUL: [0.35, 0, -0.06], lLL: [-0.3, 0, 0], lF: [0.05, 0, 0] }),
};
// バック（右きき・片手）：ため（肩を左へ大きく回し、右肩をネットへ）→ 当たる（体の左前・肩はまだ横向き）
// → 振りぬき（ラケットは右上へ高く、左手はうしろへ）
const BACK = {
  tb: P({ hipY: -0.08, hips: [0, 0.55, 0], spine: [-0.15, 0.35, 0], chest: [-0.05, 0.9, 0], head: [0.05, -1.1, 0],
    rUA: [0.7, 0, -1.15], rLA: [0.8, 0, 0], rH: [0.2, 0, 0], lUA: [0.9, 0, -0.2], lLA: [1.1, 0, 0],
    rUL: [0.5, 0, 0.05], rLL: [-0.55, 0, 0], rF: [0.05, 0, 0], lUL: [0.3, 0, -0.18], lLL: [-0.8, 0, 0], lF: [0.5, 0, 0] }),
  c: P({ hipY: -0.08, hips: [0, 0.15, 0], spine: [-0.2, 0.1, 0], chest: [-0.05, 0.3, 0], neck: [0.08, -0.2, 0], head: [0.1, -0.3, 0],
    rUA: [1.15, 0, -0.35], rLA: [0.12, 0, 0], rH: [0, 0, 0], lUA: [0.35, 0, -0.85], lLA: [0.4, 0, 0],
    rUL: [0.5, 0, 0.05], rLL: [-0.45, 0, 0], rF: [0.1, 0, 0], lUL: [0.1, 0, -0.15], lLL: [-0.5, 0, 0], lF: [0.5, 0, 0] }),
  ft: P({ hipY: -0.04, hips: [0, -0.25, 0], spine: [-0.1, -0.15, 0], chest: [-0.05, -0.4, 0], head: [0.1, 0.45, 0],
    rUA: [2.0, 0, 0.95], rLA: [0.25, 0, 0], rH: [0.25, 0, 0], lUA: [0.25, 0, -1.0], lLA: [0.4, 0, 0],
    rUL: [0.35, 0, 0.05], rLL: [-0.35, 0, 0], rF: [0.05, 0, 0], lUL: [-0.05, 0, -0.12], lLL: [-0.6, 0, 0], lF: [0.8, 0, 0] }),
};
// ラケットの芯の通り道（キャラから見た場所 m：右きき・身長 1.0 のキャラ。右＋・上＋・前−）。腕はここへ IK でのばす
// c（当たる）は、ボールの場所がわかればボールの場所。tb＝ため、over＝当たった直後、ft＝振りぬき
const RACKET_PATH = {
  fore: { tb: [0.62, 1.35, 0.6], c: [0.6, 0.95, -0.75], over: [0.05, 1.25, -0.8], ft: [-0.45, 1.6, 0.2] },
  back: { tb: [-0.62, 1.3, 0.55], c: [-0.65, 0.95, -0.7], over: [0.0, 1.3, -0.8], ft: [0.75, 1.85, 0.2] },
  serve: { tb: [0.45, 1.85, 0.35], c: [0.25, 2.75, -0.45], ft: [-0.55, 0.95, -0.2] },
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
// 飛びこみ（s＞0：ラケットの側へ・s＜0：反対の側へ）：けりだす → 腰を軸に 体ごと 宙へ（横向き）→ 横向きに 着地して すべる → 手で おし上げる → しゃがむ → 構え
// roll＝横へ たおす量（×1.25 ラジアン）。pv＝たおす軸（0：足もと・1：腰）。gnd＝体の いちばん低い所を 地面に 合わせる量。air＝そのうえで 宙に 浮かせる高さ（m）
// （前は 足もとを 軸に 棒のように たおれていて、メトロノームのようだった。いまは 腰が その場に のこり、足が 地面から はなれて 体が 横に 飛ぶ）
// うで：寝た体では「頭の上」が 飛ぶ向き。ラケットの うでは 頭の上・少し前へ のばす（s＜0 は 外がわから 回して 上げる。体の 中を 通らない）
const DIVE_PUSH = (s) => ({ roll: 0.12, pv: 0, gnd: 1, air: 0, hipY: -0.2, spine: [-0.4, 0, -0.15 * s], chest: [-0.08, 0, 0], neck: [0.1, 0, 0], head: [0.3, 0, 0.12 * s],
  rUA: [0.4, 0, s > 0 ? 0.9 : 0.25], rLA: [0.9, 0, 0], lUA: [0.6, 0, s > 0 ? -0.25 : -0.9], lLA: [1.0, 0, 0],
  rUL: [0.75, 0, s > 0 ? 0.35 : 0.1], rLL: [-1.1, 0, 0], rF: [0.45, 0, 0], lUL: [0.75, 0, s > 0 ? -0.1 : -0.35], lLL: [-1.1, 0, 0], lF: [0.45, 0, 0] });
const DIVE_FLY = (s) => ({ roll: 0.8, pv: 1, gnd: 1, air: 0.16, hipY: 0, hips: [0, 0, 0], spine: [0.08, 0, -0.1 * s], chest: [0.05, 0, 0], neck: [0.05, 0, 0.1 * s], head: [0.15, 0, 0.35 * s],
  rUA: [-0.5, 0, s > 0 ? 2.5 : 3.6], rLA: [0.25, 0, 0], rH: [0.5, 0, 0], lUA: [1.1, 0, s > 0 ? 0.5 : -0.7], lLA: [0.7, 0, 0],
  rUL: [s > 0 ? -0.05 : -0.3, 0, 0.06], rLL: [s > 0 ? -0.2 : -0.55, 0, 0], rF: [0.6, 0, 0], lUL: [s > 0 ? -0.3 : -0.05, 0, -0.06], lLL: [s > 0 ? -0.55 : -0.2, 0, 0], lF: [0.6, 0, 0] });
// 着地：下の 脚は のばし、上の 脚は 少し 曲げる。胸と 頭は 地面から 少し 起こして ボールを 見る
const DIVE_LAND = (s) => ({ roll: 1.15, pv: 1, gnd: 1, air: 0, hipY: 0, hips: [0, 0, 0], spine: [0.05, 0, 0.1 * s], chest: [0.05, 0, 0.06 * s], neck: [0.1, 0, 0.15 * s], head: [0.25, 0, 0.45 * s],
  rUA: [-0.45, 0, s > 0 ? 2.6 : 3.55], rLA: [0.3, 0, 0], rH: [0.5, 0, 0], lUA: [1.25, 0, s > 0 ? 0.6 : -0.9], lLA: [0.6, 0, 0],
  rUL: [s > 0 ? 0.15 : 0.55, 0, 0.05], rLL: [s > 0 ? -0.3 : -0.9, 0, 0], rF: [0.4, 0, 0], lUL: [s > 0 ? 0.55 : 0.15, 0, -0.05], lLL: [s > 0 ? -0.9 : -0.3, 0, 0], lF: [0.4, 0, 0] });
// 手で 地面を おして 上体を 起こし、ひざを 体の 下へ ひきよせる
const DIVE_PUSHUP = (s) => ({ roll: 0.72, pv: 1, gnd: 1, air: 0, hipY: -0.3, hips: [0, 0, 0], spine: [-0.35, 0, 0.12 * s], chest: [-0.1, 0, 0], neck: [0.12, 0, 0.1 * s], head: [0.35, 0, 0.3 * s],
  rUA: [s > 0 ? 0.5 : 1.0, 0, s > 0 ? 1.2 : 0.4], rLA: [s > 0 ? 0.3 : 0.9, 0, 0], lUA: [s > 0 ? 1.0 : 0.5, 0, s > 0 ? -0.4 : -1.2], lLA: [s > 0 ? 0.9 : 0.3, 0, 0],
  rUL: [1.1, 0, 0.25], rLL: [-1.7, 0, 0], rF: [0.6, 0, 0], lUL: [1.1, 0, -0.25], lLL: [-1.7, 0, 0], lF: [0.6, 0, 0] });
// 起き上がるとちゅう：体はまだ飛んだ側へかたむき、ひざを深く曲げてしゃがむ（ここから構えへ。足もとを 地面に つけたまま）
const GETUP = (s) => ({ roll: 0.32, pv: 0, gnd: 1, air: 0, hipY: -0.3, hips: [0, 0, 0], spine: [-0.5, 0, 0], chest: [-0.12, 0, 0], neck: [0.15, 0, 0], head: [0.4, 0, s * 0.12],
  rUA: [0.7, 0, s > 0 ? 0.55 : 0.15], rLA: [1.0, 0, 0], lUA: [0.8, 0, s > 0 ? -0.15 : -0.55], lLA: [1.0, 0, 0],
  rUL: [1.0, 0, 0.28], rLL: [-1.75, 0, 0], rF: [0.75, 0, -0.1], lUL: [1.0, 0, -0.28], lLL: [-1.75, 0, 0], lF: [0.75, 0, 0.1] });
// 地面に 合わせる 点（骨の 場所と、そこから 体の 表面までの あつみ m）。足首は 立った ときの 高さ（キャラごと）
const GROUND = [['hips', 0.13], ['spine', 0.13], ['chest', 0.13], ['neck', 0.08], ['rUA', 0.07], ['lUA', 0.07], ['rLA', 0.05], ['lLA', 0.05], ['rH', 0.03], ['lH', 0.03], ['rLL', 0.06], ['lLL', 0.06]];
const CHEER = [
  P({ hipY: -0.12, lUA: [1.3, 0, -0.25], lLA: [2.1, 0, 0], rUA: [0.3, 0, 0.4], rLA: [0.6, 0, 0], spine: [-0.2, 0, 0] }),
  P({ hipY: 0.12, lUA: [2.9, 0, -0.35], lLA: [0.7, 0, 0], rUA: [0.4, 0, 0.6], rLA: [0.3, 0, 0], spine: [0.08, 0, 0], head: [0.35, 0, 0],
    rUL: [0.1, 0, 0.1], rLL: [-0.4, 0, 0], lUL: [0.3, 0, -0.1], lLL: [-1.0, 0, 0] }),
];
const SAD = P({ hipY: -0.02, spine: [-0.12, 0, 0], chest: [-0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.4, 0, 0],
  rUA: [0.15, 0, 0.1], rLA: [0.25, 0, 0], lUA: [0.1, 0, -0.08], lLA: [0.2, 0, 0],
  rUL: [0.1, 0, 0.05], rLL: [-0.2, 0, 0], rF: [0.1, 0, 0], lUL: [0.1, 0, -0.05], lLL: [-0.2, 0, 0], lF: [0.1, 0, 0] });

// VS の絵（js/portraits.js）：ラケットを体の横で立てて、面を見せる（顔にかからない）
export const SHOW_POSE = P({ hipY: -0.06, spine: [-0.05, 0, 0], head: [0.05, 0, 0],
  rUA: [0.15, 0, 0.95], rLA: [1.0, 0, 0], rH: [0.2, 1.4, 0.9], lUA: [0.1, 0, -0.5], lLA: [1.6, 0, 0],
  rUL: [0.2, 0, 0.15], rLL: [-0.35, 0, 0], rF: [0.15, 0, 0], lUL: [0.2, 0, -0.15], lLL: [-0.35, 0, 0], lF: [0.15, 0, 0] });

// タイプ別の決めポーズ（ため → 決め）
const TYPE_POSE = { パワー: 'power', スピード: 'speed', テクニック: 'tech', バランス: 'balance' };
const POSES = {
  balance: [ // ラケットを肩にかついで、もう片方の手をかおの横に
    P({ hipY: -0.08, spine: [-0.15, 0, 0], rUA: [0.6, 0, 0.5], rLA: [1.4, 0, 0], lUA: [0.8, 0, -0.5], lLA: [1.2, 0, 0] }),
    P({ hipY: -0.02, hips: [0, 0.25, 0.06], spine: [0.05, -0.1, 0], chest: [0, -0.2, 0], head: [0.05, 0.25, 0.18],
      rUA: [1.4, 0, 0.95], rLA: [2.3, 0, 0], rH: [-0.3, 0, 0], lUA: [2.1, 0, -0.55], lLA: [2.0, 0, 0], lH: [0, 0, 0.4], // ラケットの頭が肩の上から見える（正面のカットインで かくれない）
      rUL: [0.1, 0, 0.18], rLL: [-0.15, 0, 0], rF: [0.05, 0, 0], lUL: [0.35, 0, -0.08], lLL: [-0.6, 0, 0], lF: [0.25, 0, 0] }),
  ],
  power: [ // 両うでで力こぶ
    P({ hipY: -0.12, spine: [-0.25, 0, 0], rUA: [0.3, 0, 0.6], rLA: [1.6, 0, 0], lUA: [0.3, 0, -0.6], lLA: [1.6, 0, 0] }),
    P({ hipY: -0.06, spine: [0.15, 0, 0], chest: [0.1, 0, 0], head: [0.15, 0, 0],
      rUA: [0, 0, 1.5], rLA: [0, 0, 1.7], rH: [0, 1.4, 0.25], lUA: [0, 0, -1.5], lLA: [0, 0, -1.7], // rH：手首をひねって、ラケットの面を正面に（細い線に見えない）
      rUL: [0.15, 0, 0.3], rLL: [-0.3, 0, 0], rF: [0.15, 0, -0.2], lUL: [0.15, 0, -0.3], lLL: [-0.3, 0, 0], lF: [0.15, 0, 0.2] }),
  ],
  speed: [ // ラケットで相手をビシッと指す
    P({ hipY: -0.1, spine: [-0.3, 0, 0], rUA: [-0.4, 0, 0.6], rLA: [1.2, 0, 0], lUA: [0.4, 0, -0.5] }),
    P({ hipY: -0.06, spine: [-0.2, 0.2, 0], chest: [0, 0.2, 0], head: [0.05, -0.3, 0],
      rUA: [1.55, 0, 0.15], rLA: [0.05, 0, 0], rH: [-0.2, 0, 0], lUA: [0.2, 0, -0.35], lLA: [1.9, 0, 0],
      rUL: [0.7, 0, 0.05], rLL: [-0.6, 0, 0], rF: [0.2, 0, 0], lUL: [-0.35, 0, -0.05], lLL: [-0.4, 0, 0], lF: [0.3, 0, 0] }),
  ],
  tech: [ // おでこに手をそえて、ラケットをくるっと
    P({ hipY: -0.06, rUA: [0.4, 0, 0.5], rLA: [1.2, 0, 0], rH: [0, 3.1, 0], lUA: [1.2, 0, -0.4], lLA: [1.4, 0, 0] }),
    P({ hipY: -0.02, hips: [0, -0.15, 0], head: [0.1, 0.15, -0.12], rUA: [0.5, 0, 0.35], rLA: [1.4, 0, 0], rH: [0, 6.2, 0],
      lUA: [2.3, 0, -0.45], lLA: [2.4, 0, 0], lUL: [0.05, 0, -0.05], lLL: [-0.1, 0, 0], rUL: [0.25, 0, 0.12], rLL: [-0.5, 0, 0], rF: [0.25, 0, 0] }),
  ],
};
// ひっさつの 決めポーズ（VS-7）：はじめての 自分の ひっさつの アップ（js/main.js の spUp）の 間だけ、いまの ポーズに 上のせ する。
// 重さ（info.kime 0〜1）が 0 に もどると、振りの とちゅうへ そのまま もどる（止まった 時間の 中なので 球は 動かない）。
// 右ききで 作る（左ききは 体ごと 左右を 返す）。書いて いない 骨は いまの まま。face：その 間の 顔（js/face.js の EXPRS）
const KIME = {
  'char.yu': { face: 'happy', p: P({ hipY: -0.04, spine: [-0.08, 0.15, 0], chest: [-0.1, 0.15, 0], head: [-0.12, -0.2, 0.08], // ラケットを 空へ・左の こぶしを ぐっ
    rUA: [2.75, 0, 0.35], rLA: [0.25, 0, 0], rH: [-0.2, 0, 0], lUA: [0.35, 0, -0.45], lLA: [2.0, 0, 0], lH: [0, 0, 0.3],
    rUL: [0.2, 0, 0.12], rLL: [-0.35, 0, 0], lUL: [-0.15, 0, -0.1], lLL: [-0.1, 0, 0] }) },
  'char.gaku': { face: 'effort', p: P({ hipY: -0.12, spine: [0.1, 0, 0], chest: [0.08, 0, 0], head: [0.12, 0, 0], // 両うでで 力こぶ・足を ひらいて ふんばる
    rUA: [0, 0, 1.45], rLA: [0, 0, 1.8], rH: [0, 1.4, 0.25], lUA: [0, 0, -1.45], lLA: [0, 0, -1.8],
    rUL: [0.25, 0, 0.38], rLL: [-0.45, 0, 0], rF: [0.2, 0, -0.2], lUL: [0.25, 0, -0.38], lLL: [-0.45, 0, 0], lF: [0.2, 0, 0.2] }) },
  'char.haru': { face: 'happy', p: P({ hipY: -0.1, spine: [-0.25, 0.3, 0], chest: [0, 0.25, 0], head: [0.05, -0.35, 0], // ラケットで 相手を ビシッ（ふみこむ）
    rUA: [1.6, 0, 0.12], rLA: [0.05, 0, 0], rH: [-0.2, 0, 0], lUA: [0.15, 0, -0.5], lLA: [1.7, 0, 0],
    rUL: [0.85, 0, 0.05], rLL: [-0.75, 0, 0], rF: [0.2, 0, 0], lUL: [-0.4, 0, -0.05], lLL: [-0.35, 0, 0], lF: [0.3, 0, 0] }) },
  'char.rin': { face: 'happy', p: P({ hipY: -0.03, hips: [0, -0.2, 0.05], spine: [0, -0.15, 0], head: [0.08, 0.2, -0.12], // ラケットを 顔の 前に たてる・左手は こしに
    rUA: [1.0, 0, 0.55], rLA: [1.9, 0, 0], rH: [-0.6, 0, 0], lUA: [0.25, 0, -0.75], lLA: [1.6, 0, 0], lH: [0, 0, 0.6],
    rUL: [0.05, 0, 0.05], lUL: [0.25, 0, -0.12], lLL: [-0.35, 0, 0] }) },
  'char.kage': { face: 'effort', p: P({ hipY: -0.28, spine: [0.38, 0.2, 0], chest: [0.1, 0.15, 0], head: [-0.3, -0.2, 0], // ひくく しゃがんで、ラケットは うしろ・左手で 印
    rUA: [0.35, 0, 1.25], rLA: [0.4, 0, 0], rH: [0.4, 0, 0], lUA: [1.35, 0, -0.15], lLA: [1.75, 0, 0], lH: [0, 0, 0.5],
    rUL: [1.0, 0, 0.3], rLL: [-1.5, 0, 0], rF: [0.5, 0, 0], lUL: [0.55, 0, -0.35], lLL: [-1.2, 0, 0], lF: [0.6, 0, 0] }) },
  'char.rex': { face: 'effort', p: P({ hipY: -0.1, spine: [-0.12, 0, 0], chest: [-0.15, 0, 0], head: [-0.3, 0, 0], // ガオー（両うでを 上げて つめ）
    rUA: [1.25, 0, 1.2], rLA: [1.1, 0, 0], rH: [0.5, 0, 0], lUA: [1.25, 0, -1.2], lLA: [1.1, 0, 0], lH: [0.5, 0, 0],
    rUL: [0.2, 0, 0.3], rLL: [-0.4, 0, 0], lUL: [0.2, 0, -0.3], lLL: [-0.4, 0, 0] }) },
  'char.rui': { face: 'happy', p: P({ hipY: -0.06, spine: [0.32, 0, 0], chest: [0.1, 0, 0], head: [0.15, 0, 0], // おじぎ（ラケットを 大きく 横へ・左手は むねに）
    rUA: [0.4, 0, 1.4], rLA: [0.2, 0, 0], rH: [0, 0, 0.3], lUA: [1.0, 0, 0.35], lLA: [1.9, 0, 0],
    rUL: [-0.25, 0, 0.05], rLL: [-0.1, 0, 0], lUL: [0.35, 0, -0.05], lLL: [-0.5, 0, 0] }) },
  'char.robo': { face: 'happy', p: P({ hipY: 0, spine: [-0.05, 0, 0], head: [-0.05, 0, 0], // ピシッと けいれい（体を まっすぐ）
    rUA: [1.35, 0, 1.05], rLA: [2.35, 0, 0], rH: [0, 0, 0], lUA: [0.05, 0, -0.12], lLA: [0.05, 0, 0],
    rUL: [0, 0, 0.04], rLL: [0, 0, 0], rF: [0, 0, 0], lUL: [0, 0, -0.04], lLL: [0, 0, 0], lF: [0, 0, 0] }) },
  'char.mio': { face: 'happy', p: P({ hipY: -0.05, spine: [-0.1, 0.25, 0], chest: [0, 0.15, 0], head: [0.12, -0.25, 0.1], // 「はんにんは きみだ！」（ラケットで さす・左手は あごに）
    rUA: [1.55, 0, 0.2], rLA: [0.08, 0, 0], rH: [-0.15, 0, 0], lUA: [0.55, 0, -0.15], lLA: [2.45, 0, 0], lH: [0, 0, 0.3],
    rUL: [0.45, 0, 0.08], rLL: [-0.35, 0, 0], lUL: [-0.2, 0, -0.05], lLL: [-0.2, 0, 0] }) },
  'char.king': { face: 'happy', p: P({ hipY: -0.02, spine: [-0.12, 0, 0], chest: [-0.18, 0, 0], head: [-0.22, 0, 0], // むねを はって、ラケットを つえの ように 高く
    rUA: [2.4, 0, 0.55], rLA: [0.35, 0, 0], rH: [-0.3, 0, 0], lUA: [0.2, 0, -0.85], lLA: [1.85, 0, 0], lH: [0, 0, 0.6],
    rUL: [0.05, 0, 0.18], lUL: [0.05, 0, -0.18] }) },
  'char.dragon': { face: 'effort', p: P({ hipY: -0.08, spine: [-0.15, 0, 0], chest: [-0.12, 0, 0], head: [-0.35, 0, 0], // 空へ ほえる（ラケットを 上へ・左うでを 広げる）
    rUA: [2.3, 0, 0.9], rLA: [0.3, 0, 0], lUA: [1.0, 0, -1.35], lLA: [1.1, 0, 0], lH: [0.5, 0, 0],
    rUL: [0.2, 0, 0.28], rLL: [-0.35, 0, 0], lUL: [0.2, 0, -0.28], lLL: [-0.35, 0, 0] }) },
  'char.ghost': { face: 'happy', p: P({ spine: [-0.15, 0, 0.22], head: [-0.15, 0, 0.18], // 念力で ラケットを 頭の 上へ（体は ななめに ふわっと）
    rUA: [2.9, 0, 0.25], rLA: [0.15, 0, 0], rH: [0, 0, 0.6] }) },
};
// 勝利ダンス（1.6秒でくり返す）
const DANCE = [
  P({ hipY: -0.1, hips: [0, 0, 0.12], spine: [-0.1, 0, -0.1], head: [0.1, 0, 0.15], rUA: [0.3, 0, 1.4], rLA: [0.8, 0, 0], lUA: [0.3, 0, -0.5], lLA: [1.6, 0, 0],
    rUL: [0.2, 0, 0.35], rLL: [-0.5, 0, 0], lUL: [0.4, 0, -0.05], lLL: [-0.8, 0, 0] }),
  P({ hipY: 0.02, hips: [0, 0.3, 0], head: [0.2, 0, 0], rUA: [2.6, 0, 0.4], rLA: [0.4, 0, 0], lUA: [2.6, 0, -0.4], lLA: [0.4, 0, 0], rUL: [0.1, 0, 0.1], lUL: [0.1, 0, -0.1] }),
  P({ hipY: -0.1, hips: [0, 0, -0.12], spine: [-0.1, 0, 0.1], head: [0.1, 0, -0.15], lUA: [0.3, 0, -1.4], lLA: [0.8, 0, 0], rUA: [0.3, 0, 0.5], rLA: [1.6, 0, 0],
    lUL: [0.2, 0, -0.35], lLL: [-0.5, 0, 0], rUL: [0.4, 0, 0.05], rLL: [-0.8, 0, 0] }),
  P({ hipY: 0.02, hips: [0, -0.3, 0], head: [0.2, 0, 0], rUA: [1.6, 0, 0.9], rLA: [1.2, 0, 0], lUA: [1.6, 0, -0.9], lLA: [1.2, 0, 0] }),
];

// 待つ 間の くせ（VS-3b・CONFIG.quirk）。B：もとの ポーズ（台座の 立ちポーズ か 待つ構え）
// 返り値：{ keys：[[秒, ポーズ（B に 足す ぶんだけ）]...], face：表情 }。はじめと おわりは B（null）
// 脚を 動かす もの（hop・tap）は、足が 同じ 所に ついた まま に する（太もも・すね 0.41 ずつ の 脚で 計算）
//   ひざを 曲げても 足の 前後が もとの ポーズと 同じに なる すねの 角度 と、足が 地面に つく 腰の 高さ（hipY）
const legY = (ul, ll, open) => 0.41 * (Math.cos(ul) + Math.cos(ul + ll)) * Math.cos(open) - 0.82;
const legs = (B, ul, toe = 0) => {
  const oR = B.rUL[2], oL = B.lUL[2], bu = B.rUL[0], fwd = Math.sin(bu) + Math.sin(bu + B.rLL[0]); // もとの 足の 前後
  const ll = Math.asin(Math.max(-1, Math.min(1, fwd - Math.sin(ul)))) - ul;
  return { hipY: legY(ul, ll, Math.abs(oR)) + toe * 0.12, rUL: [ul, 0, oR], rLL: [ll, 0, 0], rF: [-(ul + ll) - toe, 0, B.rF[2]], lUL: [ul, 0, oL], lLL: [ll, 0, 0], lF: [-(ul + ll) - toe, 0, B.lF[2]] };
};
const TAU = Math.PI * 2;
const RK_DOWN = { rUA: [0.25, 0, 0.3], rLA: [0.5, 0, 0], rH: [0.3, 0, 0] }; // ラケットの 手を 下へ（顔に かからない）
const QUIRK = {
  // ラケットを 前で くるくる（手首を 2回 まわす。さいごは 2回ぶん まわした 向き＝もとと 同じ 向き）
  spin: (B) => {
    const arm = { rUA: [0.55, 0, 0.3], rLA: [1.45, 0, 0] }, r = (n) => ({ ...arm, rH: [0.1, n * TAU, 0] });
    return { keys: [[0, null], [0.28, r(0)], [0.6, r(0.5)], [0.9, r(1)], [1.2, r(1.5)], [1.5, r(2)], [1.9, { rH: [B.rH[0], B.rH[1] + 2 * TAU, B.rH[2]] }]] };
  },
  // その場で ぴょんぴょん（つまさきで 3回）
  hop: (B) => {
    const dn = { ...legs(B, 0.6), spine: [-0.15, 0, 0] }, up = { ...legs(B, Math.min(0.3, B.rUL[0]), 0.12), spine: [-0.05, 0, 0], lUA: [0.5, 0, -0.35], rUA: [0.4, 0, 0.35] };
    return { keys: [[0, null], [0.16, dn], [0.3, up], [0.44, dn], [0.58, up], [0.72, dn], [0.86, up], [1.0, dn], [1.25, null]], face: 'happy' };
  },
  // ラケットを 持たない 手で 力こぶ → ぎゅっ（2回）。顔は 力こぶを 見る
  flex: () => {
    const f = (k) => ({ lUA: [0.1, 0, -1.45], lLA: [0.2, 0, -1.6 - 0.35 * k], lH: [0, 0, -0.3], chest: [0.05, 0.12, 0], head: [0.05, 0.55, 0.1], spine: [0.05, 0, 0] });
    return { keys: [[0, null], [0.35, f(0)], [0.6, f(1)], [0.85, f(0.2)], [1.1, f(1)], [1.6, f(0.6)], [2.0, null]], face: 'happy' };
  },
  // 両うでを 上へ のばして、左右に ぐーっ
  stretch: () => {
    const up = (s) => ({ rUA: [2.85, 0, 0.18], rLA: [0.25, 0, 0], lUA: [2.85, 0, -0.18], lLA: [0.25, 0, 0], spine: [0.12, 0, s * 0.12], chest: [0.08, 0, s * 0.16], head: [0.2, 0, s * 0.1] });
    return { keys: [[0, null], [0.45, up(0)], [0.85, up(1)], [1.3, up(-1)], [1.65, up(0)], [2.1, null]] };
  },
  // あくび：ラケットの 手を 上へ・もう 片方の 手を 口へ・頭を うしろへ（口は o）
  yawn: () => {
    const y = { rUA: [2.4, 0, 0.45], rLA: [0.5, 0, 0], lUA: [1.25, 0, 0.1], lLA: [2.35, 0, 0], lH: [0.3, 0, 0], spine: [0.15, 0, 0], neck: [0.15, 0, 0], head: [0.3, 0, 0.08] };
    return { keys: [[0, null], [0.5, y], [1.3, { ...y, head: [0.36, 0, 0.12] }], [1.8, null]], face: 'surprised' };
  },
  // ラケットで くつの 先を トントン（2回）
  tap: (B) => {
    const d = (k) => ({ ...legs(B, 0.75), spine: [-0.55, 0, 0], chest: [-0.15, 0, 0], neck: [-0.1, 0, 0], head: [-0.35, 0, 0],
      rUA: [0.45 - 0.12 * k, 0, 0.12], rLA: [0.25, 0, 0], rH: [-0.6 - 0.35 * k, 0, 0], lUA: [0.3, 0, -0.25], lLA: [0.9, 0, 0] });
    return { keys: [[0, null], [0.35, d(0)], [0.5, d(1)], [0.65, d(0)], [0.8, d(1)], [0.95, d(0)], [1.4, null]] };
  },
  // すぶり（フォアを 小さめに）
  swing: (B) => {
    const k = (p) => mixPose(B, p, 0.75, B);
    return { keys: [[0, null], [0.35, k(FORE.tb)], [0.62, k(FORE.c)], [0.78, k(FORE.ft)], [1.15, k(FORE.ft)], [1.6, null]] };
  },
  // ガットを なおす：ラケットを 前で 横に して、もう 片方の 手で ちょいちょい
  strings: () => {
    const s = (k) => ({ rUA: [0.85, 0, 0.12], rLA: [1.0, 0, 0], rH: [0.35, 1.5, 0], lUA: [0.95, 0, 0.12 + 0.05 * k], lLA: [1.2, 0, 0], lH: [0.2 * k, 0, 0.15 * k], spine: [-0.12, 0, 0], head: [-0.35, 0, 0] });
    return { keys: [[0, null], [0.4, s(0)], [0.6, s(1)], [0.8, s(0)], [1.0, s(1)], [1.2, s(0)], [1.4, s(1)], [1.85, null]] };
  },
  // おじぎ（手品の あいさつ）：ラケットの 手を むねへ・もう 片方の 手を 横へ ひらいて、体を 前へ
  bow: () => {
    const b = { spine: [-0.55, 0, 0], chest: [-0.12, 0, 0], neck: [-0.1, 0, 0], head: [-0.25, 0, 0], rUA: [0.55, 0, 0.2], rLA: [2.0, 0, 0], rH: [0.2, 0, 0], lUA: [0.35, 0, -1.25], lLA: [0.25, 0, 0], lH: [0, 0, -0.4] };
    return { keys: [[0, null], [0.3, { ...b, spine: [-0.05, 0, 0], head: [0.15, 0, 0] }], [0.7, b], [1.05, b], [1.55, null]], face: 'happy' };
  },
  // あごに 手（考える）：頭を かしげる
  think: () => {
    const t = (z) => ({ lUA: [1.0, 0, 0.05], lLA: [2.4, 0, 0], lH: [0.2, 0, 0], ...RK_DOWN, head: [0.05, 0.2, z], neck: [0, 0.1, 0] });
    return { keys: [[0, null], [0.5, t(0.12)], [1.1, t(0.2)], [1.6, t(-0.05)], [2.2, null]] };
  },
  // きょろきょろ：手を おでこに かざして 左 → 右
  look: () => {
    const l = (y) => ({ lUA: [2.1, 0, -0.55], lLA: [2.0, 0, 0], lH: [0.3, 0, 0], ...RK_DOWN, head: [0.05, y, 0], neck: [0, y * 0.5, 0], chest: [0, y * 0.35, 0] });
    return { keys: [[0, null], [0.4, l(0)], [0.85, l(0.65)], [1.2, l(0.65)], [1.75, l(-0.65)], [2.1, l(-0.65)], [2.6, null]] };
  },
  // ロボの カクカク 首：首を かしげる → 止まる → 反対へ（同じ ポーズを 2つ ならべて 止める）
  beep: () => {
    const h = (z, y = 0) => ({ head: [0.05, y, z], neck: [0, 0, z * 0.4], rUA: [0.55, 0, 0.3 + Math.abs(z) * 0.4], lUA: [0.55, 0, -0.3 - Math.abs(z) * 0.4] });
    return { keys: [[0, null], [0.12, h(0.35)], [0.45, h(0.35)], [0.55, h(-0.35)], [0.9, h(-0.35)], [1.0, h(0, 0.45)], [1.3, h(0, 0.45)], [1.55, null]] };
  },
};
export const QUIRK_NAMES = Object.keys(QUIRK);

// 動きのシート（tools/motion-sheet.html ?poses=1）で、ポーズを1つずつ見るため
export const POSE_LIB = { READY, FORE, BACK, SERVE };

const mixPose = (a, b, e, base) => {
  const out = {};
  for (const k in base) {
    const va = a?.[k] ?? base[k], vb = b?.[k] ?? base[k];
    out[k] = Array.isArray(va) ? [va[0] + (vb[0] - va[0]) * e, va[1] + (vb[1] - va[1]) * e, va[2] + (vb[2] - va[2]) * e] : va + (vb - va) * e;
  }
  return out;
};
// keys：[[時間, ポーズ または null（＝ふだんの姿勢）], ...]
// キーの間は、なめらかな曲線（キャットマル・ロム）でつなぐ。とちゅうのキーでは止まらずに通りぬけ、
// はじめと終わりのキーだけ、ゆっくり動きだして・ゆっくり止まる（前は キーごとに止まっていて、カクカクして見えた）
const kv = (pose, k, base) => pose?.[k] ?? base[k];
function sample(keys, time, base) {
  const n = keys.length;
  let i = 0;
  while (i < n - 1 && time > keys[i + 1][0]) i++;
  const j = Math.min(i + 1, n - 1);
  const t0 = keys[i][0], t1 = keys[j][0], h = t1 - t0;
  const u = h > 0 ? clamp((time - t0) / h, 0, 1) : 1, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const A = keys[i][1], B = keys[j][1], M = i > 0 && h > 0 ? keys[i - 1] : null, N = j < n - 1 && h > 0 ? keys[j + 1] : null;
  const out = {};
  for (const k in base) {
    const a = kv(A, k, base), b = kv(B, k, base), m = M && kv(M[1], k, base), nn = N && kv(N[1], k, base);
    const f = (x0, x1, xm, xn) => h00 * x0 + h10 * (M ? ((x1 - xm) / (t1 - M[0])) * h : 0) + h01 * x1 + h11 * (N ? ((xn - x0) / (N[0] - t0)) * h : 0);
    out[k] = Array.isArray(a) ? [f(a[0], b[0], m?.[0], nn?.[0]), f(a[1], b[1], m?.[1], nn?.[1]), f(a[2], b[2], m?.[2], nn?.[2])] : f(a, b, m, nn);
  }
  return out;
}
// 体の部分ごとの時間のずれ（秒。＋＝先に動く）：腰と脚が先に回り、胸・腕・ラケットの順におくれてついてくる（ムチのような振り）
const LAG = { hipY: 0.03, hips: 0.035, rUL: 0.03, rLL: 0.03, rF: 0.03, lUL: 0.03, lLL: 0.03, lF: 0.03, spine: 0.022, chest: 0.012, lUA: 0.01, lLA: 0.01, rLA: -0.01, rH: -0.02 };
function sampleLag(keys, time, base, k) {
  if (!k) return sample(keys, time, base);
  const out = {}, got = new Map();
  for (const n in base) {
    const l = (LAG[n] || 0) * k;
    if (!got.has(l)) got.set(l, sample(keys, time + l, base));
    out[n] = got.get(l)[n];
  }
  return out;
}

// 腕をボールへのばす（CCD という IK）：肩・ひじ・手首の順に、ラケットの芯（eff）が target に近づくよう少しずつ回す
// chain：[肩, ひじ, 手首] の骨（親から順）。gain：骨ごとに回す割合（肩が多く、手首は少し）
const _e = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
const IK_GAIN = [0.65, 0.4, 0.15];
function reachIK(chain, eff, target, w, saved, iters = 5) {
  if (!(w > 0.001)) return;
  chain.forEach((b, i) => saved[i].copy(b.quaternion));
  for (let it = 0; it < iters; it++) {
    for (let i = chain.length - 1; i >= 0; i--) {
      const b = chain[i];
      eff.getWorldPosition(_e); b.worldToLocal(_e);
      _t.copy(target); b.worldToLocal(_t);
      if (_e.lengthSq() < 1e-8 || _t.lengthSq() < 1e-8) continue;
      _q.setFromUnitVectors(_e.normalize(), _t.normalize());
      b.quaternion.multiply(_q1.identity().slerp(_q, IK_GAIN[i] ?? 0.3));
      b.updateMatrixWorld(true);
    }
  }
  if (w < 1) { chain.forEach((b, i) => b.quaternion.slerpQuaternions(saved[i], b.quaternion, w)); chain[0].updateMatrixWorld(true); }
}
const addY = (pose, bone, dy) => (pose[bone] ? { ...pose, [bone]: [pose[bone][0], pose[bone][1] + dy, pose[bone][2]] } : pose);

// ---------- 組み立て ----------
// 5つの角の星（平らな形。正面は +z）
function starGeo(R, r) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r : R; i ? sh.lineTo(Math.cos(a) * k, Math.sin(a) * k) : sh.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  return new THREE.ShapeGeometry(sh);
}

// 手づくりのキャラの部品を、同じ骨（親）・同じ見た目の材質・同じ影の設定ごとに1つの形にまとめる（描画の回数を減らす）
// ・部品1つ＝描画3回（部品・輪郭線・影）なので、小物の多いキャラ（新しい6人の仮の見た目）は Tripo のモデルの10倍以上になる
// ・まとめるのは動かない部品だけ：骨や頭のグループについたまま、あとで見えかくれ・色の変化をしないもの
//   顔の絵（map）・すき通るもの・左右反転した部品・skip（ラケット）の中はそのまま
// やわらかい光の玉（念力の光・つぶ）。全員で1枚
let PSY_TEX = null;
function psyTexture() {
  if (PSY_TEX) return PSY_TEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  PSY_TEX = new THREE.CanvasTexture(cv);
  return PSY_TEX;
}

function mergeRigid(root, skip) {
  const sets = new Map();
  const plain = (m) => m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const base = (m) => [m.type, m.side, m.gradientMap?.uuid, m.emissive?.getHex(), m.opacity, m.depthWrite, m.depthTest, m.polygonOffset && `${m.polygonOffsetFactor},${m.polygonOffsetUnits}`];
  // トゥーンの材質は色ちがいでも1つに（色は頂点の色へ。手づくりの体と同じ）。ほかは同じ色・同じ材質のものだけ
  const keyOf = (m) => (m.isMeshToonMaterial && !m.vertexColors && plain(m) ? ['vc', ...base(m)] : [...base(m), m.color?.getHex(), m.vertexColors, plain(m) ? '' : m.uuid]).join('|');
  const walk = (o) => {
    if (o === skip) return;
    for (const c of [...o.children]) {
      walk(c);
      const m = c.material;
      if (!c.isMesh || c.isSkinnedMesh || c.isInstancedMesh || c.children.length || !m || Array.isArray(m) || m.map || m.transparent) continue;
      c.updateMatrix();
      if (c.matrix.determinant() <= 0) continue;
      const k = `${o.uuid}|${keyOf(m)}|${c.receiveShadow}|${c.renderOrder}`;
      if (!sets.has(k)) sets.set(k, { parent: o, vc: k.includes('|vc|'), list: [] });
      sets.get(k).list.push(c);
    }
  };
  walk(root);
  for (const { parent, vc, list } of sets.values()) {
    if (list.length < 2) continue;
    const keep = list[0].material.vertexColors ? ['position', 'normal', 'color'] : ['position', 'normal'];
    const geos = list.map((c) => {
      const g0 = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      const g = new THREE.BufferGeometry();
      for (const n of keep) if (g0.attributes[n]) g.setAttribute(n, g0.attributes[n]);
      if (vc) { // 材質の色（中は linear）を、すべての頂点の色に
        const n = g0.attributes.position.count, col = new Float32Array(n * 3), cc = c.material.color;
        for (let i = 0; i < n; i++) col.set([cc.r, cc.g, cc.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      return g.applyMatrix4(c.matrix);
    });
    if (geos.some((g) => !g.attributes.normal)) continue;
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const a = list[0];
    let mat = a.material;
    if (vc) { mat = a.material.clone(); mat.color.set(0xffffff); mat.vertexColors = true; }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((c) => c.castShadow); mesh.receiveShadow = a.receiveShadow; mesh.renderOrder = a.renderOrder;
    for (const c of list) parent.remove(c);
    parent.add(mesh);
  }
}

// 手づくりのキャラの動かない部品を、骨入りの体（SkinnedMesh）に焼きこむ：部品の骨だけに重み1（骨についているのと同じ動き）
// ・輪郭線のある部品 → 体の形に足す（体の輪郭線が、そのまま部品の輪郭線になる）。輪郭線のない部品 → 輪郭線なしの骨入りメッシュ1つに
// ・色は頂点の色（体と同じ）。焼きこむのは体と同じ見た目の材質（トゥーン・表だけ・すき通らない・絵なし）だけ
// ・skip の中（ラケット・ゆれるポニーテール）は焼きこまない（mergeRigid で、まとめるだけ）
function bakeRigid(root, outlineMat, skip) {
  const body = root.children.find((o) => o.isSkinnedMesh && o.material !== outlineMat && o.material.vertexColors);
  if (!body) return;
  const bodyLine = root.children.find((o) => o.isSkinnedMesh && o.material === outlineMat && o.geometry === body.geometry);
  const sk = body.skeleton, bm = body.material;
  root.updateMatrixWorld(true);
  const plain = (m) => m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const ok = (m) => m && !Array.isArray(m) && m.isMeshToonMaterial && plain(m) && !m.map && !m.transparent && m.opacity === 1 && m.side === bm.side
    && m.gradientMap === bm.gradientMap && !m.polygonOffset && m.depthWrite && m.depthTest && (!m.emissive || m.emissive.getHex() === 0);
  const lined = [], bare = [], drop = [];
  const rel = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  const walk = (o, bone) => {
    if (skip.has(o)) return;
    for (const c of [...o.children]) {
      const b = c.isBone ? c : bone;
      walk(c, b);
      if (!c.isMesh || c.isSkinnedMesh || c.children.length || !b || !ok(c.material)) continue;
      const bi = sk.bones.indexOf(b);
      if (bi < 0) continue;
      // いまの骨から見た部品の位置 → 体を骨に結びつけたとき（bind）の形の中の位置
      rel.copy(body.bindMatrixInverse).multiply(tmp.copy(sk.boneInverses[bi]).invert()).multiply(tmp.copy(b.matrixWorld).invert()).multiply(c.matrixWorld);
      if (rel.determinant() <= 0) continue;
      const lines = o.children.filter((s) => s !== c && s.geometry === c.geometry && s.material === outlineMat);
      (lines.length ? lined : bare).push({ c, bi, m: rel.clone() });
      drop.push(c, ...lines);
    }
  };
  walk(root, null);
  if (!lined.length && !bare.length) return;
  const nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const build = (base, list) => {
    const P = [], N = [], Cc = [], SI = [], SW = [], IX = [];
    if (base) {
      const a = base.attributes;
      P.push(...a.position.array); N.push(...a.normal.array); Cc.push(...a.color.array); SI.push(...a.skinIndex.array); SW.push(...a.skinWeight.array);
      IX.push(...base.index.array);
    }
    for (const { c, bi, m } of list) {
      const g = c.geometry, pa = g.attributes.position, na = g.attributes.normal, ca = c.material.vertexColors ? g.attributes.color : null, mc = c.material.color;
      const o = P.length / 3;
      nm.getNormalMatrix(m);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
        if (na) { v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); } else N.push(0, 1, 0);
        Cc.push(mc.r * (ca ? ca.getX(i) : 1), mc.g * (ca ? ca.getY(i) : 1), mc.b * (ca ? ca.getZ(i) : 1));
        SI.push(bi, 0, 0, 0); SW.push(1, 0, 0, 0);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) IX.push(o + g.index.getX(i));
      else for (let i = 0; i < pa.count; i++) IX.push(o + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
    geo.setIndex(IX);
    return geo;
  };
  if (lined.length) {
    const geo = build(body.geometry, lined);
    body.geometry = geo;
    if (bodyLine) bodyLine.geometry = geo;
  }
  if (bare.length) {
    const mesh = new THREE.SkinnedMesh(build(null, bare), bm);
    mesh.castShadow = bare.some(({ c }) => c.castShadow);
    mesh.frustumCulled = false;
    root.add(mesh);
    mesh.bind(sk, body.bindMatrix);
  }
  for (const c of drop) c.parent?.remove(c);
}

// opts.feet：足を 地面に 止めるか（なし＝FEET_ON。動きスタジオで 前と 後を ならべる）
export function createAvatar(p, S = STYLES.sporty, opts = {}) {
  const M = makeMats(S), toon = M.toon;
  const L = S.len * (p.height || 1);          // 体の長さ
  const T = S.thick * (p.build || 1);        // 体の太さ・肩はば
  const HS = S.head;                         // 頭の大きさ
  const LEG = S.leg || 1;                    // 脚の長さ
  const loose = p.loose || 1;                // 服のゆったり具合
  const H = p.hand === 'L' ? -1 : 1;         // 利き手：左ききは体ごと左右反転して描く（ラケットは左手に。動きも左右反対に）
  const rigid = (parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], line = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot);
    m.castShadow = line; // 影は輪郭線のある大きな部品だけ（鼻・ステッカーなどの小さな部品の影は見えないので、描画を減らす）
    parent.add(m);
    if (line) addOutline(m, M.outline);
    return m;
  };
  const group = (parent, scale, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.scale.setScalar(scale); g.position.set(...pos); parent.add(g); return g; };

  const root = new THREE.Group();
  root.rotation.order = 'YXZ'; // 向き → 前後の かたむき → 左右の かたむき（前後に たおさない ときは 前と 同じ）
  const bones = {}, rest = {};
  const ankleH = 0.06 * T;
  const RIG = p.model && p.model.rig; // 骨の位置を持ってきたモデル（Tripo など）
  const MIX = p.mixamo || null;        // 骨と動きの入ったモデル（Tripo の自動の骨入れ。js/mixamo.js が動かす）
  const EXT = p.model || MIX;          // 体・髪・服は読みこんだモデルのもの
  const GH = p.body === 'ghost';       // おばけ（フワリ）：頭〜すそは Tripo の動かない体（p.ghostModel）。足・胴・頭・うで・手は作らない（ラケットは念力で うかせて振る）
  let faceBlink = null, blinkForce = null; // 骨つきモデルのまばたき（顔の絵を「目をとじた絵」に入れかえる）
  for (const [n, parent, x, y, z] of DEF) {
    const b = new THREE.Bone();
    b.name = n;
    if (RIG) b.position.set(...RIG.rest[n]);
    else if (n === 'hips') b.position.set(0, (0.05 + 0.82 * LEG) * L + ankleH, 0);
    else if (['rLL', 'lLL', 'rF', 'lF'].includes(n)) b.position.set(x * T, y * L * LEG, z);
    else b.position.set(x * T, y * L, z);
    (parent ? bones[parent] : root).add(b);
    bones[n] = b;
  }
  if (GH) { // おばけ：うでは見えない「念力の通り道」。ラケットが体のうしろに かくれず 横に うかぶよう、肩を広く・うでを長く
    const G = CONFIG.models.ghost;
    for (const s of ['r', 'l']) { bones[s + 'UA'].position.x *= G.shoulder; bones[s + 'LA'].position.y *= G.arm; bones[s + 'H'].position.y *= G.arm; }
  }
  root.updateMatrixWorld(true);
  const W = {};
  for (const n of NAMES) { W[n] = new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld); rest[n] = bones[n].position.clone(); }
  const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const C = (hex) => new THREE.Color(hex);
  const skin = C(p.skin), shirt = C(p.shirt), accent = C(p.accent), bottoms = C(p.bottoms), sock = C(0xffffff);
  const hy = W.hips.y, ry = (y) => hy + (y - 0.93) * L; // いまの形での高さ → この体での高さ

  const skeleton = new THREE.Skeleton(NAMES.map((n) => bones[n]));
  const long = p.sleeve === 'long', armR = long ? loose : 1;
  if (RIG) addRigged(p.model);
  else if (p.model) addModel(p.model);
  else if (MIX) { /* 体はあとで（ラケットを作ってから）createMixamoBody */ }
  else {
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
  const torso = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * T * (y >= 0.96 && y <= 1.36 ? loose : 1), ry(y))), 28);
  torso.scale(1, 1, 0.72);
  const yS = W.spine.y, yC = W.chest.y, yPants = ry(0.92), yLine0 = ry(1.2), yLine1 = ry(1.245);
  if (!GH) add(torso, (v) => {
    const y = v.y;
    if (y < yS - 0.05) return [I.hips, 1, 0, 0];
    if (y < yS + 0.05) { const w = smooth(yS - 0.05, yS + 0.05, y); return [I.hips, 1 - w, I.spine, w]; }
    if (y < yC - 0.04) return [I.spine, 1, 0, 0];
    if (y < yC + 0.06) { const w = smooth(yC - 0.04, yC + 0.06, y); return [I.spine, 1 - w, I.chest, w]; }
    return [I.chest, 1, 0, 0];
  }, (v) => {
    if (v.y < yPants) return bottoms;
    if (p.top === 'jersey' && Math.abs(v.x) / (Math.hypot(v.x, v.z / 0.72) + 1e-6) > 0.93) return accent; // ジャージの横のライン
    return v.y > yLine0 && v.y < yLine1 && !p.top ? accent : shirt;
  });
  if (!GH) tube(new THREE.Vector3(0, ry(1.37), 0), new THREE.Vector3(0, W.head.y + 0.05 * HS, 0), 0.055, 0.05, I.neck, I.head, I.chest, () => skin);
  // 腕と脚（長そで・ハイソックス・パンツのすそのラインなど）
  const stripe = (t, a, b) => p.top === 'jersey' && t > a && t < b;
  const sleeveU = (t) => (long ? (stripe(t, 0.55, 0.62) ? accent : shirt) : t < 0.38 ? shirt : t < 0.43 ? accent : skin);
  const sleeveL = (t) => (long ? (t < 0.78 ? (stripe(t, 0.6, 0.67) ? accent : shirt) : t < 0.86 ? accent : skin) : skin);
  const thigh = (t) => (p.skirt ? skin : t < 0.27 ? bottoms : t < 0.31 && p.top ? accent : t < 0.3 ? bottoms : skin);
  const sockC = C(p.sock ?? 0xffffff), stripeC = C(p.sockStripe ?? p.accent);
  const shin = (t) => (p.socks === 'high' ? (t < 0.12 ? skin : (t > 0.16 && t < 0.2) || (t > 0.23 && t < 0.27) ? stripeC : sockC) : t > 0.8 ? sock : skin);
  for (const s of ['r', 'l']) {
    if (GH) continue; // おばけは うで・足なし
    tube(W[s + 'UA'], W[s + 'LA'], 0.05 * armR, 0.042 * armR, I[s + 'UA'], I[s + 'LA'], I.chest, sleeveU);
    tube(W[s + 'LA'], W[s + 'H'], 0.041 * armR, 0.033 * (long ? loose * 1.08 : 1), I[s + 'LA'], I[s + 'H'], undefined, sleeveL);
    joint(W[s + 'UA'], 0.054 * armR, I.chest, I[s + 'UA'], shirt);
    joint(W[s + 'LA'], 0.042 * armR, I[s + 'UA'], I[s + 'LA'], long ? shirt : skin);
    tube(W[s + 'UL'], W[s + 'LL'], 0.078, 0.058, I[s + 'UL'], I[s + 'LL'], I.hips, thigh);
    tube(W[s + 'LL'], W[s + 'F'], 0.056, 0.038, I[s + 'LL'], I[s + 'F'], undefined, shin);
    joint(W[s + 'LL'], 0.058, I[s + 'UL'], I[s + 'LL'], skin);
  }
  if (acc.idx.length) { // おばけは 体の部品がない
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(acc.si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(acc.sw, 4));
  geo.setIndex(acc.idx);
  const body = new THREE.SkinnedMesh(geo, toon(0xffffff, { vertexColors: true }));
  body.castShadow = true;
  body.frustumCulled = false;
  root.add(body);
  body.bind(skeleton);
  addOutline(body, M.outline, skeleton);
  }
  }

  // 頭・顔・髪（頭まわりはまとめてスタイルの大きさにする）
  const skinMat = toon(p.skin), hairMat = toon(p.hair), accMat = toon(p.accent);
  const head = group(bones.head, HS), hc = [0, 0.15, 0], hs = [1, 1.04, 0.96];
  if (!EXT && !GH) rigid(head, new THREE.SphereGeometry(HEAD_R, 32, 20), skinMat, hc, hs);
  const FW = 320, FH = 200, cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const fctx = cv.getContext('2d'), ftex = new THREE.CanvasTexture(cv);
  ftex.colorSpace = THREE.SRGBColorSpace;
  if (!RIG && !MIX && !GH) { // 顔の絵（表情）。骨つきモデル・おばけは顔がモデルの絵に入っている
    rigid(head, new THREE.SphereGeometry(HEAD_R * 1.012, 32, 20, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.3, Math.PI * 0.45),
      new THREE.MeshToonMaterial({ map: ftex, gradientMap: M.grad, transparent: true, depthWrite: false }), hc, hs, [0, 0, 0], false);
  }
  let tail = null;
  if (!EXT) { // 読みこんだモデルのときは、鼻・耳・髪・服・くつはモデルのものを使う
  if (p.faceSkin) rigid(head, new THREE.SphereGeometry(HEAD_R * 1.006, 32, 20, Math.PI * 1.14, Math.PI * 0.72, Math.PI * 0.33, Math.PI * 0.5), toon(p.faceSkin), hc, hs, [0, 0, 0], false); // 顔のまわりだけ別の色（ゴリラなど）
  if (p.nose !== false) rigid(head, new THREE.SphereGeometry(0.022, 10, 8), typeof p.nose === 'number' ? toon(p.nose) : skinMat, [0, 0.095, -0.176], [1, 0.9, 1], [0, 0, 0], false); // 鼻
  if (p.ears !== false) for (const s of [-1, 1]) rigid(head, new THREE.SphereGeometry(0.042, 12, 8), skinMat, [s * HEAD_R * 0.98, 0.15, 0.01], [0.6, 1, 0.9]); // 耳
  // 髪：2色のグラデーション（根元 hair → 毛先 hair2）
  const hc1 = C(p.hair), hc2 = C(p.hair2 ?? p.hair), hairV = toon(0xffffff, { vertexColors: true });
  const piece = (geo, pos, scale = [1, 1, 1], rot = [0, 0, 0], tip = () => 0, line = true, parent = head) => {
    const pa = geo.attributes.position, col = new Float32Array(pa.count * 3), v = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      c.copy(hc1).lerp(hc2, clamp(tip(v), 0, 1));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return rigid(parent, geo, hairV, pos, scale, rot, line);
  };
  const hairCap = (tl) => piece(new THREE.SphereGeometry(HEAD_R * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI * tl), [0, 0.165, 0.012], [1, 1.04, 0.98]);
  const backHair = (t0, tl) => piece(new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * t0, Math.PI * tl), [0, 0.15, 0.01], [1, 1.04, 0.98], [0, 0, 0], (v) => smooth(0, -0.12, v.y), false);
  const coneTip = (h) => (v) => smooth(-0.1 * h, 0.5 * h, v.y);
  const spikeAt = (dir, r, h, out = 0.95) => { // 頭から外向きに生えるトゲ
    const d = new THREE.Vector3(...dir).normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    piece(new THREE.ConeGeometry(r, h, 10), [d.x * (HEAD_R * out + h * 0.4), 0.15 + d.y * (HEAD_R * out + h * 0.4) * 1.04, d.z * (HEAD_R * out + h * 0.4) * 0.98], [1, 1, 1], [e.x, e.y, e.z], coneTip(h));
  };
  const bangs = (yTop, drop) => { for (const x of [-0.105, -0.035, 0.035, 0.105]) piece(new THREE.SphereGeometry(0.066, 14, 10), [x, yTop - Math.abs(x) * drop, -0.155], [1, 0.55, 0.5], [0, 0, -x * 2], () => 0, false); };
  const sideburns = () => { for (const s of [-1, 1]) piece(new THREE.SphereGeometry(0.06, 12, 10), [s * 0.172, 0.13, -0.035], [0.55, 1.35, 0.8], [0, 0, 0], () => 0, false); };
  const hs2 = p.hairStyle;
  if (hs2 === 'none') {
    // 髪なし（恐竜・うちゅうじん・ロボ・ねこ・ゴリラ。頭の小物は下の addExtras）
  } else if (hs2 === 'spiky') {
    // つんつん頭（短く立てた髪）
    hairCap(0.47);
    [[0, 0.36, 0.02, 0, 0], [0.08, 0.34, 0.03, 0, -0.5], [-0.08, 0.34, 0.03, 0, 0.5], [0.04, 0.33, 0.1, 0.6, -0.3], [-0.04, 0.33, 0.1, 0.6, 0.3], [0, 0.32, -0.08, -0.5, 0], [0.12, 0.28, -0.04, -0.2, -0.9], [-0.12, 0.28, -0.04, -0.2, 0.9]]
      .forEach(([x, y, z, rx, rz]) => piece(new THREE.ConeGeometry(0.05, 0.13, 10), [x, y, z], [1, 1, 1], [rx, 0, rz], coneTip(0.13)));
    piece(new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * 0.28), [0, 0.15, 0.01], [1, 1.04, 0.98], [0, 0, 0], () => 0, false);
  } else if (hs2 === 'spikyXL') {
    // ツンツン強め：大きなトゲを放射状に（キャップをかぶるときは、上のトゲはなし）
    hairCap(0.46);
    if (p.cap) {
      [[0, 0.25, 0.97], [0.45, 0.2, 0.87], [-0.45, 0.2, 0.87], [0.8, 0.15, 0.5], [-0.8, 0.15, 0.5]].forEach((d) => spikeAt(d, 0.05, 0.14));
      [[-0.1, 0.25, 0.4], [0, 0.26, 0], [0.1, 0.25, -0.4]].forEach(([x, y, rz]) => piece(new THREE.ConeGeometry(0.045, 0.12, 10), [x, y, -0.17], [1.3, 1, 0.7], [Math.PI + 0.5, 0, rz], (v) => smooth(0.15 * 0.12, 0.5 * 0.12, v.y), false));
    } else {
      [[0, 1, 0.15], [0.42, 0.88, 0.1], [-0.42, 0.88, 0.1], [0.2, 0.8, 0.55], [-0.2, 0.8, 0.55], [0.55, 0.75, 0.35], [-0.55, 0.75, 0.35], [0, 0.55, 0.85], [0.4, 0.45, 0.8], [-0.4, 0.45, 0.8]]
        .forEach((d) => spikeAt(d, 0.058, 0.18));
      for (const d of [[0.3, 0.45, -0.85], [-0.3, 0.45, -0.85]]) spikeAt(d, 0.045, 0.12, 1.02); // 前髪
    }
    backHair(0.45, 0.3);
    sideburns();
  } else if (hs2 === 'wolf') {
    // ウルフカット：えりあしと横が、下向きの房で段になっている
    hairCap(0.5);
    backHair(0.45, 0.36);
    [[-0.1, 0.03, 0.15, 0.25], [0, 0.0, 0.17, 0], [0.1, 0.03, 0.15, -0.25], [-0.17, 0.06, 0.05, 0.35], [0.17, 0.06, 0.05, -0.35], [-0.15, 0.04, 0.11, 0.3], [0.15, 0.04, 0.11, -0.3]]
      .forEach(([x, y, z, rz]) => piece(new THREE.ConeGeometry(0.05, 0.17, 10), [x, y, z], [1, 1, 1], [Math.PI - (z > 0.12 ? 0.35 : 0), 0, rz], coneTip(0.17)));
    [[-0.11, 0.255, 0.35], [-0.04, 0.265, 0.12], [0.04, 0.262, -0.1], [0.11, 0.25, -0.35]]
      .forEach(([x, y, rz]) => piece(new THREE.ConeGeometry(0.045, 0.14, 10), [x, y, -0.165], [1.35, 1, 0.6], [Math.PI + 0.3, 0, rz], (v) => smooth(0.25 * 0.14, 0.5 * 0.14, v.y), false));
    sideburns();
  } else if (hs2 === 'buns') {
    // お団子2つ
    hairCap(0.52); backHair(0.45, 0.33); bangs(0.275, 0.35); sideburns();
    for (const s of [-1, 1]) {
      piece(new THREE.SphereGeometry(0.082, 18, 12), [s * 0.115, 0.31, 0.12], [1, 1, 1], [0, 0, 0], (v) => smooth(0.02, 0.08, v.y));
      rigid(head, new THREE.TorusGeometry(0.05, 0.014, 8, 16), accMat, [s * 0.105, 0.26, 0.1], [1, 1, 1], [Math.PI / 2 - 0.6, 0, s * 0.5], false);
    }
  } else if (hs2 === 'perm') {
    // ゆるパーマ：ふわふわの玉を頭のまわりに
    hairCap(0.5);
    for (let i = 0; i < 30; i++) {
      const yv = 1 - (i / 29) * 1.25, r = Math.sqrt(Math.max(0, 1 - yv * yv)), a = i * 2.399;
      const d = [Math.cos(a) * r, yv, Math.sin(a) * r];
      if (d[1] < -0.25 || (d[2] < -0.35 && d[1] < 0.55)) continue; // 顔の前と下はあけておく
      const pos = [d[0] * HEAD_R * 1.08, 0.15 + d[1] * HEAD_R * 1.1, d[2] * HEAD_R * 1.05];
      piece(new THREE.SphereGeometry(0.058, 12, 9), pos, [1, 1, 1], [0, 0, 0], () => smooth(0.22, 0.02, pos[1]));
    }
    bangs(0.28, 0.3);
  } else if (hs2 === 'bob') {
    // ボブ（あごの近くまでの丸いショート）
    hairCap(0.55);
    piece(new THREE.SphereGeometry(HEAD_R * 1.08, 24, 14, 0, Math.PI, Math.PI * 0.4, Math.PI * 0.42), [0, 0.15, 0.012], [1.02, 1.04, 1], [0, 0, 0], () => 0, false);
    for (const s of [-1, 1]) piece(new THREE.SphereGeometry(0.075, 14, 10), [s * 0.17, 0.08, 0.02], [0.7, 1.45, 1.1]);
    for (const x of [-0.11, -0.055, 0, 0.055, 0.11]) piece(new THREE.SphereGeometry(0.06, 12, 8), [x, 0.27, -0.16], [1, 0.62, 0.45], [0, 0, 0], () => 0, false);
  } else {
    hairCap(0.52);
    backHair(0.45, 0.33);
    bangs(0.275, 0.35);
    sideburns();
    if (hs2 === 'ponytail') {
      tail = new THREE.Group();
      tail.position.set(0, 0.22, 0.17);
      head.add(tail);
      rigid(tail, new THREE.TorusGeometry(0.035, 0.014, 8, 16), accMat, [0, 0, 0.01], [1, 1, 1], [0, 0, 0], false);
      [[0.075, 0, -0.03, 0.06], [0.07, 0, -0.1, 0.1], [0.06, 0, -0.19, 0.115], [0.045, 0, -0.27, 0.11]].forEach(([r, x, y, z], i) => piece(new THREE.SphereGeometry(r, 14, 10), [x, y, z], [1, 1.25, 1], [0, 0, 0], () => i / 3, true, tail));
    } else {
      piece(new THREE.SphereGeometry(0.05, 10, 8), [0.03, 0.36, 0.02], [0.8, 1.3, 0.8], [0.3, 0, -0.4], () => 0, false); // はねた髪
    }
  }
  if (p.headband) rigid(head, new THREE.TorusGeometry(HEAD_R * 1.04, 0.016, 8, 32), toon(p.headband), [0, 0.22, -0.005], [1, 1, 0.94], [Math.PI / 2 - 0.25, 0, 0], false);
  if (p.visor) {
    const vm = toon(p.visor), bald = hs2 === 'none'; // 髪がないときは、頭にそって少し小さく・低く（うかんだ輪に見えないように）
    rigid(head, new THREE.TorusGeometry(HEAD_R * (bald ? 0.99 : 1.08), bald ? 0.02 : 0.014, 8, 32), vm, [0, bald ? 0.21 : 0.235, 0], [1, 1, 0.95], [Math.PI / 2 - 0.15, 0, 0], false);
    rigid(head, new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24, 1, false, Math.PI / 2, Math.PI), vm, [0, 0.27, -0.15], [1, 1, 0.75], [-0.25, 0, 0]);
  }
  if (p.cap) {
    // うしろ向きのキャップ
    const cm = toon(p.cap.color), bm = toon(p.cap.brim);
    rigid(head, new THREE.SphereGeometry(HEAD_R * 1.1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), cm, [0, 0.175, 0.005], [1, 0.98, 1.02]);
    rigid(head, new THREE.CylinderGeometry(0.15, 0.15, 0.014, 24, 1, false, -Math.PI / 2, Math.PI), bm, [0, 0.24, 0.16], [1, 1, 0.9], [0.18, 0, 0]);
    rigid(head, new THREE.SphereGeometry(0.018, 8, 6), bm, [0, 0.385, 0], [1, 1, 1], [0, 0, 0], false);
  }

  // 手・くつ・リストバンド・えり・スカート・服の小物
  for (const s of ['r', 'l']) {
    if (GH) continue; // おばけは 手・くつなし
    const sx = s === 'r' ? 1 : -1, hand = group(bones[s + 'H'], T);
    rigid(hand, new THREE.SphereGeometry(0.046, 14, 10), skinMat, [0, -0.045, 0], [0.75, 1.1, 0.55]);
    rigid(hand, new THREE.SphereGeometry(0.018, 8, 6), skinMat, [-sx * 0.028, -0.03, -0.022], [1, 1.4, 1], [0, 0, 0], false);
    const foot = group(bones[s + 'F'], T), shoeMat = toon(p.shoes), acc2 = toon(p.shoeAccent);
    if (p.shoeStyle === 'hightop') {
      // ハイカットの厚底スニーカー
      rigid(foot, new THREE.CapsuleGeometry(0.056, 0.15, 4, 12), shoeMat, [0, -0.008, -0.05], [1.1, 0.85, 1], [Math.PI / 2, 0, 0]);
      rigid(foot, new THREE.CapsuleGeometry(0.06, 0.15, 4, 12), toon(p.sole ?? 0xffffff), [0, -0.048, -0.05], [1.15, 0.4, 1.06], [Math.PI / 2, 0, 0]);
      rigid(foot, new THREE.CylinderGeometry(0.05, 0.057, 0.1, 14), shoeMat, [0, 0.03, 0.005]);
      rigid(foot, new THREE.CapsuleGeometry(0.013, 0.1, 4, 8), acc2, [sx * 0.06, -0.005, -0.045], [1, 1, 1], [Math.PI / 2, 0, 0], false);
      rigid(foot, new THREE.TorusGeometry(0.052, 0.01, 6, 16), acc2, [0, 0.078, 0.005], [1, 1, 1], [Math.PI / 2, 0, 0], false);
    } else {
      rigid(foot, new THREE.CapsuleGeometry(0.046, 0.13, 4, 12), shoeMat, [0, -0.012, -0.045], [1.05, 0.75, 1], [Math.PI / 2, 0, 0]);
      rigid(foot, new THREE.CapsuleGeometry(0.044, 0.13, 4, 12), toon(0x3a3f4a), [0, -0.04, -0.045], [1.1, 0.3, 1.04], [Math.PI / 2, 0, 0], false);
      rigid(foot, new THREE.CapsuleGeometry(0.012, 0.08, 4, 8), acc2, [sx * 0.046, -0.005, -0.04], [1, 1, 1], [Math.PI / 2, 0, 0], false);
    }
  }
  if (!GH) rigid(group(bones.rLA, T), new THREE.TorusGeometry(0.039 * (long ? 1.15 : 1), 0.014, 8, 18), toon(p.band), [0, -0.2 * L / T, 0], [1, 1, 1], [Math.PI / 2, 0, 0], false);
  const chestG = group(bones.chest, T), yN = 0.2 * L / T, front = -0.168 * 0.72 * loose - 0.004;
  if (!p.top && !GH) rigid(chestG, new THREE.TorusGeometry(0.068, 0.016, 8, 20), accMat, [0, yN, 0], [1, 0.8, 1], [Math.PI / 2, 0, 0], false);
  if (p.skirt) rigid(bones.hips, new THREE.CylinderGeometry(0.155 * T, 0.23 * T, 0.2 * L, 24, 1, true), toon(p.bottoms, { side: THREE.DoubleSide }), [0, -0.09 * L, 0], [1, 1, 0.8]);
  if (p.top === 'hoodie') {
    // 大きめのパーカー：フード・ひも・ポケット・すそのリブ
    const hood = toon(p.shirt), dark = toon(p.accent);
    rigid(chestG, new THREE.TorusGeometry(0.1, 0.05, 10, 18, Math.PI), hood, [0, yN - 0.02, 0.06], [1.05, 1, 1], [Math.PI / 2 - 0.5, 0, 0]);
    for (const s of [-1, 1]) rigid(chestG, new THREE.CylinderGeometry(0.007, 0.007, 0.13, 6), dark, [s * 0.035, yN - 0.1, front - 0.004], [1, 1, 1], [0, 0, 0], false);
    rigid(group(bones.spine, T), new THREE.BoxGeometry(0.2, 0.09, 0.02), hood, [0, 0, -0.142 * 0.72 * loose - 0.012]);
    rigid(group(bones.hips, T), new THREE.TorusGeometry(0.158, 0.02, 8, 28), dark, [0, (ry(0.925) - hy) / T, 0], [1, 1, 0.72], [Math.PI / 2, 0, 0], false);
  }
  if (p.top === 'jersey') {
    // ジャージ：立ちえり・ファスナー
    rigid(chestG, new THREE.CylinderGeometry(0.072, 0.08, 0.06, 18, 1, true), toon(p.shirt, { side: THREE.DoubleSide }), [0, yN, 0], [1, 1, 0.85]);
    rigid(chestG, new THREE.BoxGeometry(0.008, 0.2, 0.006), toon(0x55555f), [0, yN - 0.12, front], [1, 1, 1], [0, 0, 0], false);
    rigid(chestG, new THREE.BoxGeometry(0.022, 0.03, 0.01), toon(p.accent), [0.008, yN - 0.03, front - 0.004], [1, 1, 1], [0, 0, 0], false);
  }
  if (p.headphones) {
    // 首にかけたヘッドホン
    const hb = toon(p.headphones.band), hcup = toon(p.headphones.cups);
    rigid(chestG, new THREE.TorusGeometry(0.1, 0.017, 8, 20, Math.PI), hb, [0, yN + 0.01, 0], [1.05, 1, 1], [Math.PI / 2 + 0.25, 0, 0]);
    for (const s of [-1, 1]) {
      rigid(chestG, new THREE.CylinderGeometry(0.052, 0.052, 0.04, 18), hcup, [s * 0.085, yN - 0.035, -0.075], [1, 1, 1], [Math.PI / 2 - 0.5, 0, s * 0.35]);
      rigid(chestG, new THREE.CylinderGeometry(0.034, 0.034, 0.044, 14), hb, [s * 0.085, yN - 0.035, -0.075], [1, 1, 1], [Math.PI / 2 - 0.5, 0, s * 0.35], false);
    }
  }
  addExtras();

  // 小物（新しいキャラの仮の見た目。js/characters.js の extras）：はちまきの帯・マフラー・しっぽ・背中のトゲ・アンテナ・ロボの耳・ねこ耳・三毛のもよう・ぼうし・胸の星
  // 頭の小物は head（頭の大きさのグループ。頭のまん中は hc＝[0, 0.15, 0]、半径 HEAD_R）、体の小物は骨のグループに
  function addExtras() {
    const ex = new Set(p.extras || []);
    if (!ex.size) return;
    const up = new THREE.Vector3(0, 1, 0);
    // 頭の表面の dir の向き（out：頭の半径の何倍の所）に、その向きへ立てて置く
    const onHead = (dir, out = 1) => {
      const d = new THREE.Vector3(...dir).normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
      return [[d.x * HEAD_R * out, 0.15 + d.y * HEAD_R * out * 1.04, d.z * HEAD_R * out * 0.96], [e.x, e.y, e.z]];
    };
    if (ex.has('bandTails') && p.headband) { // はちまきの結び目と、うしろに流れる2本の帯
      const bm = toon(p.headband);
      rigid(head, new THREE.SphereGeometry(0.032, 10, 8), bm, [0, 0.262, 0.19], [1.3, 0.9, 0.8], [0, 0, 0], false);
      for (const s of [-1, 1]) rigid(head, new THREE.BoxGeometry(0.05, 0.22, 0.012), bm, [s * 0.05, 0.17, 0.255], [1, 1, 1], [-0.6, 0, s * 0.35]);
    }
    if (ex.has('scarf')) { // 首のマフラー（うしろに短いはし）
      const sm = toon(p.scarf ?? p.accent);
      rigid(chestG, new THREE.TorusGeometry(0.082, 0.034, 10, 22), sm, [0, yN - 0.01, 0.005], [1, 1, 0.9], [Math.PI / 2, 0, 0]);
      rigid(chestG, new THREE.BoxGeometry(0.06, 0.16, 0.02), sm, [0.04, yN - 0.09, 0.1], [1, 1, 1], [-0.35, 0, 0.2]);
    }
    if (ex.has('tail') && p.tail) { // しっぽ（腰のうしろ）。太い：円すい（恐竜）・細い：曲がった管（ねこ）
      const t = p.tail, hipG = group(bones.hips, T), tm = toon(t.color);
      if (t.r >= 0.08) {
        const a = Math.atan2(t.len, -t.up * t.len); // うしろへ、少し下へ
        rigid(hipG, new THREE.ConeGeometry(t.r, t.len, 14), tm, [0, -0.04 + t.up * t.len * 0.5, 0.1 + t.len * 0.45], [1, 1, 0.85], [a, 0, 0]);
      } else {
        const pts = [[0, -0.03, 0.1], [0, -0.06, 0.2], [0, 0.02 + t.up * 0.08, 0.27], [0, 0.1 + t.up * 0.18, 0.26]].map((q) => new THREE.Vector3(...q).multiplyScalar(t.len / 0.36));
        pts[0].set(0, -0.03, 0.1);
        rigid(hipG, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, t.r, 8), tm);
        rigid(hipG, new THREE.SphereGeometry(t.r * 1.25, 10, 8), toon(t.color2 ?? t.color), pts[3].toArray(), [1, 1.3, 1]);
      }
    }
    if (ex.has('backSpikes')) { // 恐竜の まるい トゲ：頭のうしろ → 背中
      const km = toon(p.spikes ?? p.accent);
      for (const [d, r, h] of [[[0, 1, 0.2], 0.05, 0.09], [[0, 0.75, 0.66], 0.05, 0.09], [[0, 0.3, 0.95], 0.045, 0.08]]) {
        const [pos, rot] = onHead(d, 0.97 + h * 2);
        rigid(head, new THREE.ConeGeometry(r, h, 10), km, pos, [1, 1, 0.55], rot);
      }
      const cg = group(bones.chest, T), sg = group(bones.spine, T);
      for (const [g, y, z] of [[cg, yN * 0.72, 0.13], [cg, yN * 0.3, 0.15], [sg, 0.06, 0.15]]) rigid(g, new THREE.ConeGeometry(0.04, 0.08, 10), km, [0, y, z], [1, 1, 0.55], [Math.PI / 2 - 0.25, 0, 0]);
    }
    if (ex.has('antennas')) { // うちゅうじんの アンテナ（先が光る）
      const am = toon(p.skin), glow = new THREE.MeshBasicMaterial({ color: p.antenna ?? 0x7dff6a });
      for (const s of [-1, 1]) {
        const dir = new THREE.Vector3(s * 0.34, 0.94, 0.05).normalize(), base = new THREE.Vector3(s * 0.05, 0.336, 0);
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
        rigid(head, new THREE.CylinderGeometry(0.009, 0.013, 0.15, 8), am, base.clone().addScaledVector(dir, 0.075).toArray(), [1, 1, 1], [e.x, e.y, e.z]);
        rigid(head, new THREE.SphereGeometry(0.034, 14, 10), glow, base.clone().addScaledVector(dir, 0.16).toArray());
      }
    }
    if (ex.has('robotHead')) { // ロボの耳（まるい円ばん）と、頭の上の小さなアンテナ
      const em = toon(p.accent), lm = toon(0xffffff);
      for (const s of [-1, 1]) {
        rigid(head, new THREE.CylinderGeometry(0.065, 0.065, 0.05, 22), em, [s * HEAD_R * 0.98, 0.15, 0.01], [1, 1, 1], [0, 0, Math.PI / 2]);
        rigid(head, new THREE.CylinderGeometry(0.035, 0.035, 0.056, 16), lm, [s * HEAD_R * 0.98, 0.15, 0.01], [1, 1, 1], [0, 0, Math.PI / 2], false);
      }
      rigid(head, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), em, [0, 0.39, 0.02], [1, 1, 1], [0, 0, 0], false);
      rigid(head, new THREE.SphereGeometry(0.026, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5a6a }), [0, 0.445, 0.02]);
    }
    if (ex.has('catEars')) { // ねこ耳（右は髪の色・左は2つめの色。内がわはピンク）
      const pink = toon(0xffb3c8);
      for (const s of [-1, 1]) {
        const [pos, rot] = onHead([s * 0.62, 0.78, 0.02], 1.02);
        rigid(head, new THREE.ConeGeometry(0.085, 0.17, 4), toon(s > 0 ? p.hair : p.hair2 ?? p.hair), pos, [1, 1, 0.5], [rot[0], rot[1] + Math.PI / 4, rot[2]]);
        const [pin] = onHead([s * 0.62, 0.78, -0.12], 1.03);
        rigid(head, new THREE.ConeGeometry(0.05, 0.11, 4), pink, pin, [1, 1, 0.4], [rot[0], rot[1] + Math.PI / 4, rot[2]], false);
      }
    }
    if (ex.has('calico')) { // 三毛のもよう（頭の右うしろ＝髪の色・左うしろ＝2つめの色。顔にはかけない）
      rigid(head, new THREE.SphereGeometry(HEAD_R * 1.02, 20, 12, Math.PI * 0.55, Math.PI * 0.5, Math.PI * 0.06, Math.PI * 0.42), toon(p.hair), hc, hs, [0, 0, 0], false);
      rigid(head, new THREE.SphereGeometry(HEAD_R * 1.02, 20, 12, Math.PI * 1.92, Math.PI * 0.42, Math.PI * 0.12, Math.PI * 0.34), toon(p.hair2 ?? p.hair), hc, hs, [0, 0, 0], false);
    }
    if (ex.has('wizardHat') && p.hat) { // 小さな とんがりぼうし（ねこ耳の あいだ）と星
      const hm = toon(p.hat.color);
      rigid(head, new THREE.CylinderGeometry(0.1, 0.1, 0.014, 24), hm, [-0.01, 0.345, 0.03], [1, 1, 1], [0.12, 0, 0.08]);
      rigid(head, new THREE.ConeGeometry(0.072, 0.2, 18), hm, [-0.02, 0.45, 0.05], [1, 1, 1], [0.3, 0, 0.18]);
      rigid(head, starGeo(0.03, 0.013), toon(p.hat.star ?? 0xffd23f, { side: THREE.DoubleSide }), [-0.012, 0.43, -0.02], [1, 1, 1], [0.3, Math.PI, -0.18], false);
    }
    if (ex.has('chestStar')) rigid(chestG, starGeo(0.075, 0.032), toon(p.accent, { side: THREE.DoubleSide }), [0, yN - 0.13, front - 0.012], [1, 1, 1], [0, Math.PI, 0], false); // 胸の大きな星
  }

  }

  // ラケット（右手）：グリップ・フレーム・ガット
  const racket = new THREE.Group();
  racket.rotation.y = Math.PI / 2;
  bones.rH.add(racket);
  const rkTint = []; // キャラの 色を かけた ラケットの 材質（ギアの ラケットで 色を かえる）
  let rkHead = { cy: -0.46, b: 0.143 }; // 頭のまん中の y と、高さの半分（手づくりのラケット）
  const stringMat = () => new THREE.MeshBasicMaterial({ map: racketStrings(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  if (RACKET_GLB && !p.stickers) {
    // Tripo のラケット：白いフレームにキャラの色をかける（グリップの黒はそのまま）。ガットは透ける格子の絵
    const g = RACKET_GLB.clone(true);
    let head = null;
    g.traverse((o) => {
      if (o.userData?.racketHead) head = o.userData.racketHead;
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.color.set(p.racket ?? 0xffffff);
      rkTint.push(o.material);
      o.castShadow = true;
    });
    racket.add(g);
    const h = head || { cy: -0.415, a: 0.154, b: 0.185, k: 0.9 };
    rkHead = h;
    rigid(racket, new THREE.CircleGeometry(1, 28), stringMat(), [0, h.cy, 0], [h.a * h.k, h.b * h.k, 1], [0, 0, 0], false);
  } else {
    // 手づくりのラケット（Tripo のラケットがないとき・ステッカーつきのデザイン案）
    rigid(racket, new THREE.CylinderGeometry(0.017, 0.016, 0.2, 10), toon(0x2b2b33), [0, -0.12, 0]);
    const rkM = toon(p.racket); rkTint.push(rkM);
    for (const s of [-1, 1]) rigid(racket, new THREE.CylinderGeometry(0.009, 0.009, 0.13, 6), rkM, [s * 0.03, -0.27, 0], [1, 1, 1], [0, 0, s * 0.3], false);
    rigid(racket, new THREE.TorusGeometry(0.112, 0.012, 8, 32), rkM, [0, -0.46, 0], [1, 1.28, 1]);
    (p.stickers || []).forEach((c, i) => { const a = 0.5 + i * 1.5; rigid(racket, new THREE.CylinderGeometry(0.02, 0.02, 0.006, 12), toon(c), [Math.cos(a) * 0.112, -0.46 + Math.sin(a) * 0.112 * 1.28, 0.013], [1, 1, 1], [Math.PI / 2, 0, 0], false); }); // ステッカー
    rigid(racket, new THREE.CircleGeometry(0.108, 28), stringMat(), [0, -0.46, 0], [1, 1.28, 1], [0, 0, 0], false);
  }

  // ラケットの先と、のど（ガットの下）の目じるし：振ったあとの光の帯（js/effects.js の swoosh）をここからここまで
  // 芯（sweetS）：腕をボールへのばすとき（IK）、ここをボールに合わせる
  const tipS = new THREE.Object3D(), throatS = new THREE.Object3D(), sweetS = new THREE.Object3D();
  tipS.position.set(0, rkHead.cy - rkHead.b, 0); throatS.position.set(0, rkHead.cy + rkHead.b * 0.6, 0); sweetS.position.set(0, rkHead.cy, 0);
  racket.add(tipS, throatS, sweetS);
  // ラケットを少し大きく：頭の大きいキャラなので、本物の割合だと小さく見える（グリップを中心に。数字は config.js の anim）
  racket.scale.setScalar(CONFIG.anim.racketScale);

  // 手づくりのキャラ：動かない部品を体に焼きこみ、のこりも まとめて、描画の回数を減らす（新しい6人の仮の見た目は部品が多い）
  if (!EXT) { bakeRigid(root, M.outline, new Set([racket, tail].filter(Boolean))); mergeRigid(root, racket); }

  // おばけ：体（頭〜すそ）を胸の骨につける。すそは 地面から うく（CONFIG.models.ghost）。体は ゆっくり上下にゆれる（update）
  //   Tripo の体がない（?classic・読めなかった）ときは、手づくりの シーツおばけ
  let ghostBody = null, ghostY = 0, ghostT = 0, ghostEye = 0;
  const ghostMats = [];
  if (GH) {
    const G = CONFIG.models.ghost;
    ghostBody = new THREE.Group();
    if (p.ghostModel) {
      const { gltf, info } = p.ghostModel, sc = gltf.scene.clone(true), mats = new Map();
      ghostEye = 0.55 * (info.height || 1);
      sc.traverse((o) => {
        if (!o.isMesh) return;
        if (!mats.has(o.material)) mats.set(o.material, bodyMaterial({ map: o.material.map || null, normalMap: o.material.normalMap || null }, p.modelId));
        o.material = mats.get(o.material); o.castShadow = true;
      });
      ghostBody.rotation.y = Math.PI; // モデルの正面 +Z → キャラの正面 -Z
      ghostBody.scale.setScalar(G.height / (info.height || 1));
      ghostBody.add(sc);
      ghostMats.push(...mats.values());
    } else {
      ghostEye = 0.55 * G.height;
      const prof = [[0.001, 1], [0.2, 0.97], [0.33, 0.86], [0.38, 0.7], [0.4, 0.45], [0.46, 0.15], [0.5, 0.02], [0.44, 0.0]].map(([r, y]) => new THREE.Vector2(r * G.height * 0.75, y * G.height));
      const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), toon(p.shirt, { side: THREE.DoubleSide }));
      m.castShadow = true;
      ghostBody.add(m);
      ghostMats.push(m.material);
    }
    bones.chest.add(ghostBody);
    ghostY = G.float - W.chest.y; // 胸の骨から見た、すその高さ
    ghostBody.position.set(0, ghostY, G.dz || 0);
  }
  // おばけの念力：うでのかわりに、ラケットを うかせて振る。ラケットのまわりと グリップ（見えない手）が光り、
  //   体（目の高さ）→ グリップへ 光のつぶが ながれる。ラケットの頭のまわりを つぶが まわる。振るときは強く、体もうっすら光る（psyStep）
  let psy = null;
  if (GH) {
    const P = CONFIG.models.ghost.psy, col = new THREE.Color(P.color), tex = psyTexture(), rs = CONFIG.anim.racketScale;
    const spr = (size, y) => {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      m.scale.setScalar(size / rs); m.position.set(0, y, 0); racket.add(m); return m; // ラケットの子なので、ラケットの大きさで割る
    };
    const rkMats = []; // ラケットのフレームも うっすら光らせる（材質はキャラごとの物）
    racket.traverse((o) => { if (o.isMesh && o.material.emissive) rkMats.push(o.material); });
    const aura = spr(P.glow, rkHead.cy), grip = spr(0.26, 0);
    const n = P.dots + 4, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
    const mat = new THREE.PointsMaterial({ map: tex, size: 1, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('uniform float size;', 'uniform float size;\nattribute float aSize;').replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;'); };
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    root.add(pts);
    psy = { P, col, aura, grip, pts, n, rkMats, dotC: col.clone().lerp(new THREE.Color(0xffffff), 0.35), k: P.idle, t: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), v: new THREE.Vector3(), tc: new THREE.Color() };
  }
  function psyStep(dt) {
    const s = psy, P = s.P;
    s.t += dt;
    const want = act?.def.rk || act?.def.pre ? 1 : P.idle; // 振るときは 強く
    s.k += (want - s.k) * (dt > 0 ? Math.min(1, dt * 8) : 0);
    const k = s.k, pulse = 0.85 + 0.15 * Math.sin(s.t * 5.3);
    s.aura.material.opacity = (0.5 + 0.5 * k) * pulse; s.aura.scale.setScalar(P.glow / CONFIG.anim.racketScale * (0.9 + 0.35 * k));
    s.grip.material.opacity = 0.6 + 0.4 * k;
    for (const m of s.rkMats) { m.emissive.copy(s.col); m.emissiveIntensity = (P.racket + (1 - P.racket) * k) * 0.6 * pulse; }
    // 待つときは ラケットが ふわふわ（振るときは止める：打つ所がずれないように）
    const f = 1 - k;
    racket.position.set(0, 0.03 * f * Math.sin(s.t * 2.1), 0.02 * f * Math.sin(s.t * 1.6));
    racket.rotation.z = 0.1 * f * Math.sin(s.t * 1.3);
    for (const m of ghostMats) { if (m.emissive) { m.emissive.copy(s.col); m.emissiveIntensity = P.body * Math.max(0, k - P.idle) / (1 - P.idle) * pulse; } }
    // つぶの場所（根っこの中の座標）
    root.updateMatrixWorld(true);
    const pos = s.pts.geometry.attributes.position, colA = s.pts.geometry.attributes.color, size = s.pts.geometry.attributes.aSize;
    ghostBody.localToWorld(s.a.set(0, ghostEye, 0)); root.worldToLocal(s.a); // 目の高さ（体のまん中）
    racket.getWorldPosition(s.b); root.worldToLocal(s.b);                     // グリップ（見えない手）
    s.v.subVectors(s.b, s.a); s.v.y = 0; // 体の中からではなく、体の はしから出す
    const out = Math.min(P.from * CONFIG.models.ghost.height, s.v.length() * 0.7);
    if (s.v.lengthSq() > 1e-6) s.a.addScaledVector(s.v.normalize(), out);
    for (let i = 0; i < P.dots; i++) {
      const u = (s.t * P.speed + i / P.dots) % 1, w = Math.sin(Math.PI * u);
      s.v.lerpVectors(s.a, s.b, u);
      s.v.y += 0.1 * w + 0.025 * Math.sin(u * 11 + s.t * 7);
      pos.setXYZ(i, s.v.x, s.v.y, s.v.z);
      s.tc.copy(s.dotC).multiplyScalar(w * (0.55 + 0.45 * k)); colA.setXYZ(i, s.tc.r, s.tc.g, s.tc.b);
      size.setX(i, P.dot * (1 + 0.6 * k));
    }
    for (let j = 0; j < 4; j++) { // ラケットの頭のまわりを まわる つぶ
      const ang = s.t * (3 + 3 * k) + j * Math.PI / 2, R = rkHead.b * 1.35;
      racket.localToWorld(s.c.set(Math.cos(ang) * R * 0.85, rkHead.cy + Math.sin(ang) * R, 0)); root.worldToLocal(s.c);
      const i = P.dots + j;
      pos.setXYZ(i, s.c.x, s.c.y, s.c.z);
      s.tc.copy(s.dotC).multiplyScalar(0.6 + 0.4 * k); colA.setXYZ(i, s.tc.r, s.tc.g, s.tc.b);
      size.setX(i, P.dot * (0.8 + 0.4 * k));
    }
    pos.needsUpdate = colA.needsUpdate = size.needsUpdate = true;
  }

  // 骨と動きの入ったモデル：手づくりの骨は見えない「動きの元」にして、モデルの骨に写す。ラケットはモデルの右手に
  const mix = MIX ? createMixamoBody(MIX, root, bones, { height: CONFIG.models.charHeight * (p.height || 1), blend: CONFIG.models.charBlend, grip: CONFIG.models.grip, look: p.modelId }) : null;
  if (mix) mix.holdRacket(racket);
  const feet = (opts.feet ?? FEET_ON) && mix ? createFeet(mix, root) : null; // 足を 地面に 止める（VS-2）
  const faceS = opts.face !== false && mix ? createFace(MIX, mix) : null; // 顔の シール（VS-3。?vs=1 の とき。js/face.js）
  const FEET = !!feet, FT = CONFIG.anim.feet;
  // マイせんしゅ（K-3b）：Tripo の 体に パーツ（js/myparts.js）。読みおわって いる パーツだけ（main.js が 先に 読む）
  if (mix && p.myParts) createMyParts(mix.holder, CONFIG.my.bodies[p.myBody])?.set(p.myParts);
  // ラケットの もとの 大きさ：手の 骨に つけると、骨の 大きさの ぶん かわる（ギアの size は ここに かける。G-3 で 直した）
  const rkBase = racket.scale.x;
  // ラケットの しなり（VS-4a・CONFIG.hitFeel）：当たった しゅんかん、ラケットが ぶるっと ふるえる（ラケットの 面の 横の 軸で 小さく 回す）
  //   おばけは 念力で 動かすので しない。止まる 間（ヒットストップ）は 時間も 止まるので、いちばん しなった 形で 止まる
  const rkQ0 = racket.quaternion.clone(), flexS = { a: 0, t: 0 }, flexQ = new THREE.Quaternion(), FLEX_AX = new THREE.Vector3(1, 0, 0);
  function flexStep(dt) {
    if (flexS.a <= 0) return;
    const HF = CONFIG.hitFeel, k = Math.exp(-(flexS.t += dt) / HF.flexDecay);
    if (k < 0.03) { flexS.a = 0; racket.quaternion.copy(rkQ0); return; }
    racket.quaternion.copy(rkQ0).multiply(flexQ.setFromAxisAngle(FLEX_AX, flexS.a * k * Math.cos(Math.PI * 2 * HF.flexHz * flexS.t)));
  }
  let shoes; // くつの はきかえ（js/shoes.js）。はじめて ギアの くつを はく ときに 作る（null：はきかえ できない キャラ）
  // おばけの くつ（G-3）：足が ないので、ギアの くつは すその 下に ふわふわ 浮く（胸の 骨に つける。体と いっしょに 動く）
  //   gs：{ id, g（左右の 2つ）} ・走ると 交互に 少し 上がる（update）
  let gs = null, gsWant = null, gsT = 0, gsPh = 0;
  function ghostShoes(sd) {
    const id = sd?.model ? sd.name : null;
    if (id === gsWant) return gs?.wait || Promise.resolve();
    gsWant = id;
    if (gs?.g) gs.g.removeFromParent();
    gs = null;
    if (!id) return Promise.resolve();
    const G = CONFIG.models.ghost, Sh = G.shoe;
    const wait = floatShoes(sd, Sh.len, Sh.x).then((g) => {
      if (gsWant !== id || !g) return;
      g.rotation.y = Math.PI; // くつの つまさき ＋z → キャラの 正面 -z
      g.position.set(0, ghostY - Sh.y - Sh.len * 0.75, G.dz || 0);
      bones.chest.add(g);
      gs = { id, g, y0: g.position.y };
    });
    gs = { id, g: null, wait };
    return wait;
  }
  // 腕をボールへのばす骨（肩・ひじ・手首）：骨入りのモデルはモデルの骨、手づくりは手づくりの骨
  const armChain = mix?.armChain || [bones.rUA, bones.rLA, bones.rH], ikSaved = armChain.map(() => new THREE.Quaternion());
  // ラケットを持たない手（待つ構えで、ラケットののどにそえる）
  const offChain = mix?.offChain || [bones.lUA, bones.lLA, bones.lH], offEff = mix?.offEff || bones.lH, offSaved = offChain.map(() => new THREE.Quaternion());

  // 読みこんだ3Dモデル（Blender で作ったもの）を骨にくっつける。
  // パーツ名の「グループ__」で使う骨を決め、骨までの近さで、関節のなめらかな曲がり方（重み）を計算する
  function addModel(parts) {
    const RIG = {
      torso: ['hips', 'spine', 'chest', 'neck'], neck: ['chest', 'neck', 'head'], head: ['head'], chest: ['chest'],
      armR: ['chest', 'rUA', 'rLA', 'rH'], armL: ['chest', 'lUA', 'lLA', 'lH'], legR: ['hips', 'rUL', 'rLL', 'rF'], legL: ['hips', 'lUL', 'lLL', 'lF'],
      handR: ['rH'], handL: ['lH'], footR: ['rF'], footL: ['lF'], rLA: ['rLA'], lLA: ['lLA'],
    };
    const CHILD = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', rUA: 'rLA', rLA: 'rH', lUA: 'lLA', lLA: 'lH', rUL: 'rLL', rLL: 'rF', lUL: 'lLL', lLL: 'lF' };
    const END = { head: [0, 0.3 * HS, 0], rH: [0, -0.08, 0], lH: [0, -0.08, 0], rF: [0, -0.05, -0.12], lF: [0, -0.05, -0.12] };
    const segOf = (n) => [W[n], CHILD[n] ? W[CHILD[n]] : W[n].clone().add(new THREE.Vector3(...END[n]))];
    const v = new THREE.Vector3(), ab = new THREE.Vector3(), q = new THREE.Vector3();
    const dist = ([a, b]) => { ab.copy(b).sub(a); const t = clamp(q.copy(v).sub(a).dot(ab) / ab.lengthSq(), 0, 1); return v.distanceTo(q.copy(a).addScaledVector(ab, t)); };
    for (const { group, geometry } of parts) {
      const use = (RIG[group] || ['hips']).map((n) => [I[n], segOf(n)]);
      const pa = geometry.attributes.position, si = new Uint16Array(pa.count * 4), sw = new Float32Array(pa.count * 4);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i);
        const ws = use.map(([bi, sg]) => [bi, 1 / Math.pow(dist(sg) + 0.015, 5)]).sort((x, y) => y[1] - x[1]).slice(0, 4);
        const sum = ws.reduce((acc2, x) => acc2 + x[1], 0);
        ws.forEach(([bi, w], k) => { si[i * 4 + k] = bi; sw[i * 4 + k] = w / sum; });
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      const mesh = new THREE.SkinnedMesh(geometry, toon(0xffffff, { vertexColors: !!geometry.attributes.color }));
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
      mesh.bind(skeleton);
      addOutline(mesh, M.outline, skeleton);
    }
  }

  // 骨の情報つきの1かたまりのモデル：モデルの「Aポーズ」に骨を合わせて固定し、そこから動かす。
  // （ゲームの休みの姿勢は「腕・脚がまっすぐ下」なので、Aポーズとの差を固定のときに覚えさせる）
  function addRigged(m) {
    const meshes = m.parts.map((pt) => {
      // 服（前の開いたジャケットなど）は内がわも見えるので、裏の面も描く
      const cloth = /jacket|shirt|shorts/.test(pt.name);
      const mesh = new THREE.SkinnedMesh(pt.geometry, bodyMaterial({ map: pt.map, normalMap: pt.normalMap || null, side: cloth ? THREE.DoubleSide : THREE.FrontSide }, p.modelId));
      mesh.name = pt.name;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
      return mesh;
    });
    for (const [n, q] of Object.entries(m.rig.bind)) bones[n].quaternion.set(...q);
    root.updateMatrixWorld(true);
    for (const mesh of meshes) mesh.bind(skeleton);
    for (const n of NAMES) bones[n].quaternion.identity();
    root.updateMatrixWorld(true);
    const fm = meshes.find((x) => x.name === 'yu_face');
    if (fm && m.rig.face && fm.material.map) faceBlink = { mesh: fm, open: fm.material.map, closed: closedEyes(fm.material.map, m.rig.face.eyes) };
    // 輪郭線はつけない（絵の細かいしわまで黒くなぞってしまい、ごちゃごちゃして見えるため）
  }

  // 顔の絵から「目をとじた絵」を作る：目のまわりを肌の色でおおい、とじた目の線を引く
  // eyes：[[u, v, rx, ry], ...]（絵の左上が 0,0。find_eyes.py で調べたもの）
  function closedEyes(tex, eyes) {
    if (tex.userData.closed) return tex.userData.closed; // 同じモデルの2人目は作りおきを使う
    const img = tex.image, W = img.width, H = img.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    for (const [u, v, rx, ry] of eyes) {
      // まつげの線・目のりんかくまでおおうよう、白目より広く（上下はまゆにかからない程度）
      const cx = u * W, cy = (v - ry * 0.1) * H, ex = rx * W * 1.32, ey = ry * H * 1.5;
      // 肌の色：おおう所のすぐ下（ほっぺの上）の平均
      const d = g.getImageData(Math.round(cx - ex * 0.3), Math.round(cy + ey * 1.1), Math.max(1, Math.round(ex * 0.6)), Math.max(1, Math.round(ey * 0.25))).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4, skin = `${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)}`;
      g.save();
      g.translate(cx, cy); g.scale(ex, ey);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `rgba(${skin},1)`); gr.addColorStop(0.9, `rgba(${skin},1)`); gr.addColorStop(1, `rgba(${skin},0)`);
      g.fillStyle = gr;
      g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
      g.restore();
      // とじた目：下にふくらむまつげの線
      g.strokeStyle = '#2a1a14'; g.lineCap = 'round'; g.lineWidth = Math.max(2, ry * H * 0.18);
      g.beginPath(); g.moveTo(cx - ex * 0.7, cy + ey * 0.1); g.quadraticCurveTo(cx, cy + ey * 0.48, cx + ex * 0.7, cy + ey * 0.1); g.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    tex.userData.closed = t;
    return t;
  }

  // ---------- 動き ----------
  const loco = { a: 0, back: false, speed: 0, step: 0 }; // 走る速さ・横歩きとうしろ歩きの強さ（js/mixamo.js の動きの切りかえに使う）
  let runPhase = 0, stepPhase = 0, act = null, blinkT = 2, blinkOn = 0, faceOverride = null, faceTimer = 0, jumpT = 9, jumpH = 0;
  // 待つ 間の くせ（VS-3b）：キャラの くせ（CONFIG.quirk.chars。マイせんしゅは タイプごと）・止まって いる 時間・つぎの くせ まで
  const QC = CONFIG.quirk, qKey = String(p.modelId || '').split('.').pop();
  const kimeP = KIME[p.modelId] || { face: 'happy', p: POSES[p.poseType || p.pose || TYPE_POSE[p.type] || 'balance'][1] }; // VS-7
  const qList = QUIRK_ON && opts.quirk !== false ? (qKey.startsWith('my_') ? QC.my[p.type] || QC.my.other : QC.chars[qKey] || QC.my.other) : null;
  let idleT = 0, idleNext = QC.after;
  const life = { t: 0, lookT: 1, lookY: 0, lookS: 0, w: 0 }; // 台座の 立ちポーズの 息・ゆれ・きょろきょろ
  const face = { expr: 'normal', blink: false, gx: 0, gy: 0, eye: '#' + C(p.eye).getHexString(), skinCss: '#' + C(p.faceSkin ?? p.skin).getHexString(), eyeScale: S.eye * (p.eyeBig || 1), eyeShape: p.eyeShape, grin: p.grin, boldBrow: p.boldBrow, style: p.face };
  let faceKey = '';
  const tailState = { ax: 0, az: 0, vx: 0, vz: 0, prev: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  // 頭の向き（なめらかに追う）と、体のかたむき（走る向きを変えると、内がわにかたむく）
  const AN = CONFIG.anim, look = { yaw: 0, up: 0, w: 0 }, bank = { z: 0, vx: 0, vz: 0, ax: 0 };
  const gp = new THREE.Vector3(), ankleY = W.rF.y, headR = 0.12 * (HS || 1); // 飛びこみで 地面に 合わせる（骨の 場所・立った ときの 足首の 高さ・頭の 大きさ）
  const aimV = new THREE.Vector3(), lungeV = new THREE.Vector3(); // 腕をのばす先（ボールに当たる場所）・ふみこむ向きと長さ
  const ikTarget = new THREE.Vector3(), _rkBall = new THREE.Vector3(), RK_BASE = { v: [0, 0, 0] };
  let ikWeight = 0; // いまのコマで、腕をのばした強さ（リプレイに記録する）
  let offW = 0; const offT = new THREE.Vector3(); // ラケットを持たない手を、のどにそえる強さ（走る・打つ・ポーズのときははなす）
  let srvW = 0; // サーブを打つ前の立ち方の強さ（info.serving。トスを上げたら、サーブの動きにかわる）
  let size = 1; // 体の大きさ（きょだい：setSize。根っこごと大きくする。足のはこびは 大きさで わって、大またで ゆっくり）
  let twS = 0, runBack = false; // VS-2：走る 向きへの 腰の ひねり（なめらかに 追う）・うしろ向きに 走って いるか
  const gait = { sh: 0, bp: 0, rw: 0 }; // VS-2：横歩き・うしろ歩き・走る の 重さ（なめらかに 追う）
  const lean = { az: 0, x: 0, brk: 0 }; // VS-2：前後の 加速で たおす・急に 止まる ときに 腰を 下げる
  let lastYaw = 0;

  function locomotion(dt, info) {
    const yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const vx = info.vel.x / size, vz = info.vel.z / size, lx = (c * vx - s * vz) * H, lz = s * vx + c * vz; // 左ききは骨の左右が反対
    const speed = Math.hypot(lx, lz), a = clamp(speed / 5.5, 0, 1);
    runPhase += dt * (5 + speed * 2.0);
    const back = lz > 0.5 * speed && speed > 0.5;          // うしろに下がる
    // 横歩き（サイドステップ）：ネットを向いたまま、足を交差させずに横へ。速すぎるときは走る（下半身をひねる）
    // うしろ歩き（バックペダル）：ゆっくり下がるときは、小またで後ろへ
    const lat = speed > 0.3 ? Math.abs(lx) / speed : 0;
    let shW = smooth(0.55, 0.8, lat) * smooth(0.3, 0.9, speed) * (1 - smooth(AN.shuffleMax - 0.8, AN.shuffleMax, speed));
    let bpW = back ? smooth(0.3, 0.9, speed) * (1 - smooth(AN.backpedalMax - 0.6, AN.backpedalMax, speed)) * (1 - shW) : 0;
    if (FEET) { // VS-2：歩き方の 切りかえを なめらかに（急に 止まる ときも、体の ひねりが 1コマで もどらない）
      const k = dt > 0 ? 1 - Math.exp(-dt / FT.gaitT) : 1;
      gait.sh += (shW - gait.sh) * k; gait.bp += (bpW - gait.bp) * k; shW = gait.sh; bpW = gait.bp;
    }
    stepPhase += dt * Math.PI * 2 * (1.4 + speed * 0.5);
    loco.a = a * (1 - shW - bpW); loco.back = back; loco.speed = speed; loco.step = shW + bpW; loco.ts = undefined;
    let th = back ? 0 : clamp(Math.atan2(lx, -lz), -1.3, 1.3) * a * (1 - shW); // 進む向きに下半身をひねる
    let tw = th * 0.5; // 上半身を ネットの 向きへ もどす ぶん（背骨・胸 それぞれ）
    if (FEET) {
      // VS-2：走る 動き（モデル）に するのは runFrom〜runTo m/s。おそい 間は 足を 1歩ずつ 置く（js/feet.js）
      gait.rw += (smooth(FT.runFrom, FT.runTo, speed) * (1 - shW - bpW) - gait.rw) * (dt > 0 ? 1 - Math.exp(-dt / FT.gaitT) : 1);
      const rw = gait.rw;
      // 前へ 走るか、うしろ向きに 走るか（ななめ うしろは 腰を 大きく ひねって 前へ 走る。とても うしろ だけ うしろ向き）
      const phi = Math.atan2(lx, -lz); // 進む 向き（0＝前・＋π/2＝右・±π＝うしろ）
      if (speed > 0.8) runBack = Math.abs(phi) > (runBack ? FT.backOff : FT.backOn);
      const want = speed < 0.3 ? twS : runBack ? clamp(phi - Math.sign(phi) * Math.PI, -1.3, 1.3) : clamp(phi, -FT.twistMax, FT.twistMax);
      twS += (want - twS) * (1 - Math.exp(-dt * FT.twistSpeed));
      th = twS * rw; // 走る 向きへ 腰ごと ひねる（横へ 走る ときは 90° より 少し 多く。走る 動きの 足と 進む 向きを そろえる）
      tw = clamp(th, -FT.chestMax, FT.chestMax) * 0.5; // 上半身は chestMax まで ネットへ もどす（のこりは 体ごと 走る 向きへ）
      loco.a = rw; loco.back = runBack;
      loco.ts = mix?.runU > 0 ? Math.max(0.35, speed / mix.runU) : undefined; // 地面に ついた 足の 速さ ＝ 走る 速さ（足が すべらない）
    }
    const sn = Math.sin(runPhase) * (back ? -1 : 1), cs = Math.cos(runPhase);
    const R = srvW > 0.001 ? mixPose(READY, SERVE_WAIT, srvW, READY) : READY, m = (x, y) => x + (y - x) * a;
    const bob = (t) => 0.5 + 0.5 * Math.sin(t);
    // 待っている間は、ひざで小さくリズムをとる（つま先で軽くはずむ）。ひざを曲げた分だけ腰を下げるので、足は地面からはなれない
    const kb = AN.readyBounce * Math.abs(Math.sin(info.time * AN.readyBounceSpeed)) * (1 - a) * (1 - srvW);
    let pose = {
      hipY: m(R.hipY - 0.44 * kb, -0.02 + 0.04 * Math.abs(cs)), roll: 0, pv: 0, gnd: 0, air: 0,
      hips: [0, -th, 0], spine: [m(R.spine[0], -0.3), tw, 0], chest: [m(R.chest[0], -0.05), tw, Math.sin(info.time * 2.5) * 0.04 * (1 - a)], neck: [m(R.neck[0], 0.08), 0, 0],
      head: [m(R.head[0], 0.2), 0, Math.sin(info.time * 2.5 + 0.6) * 0.04 * (1 - a)],
      rUA: [m(R.rUA[0], -0.7 * sn + 0.25), m(R.rUA[1], 0), m(R.rUA[2], 0.15)], rLA: [m(R.rLA[0], 1.3), 0, 0], rH: [m(R.rH[0], 0.2), 0, 0],
      lUA: [m(R.lUA[0], 0.7 * sn + 0.25), 0, m(R.lUA[2], -0.15)], lLA: [m(R.lLA[0], 1.3), 0, 0], lH: [0, 0, 0],
      rUL: [m(R.rUL[0] + kb, 0.8 * sn + 0.2), 0, m(R.rUL[2], 0.03)], rLL: [m(R.rLL[0] - 2 * kb, -0.3 - 1.1 * bob(runPhase + 2.2)), 0, 0], rF: [m(R.rF[0] + kb, 0.25), 0, m(R.rF[2], 0)],
      lUL: [m(R.lUL[0] + kb, -0.8 * sn + 0.2), 0, m(R.lUL[2], -0.03)], lLL: [m(R.lLL[0] - 2 * kb, -0.3 - 1.1 * bob(runPhase + 2.2 + Math.PI)), 0, 0], lF: [m(R.lF[0] + kb, 0.25), 0, m(R.lF[2], 0)],
    };
    if (FEET) { // 脚は 待つ 構えの まま（1歩ずつ 置くのは js/feet.js。走る ときは モデルの 走る 動き）。動いて いる 間は 少し 腰を 下げる
      Object.assign(pose, { rUL: [R.rUL[0] + kb, 0, R.rUL[2]], rLL: [R.rLL[0] - 2 * kb, 0, 0], rF: [R.rF[0] + kb, 0, R.rF[2]],
        lUL: [R.lUL[0] + kb, 0, R.lUL[2]], lLL: [R.lLL[0] - 2 * kb, 0, 0], lF: [R.lF[0] + kb, 0, R.lF[2]] });
      pose.hipY = R.hipY - 0.44 * kb - FT.moveDip * smooth(0.3, 2, speed) * (1 - loco.a);
    }
    if (shW > 0.001 || bpW > 0.001) {
      // 足の動き：w＝足のひらき（0〜1、両足いっしょにひらいて・とじる）、上げる足は半周ずつ交代（横歩きは進む側の足が先）
      const ph = stepPhase, w = 0.5 - 0.5 * Math.cos(ph), up1 = Math.max(0, Math.sin(ph)), up2 = Math.max(0, -Math.sin(ph));
      const leadR = lx >= 0, rUp = leadR ? up1 : up2, lUp = leadR ? up2 : up1;
      const st = { ...R, hipY: -0.1 - 0.04 * Math.abs(Math.sin(ph)), spine: [-0.2, 0, 0], chest: [-0.06, 0, 0], head: [0.1, 0, 0] };
      if (shW > 0.001) Object.assign(st, {
        rUL: [0.4 + 0.45 * rUp, 0, 0.1 + 0.32 * w], rLL: [-0.75 - 0.8 * rUp, 0, 0], rF: [0.35 + 0.25 * rUp, 0, 0],
        lUL: [0.4 + 0.45 * lUp, 0, -0.1 - 0.32 * w], lLL: [-0.75 - 0.8 * lUp, 0, 0], lF: [0.35 + 0.25 * lUp, 0, 0] });
      const bp = { ...st, spine: [-0.1, 0, 0], // うしろ歩き：上げた足をうしろへ小さく
        rUL: [0.35 - 0.25 * Math.sin(ph), 0, 0.1], rLL: [-0.65 - 0.6 * up1, 0, 0], rF: [0.3 + 0.25 * up1, 0, 0],
        lUL: [0.35 + 0.25 * Math.sin(ph), 0, -0.1], lLL: [-0.65 - 0.6 * up2, 0, 0], lF: [0.3 + 0.25 * up2, 0, 0] };
      if (FEET) for (const q of [st, bp]) { q.hipY = -0.1; for (const n of LEG_NAMES) q[n] = pose[n]; } // 足は js/feet.js が 1歩ずつ 置く（上半身だけ 横歩き・うしろ歩きの 形）
      if (shW > 0.001) pose = mixPose(pose, st, shW, pose);
      if (bpW > 0.001) pose = mixPose(pose, bp, bpW, pose);
    }
    return pose;
  }

  // ラケットの芯の行き先（ワールド座標）と強さ（ikWeight）。ため → 当たる（ボール）→ 振りぬき を、なめらかな曲線でつなぐ
  function racketPath(a, out) {
    const R = a.def.rk, sc = p.height || 1, d = a.def;
    const at = (n) => (n === 'c' && a.aimOn ? root.worldToLocal(_rkBall.copy(a.aim)).toArray() : R[n].map((v) => v * sc));
    if (a.cAt == null) { // ため
      out.fromArray(at('tb'));
      ikWeight = AN.path * smooth(0.03, d.pre[d.pre.length - 1][0] + 0.06, a.t);
    } else {
      const keys = [[a.s0, { v: a.rk0 }], ...d.rkT.filter((k) => k[0] > a.s0 + 0.004).map(([t, n]) => [t, { v: at(n) }])];
      out.fromArray(sample(keys, a.s ?? 0, RK_BASE).v);
      ikWeight = Math.max(AN.path * (1 - smooth(0.28, 0.48, a.s ?? 0)), a.ikW);
    }
    root.localToWorld(out);
  }

  // 2段の振り（ため → 前へ振る）の、前への振りをはじめる。cAt：当たる姿勢になる時刻（act.t の時計で）
  // いまの姿勢から始めるので、ためが終わっていなくても、とばずにつながる
  function startFwd(cAt) {
    act.cAt = cAt;
    const s0 = act.t - cAt;
    act.keys = [[s0, act.last], ...act.def.post.filter((k) => k[0] > s0 + 0.004)];
    act.s0 = s0;
    act.rk0 = root.worldToLocal(sweetS.getWorldPosition(new THREE.Vector3())).toArray(); // ラケットの通り道も、いまの場所から
    if (act.def.jump) { jumpT = 0; jumpH = act.def.jump; } // サーブ・スマッシュ：前へ振りはじめると同時にとぶ（当たるときに上のほう）
  }

  // くせを はじめる。台座の 立ちポーズ（hold）の ときは、その ポーズから はじめて、おわったら もどる
  function playQuirk(name) {
    if (!QUIRK[name]) return false;
    const hold = act?.name === 'hold' ? act : null, B = hold ? hold.def.keys[0][1] : READY;
    const q = QUIRK[name](B), sp = QC.speed || 1, K = (k) => (hold ? (k ? { ...B, ...k } : B) : k);
    act = { name: 'quirk', quirk: name, def: { keys: q.keys.map(([t, k]) => [t / sp, K(k)]), face: q.face, after: hold, noFade: true }, t: 0, hitAt: 0, cAt: null, want: null, hitReq: false, aim: aimV, aimOn: false, ikW: 0, last: null, keys: null };
    return true;
  }
  // くせを とちゅうで やめる（0.2秒で もとの ポーズへ）
  function calmQuirk() {
    if (act?.name !== 'quirk' || act.calm) return;
    const d = act.def, to = d.after ? d.after.def.keys[0][1] : null;
    if (!act.last) { act = d.after || null; return; }
    act = { ...act, calm: true, t: 0, def: { keys: [[0, act.last], [0.2, to]], after: d.after, noFade: true } };
  }

  function actionPose(base, dt) {
    if (!act) return base;
    act.t += dt;
    const d = act.def;
    act.ikW = 0;
    if (d.pre) {
      // 2段の振り：ためて待つ → ボールが届く swingFwd 秒前から前へ振り、当たる瞬間（hit）に「当たる姿勢」になる
      // 先読み（expect）と当たった（hit）の知らせは、時計を進めたこのコマで受けとる（ゲームの時間とずれない）
      if (act.want != null && act.cAt == null && !act.hitAt && act.want <= AN.swingFwd) startFwd(act.t + act.want);
      act.want = null;
      if (act.hitReq) {
        act.hitReq = false;
        const fresh = act.cAt == null;
        if (fresh) startFwd(act.t + (d.late ?? AN.swingLate)); // 先読みできなかった：すぐ振る（サーブ・スマッシュは late 秒かけて）
        if (!(fresh && d.late != null)) act.cAt = act.t - Math.max(Math.min(act.t - act.cAt, -0.008), -0.012); // 先読みより早く・おそく当たった：当たる姿勢へすぐ
      }
      let pose, w = 1;
      if (act.cAt == null) {
        pose = sampleLag(d.pre, act.t, base, AN.lag);
        w = smooth(0, 0.07, act.t);
        if (act.t > d.pre[d.pre.length - 1][0] + d.hold) api.hit(); // 当たらなくても振りきる
      } else {
        let s = act.t - act.cAt; // 当たる瞬間を 0 とした時間
        if (!act.hitAt) { if (s > AN.swingWait) api.hit(); s = Math.min(s, -0.008); } // 振りはじめたのに当たらない：直前で少し待つ
        act.s = s;
        pose = sampleLag(act.keys, s, base, AN.lag);
        if (act.aimOn) act.ikW = AN.ik * smooth(AN.ikFrom, AN.ikFrom * 0.15, s) * (1 - smooth(0.02, AN.ikTo, s));
        if (s >= act.keys[act.keys.length - 1][0]) { act = null; return base; }
      }
      return (act.last = mixPose(base, pose, w, base));
    }
    const keys = d.keys, end = keys[keys.length - 1][0];
    if (d.loop && act.t >= end) { act.t -= d.loop; act.looped = true; }
    const pose = sample(keys, act.t, base);
    const w = act.looped || d.noFade ? 1 : smooth(0, 0.07, act.t);
    if (!d.loop && act.t >= end) {
      act = d.after || null; // くせの あと：台座の 立ちポーズへ もどる
      if (act) { act.t = Math.max(act.t, 1); return actionPose(base, 0); }
      return base;
    }
    const out = mixPose(base, pose, w, base);
    if (act.name === 'quirk') act.last = out; // とちゅうで やめる とき、ここから もどる
    return out;
  }

  const api = {
    root, bones, skeleton, hand: H, // hand：1＝右きき、-1＝左きき
    // ギア（js/gears.js・docs/gear.md）：g＝{ racket, shoes }（CONFIG.gear の 1つずつ）か null（キャラの まま）
    //   ラケット：色（color）・大きさ（size）。くつ：はきかえ（骨入りの 体だけ。js/shoes.js）
    //   Promise を 返す（くつを 読みおわって はいたら おわる。VS の 絵を 撮る 前に 待つ）
    setGear(g) {
      const rd = g?.racket, sd = g?.shoes;
      for (const m of rkTint) m.color.set(rd?.color ?? p.racket ?? 0xffffff);
      racket.scale.setScalar(rkBase * (rd?.size ?? 1));
      if (GH) return ghostShoes(sd?.deco ? sd : null); // おばけ：浮く くつ
      if (shoes === undefined && sd?.deco) shoes = mix ? createShoes(mix.holder) : null;
      return shoes?.set(sd?.deco ? sd : null) || Promise.resolve();
    },
    headBone: mix ? mix.headBone : null, // 顔写真で使う頭の骨（骨入りのモデルのとき）
    // name：'fore' | 'back' | 'serve' | 'smash' | 'dive' | 'cheer' | 'sad' | 'split' | 'pose'（決めポーズ） | 'dance'（くり返す）
    act(name, o = {}) {
      if (name === 'split' && act && act.name !== 'split') return;
      if (act && act.name === name && act.def.pre && !act.hitAt) return; // もう構えている（ためを最初からやり直さない）
      const lane = (o.lane || 0) * H, vol = o.volley ? 0.5 : 1; // lane・side はコートの左右。左ききは骨の左右が反対
      let def;
      if (name === 'fore' || name === 'back') {
        const S = name === 'fore' ? FORE : BACK;
        const k = (pose) => (vol < 1 ? mixPose(READY, pose, vol, READY) : pose);
        const ft = addY(k(S.ft), 'chest', -lane * 0.25), over = { ...ft, chest: [ft.chest[0], ft.chest[1] * 1.22, ft.chest[2]] };
        // ため → 一気に振る → ふりきって、ピタッと止める。post の時間は「当たる瞬間＝0」
        const F = AN.swingFwd;
        const R = RACKET_PATH[name], rk = vol < 1 ? { ...R, tb: R.tb.map((v, i) => R.c[i] + (v - R.c[i]) * 0.45) } : R; // ボレーは小さく引く
        def = { pre: [[0, null], [vol < 1 ? 0.1 : 0.2, k(S.tb)]], hold: 0.5,
          post: [[-F, k(S.tb)], [0, addY(S.c, 'chest', -lane * 0.25)], [0.1, over], [0.21, ft], [0.45, ft], [0.67, null]],
          rk, rkT: [[-F, 'tb'], [0, 'c'], [0.1, 'over'], [0.21, 'ft'], [0.45, 'ft']] };
      } else if (name === 'serve' || name === 'smash') {
        const pre = name === 'serve' ? 0.5 : 0.12;
        // サーブは少しとび上がって打つ（トスが高いので）。とび上がってから late 秒で当たる姿勢（とび上がりのいちばん上の近く）
        def = { pre: [[0, null], [pre, SERVE.trophy]], hold: name === 'serve' ? 1.2 : 0.35, late: name === 'serve' ? 0.08 : 0.06, jump: name === 'serve' ? AN.serveJump : AN.smashJump,
          post: [[-0.07, SERVE.trophy], [0, SERVE.c], [0.16, SERVE.ft], [0.44, SERVE.ft], [0.69, null]], face: 'effort',
          rk: RACKET_PATH.serve, rkT: [[-0.07, 'tb'], [0, 'c'], [0.16, 'ft'], [0.44, 'ft']] };
      } else if (name === 'dive') {
        // けりだす → 宙 → 着地して すべる → おし上げる → しゃがむ（GETUP）→ 構え。dur：起き上がるまでの時間（main.js の recover。動けるようになる瞬間に、ちょうど構えにもどる）
        // さいごの diveSettle 秒で、しゃがんだ姿勢から構えへ。diveRise 秒で、寝た姿勢から しゃがむ まで（とちゅうで 手で おし上げる）
        const sd = (o.side || 1) * H, K = AN.diveKeys, R = Math.max(0.6, o.dur ?? 0.9);
        const g = Math.max(K.land + 0.12, R - AN.diveSettle), up = Math.max(K.land + 0.04, g - AN.diveRise), end = Math.max(R, g + 0.15);
        def = { keys: [[0, null], [K.push, DIVE_PUSH(sd)], [K.fly, DIVE_FLY(sd)], [K.land, DIVE_LAND(sd)], [up, DIVE_LAND(sd)], [(up + g) / 2, DIVE_PUSHUP(sd)], [g, GETUP(sd)], [end, null]], face: 'effort', side: o.side || 1 };
      } else if (name === 'cheer') {
        def = { keys: [[0, null], [0.15, CHEER[0]], [0.4, CHEER[1]], [0.6, CHEER[0]], [0.85, CHEER[1]], [1.3, null]], face: 'happy' };
      } else if (name === 'sad') {
        def = { keys: [[0, null], [0.3, SAD], [1.0, SAD], [1.4, null]], face: 'sad' };
      } else if (name === 'pose') {
        const PP = POSES[p.poseType || p.pose || TYPE_POSE[p.type] || 'balance'];
        def = { keys: [[0, null], [0.18, PP[0]], [0.35, PP[1]], [1.3, PP[1]], [1.6, null]], face: 'happy' };
      } else if (name === 'dance') {
        def = { keys: [[0, DANCE[0]], [0.4, DANCE[1]], [0.8, DANCE[2]], [1.2, DANCE[3]], [1.6, DANCE[0]]], face: 'happy', loop: 1.6 };
      } else if (name === 'split') {
        def = { keys: [[0, null], [0.1, { hipY: 0.05 }], [0.22, { hipY: -0.1, rUL: [0.45, 0, 0.18], lUL: [0.45, 0, -0.18], rLL: [-0.9, 0, 0], lLL: [-0.9, 0, 0], rF: [0.45, 0, 0], lF: [0.45, 0, 0] }], [0.35, null]] };
      }
      act = { name, def, t: 0, hitAt: 0, cAt: null, want: null, hitReq: false, aim: aimV, aimOn: false, ikW: 0, last: null, keys: null };
    },
    // 先読み（main.js が毎コマ）：あと tc 秒でボールに当たりそう。target：当たる場所（ワールド座標）。腕をそこへのばす
    expect(tc, target) {
      if (!act || !act.def.pre || act.hitAt) return;
      if (target) { act.aim.copy(target); act.aimOn = true; }
      if (act.cAt == null) act.want = tc;
    },
    // 当たった瞬間（ボールを打ち出した）：このコマで「当たる姿勢」になるよう振りぬく。target：ボールの場所
    hit(target) {
      if (!act || !act.def.pre || act.hitAt) return;
      act.hitAt = act.t || 1e-6; act.hitReq = true;
      if (target) { act.aim.copy(target); act.aimOn = true; }
      if (faceS && !act.def.face) { faceOverride = 'effort'; faceTimer = CONFIG.face.hitT; } // 打った しゅんかん ＞＜（VS-3）
    },
    // ラケットの芯の場所（ワールド座標）：打った瞬間、ボールの絵をここへ寄せる
    racketCenter(out) { return sweetS.getWorldPosition(out); },
    // いまの動きの名前（なければ null）
    actName() { return act ? act.name : null; },
    // 動作確認用：振りの時計（t＝動きの時間、cAt＝当たる姿勢になる時刻、hitAt＝当たった時刻）
    swingInfo() { return act ? { name: act.name, t: act.t, cAt: act.cAt, hitAt: act.hitAt, s: act.s } : null; },
    // 当たったあと、振りが「当たる姿勢」になるまであと何秒か（0 以下＝もうなった。振っていなければ null）
    contactIn() {
      if (!act || !act.def.pre || !act.hitAt) return null;
      return act.cAt == null || act.hitReq ? (act.def.late ?? AN.swingLate) : act.cAt - act.t;
    },
    // 当たってから何秒か（振っていないときは null）。ラケットの光の帯に使う
    sinceHit() { return act && act.hitAt ? act.t - act.hitAt : null; },
    // ラケットの、のど（throat）と先（tip）の場所（ワールド座標）
    racketEnds(throat, tip) { throatS.getWorldPosition(throat); tipS.getWorldPosition(tip); },
    // 動作確認用：まばたきを固定（true＝目をとじる、false＝開く、null＝ふつう）
    forceBlink(on) { blinkForce = on; },
    // 動作確認用：ポーズを1つ、止めて見せる（null でやめる）
    holdPose(pose, fade = false) { act = pose ? { name: 'hold', def: { keys: [[0, pose], [1e9, pose]] }, t: fade ? 0 : 1, looped: !fade } : null; }, // fade：すっと そのポーズへ（キャラ選び）
    setFace(expr, seconds = 1) { faceOverride = expr; faceTimer = seconds; },
    // 待つ 間の くせ（VS-3b）：name の くせを すぐ する（道具・確かめ用。ない ときは キャラの くせ）。quirks：この キャラの くせ（スイッチ OFF は null）
    quirk(name) { return playQuirk(name || qList?.[0]); },
    get quirks() { return qList; },
    // 足を 地面に 止める（VS-2）：置いた 足を わすれる（場所を とばした とき）。feet：動きスタジオで 中を 見る
    resetFeet() { feet?.reset(); },
    get feet() { return feet; },
    // ジャンプ（打つ瞬間にいきおいよく跳び上がり、0.6秒で着地）
    jump(h = 0.5) { jumpT = 0; jumpH = h * (CONFIG.physics.jumpK || 1); }, // うちゅうコート：高く・ゆっくり（jumpK・timeK）
    // 体の大きさ（きょだい：1.6 など）。根っこごと大きくする（腕をのばす計算・ラケットの芯も いっしょに大きくなる）
    setSize(k = 1) { size = k; root.scale.set(H * k, k, k); },
    get size() { return size; },
    // リプレイ用：いまの姿勢を記録・再生する
    snapshot() {
      const a = new Float32Array(12 + NAMES.length * 3 + (feet ? feet.SNAP : 0));
      a.set([root.position.x, root.position.y, root.position.z, root.rotation.x, root.rotation.y, root.rotation.z, bones.hips.position.y]);
      NAMES.forEach((n, i) => { const r = bones[n].rotation; a[7 + i * 3] = r.x; a[8 + i * 3] = r.y; a[9 + i * 3] = r.z; });
      const k = 7 + NAMES.length * 3; // 腕をのばした分（モデルの骨は記録しないので、のばす先と強さ）
      if (ikWeight > 0) a.set([ikTarget.x, ikTarget.y, ikTarget.z, ikWeight], k);
      a[k + 4] = offW; // ラケットを持たない手を、のどにそえた強さ
      if (feet) feet.snapshot(a, k + 5); // 足の 行き先（VS-2）
      return a;
    },
    apply(a) {
      root.position.set(a[0], a[1], a[2]); root.rotation.set(a[3], a[4], a[5]); bones.hips.position.y = a[6];
      NAMES.forEach((n, i) => bones[n].rotation.set(a[7 + i * 3], a[8 + i * 3], a[9 + i * 3]));
      if (mix) {
        mix.update(0, { full: true, hipY: a[6] - rest.hips.y }); // リプレイは、ぜんぶ手づくりの骨の動きで
        const k = 7 + NAMES.length * 3;
        if (a[k + 3] > 0) { root.updateMatrixWorld(true); reachIK(armChain, sweetS, aimV.set(a[k], a[k + 1], a[k + 2]), a[k + 3], ikSaved); }
        if (a[k + 4] > 0.01) { root.updateMatrixWorld(true); reachIK(offChain, offEff, throatS.getWorldPosition(offT), a[k + 4], offSaved); }
        if (feet && a.length >= k + 5 + feet.SNAP) feet.apply(a, k + 5, size);
      }
      if (psy) psyStep(0);
    },
    // ラケットの しなり（VS-4a）：a＝いちばん しなる 角度（rad）
    flex(a) { if (!GH && a > 0) { flexS.a = a; flexS.t = 0; } },
    // info = { vel, ball（ワールド座標）, rally（ラリー中か）, time, serving（サーブを打つ前。手にボールを持つ） }
    update(dt, info) {
      flexStep(dt);
      if (qList) { // 待つ 間の くせ（VS-3b）。info.idle：くせを して よい とき（台座・サーブを 待つ 人）
        const sp = Math.hypot(info.vel.x, info.vel.z), still = info.idle && (!act || act.name === 'hold') && sp < 0.15;
        if (still) {
          if ((idleT += dt) >= idleNext) {
            playQuirk(qList.length > 1 && Math.random() > 0.62 ? qList[1] : qList[0]);
            idleT = 0; idleNext = QC.gap[0] + Math.random() * (QC.gap[1] - QC.gap[0]);
          }
        } else if (act?.name !== 'quirk') { idleT = 0; idleNext = QC.after; }
        if (act?.name === 'quirk' && (!info.idle || sp > 0.4)) calmQuirk();
      }
      const groundY = root.position.y; // 地面の 高さ（main.js が 入れた 場所。とぶ・飛びこみは この あとで 足す）
      srvW += ((info.serving ? 1 : 0) - srvW) * (dt > 0 ? Math.min(1, dt / 0.15) : 1);
      if (ghostBody) { ghostT += dt; ghostBody.position.y = ghostY + Math.sin(ghostT * Math.PI * 2 * CONFIG.models.ghost.bobHz) * CONFIG.models.ghost.bob; } // おばけ：ふわふわ
      if (gs?.g) { // おばけの くつ：体と 少し ずれて ふわふわ。走ると 交互に 上がって、つまさきが 上を 向く
        const Sh = CONFIG.models.ghost.shoe, sp = Math.hypot(info.vel.x, info.vel.z);
        gsT += dt; gsPh += dt * Math.min(sp, 6) * 2.2;
        const run = Math.min(1, sp / 2);
        gs.g.children.forEach((o, i) => {
          const lift = run * Math.max(0, Math.sin(gsPh + i * Math.PI)) * Sh.step;
          o.position.y = Math.sin(gsT * Math.PI * 2 * Sh.hz + i * 1.4) * Sh.bob + lift;
          o.rotation.x = -lift * 4;
        });
      }
      const base = locomotion(dt, info);
      const pose = actionPose(base, dt);
      // 遠いボールは体ごとふみこみ（前へかがむ）、低いボールはひざを曲げる。腕をのばす強さ（ikW）に合わせて
      const ikW = act?.ikW || 0;
      let lunge = 0;
      if (ikW > 0) {
        const dx = act.aim.x - root.position.x, dz = act.aim.z - root.position.z, L = Math.hypot(dx, dz);
        lunge = clamp(L - AN.lungeReach * (p.height || 1), 0, AN.lungeMax) * ikW;
        if (L > 1e-3) { lungeV.set(dx / L * lunge, 0, dz / L * lunge); }
        pose.spine = [pose.spine[0] - 0.5 * lunge, pose.spine[1], pose.spine[2]];
        pose.hipY -= clamp((0.9 - act.aim.y) * 0.2, 0, 0.12) * ikW + 0.15 * lunge;
      }
      // 頭と目でボールを追う
      root.updateMatrixWorld();
      tmp.copy(info.ball);
      root.worldToLocal(tmp);
      tmp.y -= 1.6;
      // 頭と首で左右 lookYaw・上下 lookUp まで。すぐには向かず、少しおくれてなめらかに追う（前はパッと向いていた）
      const k = 1 - Math.exp(-dt * AN.lookSpeed);
      const wantW = act && ['dive', 'sad', 'cheer', 'pose', 'dance', 'quirk'].includes(act.name) ? 0 : 1;
      look.yaw += (clamp(Math.atan2(tmp.x, -tmp.z), -AN.lookYaw, AN.lookYaw) - look.yaw) * k;
      look.up += (clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -AN.lookUp, AN.lookUp) - look.up) * k;
      look.w += (wantW - look.w) * k;
      pose.head = [pose.head[0] + look.up * look.w, pose.head[1] - look.yaw * 0.6 * look.w, pose.head[2]];
      pose.neck = [pose.neck[0], pose.neck[1] - look.yaw * 0.4 * look.w, pose.neck[2]];
      // 台座の 立ちポーズ（VS-3b）：息を する・体重を 左右に・ときどき よそ見（止まった 人形に 見えない）
      life.w += ((qList && info.idle && act?.name === 'hold' ? 1 : 0) - life.w) * (dt > 0 ? Math.min(1, dt / 0.4) : 1);
      if (life.w > 0.001) {
        const L = QC.life, w = life.w;
        life.t += dt;
        if ((life.lookT -= dt) <= 0) { life.lookY = (Math.random() * 2 - 1) * L.look; life.lookT = L.lookGap[0] + Math.random() * (L.lookGap[1] - L.lookGap[0]); }
        life.lookS += (life.lookY - life.lookS) * (1 - Math.exp(-dt * 2.5));
        const br = Math.sin(life.t * TAU * L.breathHz) * L.breath * w, sw = Math.sin(life.t * TAU * L.swayHz) * L.sway * w;
        pose.spine = [pose.spine[0] + br * 0.4, pose.spine[1], pose.spine[2] + sw];
        pose.chest = [pose.chest[0] + br, pose.chest[1], pose.chest[2] - sw * 0.5];
        pose.head = [pose.head[0] - br * 0.5, pose.head[1] + life.lookS * w, pose.head[2] - sw * 0.4];
        pose.neck = [pose.neck[0], pose.neck[1] + life.lookS * 0.4 * w, pose.neck[2]];
        pose.lUA = [pose.lUA[0], pose.lUA[1], pose.lUA[2] - br * 0.3]; pose.rUA = [pose.rUA[0], pose.rUA[1], pose.rUA[2] + br * 0.3];
      }
      // とび上がっているあいだは、ひざを曲げて足をたたむ（空中にいるように見える）
      if (jumpT < 0.6 && jumpH > 0) {
        const kk = Math.sin(Math.PI * clamp(jumpT / 0.6, 0, 1)) * clamp(jumpH / 0.4, 0.5, 1);
        for (const [ul, ll, f] of [['rUL', 'rLL', 'rF'], ['lUL', 'lLL', 'lF']]) {
          pose[ul] = [pose[ul][0] + 0.45 * kk, pose[ul][1], pose[ul][2]];
          pose[ll] = [pose[ll][0] - 0.9 * kk, pose[ll][1], pose[ll][2]];
          pose[f] = [pose[f][0] + 0.35 * kk, pose[f][1], pose[f][2]];
        }
      }
      // ひっさつの 決めポーズ（VS-7）：info.kime（0〜1）の 重さで 上のせ。頭の 向き・ふちの 動きの あとなので、決めポーズが 勝つ
      const kw = info.kime || 0;
      if (kw > 0.001) Object.assign(pose, mixPose(pose, kimeP.p, kw, pose));
      for (const n of NAMES) bones[n].rotation.set(pose[n][0], pose[n][1], pose[n][2]);
      bones.hips.position.y = rest.hips.y + pose.hipY;
      const side = act?.def.side || 1;
      // 体のかたむき（バンク）：横に加速した向きへ、最大 bankMax まで。飛びこみのときはしない
      if (dt > 0) {
        const yaw = root.rotation.y, axw = (info.vel.x - bank.vx) / dt, azw = (info.vel.z - bank.vz) / dt;
        bank.vx = info.vel.x; bank.vz = info.vel.z;
        bank.ax += (Math.cos(yaw) * axw - Math.sin(yaw) * azw - bank.ax) * Math.min(1, dt * 12); // 体の左右の加速（ならす）
        const want = act?.name === 'dive' ? 0 : clamp(-bank.ax * AN.bankK, -AN.bankMax, AN.bankMax);
        bank.z += (want - bank.z) * Math.min(1, dt * AN.bankSpeed);
        if (FEET) {
          // VS-2：前後の 加速で 前・うしろへ たおす（走りだしは 前へ・止まる ときは うしろへ）。急に 止まる ときは 腰を 下げて ふんばる
          lean.az += (Math.sin(yaw) * axw + Math.cos(yaw) * azw - lean.az) * Math.min(1, dt * 12);
          const lw = act && !FEET_ACTS.has(act.name) ? 0 : clamp(lean.az * FT.leanK, -FT.leanMax, FT.leanMax);
          lean.x += (lw - lean.x) * Math.min(1, dt * AN.bankSpeed);
          const sp = Math.hypot(info.vel.x, info.vel.z), dec = sp > 0.5 ? -(info.vel.x * axw + info.vel.z * azw) / sp : 0; // 速さが へる 強さ（m/s²）
          lean.brk += ((dec > FT.brake && !act ? 1 : 0) - lean.brk) * Math.min(1, dt / (dec > FT.brake ? 0.06 : 0.25));
        }
      }
      root.rotation.z = -side * 1.25 * (pose.roll || 0) + bank.z;
      if (FEET) { root.rotation.x = lean.x; bones.hips.position.y -= FT.brakeDip * lean.brk; }
      root.scale.set(H * size, size, size);
      // 飛びこみ：腰を 軸に たおす（pv：たおれて ずれた 腰を もとの 場所へ もどす）。体の いちばん低い所を 地面に（gnd）、そこから air だけ 宙へ
      const pv = pose.pv || 0, gnd = pose.gnd || 0;
      if (pv > 0.001 || gnd > 0.001) {
        root.updateMatrixWorld(true);
        const y0 = root.matrixWorld.elements[13]; // 足もと（たおしても 動かない）＝ 地面
        bones.hips.getWorldPosition(gp);
        root.position.x += (root.position.x - gp.x) * pv;
        root.position.z += (root.position.z - gp.z) * pv;
        let lo = Infinity;
        for (const [n, c] of GROUND) { bones[n].getWorldPosition(gp); lo = Math.min(lo, gp.y - c * size); }
        for (const n of ['rF', 'lF']) { bones[n].getWorldPosition(gp); lo = Math.min(lo, gp.y - ankleY * size); }
        bones.head.localToWorld(gp.set(0, headR, 0)); lo = Math.min(lo, gp.y - headR * size); // 頭は 骨の 少し上が まん中
        root.position.y += gnd * (y0 - lo + (pose.air || 0) * size);
      }
      if (lunge > 0) root.position.add(lungeV);
      if (jumpT < 0.8) {
        jumpT += dt / (CONFIG.physics.timeK || 1);
        if (jumpT < 0.6) {
          root.position.y += size * jumpH * (jumpT < 0.1 ? jumpT / 0.1 : Math.max(0, 1 - ((jumpT - 0.1) / 0.5) ** 2));
          if (jumpT < 0.2) root.scale.set(0.96 * H * size, 1.07 * size, 0.96 * size); // とびあがりで伸びる
        } else {
          const kk = 1 - (jumpT - 0.6) / 0.2; // 着地でぐっと沈む
          root.scale.set((1 + 0.06 * kk) * H * size, (1 - 0.1 * kk) * size, (1 + 0.06 * kk) * size);
          bones.hips.position.y -= 0.07 * kk;
        }
      }
      if (mix) mix.update(dt, { run: loco.a, back: loco.back, speed: loco.speed, step: loco.step, act: act?.name, hipY: bones.hips.position.y - rest.hips.y, ts: loco.ts, hipClip: FEET ? loco.a : 0, kw }); // kw：決めポーズの 間は 足も 手づくり
      if (feet) { // 足を 地面に 止める（js/feet.js）。キャラ選びで くるっと 回す ときは 動きの まま
        const spin = dt > 0 && Math.abs(Math.atan2(Math.sin(root.rotation.y - lastYaw), Math.cos(root.rotation.y - lastYaw))) / dt > 3;
        feet.update(dt, { vel: info.vel, run: loco.a, on: (!act || FEET_ACTS.has(act.name)) && !spin && kw < 0.5, air: (jumpT < 0.6 && jumpH > 0) || (pose.air || 0) > 0.01, ground: groundY, size, speed: loco.speed * size });
      }
      lastYaw = root.rotation.y;
      // 腕をのばす：ラケットの芯を、通り道（RACKET_PATH）の上へ。当たる瞬間はボールの場所へ
      ikWeight = 0;
      if (act?.def.rk) {
        root.updateMatrixWorld(true);
        racketPath(act, ikTarget);
        ikWeight *= 1 - kw; // 決めポーズの 間は 腕を ボールへ のばさない
        if (ikWeight > 0) reachIK(armChain, sweetS, ikTarget, ikWeight, ikSaved);
      }
      // 待つ構え：ラケットを持たない手を、ラケットののどにそえる（止まっている・横歩きのとき。スプリットステップのあいだも）
      const offWant = (!act || act.name === 'split') ? AN.offHand * (1 - loco.a) * (1 - srvW) : 0;
      offW += (offWant - offW) * (dt > 0 ? Math.min(1, dt / 0.1) : 1);
      if (offW > 0.01) { root.updateMatrixWorld(true); reachIK(offChain, offEff, throatS.getWorldPosition(offT), offW, offSaved); }
      // サーブを打つ前：ラケットを持たない手で、ボールを持つ
      if (srvW > 0.01 && !act) { root.updateMatrixWorld(true); reachIK(offChain, offEff, info.ball, srvW, offSaved); }
      if (psy) psyStep(dt); // おばけの念力（ラケットの光・つぶ）

      // 表情・まばたき・目線
      if (faceTimer > 0) faceTimer -= dt; else faceOverride = null;
      face.expr = act?.def.face && (act.name !== 'serve' && act.name !== 'smash' || act.hitAt) ? act.def.face : faceOverride || (info.rally ? 'focus' : 'normal');
      if (kw > 0.4) face.expr = kimeP.face; // VS-7：決めポーズの 顔
      blinkT -= dt;
      if (blinkT <= 0) { blinkOn = 0.12; blinkT = 2 + Math.random() * 3; }
      blinkOn -= dt;
      face.blink = blinkForce ?? blinkOn > 0;
      if (faceS) { // 顔の シール（VS-3）。ダークの 光る 目は、目を とじて いる 間 消す
        faceS.set(face.expr, face.blink);
        const hb = mix.headBone;
        if (hb) for (const c of hb.children) if (c.userData.faceEye) c.visible = !faceS.eyesShut;
      }
      if (faceBlink) faceBlink.mesh.material.map = face.blink ? faceBlink.closed : faceBlink.open;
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
          const lx = (cy * mx - sy * mz) / dt * H, lz = (sy * mx + cy * mz) / dt;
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
