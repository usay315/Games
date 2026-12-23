// キャラの体と動き。骨を組み立て、ポーズをつないで、待つ・走る・打つ・飛びこむなどの動きを作る
//
// 動きはすべて、DEF に並べた「手づくりの骨」の回転として計算する。描く体は3通りある。
//   骨入りのモデル（GLB）   手づくりの骨は描かず、その動きを js/mixamo.js がモデルの骨へ写す
//   おばけ                  骨のないモデルを胸の骨につける。腕の代わりに、ラケットが念力で浮く
//   手づくりの体            モデルがないとき。球や筒の部品を組み合わせて描く
// ポーズは右ききで書く。左ききは、体ごと左右を反転して描く。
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
import { TAU, clamp, smoothstep } from './util.js';
import { featureOn } from './url-params.js';

export { CHARACTERS };
// 足を地面に止める機能（js/feet.js）を使うか。CONFIG の on か、URL の ?vs=1 で有効になる（js/url-params.js）
const FEET_ON = featureOn(CONFIG.anim.feet);
// 待つ間のくせ（CONFIG.quirk）を使うか
const QUIRK_ON = featureOn(CONFIG.quirk);
// 足を地面に止めてよい動き。飛びこみ・サーブ・決めポーズなどは、足が動きのとおりに動く
const FEET_ACTS = new Set(['fore', 'back', 'split', 'quirk']);
const LEG_NAMES = ['rUL', 'rLL', 'rF', 'lUL', 'lLL', 'lF'];

// 体つき。head は頭、len は体の長さ、thick は太さ、eye は目の大きさ（倍率）。outline は輪郭線の太さ（m）、
// grad は陰影の段ごとの明るさ（0〜255）
export const STYLE = { head: 1.28, len: 0.9, thick: 1.18, eye: 1.2, outline: 0.013, grad: [140, 210, 255] };

// 骨の名前、親、親からの位置（m）。正面は -z、キャラの右手側が +x。
// r と l は右と左。UA は上腕、LA は前腕、H は手、UL は太もも、LL はすね、F は足。
// 長さと太さは、組み立てるときに STYLE とキャラの体格で伸び縮みさせる
const DEF = [
  ['hips', null, 0, 0.93, 0],
  ['spine', 'hips', 0, 0.1, 0],
  ['chest', 'spine', 0, 0.16, 0],
  ['neck', 'chest', 0, 0.2, 0],
  ['head', 'neck', 0, 0.09, 0],
  ['rUA', 'chest', 0.19, 0.13, 0],
  ['rLA', 'rUA', 0, -0.26, 0],
  ['rH', 'rLA', 0, -0.24, 0],
  ['lUA', 'chest', -0.19, 0.13, 0],
  ['lLA', 'lUA', 0, -0.26, 0],
  ['lH', 'lLA', 0, -0.24, 0],
  ['rUL', 'hips', 0.09, -0.05, 0],
  ['rLL', 'rUL', 0, -0.41, 0],
  ['rF', 'rLL', 0, -0.41, 0],
  ['lUL', 'hips', -0.09, -0.05, 0],
  ['lLL', 'lUL', 0, -0.41, 0],
  ['lF', 'lLL', 0, -0.41, 0],
];
const NAMES = DEF.map((d) => d[0]);
const HEAD_R = 0.19;

// STYLE ごとの材質。段のついた陰影（toon）と、裏面だけを少し膨らませて描く輪郭線（outline）
const matCache = new Map();
function makeMats(S) {
  if (matCache.has(S)) return matCache.get(S);
  const grad = new THREE.DataTexture(new Uint8Array(S.grad), S.grad.length, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const outline = new THREE.MeshBasicMaterial({ color: 0x1d2a3a, side: THREE.BackSide });
  outline.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize(normal) * ${S.outline.toFixed(4)};`,
    );
  };
  const m = {
    grad,
    outline,
    toon: (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra }),
  };
  matCache.set(S, m);
  return m;
}
// ラケットの GLB（素材 prop.racket）。js/game/roster.js が読みこんで渡す。null なら手づくりのラケットを使う。
// 原点はグリップの端、頭は -Y、面は Z を向く。ガットはない。この向きは tools/pipeline の optimize.align でそろえている
let RACKET_GLB = null;
export function setRacketModel(m) {
  RACKET_GLB = m?.gltf?.scene || m?.scene || m || null;
}

// ガットの格子の絵。すべてのラケットで1枚を使い回す
let stringTex = null;
function racketStrings() {
  if (stringTex) return stringTex;
  const sc = document.createElement('canvas');
  sc.width = sc.height = 64;
  const sg = sc.getContext('2d');
  sg.strokeStyle = 'rgba(255,255,255,0.9)';
  sg.lineWidth = 1.5;
  for (let i = 4; i < 64; i += 7) {
    sg.beginPath();
    sg.moveTo(i, 0);
    sg.lineTo(i, 64);
    sg.moveTo(0, i);
    sg.lineTo(64, i);
    sg.stroke();
  }
  return (stringTex = new THREE.CanvasTexture(sc));
}

// mesh と同じ形を、輪郭線の材質でもう1つ重ねる
function addOutline(mesh, mat, skeleton) {
  const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, mat) : new THREE.Mesh(mesh.geometry, mat);
  if (mesh.isSkinnedMesh) {
    o.bind(skeleton, mesh.bindMatrix);
    o.frustumCulled = false;
  }
  o.position.copy(mesh.position);
  o.quaternion.copy(mesh.quaternion);
  o.scale.copy(mesh.scale);
  mesh.parent.add(o);
}

// ---------- 顔（キャンバスに描いて、顔の前に貼る） ----------

// g はキャンバスの 2D コンテキスト、st は createAvatar の face（表情・まばたき・目線・目の形など）
function drawFace(g, W, H, st) {
  g.clearRect(0, 0, W, H);
  if (st.style === 'screen') return drawScreenFace(g, W, H, st);
  const es = st.eyeScale || 1;
  const ink = '#2a1d17';
  const cx = W / 2;
  // これより上げると、目が前髪にかかる
  const ey = H * 0.53;
  const ex = 54 * (1 + (es - 1) * 0.3);
  const e = st.expr;
  const closed = st.blink && ['normal', 'focus', 'sad', 'surprised'].includes(e);
  const shape = st.eyeShape || 'normal';
  g.lineCap = g.lineJoin = 'round';
  // 頬
  g.fillStyle = `rgba(255,120,130,${e === 'happy' ? 0.45 : 0.28})`;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + s * 84, H * 0.72, 20, 11, 0, 0, Math.PI * 2);
    g.fill();
  }
  // 眉。k が正なら内側が下がって引きしまった顔、負なら内側が上がって困った顔になる
  g.strokeStyle = ink;
  g.lineWidth = st.boldBrow ? 10 : 6;
  const [dy, k0] = { focus: [4, 0.6], happy: [-6, -0.2], sad: [-4, -0.8], effort: [6, 1], surprised: [-12, -0.1] }[
    e
  ] || [0, 0];
  const k = k0 + (shape === 'tsuri' ? 0.35 : 0);
  for (const s of [-1, 1]) {
    const bx = cx + s * ex;
    const by = H * 0.3 + dy;
    g.beginPath();
    g.moveTo(bx - s * 20, by + k * 12);
    g.quadraticCurveTo(bx, by - 8, bx + s * 20, by - k * 4);
    g.stroke();
  }
  for (const s of [-1, 1]) {
    const x = cx + s * ex;
    if (closed || e === 'happy') {
      g.lineWidth = 6;
      g.beginPath();
      if (e === 'happy') {
        g.moveTo(x - 18, ey + 6);
        g.quadraticCurveTo(x, ey - 16, x + 18, ey + 6);
      } else {
        g.moveTo(x - 18, ey);
        g.quadraticCurveTo(x, ey + 10, x + 18, ey);
      }
      g.stroke();
      continue;
    }
    if (e === 'effort') {
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - s * 16, ey - 14);
      g.lineTo(x + s * 14, ey);
      g.lineTo(x - s * 16, ey + 14);
      g.stroke();
      continue;
    }
    const big = e === 'surprised';
    const ry = (big ? 34 : 30) * es * (shape === 'round' ? 1.05 : shape === 'tsuri' ? 0.85 : 1);
    const rx = (big ? 25 : 23) * es * (shape === 'normal' ? 1 : 1.22);
    g.save();
    g.beginPath();
    if (shape === 'tsuri') {
      // 目尻（外側）が上がったアーモンド形
      g.moveTo(x - s * rx, ey + ry * 0.25);
      g.quadraticCurveTo(x - s * rx * 0.1, ey - ry * 1.25, x + s * rx, ey - ry * 0.45);
      g.quadraticCurveTo(x + s * rx * 0.3, ey + ry * 1.1, x - s * rx, ey + ry * 0.25);
    } else g.ellipse(x, ey, rx, ry, 0, 0, Math.PI * 2);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.clip();
    const px = x + st.gx * 7;
    const py = ey + st.gy * 6 + (e === 'sad' ? 6 : 0);
    const ir = (big ? 13 : shape === 'round' ? 21 : 18) * es;
    g.fillStyle = st.eye;
    g.beginPath();
    g.arc(px, py, ir, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#140d0a';
    g.beginPath();
    g.arc(px, py, ir * 0.42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(px - ir * 0.3, py - ir * 0.36, ir * 0.27, 0, Math.PI * 2);
    g.fill();
    if (shape === 'round') {
      g.beginPath();
      g.arc(px + ir * 0.35, py + ir * 0.35, ir * 0.13, 0, Math.PI * 2);
      g.fill();
    }
    // まぶた。集中しているときと悲しいときは少し下げる
    const lid = { focus: 0.35, sad: 0.45 }[e] || 0;
    if (lid) {
      g.fillStyle = st.skinCss;
      g.fillRect(x - rx * 1.3, ey - ry * 1.4, rx * 2.6, ry * 2 * lid + ry * 0.4);
    }
    g.restore();
    g.lineWidth = shape === 'normal' ? 5 : 7;
    g.strokeStyle = ink;
    g.beginPath();
    if (shape === 'tsuri') {
      g.moveTo(x - s * rx, ey + ry * 0.2);
      g.quadraticCurveTo(x - s * rx * 0.1, ey - ry * 1.25, x + s * rx * 1.15, ey - ry * 0.6);
    } else g.ellipse(x, ey, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
  }
  // 口。grin のキャラは歯を見せて笑う
  const my = H * 0.86;
  g.strokeStyle = ink;
  g.lineWidth = 5;
  g.fillStyle = '#b5313f';
  const smile = (w, h) => {
    g.beginPath();
    g.moveTo(cx - w, my - 6);
    g.quadraticCurveTo(cx, my + h, cx + w, my - 6);
    g.closePath();
    g.fill();
    if (st.grin) {
      g.save();
      g.clip();
      g.fillStyle = '#ffffff';
      g.fillRect(cx - w, my - 8, w * 2, h * 0.3);
      g.restore();
    }
    g.stroke();
  };
  g.beginPath();
  if (e === 'happy') smile(st.grin ? 30 : 26, 34);
  else if (e === 'normal' && st.grin) smile(19, 20);
  else if (e === 'effort') {
    g.ellipse(cx, my + 4, 14, 18, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (e === 'surprised') {
    g.ellipse(cx, my + 2, 9, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (e === 'sad') {
    g.moveTo(cx - 16, my + 8);
    g.quadraticCurveTo(cx, my - 6, cx + 16, my + 8);
    g.stroke();
  } else if (e === 'focus') {
    g.moveTo(cx - 12, my + 2);
    g.lineTo(cx + 12, my + 2);
    g.stroke();
  } else if (st.style === 'cat') {
    // 猫の口（ω の形）
    g.moveTo(cx - 20, my - 2);
    g.quadraticCurveTo(cx - 10, my + 12, cx, my);
    g.quadraticCurveTo(cx + 10, my + 12, cx + 20, my - 2);
    g.stroke();
  } else {
    g.moveTo(cx - 16, my);
    g.quadraticCurveTo(cx, my + 12, cx + 16, my);
    g.stroke();
  }
  if (st.style === 'cat') {
    // ひげ（左右3本ずつ）
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(42,29,23,.75)';
    for (const s of [-1, 1]) {
      for (const k of [-1, 0, 1]) {
        g.beginPath();
        g.moveTo(cx + s * 100, H * 0.76 + k * 9);
        g.lineTo(cx + s * 150, H * 0.74 + k * 17);
        g.stroke();
      }
    }
  }
}

// ロボの顔。濃い色の画面に、光る目と口を描く。案内役のロボマル（js/navi.js）も使う
export function drawScreenFace(g, W, H, st) {
  const cx = W / 2;
  const ey = H * 0.5;
  const ex = 56;
  const e = st.expr;
  const closed = st.blink && ['normal', 'focus', 'sad', 'surprised'].includes(e);
  g.fillStyle = '#152640';
  g.beginPath();
  g.roundRect(cx - 150, H * 0.12, 300, H * 0.84, 46);
  g.fill();
  g.strokeStyle = 'rgba(120,200,255,.55)';
  g.lineWidth = 6;
  g.stroke();
  g.strokeStyle = g.fillStyle = st.eye;
  g.shadowColor = st.eye;
  g.shadowBlur = 18;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 12;
  for (const s of [-1, 1]) {
    const x = cx + s * ex;
    g.beginPath();
    if (e === 'happy') {
      g.moveTo(x - 22, ey + 10);
      g.quadraticCurveTo(x, ey - 22, x + 22, ey + 10);
      g.stroke();
    } else if (closed) {
      g.moveTo(x - 22, ey);
      g.lineTo(x + 22, ey);
      g.stroke();
    } else if (e === 'effort') {
      g.moveTo(x - s * 18, ey - 16);
      g.lineTo(x + s * 16, ey);
      g.lineTo(x - s * 18, ey + 16);
      g.stroke();
    } else if (e === 'sad') {
      g.moveTo(x - 20, ey + (s > 0 ? -8 : 8));
      g.lineTo(x + 20, ey + (s > 0 ? 8 : -8));
      g.stroke();
    } else {
      const r = e === 'surprised' ? 26 : 20;
      g.roundRect(x - r * 0.8, ey - r * (e === 'focus' ? 0.6 : 1.2), r * 1.6, r * (e === 'focus' ? 1.2 : 2.4), 10);
      g.fill();
    }
  }
  g.lineWidth = 8;
  g.beginPath();
  const my = H * 0.8;
  if (e === 'happy') {
    g.moveTo(cx - 28, my - 6);
    g.quadraticCurveTo(cx, my + 18, cx + 28, my - 6);
  } else if (e === 'surprised' || e === 'effort') g.ellipse(cx, my, 10, 12, 0, 0, Math.PI * 2);
  else if (e === 'sad') {
    g.moveTo(cx - 18, my + 6);
    g.quadraticCurveTo(cx, my - 8, cx + 18, my + 6);
  } else {
    g.moveTo(cx - 16, my);
    g.lineTo(cx + 16, my);
  }
  g.stroke();
  g.shadowBlur = 0;
}

// ---------- ポーズ ----------
// 骨ごとの回転 [x, y, z]（ラジアン）。腕と脚は x が正で前へ、右の z は正で外側、左の z は負で外側。
// 背骨・首・頭は x が正で後ろへ反り、y が正で左を向く。
// hipY は腰の上下（m）。roll・pv・gnd・air は飛びこみで使う（DIVE_PUSH の説明を参照）

// 待つ構え。足を肩幅より広げ、ひざを曲げて腰を落とし、ラケットを体の前で立てる。左手は IK でラケットののどに添える。
// hipY は足が地面につく値にする。太ももとすねを 0.41m として、0.41 ×（cos 太もも ＋ cos すね）× cos 開き − 0.82
const READY = {
  hipY: -0.146,
  roll: 0,
  pv: 0,
  gnd: 0,
  air: 0,
  hips: [0, 0, 0],
  spine: [-0.3, 0, 0],
  chest: [-0.08, 0, 0],
  neck: [0.12, 0, 0],
  head: [0.2, 0, 0],
  rUA: [0.45, 0.1, 0.12],
  rLA: [1.25, 0, 0],
  rH: [1.0, 0, 0],
  lUA: [0.55, 0, -0.1],
  lLA: [1.3, 0, 0],
  lH: [0, 0, 0],
  rUL: [0.62, 0, 0.2],
  rLL: [-1.15, 0, 0],
  rF: [0.53, 0, -0.15],
  lUL: [0.62, 0, -0.2],
  lLL: [-1.15, 0, 0],
  lF: [0.53, 0, 0.15],
};
// サーブを打つ前（トスの前）の立ち方。ラケットを持たない手は、IK でボールの位置へ伸ばす
const SERVE_WAIT = {
  hipY: -0.05,
  roll: 0,
  pv: 0,
  gnd: 0,
  air: 0,
  hips: [0, 0, 0],
  spine: [-0.14, 0, 0],
  chest: [-0.05, 0, 0],
  neck: [0.08, 0, 0],
  head: [0.06, 0, 0],
  rUA: [0.55, 0, 0.2],
  rLA: [0.95, 0, 0],
  rH: [0.2, 0, 0],
  lUA: [0.6, 0, -0.28],
  lLA: [1.05, 0, 0],
  lH: [0, 0, 0],
  rUL: [0.38, 0, 0.1],
  rLL: [-0.7, 0, 0],
  rF: [0.32, 0, 0],
  lUL: [0.38, 0, -0.1],
  lLL: [-0.7, 0, 0],
  lF: [0.32, 0, 0],
};
// ポーズであることを示すだけの関数。値は変えない
const P = (o) => o;
// フォアハンド。tb はため、c は当たる瞬間、ft は振りぬき。
// ためでは肩を腰より大きくひねる。当たる瞬間は前足に体重を乗せ、振りぬきでラケットが左の肩の上まで来る
const FORE = {
  tb: P({
    hipY: -0.1,
    hips: [0, -0.5, 0],
    spine: [-0.12, -0.3, 0],
    chest: [-0.05, -0.6, 0],
    neck: [0.08, 0.35, 0],
    head: [0.05, 0.55, 0],
    rUA: [-0.25, 0, 1.05],
    rLA: [1.35, 0, 0],
    rH: [-0.2, 0, 0],
    lUA: [1.35, 0, 0.45],
    lLA: [0.2, 0, 0],
    rUL: [0.32, 0, 0.18],
    rLL: [-0.85, 0, 0],
    rF: [0.5, 0, 0],
    lUL: [0.45, 0, -0.06],
    lLL: [-0.5, 0, 0],
    lF: [0.05, 0, 0],
  }),
  c: P({
    hipY: -0.08,
    hips: [0, 0.35, 0],
    spine: [-0.22, 0.15, 0],
    chest: [-0.06, 0.22, 0],
    neck: [0.08, -0.15, 0],
    head: [0.12, -0.25, 0],
    rUA: [0.85, 0, 0.8],
    rLA: [0.35, 0, 0],
    rH: [0.1, 0, 0.6],
    lUA: [0.45, 0, -0.7],
    lLA: [0.95, 0, 0],
    rUL: [0.12, 0, 0.12],
    rLL: [-0.45, 0, 0],
    rF: [0.55, 0, 0],
    lUL: [0.5, 0, -0.08],
    lLL: [-0.45, 0, 0],
    lF: [0.05, 0, 0],
  }),
  ft: P({
    hipY: -0.05,
    hips: [0, 0.7, 0],
    spine: [-0.12, 0.4, 0],
    chest: [-0.05, 0.95, 0],
    neck: [0.08, -0.4, 0],
    head: [0.1, -0.7, 0],
    rUA: [1.75, 0, -0.5],
    rLA: [1.45, 0, -0.95],
    rH: [0.25, 0, 0],
    lUA: [0.4, 0, -0.75],
    lLA: [1.6, 0, 0],
    rUL: [-0.05, 0, 0.12],
    rLL: [-0.75, 0, 0],
    rF: [0.95, 0, 0],
    lUL: [0.35, 0, -0.06],
    lLL: [-0.3, 0, 0],
    lF: [0.05, 0, 0],
  }),
};
// 片手のバックハンド。当たる瞬間は肩がまだ横を向いていて、体の左前で打つ。
// 振りぬきではラケットが右上へ上がり、左手は後ろに残る
const BACK = {
  tb: P({
    hipY: -0.08,
    hips: [0, 0.55, 0],
    spine: [-0.15, 0.35, 0],
    chest: [-0.05, 0.9, 0],
    head: [0.05, -1.1, 0],
    rUA: [0.7, 0, -1.15],
    rLA: [0.8, 0, 0],
    rH: [0.2, 0, 0],
    lUA: [0.9, 0, -0.2],
    lLA: [1.1, 0, 0],
    rUL: [0.5, 0, 0.05],
    rLL: [-0.55, 0, 0],
    rF: [0.05, 0, 0],
    lUL: [0.3, 0, -0.18],
    lLL: [-0.8, 0, 0],
    lF: [0.5, 0, 0],
  }),
  c: P({
    hipY: -0.08,
    hips: [0, 0.15, 0],
    spine: [-0.2, 0.1, 0],
    chest: [-0.05, 0.3, 0],
    neck: [0.08, -0.2, 0],
    head: [0.1, -0.3, 0],
    rUA: [1.15, 0, -0.35],
    rLA: [0.12, 0, 0],
    rH: [0, 0, 0],
    lUA: [0.35, 0, -0.85],
    lLA: [0.4, 0, 0],
    rUL: [0.5, 0, 0.05],
    rLL: [-0.45, 0, 0],
    rF: [0.1, 0, 0],
    lUL: [0.1, 0, -0.15],
    lLL: [-0.5, 0, 0],
    lF: [0.5, 0, 0],
  }),
  ft: P({
    hipY: -0.04,
    hips: [0, -0.25, 0],
    spine: [-0.1, -0.15, 0],
    chest: [-0.05, -0.4, 0],
    head: [0.1, 0.45, 0],
    rUA: [2.0, 0, 0.95],
    rLA: [0.25, 0, 0],
    rH: [0.25, 0, 0],
    lUA: [0.25, 0, -1.0],
    lLA: [0.4, 0, 0],
    rUL: [0.35, 0, 0.05],
    rLL: [-0.35, 0, 0],
    rF: [0.05, 0, 0],
    lUL: [-0.05, 0, -0.12],
    lLL: [-0.6, 0, 0],
    lF: [0.8, 0, 0],
  }),
};
// ラケットの芯が通る位置（キャラから見た座標 m。右が +x、上が +y、前が -z）。身長 1.0 のキャラの値で、腕は IK でここへ伸ばす。
// over は当たった直後。c は、ボールの位置がわかっているときはそちらを使う
const RACKET_PATH = {
  fore: { tb: [0.62, 1.35, 0.6], c: [0.6, 0.95, -0.75], over: [0.05, 1.25, -0.8], ft: [-0.45, 1.6, 0.2] },
  back: { tb: [-0.62, 1.3, 0.55], c: [-0.65, 0.95, -0.7], over: [0.0, 1.3, -0.8], ft: [0.75, 1.85, 0.2] },
  serve: { tb: [0.45, 1.85, 0.35], c: [0.25, 2.75, -0.45], ft: [-0.55, 0.95, -0.2] },
};
// サーブとスマッシュ。trophy は打つ前に腕を上げた形
const SERVE = {
  trophy: P({
    hipY: -0.13,
    hips: [0, -0.4, 0],
    spine: [0.2, -0.25, 0],
    chest: [0.12, -0.3, 0],
    neck: [0.2, 0, 0],
    head: [0.45, 0.5, 0],
    lUA: [2.95, 0, -0.1],
    lLA: [0.1, 0, 0],
    rUA: [0.3, 0, 1.45],
    rLA: [1.9, 0, 0],
    rH: [0.5, 0, 0],
    rUL: [0.5, 0, 0.12],
    rLL: [-1.0, 0, 0],
    rF: [0.5, 0, 0],
    lUL: [0.55, 0, -0.08],
    lLL: [-1.0, 0, 0],
    lF: [0.45, 0, 0],
  }),
  c: P({
    hipY: 0.04,
    hips: [0, 0.1, 0],
    spine: [-0.1, 0.2, 0],
    chest: [-0.12, 0.35, 0],
    neck: [0.15, 0, 0],
    head: [0.35, 0, 0],
    rUA: [2.95, 0, 0.3],
    rLA: [0.1, 0, 0],
    rH: [0, 0, 0],
    lUA: [1.0, 0, -0.5],
    lLA: [0.5, 0, 0],
    rUL: [0.05, 0, 0.05],
    rLL: [-0.1, 0, 0],
    rF: [0.05, 0, 0],
    lUL: [0.1, 0, -0.05],
    lLL: [-0.15, 0, 0],
    lF: [0.05, 0, 0],
  }),
  ft: P({
    hipY: -0.08,
    hips: [0, 0.4, 0],
    spine: [-0.35, 0.4, 0],
    chest: [-0.2, 0.5, 0],
    head: [-0.1, -0.3, 0],
    rUA: [0.9, 0, -0.8],
    rLA: [0.5, 0, 0],
    lUA: [0.3, 0, -0.35],
    lLA: [0.5, 0, 0],
    rUL: [0.65, 0, 0.05],
    rLL: [-0.6, 0, 0],
  }),
};
// 飛びこみ。けりだす（PUSH）→ 腰を軸に体が横向きで宙に浮く（FLY）→ 着地してすべる（LAND）→ 手で押し上げる（PUSHUP）→ しゃがむ（GETUP）。
// s は飛ぶ向きで、正がラケットの側、負が反対側。
//   roll  横へ倒す量（1 で 1.25 ラジアン）
//   pv    倒す軸。0 は足もと、1 は腰。足もとを軸にすると、棒が倒れるような動きになる
//   gnd   体の一番低い所を地面に合わせる割合（0〜1）
//   air   合わせたあとに、地面から浮かせる高さ（m）
// 寝た体では「頭の上」が飛ぶ向きになるので、ラケットの腕を頭の上へ伸ばす。s が負のときは腕を外側から回し、体の中を通さない
const DIVE_PUSH = (s) => ({
  roll: 0.12,
  pv: 0,
  gnd: 1,
  air: 0,
  hipY: -0.2,
  spine: [-0.4, 0, -0.15 * s],
  chest: [-0.08, 0, 0],
  neck: [0.1, 0, 0],
  head: [0.3, 0, 0.12 * s],
  rUA: [0.4, 0, s > 0 ? 0.9 : 0.25],
  rLA: [0.9, 0, 0],
  lUA: [0.6, 0, s > 0 ? -0.25 : -0.9],
  lLA: [1.0, 0, 0],
  rUL: [0.75, 0, s > 0 ? 0.35 : 0.1],
  rLL: [-1.1, 0, 0],
  rF: [0.45, 0, 0],
  lUL: [0.75, 0, s > 0 ? -0.1 : -0.35],
  lLL: [-1.1, 0, 0],
  lF: [0.45, 0, 0],
});
const DIVE_FLY = (s) => ({
  roll: 0.8,
  pv: 1,
  gnd: 1,
  air: 0.16,
  hipY: 0,
  hips: [0, 0, 0],
  spine: [0.08, 0, -0.1 * s],
  chest: [0.05, 0, 0],
  neck: [0.05, 0, 0.1 * s],
  head: [0.15, 0, 0.35 * s],
  rUA: [-0.5, 0, s > 0 ? 2.5 : 3.6],
  rLA: [0.25, 0, 0],
  rH: [0.5, 0, 0],
  lUA: [1.1, 0, s > 0 ? 0.5 : -0.7],
  lLA: [0.7, 0, 0],
  rUL: [s > 0 ? -0.05 : -0.3, 0, 0.06],
  rLL: [s > 0 ? -0.2 : -0.55, 0, 0],
  rF: [0.6, 0, 0],
  lUL: [s > 0 ? -0.3 : -0.05, 0, -0.06],
  lLL: [s > 0 ? -0.55 : -0.2, 0, 0],
  lF: [0.6, 0, 0],
});
// 着地。下になる脚は伸ばし、上の脚は少し曲げる。胸と頭を少し起こしてボールを見る
const DIVE_LAND = (s) => ({
  roll: 1.15,
  pv: 1,
  gnd: 1,
  air: 0,
  hipY: 0,
  hips: [0, 0, 0],
  spine: [0.05, 0, 0.1 * s],
  chest: [0.05, 0, 0.06 * s],
  neck: [0.1, 0, 0.15 * s],
  head: [0.25, 0, 0.45 * s],
  rUA: [-0.45, 0, s > 0 ? 2.6 : 3.55],
  rLA: [0.3, 0, 0],
  rH: [0.5, 0, 0],
  lUA: [1.25, 0, s > 0 ? 0.6 : -0.9],
  lLA: [0.6, 0, 0],
  rUL: [s > 0 ? 0.15 : 0.55, 0, 0.05],
  rLL: [s > 0 ? -0.3 : -0.9, 0, 0],
  rF: [0.4, 0, 0],
  lUL: [s > 0 ? 0.55 : 0.15, 0, -0.05],
  lLL: [s > 0 ? -0.9 : -0.3, 0, 0],
  lF: [0.4, 0, 0],
});
// 手で地面を押して上体を起こし、ひざを体の下へ引き寄せる
const DIVE_PUSHUP = (s) => ({
  roll: 0.72,
  pv: 1,
  gnd: 1,
  air: 0,
  hipY: -0.3,
  hips: [0, 0, 0],
  spine: [-0.35, 0, 0.12 * s],
  chest: [-0.1, 0, 0],
  neck: [0.12, 0, 0.1 * s],
  head: [0.35, 0, 0.3 * s],
  rUA: [s > 0 ? 0.5 : 1.0, 0, s > 0 ? 1.2 : 0.4],
  rLA: [s > 0 ? 0.3 : 0.9, 0, 0],
  lUA: [s > 0 ? 1.0 : 0.5, 0, s > 0 ? -0.4 : -1.2],
  lLA: [s > 0 ? 0.9 : 0.3, 0, 0],
  rUL: [1.1, 0, 0.25],
  rLL: [-1.7, 0, 0],
  rF: [0.6, 0, 0],
  lUL: [1.1, 0, -0.25],
  lLL: [-1.7, 0, 0],
  lF: [0.6, 0, 0],
});
// 起き上がる途中。足もとを地面につけたまま、飛んだ側へ傾いて深くしゃがむ。このあと構えに戻る
const GETUP = (s) => ({
  roll: 0.32,
  pv: 0,
  gnd: 1,
  air: 0,
  hipY: -0.3,
  hips: [0, 0, 0],
  spine: [-0.5, 0, 0],
  chest: [-0.12, 0, 0],
  neck: [0.15, 0, 0],
  head: [0.4, 0, s * 0.12],
  rUA: [0.7, 0, s > 0 ? 0.55 : 0.15],
  rLA: [1.0, 0, 0],
  lUA: [0.8, 0, s > 0 ? -0.15 : -0.55],
  lLA: [1.0, 0, 0],
  rUL: [1.0, 0, 0.28],
  rLL: [-1.75, 0, 0],
  rF: [0.75, 0, -0.1],
  lUL: [1.0, 0, -0.28],
  lLL: [-1.75, 0, 0],
  lF: [0.75, 0, 0.1],
});
// 飛びこみで地面に合わせる骨と、骨から体の表面までの厚み（m）。足首と頭は、キャラごとの値を update で足す
const GROUND = [
  ['hips', 0.13],
  ['spine', 0.13],
  ['chest', 0.13],
  ['neck', 0.08],
  ['rUA', 0.07],
  ['lUA', 0.07],
  ['rLA', 0.05],
  ['lLA', 0.05],
  ['rH', 0.03],
  ['lH', 0.03],
  ['rLL', 0.06],
  ['lLL', 0.06],
];
// ガッツポーズ（しゃがむ、跳ぶ）
const CHEER = [
  P({ hipY: -0.12, lUA: [1.3, 0, -0.25], lLA: [2.1, 0, 0], rUA: [0.3, 0, 0.4], rLA: [0.6, 0, 0], spine: [-0.2, 0, 0] }),
  P({
    hipY: 0.12,
    lUA: [2.9, 0, -0.35],
    lLA: [0.7, 0, 0],
    rUA: [0.4, 0, 0.6],
    rLA: [0.3, 0, 0],
    spine: [0.08, 0, 0],
    head: [0.35, 0, 0],
    rUL: [0.1, 0, 0.1],
    rLL: [-0.4, 0, 0],
    lUL: [0.3, 0, -0.1],
    lLL: [-1.0, 0, 0],
  }),
];
const SAD = P({
  hipY: -0.02,
  spine: [-0.12, 0, 0],
  chest: [-0.15, 0, 0],
  neck: [-0.2, 0, 0],
  head: [-0.4, 0, 0],
  rUA: [0.15, 0, 0.1],
  rLA: [0.25, 0, 0],
  lUA: [0.1, 0, -0.08],
  lLA: [0.2, 0, 0],
  rUL: [0.1, 0, 0.05],
  rLL: [-0.2, 0, 0],
  rF: [0.1, 0, 0],
  lUL: [0.1, 0, -0.05],
  lLL: [-0.2, 0, 0],
  lF: [0.1, 0, 0],
});

// ラケットを体の横で立てて、面を見せるポーズ。顔が隠れないので、顔写真・キャラ選び・VS 画面で使う
export const SHOW_POSE = P({
  hipY: -0.06,
  spine: [-0.05, 0, 0],
  head: [0.05, 0, 0],
  rUA: [0.15, 0, 0.95],
  rLA: [1.0, 0, 0],
  rH: [0.2, 1.4, 0.9],
  lUA: [0.1, 0, -0.5],
  lLA: [1.6, 0, 0],
  rUL: [0.2, 0, 0.15],
  rLL: [-0.35, 0, 0],
  rF: [0.15, 0, 0],
  lUL: [0.2, 0, -0.15],
  lLL: [-0.35, 0, 0],
  lF: [0.15, 0, 0],
});

// タイプ別の決めポーズ（ため、決め）
const TYPE_POSE = { パワー: 'power', スピード: 'speed', テクニック: 'tech', バランス: 'balance' };
const POSES = {
  balance: [
    // ラケットを肩にかつぎ、もう片方の手を顔の横に
    P({
      hipY: -0.08,
      spine: [-0.15, 0, 0],
      rUA: [0.6, 0, 0.5],
      rLA: [1.4, 0, 0],
      lUA: [0.8, 0, -0.5],
      lLA: [1.2, 0, 0],
    }),
    // ラケットの頭が肩の上から見える角度。正面のカットインで隠れない
    P({
      hipY: -0.02,
      hips: [0, 0.25, 0.06],
      spine: [0.05, -0.1, 0],
      chest: [0, -0.2, 0],
      head: [0.05, 0.25, 0.18],
      rUA: [1.4, 0, 0.95],
      rLA: [2.3, 0, 0],
      rH: [-0.3, 0, 0],
      lUA: [2.1, 0, -0.55],
      lLA: [2.0, 0, 0],
      lH: [0, 0, 0.4],
      rUL: [0.1, 0, 0.18],
      rLL: [-0.15, 0, 0],
      rF: [0.05, 0, 0],
      lUL: [0.35, 0, -0.08],
      lLL: [-0.6, 0, 0],
      lF: [0.25, 0, 0],
    }),
  ],
  power: [
    // 両腕で力こぶ
    P({
      hipY: -0.12,
      spine: [-0.25, 0, 0],
      rUA: [0.3, 0, 0.6],
      rLA: [1.6, 0, 0],
      lUA: [0.3, 0, -0.6],
      lLA: [1.6, 0, 0],
    }),
    // rH で手首をひねり、ラケットの面を正面に向ける。横向きだと細い線に見える
    P({
      hipY: -0.06,
      spine: [0.15, 0, 0],
      chest: [0.1, 0, 0],
      head: [0.15, 0, 0],
      rUA: [0, 0, 1.5],
      rLA: [0, 0, 1.7],
      rH: [0, 1.4, 0.25],
      lUA: [0, 0, -1.5],
      lLA: [0, 0, -1.7],
      rUL: [0.15, 0, 0.3],
      rLL: [-0.3, 0, 0],
      rF: [0.15, 0, -0.2],
      lUL: [0.15, 0, -0.3],
      lLL: [-0.3, 0, 0],
      lF: [0.15, 0, 0.2],
    }),
  ],
  speed: [
    // ラケットで相手を指す
    P({ hipY: -0.1, spine: [-0.3, 0, 0], rUA: [-0.4, 0, 0.6], rLA: [1.2, 0, 0], lUA: [0.4, 0, -0.5] }),
    P({
      hipY: -0.06,
      spine: [-0.2, 0.2, 0],
      chest: [0, 0.2, 0],
      head: [0.05, -0.3, 0],
      rUA: [1.55, 0, 0.15],
      rLA: [0.05, 0, 0],
      rH: [-0.2, 0, 0],
      lUA: [0.2, 0, -0.35],
      lLA: [1.9, 0, 0],
      rUL: [0.7, 0, 0.05],
      rLL: [-0.6, 0, 0],
      rF: [0.2, 0, 0],
      lUL: [-0.35, 0, -0.05],
      lLL: [-0.4, 0, 0],
      lF: [0.3, 0, 0],
    }),
  ],
  tech: [
    // おでこに手を添えて、ラケットを1回転
    P({ hipY: -0.06, rUA: [0.4, 0, 0.5], rLA: [1.2, 0, 0], rH: [0, 3.1, 0], lUA: [1.2, 0, -0.4], lLA: [1.4, 0, 0] }),
    P({
      hipY: -0.02,
      hips: [0, -0.15, 0],
      head: [0.1, 0.15, -0.12],
      rUA: [0.5, 0, 0.35],
      rLA: [1.4, 0, 0],
      rH: [0, 6.2, 0],
      lUA: [2.3, 0, -0.45],
      lLA: [2.4, 0, 0],
      lUL: [0.05, 0, -0.05],
      lLL: [-0.1, 0, 0],
      rUL: [0.25, 0, 0.12],
      rLL: [-0.5, 0, 0],
      rF: [0.25, 0, 0],
    }),
  ],
};
// 必殺ショットの決めポーズ。自分の必殺ショットのアップ（js/game/feel.js の spUpStart）の間、いまのポーズに重ねる。
// 重ねる割合は update の info.kime（0〜1）。アップの間は時間がほぼ止まっていて、0 に戻ると振りの続きが始まる。
// 書いていない骨は、いまの姿勢のまま。face はその間の表情。ここにないキャラは、タイプ別の決めポーズを使う
const KIME = {
  // ラケットを空へ上げ、左手はこぶしを握る
  'char.yu': {
    face: 'happy',
    p: P({
      hipY: -0.04,
      spine: [-0.08, 0.15, 0],
      chest: [-0.1, 0.15, 0],
      head: [-0.12, -0.2, 0.08],
      rUA: [2.75, 0, 0.35],
      rLA: [0.25, 0, 0],
      rH: [-0.2, 0, 0],
      lUA: [0.35, 0, -0.45],
      lLA: [2.0, 0, 0],
      lH: [0, 0, 0.3],
      rUL: [0.2, 0, 0.12],
      rLL: [-0.35, 0, 0],
      lUL: [-0.15, 0, -0.1],
      lLL: [-0.1, 0, 0],
    }),
  },
  // 両腕で力こぶを作り、足を開いて踏んばる
  'char.gaku': {
    face: 'effort',
    p: P({
      hipY: -0.12,
      spine: [0.1, 0, 0],
      chest: [0.08, 0, 0],
      head: [0.12, 0, 0],
      rUA: [0, 0, 1.45],
      rLA: [0, 0, 1.8],
      rH: [0, 1.4, 0.25],
      lUA: [0, 0, -1.45],
      lLA: [0, 0, -1.8],
      rUL: [0.25, 0, 0.38],
      rLL: [-0.45, 0, 0],
      rF: [0.2, 0, -0.2],
      lUL: [0.25, 0, -0.38],
      lLL: [-0.45, 0, 0],
      lF: [0.2, 0, 0.2],
    }),
  },
  // 踏みこんで、ラケットで相手を指す
  'char.haru': {
    face: 'happy',
    p: P({
      hipY: -0.1,
      spine: [-0.25, 0.3, 0],
      chest: [0, 0.25, 0],
      head: [0.05, -0.35, 0],
      rUA: [1.6, 0, 0.12],
      rLA: [0.05, 0, 0],
      rH: [-0.2, 0, 0],
      lUA: [0.15, 0, -0.5],
      lLA: [1.7, 0, 0],
      rUL: [0.85, 0, 0.05],
      rLL: [-0.75, 0, 0],
      rF: [0.2, 0, 0],
      lUL: [-0.4, 0, -0.05],
      lLL: [-0.35, 0, 0],
      lF: [0.3, 0, 0],
    }),
  },
  // ラケットを顔の前に立て、左手は腰に
  'char.rin': {
    face: 'happy',
    p: P({
      hipY: -0.03,
      hips: [0, -0.2, 0.05],
      spine: [0, -0.15, 0],
      head: [0.08, 0.2, -0.12],
      rUA: [1.0, 0, 0.55],
      rLA: [1.9, 0, 0],
      rH: [-0.6, 0, 0],
      lUA: [0.25, 0, -0.75],
      lLA: [1.6, 0, 0],
      lH: [0, 0, 0.6],
      rUL: [0.05, 0, 0.05],
      lUL: [0.25, 0, -0.12],
      lLL: [-0.35, 0, 0],
    }),
  },
  // 低くしゃがみ、ラケットは後ろ。左手は胸の前で印を結ぶ
  'char.kage': {
    face: 'effort',
    p: P({
      hipY: -0.28,
      spine: [0.38, 0.2, 0],
      chest: [0.1, 0.15, 0],
      head: [-0.3, -0.2, 0],
      rUA: [0.35, 0, 1.25],
      rLA: [0.4, 0, 0],
      rH: [0.4, 0, 0],
      lUA: [1.35, 0, -0.15],
      lLA: [1.75, 0, 0],
      lH: [0, 0, 0.5],
      rUL: [1.0, 0, 0.3],
      rLL: [-1.5, 0, 0],
      rF: [0.5, 0, 0],
      lUL: [0.55, 0, -0.35],
      lLL: [-1.2, 0, 0],
      lF: [0.6, 0, 0],
    }),
  },
  // 両腕を上げて爪を立て、ほえる
  'char.rex': {
    face: 'effort',
    p: P({
      hipY: -0.1,
      spine: [-0.12, 0, 0],
      chest: [-0.15, 0, 0],
      head: [-0.3, 0, 0],
      rUA: [1.25, 0, 1.2],
      rLA: [1.1, 0, 0],
      rH: [0.5, 0, 0],
      lUA: [1.25, 0, -1.2],
      lLA: [1.1, 0, 0],
      lH: [0.5, 0, 0],
      rUL: [0.2, 0, 0.3],
      rLL: [-0.4, 0, 0],
      lUL: [0.2, 0, -0.3],
      lLL: [-0.4, 0, 0],
    }),
  },
  // おじぎ。ラケットは大きく横へ、左手は胸に
  'char.rui': {
    face: 'happy',
    p: P({
      hipY: -0.06,
      spine: [0.32, 0, 0],
      chest: [0.1, 0, 0],
      head: [0.15, 0, 0],
      rUA: [0.4, 0, 1.4],
      rLA: [0.2, 0, 0],
      rH: [0, 0, 0.3],
      lUA: [1.0, 0, 0.35],
      lLA: [1.9, 0, 0],
      rUL: [-0.25, 0, 0.05],
      rLL: [-0.1, 0, 0],
      lUL: [0.35, 0, -0.05],
      lLL: [-0.5, 0, 0],
    }),
  },
  // 体をまっすぐにして敬礼
  'char.robo': {
    face: 'happy',
    p: P({
      hipY: 0,
      spine: [-0.05, 0, 0],
      head: [-0.05, 0, 0],
      rUA: [1.35, 0, 1.05],
      rLA: [2.35, 0, 0],
      rH: [0, 0, 0],
      lUA: [0.05, 0, -0.12],
      lLA: [0.05, 0, 0],
      rUL: [0, 0, 0.04],
      rLL: [0, 0, 0],
      rF: [0, 0, 0],
      lUL: [0, 0, -0.04],
      lLL: [0, 0, 0],
      lF: [0, 0, 0],
    }),
  },
  // 探偵のように、ラケットで相手を指す。左手はあごに
  'char.mio': {
    face: 'happy',
    p: P({
      hipY: -0.05,
      spine: [-0.1, 0.25, 0],
      chest: [0, 0.15, 0],
      head: [0.12, -0.25, 0.1],
      rUA: [1.55, 0, 0.2],
      rLA: [0.08, 0, 0],
      rH: [-0.15, 0, 0],
      lUA: [0.55, 0, -0.15],
      lLA: [2.45, 0, 0],
      lH: [0, 0, 0.3],
      rUL: [0.45, 0, 0.08],
      rLL: [-0.35, 0, 0],
      lUL: [-0.2, 0, -0.05],
      lLL: [-0.2, 0, 0],
    }),
  },
  // 胸を張り、ラケットを杖のように高く上げる
  'char.king': {
    face: 'happy',
    p: P({
      hipY: -0.02,
      spine: [-0.12, 0, 0],
      chest: [-0.18, 0, 0],
      head: [-0.22, 0, 0],
      rUA: [2.4, 0, 0.55],
      rLA: [0.35, 0, 0],
      rH: [-0.3, 0, 0],
      lUA: [0.2, 0, -0.85],
      lLA: [1.85, 0, 0],
      lH: [0, 0, 0.6],
      rUL: [0.05, 0, 0.18],
      lUL: [0.05, 0, -0.18],
    }),
  },
  // 空へほえる。ラケットは上へ、左腕は横へ広げる
  'char.dragon': {
    face: 'effort',
    p: P({
      hipY: -0.08,
      spine: [-0.15, 0, 0],
      chest: [-0.12, 0, 0],
      head: [-0.35, 0, 0],
      rUA: [2.3, 0, 0.9],
      rLA: [0.3, 0, 0],
      lUA: [1.0, 0, -1.35],
      lLA: [1.1, 0, 0],
      lH: [0.5, 0, 0],
      rUL: [0.2, 0, 0.28],
      rLL: [-0.35, 0, 0],
      lUL: [0.2, 0, -0.28],
      lLL: [-0.35, 0, 0],
    }),
  },
  // 体を斜めに傾け、念力でラケットを頭の上へ
  'char.ghost': {
    face: 'happy',
    p: P({
      spine: [-0.15, 0, 0.22],
      head: [-0.15, 0, 0.18],
      rUA: [2.9, 0, 0.25],
      rLA: [0.15, 0, 0],
      rH: [0, 0, 0.6],
    }),
  },
};
// 勝利のダンス（1.6秒で1周）
const DANCE = [
  P({
    hipY: -0.1,
    hips: [0, 0, 0.12],
    spine: [-0.1, 0, -0.1],
    head: [0.1, 0, 0.15],
    rUA: [0.3, 0, 1.4],
    rLA: [0.8, 0, 0],
    lUA: [0.3, 0, -0.5],
    lLA: [1.6, 0, 0],
    rUL: [0.2, 0, 0.35],
    rLL: [-0.5, 0, 0],
    lUL: [0.4, 0, -0.05],
    lLL: [-0.8, 0, 0],
  }),
  P({
    hipY: 0.02,
    hips: [0, 0.3, 0],
    head: [0.2, 0, 0],
    rUA: [2.6, 0, 0.4],
    rLA: [0.4, 0, 0],
    lUA: [2.6, 0, -0.4],
    lLA: [0.4, 0, 0],
    rUL: [0.1, 0, 0.1],
    lUL: [0.1, 0, -0.1],
  }),
  P({
    hipY: -0.1,
    hips: [0, 0, -0.12],
    spine: [-0.1, 0, 0.1],
    head: [0.1, 0, -0.15],
    lUA: [0.3, 0, -1.4],
    lLA: [0.8, 0, 0],
    rUA: [0.3, 0, 0.5],
    rLA: [1.6, 0, 0],
    lUL: [0.2, 0, -0.35],
    lLL: [-0.5, 0, 0],
    rUL: [0.4, 0, 0.05],
    rLL: [-0.8, 0, 0],
  }),
  P({
    hipY: 0.02,
    hips: [0, -0.3, 0],
    head: [0.2, 0, 0],
    rUA: [1.6, 0, 0.9],
    rLA: [1.2, 0, 0],
    lUA: [1.6, 0, -0.9],
    lLA: [1.2, 0, 0],
  }),
];

// ---------- 待つ間のくせ（CONFIG.quirk） ----------
// それぞれ、元のポーズ B（台座の立ちポーズか待つ構え）を受けとり、{ keys, face } を返す。
// keys は [秒, ポーズ] の並び。ポーズには動かす骨だけを書き、null は B に戻ることを表す。face は表情

// 太ももの角度 ul、すねの角度 ll、脚の開き open から、足が地面につく腰の上下（m）を出す
const legY = (ul, ll, open) => 0.41 * (Math.cos(ul) + Math.cos(ul + ll)) * Math.cos(open) - 0.82;
// 足の位置を変えずに、太ももの角度を ul にした脚の形。前後の位置が B と同じになるよう、すねの角度を決める。
// toe はつま先立ちの角度（ラジアン）
const legs = (B, ul, toe = 0) => {
  const oR = B.rUL[2];
  const oL = B.lUL[2];
  const bu = B.rUL[0];
  // 元のポーズでの足の前後の位置
  const fwd = Math.sin(bu) + Math.sin(bu + B.rLL[0]);
  const ll = Math.asin(Math.max(-1, Math.min(1, fwd - Math.sin(ul)))) - ul;
  return {
    hipY: legY(ul, ll, Math.abs(oR)) + toe * 0.12,
    rUL: [ul, 0, oR],
    rLL: [ll, 0, 0],
    rF: [-(ul + ll) - toe, 0, B.rF[2]],
    lUL: [ul, 0, oL],
    lLL: [ll, 0, 0],
    lF: [-(ul + ll) - toe, 0, B.lF[2]],
  };
};
// ラケットを持つ手を下げた形。もう片方の手を顔へ近づけるくせで、ラケットが顔にかからないようにする
const RK_DOWN = { rUA: [0.25, 0, 0.3], rLA: [0.5, 0, 0], rH: [0.3, 0, 0] };
const QUIRK = {
  // ラケットを前で2回転。最後の角度に2回転ぶんを足し、逆に回って戻らないようにする
  spin: (B) => {
    const arm = { rUA: [0.55, 0, 0.3], rLA: [1.45, 0, 0] };
    const r = (n) => ({ ...arm, rH: [0.1, n * TAU, 0] });
    return {
      keys: [
        [0, null],
        [0.28, r(0)],
        [0.6, r(0.5)],
        [0.9, r(1)],
        [1.2, r(1.5)],
        [1.5, r(2)],
        [1.9, { rH: [B.rH[0], B.rH[1] + 2 * TAU, B.rH[2]] }],
      ],
    };
  },
  // その場で、つま先で3回跳ねる
  hop: (B) => {
    const dn = { ...legs(B, 0.6), spine: [-0.15, 0, 0] };
    const up = {
      ...legs(B, Math.min(0.3, B.rUL[0]), 0.12),
      spine: [-0.05, 0, 0],
      lUA: [0.5, 0, -0.35],
      rUA: [0.4, 0, 0.35],
    };
    return {
      keys: [
        [0, null],
        [0.16, dn],
        [0.3, up],
        [0.44, dn],
        [0.58, up],
        [0.72, dn],
        [0.86, up],
        [1.0, dn],
        [1.25, null],
      ],
      face: 'happy',
    };
  },
  // ラケットを持たない腕の力こぶを2回見せる。顔も力こぶの方を向く
  flex: () => {
    const f = (k) => ({
      lUA: [0.1, 0, -1.45],
      lLA: [0.2, 0, -1.6 - 0.35 * k],
      lH: [0, 0, -0.3],
      chest: [0.05, 0.12, 0],
      head: [0.05, 0.55, 0.1],
      spine: [0.05, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.35, f(0)],
        [0.6, f(1)],
        [0.85, f(0.2)],
        [1.1, f(1)],
        [1.6, f(0.6)],
        [2.0, null],
      ],
      face: 'happy',
    };
  },
  // 両腕を上へ伸ばし、体を左右に曲げる
  stretch: () => {
    const up = (s) => ({
      rUA: [2.85, 0, 0.18],
      rLA: [0.25, 0, 0],
      lUA: [2.85, 0, -0.18],
      lLA: [0.25, 0, 0],
      spine: [0.12, 0, s * 0.12],
      chest: [0.08, 0, s * 0.16],
      head: [0.2, 0, s * 0.1],
    });
    return {
      keys: [
        [0, null],
        [0.45, up(0)],
        [0.85, up(1)],
        [1.3, up(-1)],
        [1.65, up(0)],
        [2.1, null],
      ],
    };
  },
  // あくび。ラケットの手を上へ伸ばし、もう片方の手を口へ
  yawn: () => {
    const y = {
      rUA: [2.4, 0, 0.45],
      rLA: [0.5, 0, 0],
      lUA: [1.25, 0, 0.1],
      lLA: [2.35, 0, 0],
      lH: [0.3, 0, 0],
      spine: [0.15, 0, 0],
      neck: [0.15, 0, 0],
      head: [0.3, 0, 0.08],
    };
    return {
      keys: [
        [0, null],
        [0.5, y],
        [1.3, { ...y, head: [0.36, 0, 0.12] }],
        [1.8, null],
      ],
      face: 'surprised',
    };
  },
  // ラケットで靴の先を2回たたく
  tap: (B) => {
    const d = (k) => ({
      ...legs(B, 0.75),
      spine: [-0.55, 0, 0],
      chest: [-0.15, 0, 0],
      neck: [-0.1, 0, 0],
      head: [-0.35, 0, 0],
      rUA: [0.45 - 0.12 * k, 0, 0.12],
      rLA: [0.25, 0, 0],
      rH: [-0.6 - 0.35 * k, 0, 0],
      lUA: [0.3, 0, -0.25],
      lLA: [0.9, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.35, d(0)],
        [0.5, d(1)],
        [0.65, d(0)],
        [0.8, d(1)],
        [0.95, d(0)],
        [1.4, null],
      ],
    };
  },
  // 小さめのフォアの素振り
  swing: (B) => {
    const k = (p) => mixPose(B, p, 0.75, B);
    return {
      keys: [
        [0, null],
        [0.35, k(FORE.tb)],
        [0.62, k(FORE.c)],
        [0.78, k(FORE.ft)],
        [1.15, k(FORE.ft)],
        [1.6, null],
      ],
    };
  },
  // ガットを直す。ラケットを前で横にし、もう片方の手で触る
  strings: () => {
    const s = (k) => ({
      rUA: [0.85, 0, 0.12],
      rLA: [1.0, 0, 0],
      rH: [0.35, 1.5, 0],
      lUA: [0.95, 0, 0.12 + 0.05 * k],
      lLA: [1.2, 0, 0],
      lH: [0.2 * k, 0, 0.15 * k],
      spine: [-0.12, 0, 0],
      head: [-0.35, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.4, s(0)],
        [0.6, s(1)],
        [0.8, s(0)],
        [1.0, s(1)],
        [1.2, s(0)],
        [1.4, s(1)],
        [1.85, null],
      ],
    };
  },
  // 手品師のおじぎ。ラケットの手を胸へ、もう片方の手を横へ開く
  bow: () => {
    const b = {
      spine: [-0.55, 0, 0],
      chest: [-0.12, 0, 0],
      neck: [-0.1, 0, 0],
      head: [-0.25, 0, 0],
      rUA: [0.55, 0, 0.2],
      rLA: [2.0, 0, 0],
      rH: [0.2, 0, 0],
      lUA: [0.35, 0, -1.25],
      lLA: [0.25, 0, 0],
      lH: [0, 0, -0.4],
    };
    return {
      keys: [
        [0, null],
        [0.3, { ...b, spine: [-0.05, 0, 0], head: [0.15, 0, 0] }],
        [0.7, b],
        [1.05, b],
        [1.55, null],
      ],
      face: 'happy',
    };
  },
  // あごに手をあてて、首をかしげる
  think: () => {
    const t = (z) => ({
      lUA: [1.0, 0, 0.05],
      lLA: [2.4, 0, 0],
      lH: [0.2, 0, 0],
      ...RK_DOWN,
      head: [0.05, 0.2, z],
      neck: [0, 0.1, 0],
    });
    return {
      keys: [
        [0, null],
        [0.5, t(0.12)],
        [1.1, t(0.2)],
        [1.6, t(-0.05)],
        [2.2, null],
      ],
    };
  },
  // 手をおでこにかざして、左、右の順に見る
  look: () => {
    const l = (y) => ({
      lUA: [2.1, 0, -0.55],
      lLA: [2.0, 0, 0],
      lH: [0.3, 0, 0],
      ...RK_DOWN,
      head: [0.05, y, 0],
      neck: [0, y * 0.5, 0],
      chest: [0, y * 0.35, 0],
    });
    return {
      keys: [
        [0, null],
        [0.4, l(0)],
        [0.85, l(0.65)],
        [1.2, l(0.65)],
        [1.75, l(-0.65)],
        [2.1, l(-0.65)],
        [2.6, null],
      ],
    };
  },
  // ロボの首。同じポーズのキーを2つ並べて、動いては止まる形にする
  beep: () => {
    const h = (z, y = 0) => ({
      head: [0.05, y, z],
      neck: [0, 0, z * 0.4],
      rUA: [0.55, 0, 0.3 + Math.abs(z) * 0.4],
      lUA: [0.55, 0, -0.3 - Math.abs(z) * 0.4],
    });
    return {
      keys: [
        [0, null],
        [0.12, h(0.35)],
        [0.45, h(0.35)],
        [0.55, h(-0.35)],
        [0.9, h(-0.35)],
        [1.0, h(0, 0.45)],
        [1.3, h(0, 0.45)],
        [1.55, null],
      ],
    };
  },
};
export const QUIRK_NAMES = Object.keys(QUIRK);

// tools/motion-sheet.html?poses=1 で、ポーズを1つずつ見るために公開する
export const POSE_LIB = { READY, FORE, BACK, SERVE };

// a から b へ e の割合で混ぜたポーズ。a か b にない骨は base を使う
const mixPose = (a, b, e, base) => {
  const out = {};
  for (const k in base) {
    const va = a?.[k] ?? base[k];
    const vb = b?.[k] ?? base[k];
    out[k] = Array.isArray(va)
      ? [va[0] + (vb[0] - va[0]) * e, va[1] + (vb[1] - va[1]) * e, va[2] + (vb[2] - va[2]) * e]
      : va + (vb - va) * e;
  }
  return out;
};
const kv = (pose, k, base) => pose?.[k] ?? base[k];
// time 秒のポーズ。keys は [秒, ポーズ] の並びで、ポーズが null か、骨が書かれていないときは base を使う。
// 間はキャットマル・ロム曲線でつなぐ。途中のキーでは止まらずに通りぬけ、最初と最後のキーでは速度が 0 になる
function sample(keys, time, base) {
  const n = keys.length;
  let i = 0;
  while (i < n - 1 && time > keys[i + 1][0]) i++;
  const j = Math.min(i + 1, n - 1);
  const t0 = keys[i][0];
  const t1 = keys[j][0];
  const h = t1 - t0;
  const u = h > 0 ? clamp((time - t0) / h, 0, 1) : 1;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  const A = keys[i][1];
  const B = keys[j][1];
  const M = i > 0 && h > 0 ? keys[i - 1] : null;
  const N = j < n - 1 && h > 0 ? keys[j + 1] : null;
  const out = {};
  for (const k in base) {
    const a = kv(A, k, base);
    const b = kv(B, k, base);
    const m = M && kv(M[1], k, base);
    const nn = N && kv(N[1], k, base);
    const f = (x0, x1, xm, xn) =>
      h00 * x0 +
      h10 * (M ? ((x1 - xm) / (t1 - M[0])) * h : 0) +
      h01 * x1 +
      h11 * (N ? ((xn - x0) / (N[0] - t0)) * h : 0);
    out[k] = Array.isArray(a)
      ? [f(a[0], b[0], m?.[0], nn?.[0]), f(a[1], b[1], m?.[1], nn?.[1]), f(a[2], b[2], m?.[2], nn?.[2])]
      : f(a, b, m, nn);
  }
  return out;
}
// 体の部分ごとの時間のずれ（秒）。正の値は先に動く。
// 腰と脚が先に回り、胸、腕、ラケットの順に遅れてついてくるので、むちのような振りになる
const LAG = {
  hipY: 0.03,
  hips: 0.035,
  rUL: 0.03,
  rLL: 0.03,
  rF: 0.03,
  lUL: 0.03,
  lLL: 0.03,
  lF: 0.03,
  spine: 0.022,
  chest: 0.012,
  lUA: 0.01,
  lLA: 0.01,
  rLA: -0.01,
  rH: -0.02,
};
// LAG のずれをつけた sample。k はずれの強さで、0 ならずれない
function sampleLag(keys, time, base, k) {
  if (!k) return sample(keys, time, base);
  const out = {};
  const got = new Map();
  for (const n in base) {
    const l = (LAG[n] || 0) * k;
    if (!got.has(l)) got.set(l, sample(keys, time + l, base));
    out[n] = got.get(l)[n];
  }
  return out;
}

// 計算のたびに使い回す変数
const _e = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();
// 1回に回す割合（肩、ひじ、手首）
const IK_GAIN = [0.65, 0.4, 0.15];
// 腕を伸ばす IK（CCD 法）。手首から肩へ順に骨を少しずつ回し、eff（ラケットの芯や手）を target に近づける。
// chain は [肩, ひじ, 手首] の骨、w は強さ（0〜1）、saved は元の向きを入れておく作業用の配列
function reachIK(chain, eff, target, w, saved, iters = 5) {
  if (!(w > 0.001)) return;
  chain.forEach((b, i) => saved[i].copy(b.quaternion));
  for (let it = 0; it < iters; it++) {
    for (let i = chain.length - 1; i >= 0; i--) {
      const b = chain[i];
      eff.getWorldPosition(_e);
      b.worldToLocal(_e);
      _t.copy(target);
      b.worldToLocal(_t);
      if (_e.lengthSq() < 1e-8 || _t.lengthSq() < 1e-8) continue;
      _q.setFromUnitVectors(_e.normalize(), _t.normalize());
      b.quaternion.multiply(_q1.identity().slerp(_q, IK_GAIN[i] ?? 0.3));
      b.updateMatrixWorld(true);
    }
  }
  if (w < 1) {
    chain.forEach((b, i) => b.quaternion.slerpQuaternions(saved[i], b.quaternion, w));
    chain[0].updateMatrixWorld(true);
  }
}
// ポーズの bone の y の回転（左右のひねり）に dy を足す
const addY = (pose, bone, dy) =>
  pose[bone] ? { ...pose, [bone]: [pose[bone][0], pose[bone][1] + dy, pose[bone][2]] } : pose;

// ---------- 組み立て ----------

// 5つの角の星。平らな形で、正面は +z
function starGeo(R, r) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r : R;
    i ? sh.lineTo(Math.cos(a) * k, Math.sin(a) * k) : sh.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  return new THREE.ShapeGeometry(sh);
}

// 念力の光と粒に使う、ふちがぼけた丸の絵。全員で1枚を使い回す
let PSY_TEX = null;
function psyTexture() {
  if (PSY_TEX) return PSY_TEX;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.25)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  PSY_TEX = new THREE.CanvasTexture(cv);
  return PSY_TEX;
}

// 動かない部品を、親・材質・影の設定が同じものごとに1つの形へまとめ、描画の回数を減らす。
// 部品1つにつき、部品・輪郭線・影の3回描くので、小物の多いキャラでは差が大きい。
// 絵を貼った部品、透明な部品、左右反転した部品と、skip の中はまとめない。
// あとで表示や色を切りかえる部品には使えない
function mergeRigid(root, skip) {
  const sets = new Map();
  const plain = (m) => m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const base = (m) => [
    m.type,
    m.side,
    m.gradientMap?.uuid,
    m.emissive?.getHex(),
    m.opacity,
    m.depthWrite,
    m.depthTest,
    m.polygonOffset && `${m.polygonOffsetFactor},${m.polygonOffsetUnits}`,
  ];
  // トゥーンの材質は、色を頂点カラーに移して、色が違ってもまとめる。ほかの材質は、色も同じものだけをまとめる
  const keyOf = (m) =>
    (m.isMeshToonMaterial && !m.vertexColors && plain(m)
      ? ['vc', ...base(m)]
      : [...base(m), m.color?.getHex(), m.vertexColors, plain(m) ? '' : m.uuid]
    ).join('|');
  const walk = (o) => {
    if (o === skip) return;
    for (const c of [...o.children]) {
      walk(c);
      const m = c.material;
      if (
        !c.isMesh ||
        c.isSkinnedMesh ||
        c.isInstancedMesh ||
        c.children.length ||
        !m ||
        Array.isArray(m) ||
        m.map ||
        m.transparent
      ) {
        continue;
      }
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
      if (vc) {
        // 材質の色（リニア）を、すべての頂点の色にする
        const n = g0.attributes.position.count;
        const col = new Float32Array(n * 3);
        const cc = c.material.color;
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
    if (vc) {
      mat = a.material.clone();
      mat.color.set(0xffffff);
      mat.vertexColors = true;
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((c) => c.castShadow);
    mesh.receiveShadow = a.receiveShadow;
    mesh.renderOrder = a.renderOrder;
    for (const c of list) parent.remove(c);
    parent.add(mesh);
  }
}

// 動かない部品を、骨入りの体（SkinnedMesh）に取りこむ。部品がついていた骨だけに重み1をつけるので、動きは変わらない。
// 輪郭線のある部品は体の形に足し、体の輪郭線をそのまま使う。ない部品は、輪郭線なしのメッシュ1つにまとめる。
// 対象は、体と同じ設定の材質（トゥーン・不透明・絵なし）の部品だけ。skip の中（ラケット・ポニーテール）は取りこまない
function bakeRigid(root, outlineMat, skip) {
  const body = root.children.find((o) => o.isSkinnedMesh && o.material !== outlineMat && o.material.vertexColors);
  if (!body) return;
  const bodyLine = root.children.find(
    (o) => o.isSkinnedMesh && o.material === outlineMat && o.geometry === body.geometry,
  );
  const sk = body.skeleton;
  const bm = body.material;
  root.updateMatrixWorld(true);
  const plain = (m) => m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const ok = (m) =>
    m &&
    !Array.isArray(m) &&
    m.isMeshToonMaterial &&
    plain(m) &&
    !m.map &&
    !m.transparent &&
    m.opacity === 1 &&
    m.side === bm.side &&
    m.gradientMap === bm.gradientMap &&
    !m.polygonOffset &&
    m.depthWrite &&
    m.depthTest &&
    (!m.emissive || m.emissive.getHex() === 0);
  const lined = [];
  const bare = [];
  const drop = [];
  const rel = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const walk = (o, bone) => {
    if (skip.has(o)) return;
    for (const c of [...o.children]) {
      const b = c.isBone ? c : bone;
      walk(c, b);
      if (!c.isMesh || c.isSkinnedMesh || c.children.length || !b || !ok(c.material)) continue;
      const bi = sk.bones.indexOf(b);
      if (bi < 0) continue;
      // いまの骨から見た部品の位置を、体を骨に結びつけたとき（bind）の座標に直す
      rel
        .copy(body.bindMatrixInverse)
        .multiply(tmp.copy(sk.boneInverses[bi]).invert())
        .multiply(tmp.copy(b.matrixWorld).invert())
        .multiply(c.matrixWorld);
      if (rel.determinant() <= 0) continue;
      const lines = o.children.filter((s) => s !== c && s.geometry === c.geometry && s.material === outlineMat);
      (lines.length ? lined : bare).push({ c, bi, m: rel.clone() });
      drop.push(c, ...lines);
    }
  };
  walk(root, null);
  if (!lined.length && !bare.length) return;
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const build = (base, list) => {
    const P = [];
    const N = [];
    const Cc = [];
    const SI = [];
    const SW = [];
    const IX = [];
    if (base) {
      const a = base.attributes;
      P.push(...a.position.array);
      N.push(...a.normal.array);
      Cc.push(...a.color.array);
      SI.push(...a.skinIndex.array);
      SW.push(...a.skinWeight.array);
      IX.push(...base.index.array);
    }
    for (const { c, bi, m } of list) {
      const g = c.geometry;
      const pa = g.attributes.position;
      const na = g.attributes.normal;
      const ca = c.material.vertexColors ? g.attributes.color : null;
      const mc = c.material.color;
      const o = P.length / 3;
      nm.getNormalMatrix(m);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m);
        P.push(v.x, v.y, v.z);
        if (na) {
          v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
          N.push(v.x, v.y, v.z);
        } else N.push(0, 1, 0);
        Cc.push(mc.r * (ca ? ca.getX(i) : 1), mc.g * (ca ? ca.getY(i) : 1), mc.b * (ca ? ca.getZ(i) : 1));
        SI.push(bi, 0, 0, 0);
        SW.push(1, 0, 0, 0);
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

// キャラを1人作る。p はキャラの情報（js/characters.js の項目に、読みこんだモデルと利き手 hand を足したもの）。
// opts は確認用のページや顔写真で使う。feet は足を地面に止めるか（省略すると FEET_ON）、
// face: false で顔のシールなし、quirk: false でくせなし
export function createAvatar(p, opts = {}) {
  const S = STYLE;
  const M = makeMats(S);
  const toon = M.toon;
  const L = S.len * (p.height || 1); // 体の長さ
  const T = S.thick * (p.build || 1); // 体の太さと肩幅
  const HS = S.head; // 頭の大きさ
  // 利き手。左ききは -1 で、体ごと左右を反転する。ラケットは左手になり、動きも左右が逆になる
  const H = p.hand === 'L' ? -1 : 1;
  // 部品を1つ足す。line が true なら輪郭線と影もつける。鼻などの小さな部品は、影が見えないので false にする
  const rigid = (parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], line = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.castShadow = line;
    parent.add(m);
    if (line) addOutline(m, M.outline);
    return m;
  };
  const group = (parent, scale, pos = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.scale.setScalar(scale);
    g.position.set(...pos);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  // 向き（y）を最初に回す順番。傾き（x は前後、z は左右）は、体から見た方向にかかる
  root.rotation.order = 'YXZ';
  const bones = {};
  const rest = {};
  const ankleH = 0.06 * T;
  const MIX = p.mixamo || null; // 骨入りのモデル
  // おばけ（フワリ）。体は骨のないモデル（p.ghostModel）で、胴・腕・脚・手・足は作らない
  const GH = p.body === 'ghost';
  let blinkForce = null; // まばたきの固定。null なら自動
  for (const [n, parent, x, y, z] of DEF) {
    const b = new THREE.Bone();
    b.name = n;
    if (n === 'hips') b.position.set(0, (0.05 + 0.82) * L + ankleH, 0);
    else b.position.set(x * T, y * L, z);
    (parent ? bones[parent] : root).add(b);
    bones[n] = b;
  }
  if (GH) {
    // おばけの腕は見えない。ラケットが体の後ろに隠れず横に浮くように、肩を広く、腕を長くする
    const G = CONFIG.models.ghost;
    for (const s of ['r', 'l']) {
      bones[`${s}UA`].position.x *= G.shoulder;
      bones[`${s}LA`].position.y *= G.arm;
      bones[`${s}H`].position.y *= G.arm;
    }
  }
  root.updateMatrixWorld(true);
  // W は組み立てたときの骨の位置（ワールド座標）、rest は親から見た位置
  const W = {};
  for (const n of NAMES) {
    W[n] = new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld);
    rest[n] = bones[n].position.clone();
  }
  const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const C = (hex) => new THREE.Color(hex);
  const skin = C(p.skin);
  const shirt = C(p.shirt);
  const accent = C(p.accent);
  const bottoms = C(p.bottoms);
  const sock = C(0xffffff);
  const hy = W.hips.y;
  const ry = (y) => hy + (y - 0.93) * L; // 基準の体での高さを、この体での高さに直す

  const skeleton = new THREE.Skeleton(NAMES.map((n) => bones[n]));
  if (MIX) {
    /* 体は、ラケットを作ったあとに createMixamoBody で作る */
  } else {
    // 体（胴・首・腕・脚）は1つのメッシュにする。関節の近くの頂点には2つの骨の重みをつけ、滑らかに曲げる
    const acc = { pos: [], nor: [], col: [], si: [], sw: [], idx: [] };
    // 形を足す。wFn は頂点ごとの [骨1, 重み1, 骨2, 重み2]、cFn は頂点の色を返す
    const add = (geo, wFn, cFn) => {
      const pa = geo.attributes.position;
      const na = geo.attributes.normal;
      const base = acc.pos.length / 3;
      const v = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i);
        acc.pos.push(v.x, v.y, v.z);
        acc.nor.push(na.getX(i), na.getY(i), na.getZ(i));
        const [i0, w0, i1, w1] = wFn(v);
        acc.si.push(i0, i1, 0, 0);
        acc.sw.push(w0, w1, 0, 0);
        const c = cFn(v);
        acc.col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < geo.index.count; i++) acc.idx.push(base + geo.index.getX(i));
    };
    // A から B への筒。r0・r1 は両端の半径、iA はこの部分の骨、iB は先の骨、iP は根元の側の骨
    const tube = (A, B, r0, r1, iA, iB, iP, cFn) => {
      const dir = B.clone().sub(A);
      const len = dir.length();
      const g = new THREE.CylinderGeometry(r1 * T, r0 * T, len, 18, 16, true);
      g.translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
      g.translate(A.x, A.y, A.z);
      const tOf = (v) => v.clone().sub(A).dot(dir) / (len * len);
      add(
        g,
        (v) => {
          const t = tOf(v);
          const wEnd = smoothstep(0.72, 1.05, t);
          const wStart = iP !== undefined ? smoothstep(0.2, -0.05, t) * 0.5 : 0;
          if (wEnd > 0) return [iA, 1 - wEnd, iB, wEnd];
          if (wStart > 0) return [iA, 1 - wStart, iP, wStart];
          return [iA, 1, 0, 0];
        },
        (v) => cFn(tOf(v)),
      );
    };
    // 関節をふさぐ球
    const joint = (at, r, iA, iB, col) => {
      const g = new THREE.SphereGeometry(r * T, 16, 10);
      g.translate(at.x, at.y, at.z);
      add(
        g,
        () => [iA, 0.5, iB, 0.5],
        () => col,
      );
    };
    // 胴（腰から肩）。[半径, 高さ] を回転させた形を、前後に少しつぶす。色の境目がにじまないよう、境目のすぐ上と下に点を置く
    const prof = [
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
    const torso = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r * T, ry(y))),
      28,
    );
    torso.scale(1, 1, 0.72);
    const yS = W.spine.y;
    const yC = W.chest.y;
    const yPants = ry(0.92);
    const yLine0 = ry(1.2);
    const yLine1 = ry(1.245);
    if (!GH) {
      add(
        torso,
        (v) => {
          const y = v.y;
          if (y < yS - 0.05) return [I.hips, 1, 0, 0];
          if (y < yS + 0.05) {
            const w = smoothstep(yS - 0.05, yS + 0.05, y);
            return [I.hips, 1 - w, I.spine, w];
          }
          if (y < yC - 0.04) return [I.spine, 1, 0, 0];
          if (y < yC + 0.06) {
            const w = smoothstep(yC - 0.04, yC + 0.06, y);
            return [I.spine, 1 - w, I.chest, w];
          }
          return [I.chest, 1, 0, 0];
        },
        (v) => {
          if (v.y < yPants) return bottoms;
          return v.y > yLine0 && v.y < yLine1 ? accent : shirt;
        },
      );
    }
    if (!GH) {
      tube(
        new THREE.Vector3(0, ry(1.37), 0),
        new THREE.Vector3(0, W.head.y + 0.05 * HS, 0),
        0.055,
        0.05,
        I.neck,
        I.head,
        I.chest,
        () => skin,
      );
    }
    // 腕と脚の色。半そで、そで口の線、靴下
    const upperArm = (t) => (t < 0.38 ? shirt : t < 0.43 ? accent : skin);
    const foreArm = () => skin;
    const thigh = (t) => (!p.skirt && t < 0.3 ? bottoms : skin);
    const shin = (t) => (t > 0.8 ? sock : skin);
    for (const s of ['r', 'l']) {
      if (GH) continue; // おばけには腕と脚がない
      tube(W[`${s}UA`], W[`${s}LA`], 0.05, 0.042, I[`${s}UA`], I[`${s}LA`], I.chest, upperArm);
      tube(W[`${s}LA`], W[`${s}H`], 0.041, 0.033, I[`${s}LA`], I[`${s}H`], undefined, foreArm);
      joint(W[`${s}UA`], 0.054, I.chest, I[`${s}UA`], shirt);
      joint(W[`${s}LA`], 0.042, I[`${s}UA`], I[`${s}LA`], skin);
      tube(W[`${s}UL`], W[`${s}LL`], 0.078, 0.058, I[`${s}UL`], I[`${s}LL`], I.hips, thigh);
      tube(W[`${s}LL`], W[`${s}F`], 0.056, 0.038, I[`${s}LL`], I[`${s}F`], undefined, shin);
      joint(W[`${s}LL`], 0.058, I[`${s}UL`], I[`${s}LL`], skin);
    }
    if (acc.idx.length) {
      // おばけは部品がないので作らない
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

  // 頭・顔・髪。まとめて頭の大きさ（HS）にする
  const skinMat = toon(p.skin);
  const accMat = toon(p.accent);
  const head = group(bones.head, HS);
  const hc = [0, 0.15, 0];
  const hs = [1, 1.04, 0.96];
  if (!MIX && !GH) rigid(head, new THREE.SphereGeometry(HEAD_R, 32, 20), skinMat, hc, hs);
  const FW = 320;
  const FH = 200;
  const cv = document.createElement('canvas');
  cv.width = FW;
  cv.height = FH;
  const fctx = cv.getContext('2d');
  const ftex = new THREE.CanvasTexture(cv);
  ftex.colorSpace = THREE.SRGBColorSpace;
  if (!MIX && !GH) {
    // 表情の絵。骨入りのモデルとおばけは、モデルの絵に顔が描いてある
    rigid(
      head,
      new THREE.SphereGeometry(HEAD_R * 1.012, 32, 20, Math.PI * 1.13, Math.PI * 0.74, Math.PI * 0.3, Math.PI * 0.45),
      new THREE.MeshToonMaterial({ map: ftex, gradientMap: M.grad, transparent: true, depthWrite: false }),
      hc,
      hs,
      [0, 0, 0],
      false,
    );
  }
  let tail = null;
  // 鼻・耳・髪・手・靴・小物。骨入りのモデルには、もとから含まれている
  if (!MIX) {
    // 顔のまわりだけ別の色にする（ゴリラなど）
    if (p.faceSkin) {
      rigid(
        head,
        new THREE.SphereGeometry(HEAD_R * 1.006, 32, 20, Math.PI * 1.14, Math.PI * 0.72, Math.PI * 0.33, Math.PI * 0.5),
        toon(p.faceSkin),
        hc,
        hs,
        [0, 0, 0],
        false,
      );
    }
    if (p.nose !== false) {
      rigid(
        head,
        new THREE.SphereGeometry(0.022, 10, 8),
        typeof p.nose === 'number' ? toon(p.nose) : skinMat,
        [0, 0.095, -0.176],
        [1, 0.9, 1],
        [0, 0, 0],
        false,
      );
    }
    if (p.ears !== false) {
      for (const s of [-1, 1]) {
        rigid(head, new THREE.SphereGeometry(0.042, 12, 8), skinMat, [s * HEAD_R * 0.98, 0.15, 0.01], [0.6, 1, 0.9]);
      }
    }
    // 髪。根元の色 hair から、毛先の色 hair2 へ変わる
    const hc1 = C(p.hair);
    const hc2 = C(p.hair2 ?? p.hair);
    const hairV = toon(0xffffff, { vertexColors: true });
    // 髪の部品を1つ足す。tip は頂点の位置を受けとり、根元で 0、毛先で 1 を返す
    const piece = (geo, pos, scale = [1, 1, 1], rot = [0, 0, 0], tip = () => 0, line = true, parent = head) => {
      const pa = geo.attributes.position;
      const col = new Float32Array(pa.count * 3);
      const v = new THREE.Vector3();
      const c = new THREE.Color();
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i);
        c.copy(hc1).lerp(hc2, clamp(tip(v), 0, 1));
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return rigid(parent, geo, hairV, pos, scale, rot, line);
    };
    const hairCap = (tl) =>
      piece(
        new THREE.SphereGeometry(HEAD_R * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI * tl),
        [0, 0.165, 0.012],
        [1, 1.04, 0.98],
      );
    const backHair = (t0, tl) =>
      piece(
        new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * t0, Math.PI * tl),
        [0, 0.15, 0.01],
        [1, 1.04, 0.98],
        [0, 0, 0],
        (v) => smoothstep(0, -0.12, v.y),
        false,
      );
    const coneTip = (h) => (v) => smoothstep(-0.1 * h, 0.5 * h, v.y);
    const spikeAt = (dir, r, h, out = 0.95) => {
      // 頭から外向きに生えるとげ
      const d = new THREE.Vector3(...dir).normalize();
      const e = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d),
      );
      piece(
        new THREE.ConeGeometry(r, h, 10),
        [
          d.x * (HEAD_R * out + h * 0.4),
          0.15 + d.y * (HEAD_R * out + h * 0.4) * 1.04,
          d.z * (HEAD_R * out + h * 0.4) * 0.98,
        ],
        [1, 1, 1],
        [e.x, e.y, e.z],
        coneTip(h),
      );
    };
    const bangs = (yTop, drop) => {
      for (const x of [-0.105, -0.035, 0.035, 0.105]) {
        piece(
          new THREE.SphereGeometry(0.066, 14, 10),
          [x, yTop - Math.abs(x) * drop, -0.155],
          [1, 0.55, 0.5],
          [0, 0, -x * 2],
          () => 0,
          false,
        );
      }
    };
    const sideburns = () => {
      for (const s of [-1, 1]) {
        piece(
          new THREE.SphereGeometry(0.06, 12, 10),
          [s * 0.172, 0.13, -0.035],
          [0.55, 1.35, 0.8],
          [0, 0, 0],
          () => 0,
          false,
        );
      }
    };
    const hs2 = p.hairStyle;
    if (hs2 === 'none') {
      // 髪なし（恐竜・ロボ・ゴリラなど）。頭の小物は addExtras で作る
    } else if (hs2 === 'spiky') {
      // 短く立てた髪
      hairCap(0.47);
      [
        [0, 0.36, 0.02, 0, 0],
        [0.08, 0.34, 0.03, 0, -0.5],
        [-0.08, 0.34, 0.03, 0, 0.5],
        [0.04, 0.33, 0.1, 0.6, -0.3],
        [-0.04, 0.33, 0.1, 0.6, 0.3],
        [0, 0.32, -0.08, -0.5, 0],
        [0.12, 0.28, -0.04, -0.2, -0.9],
        [-0.12, 0.28, -0.04, -0.2, 0.9],
      ].forEach(([x, y, z, rx, rz]) =>
        piece(new THREE.ConeGeometry(0.05, 0.13, 10), [x, y, z], [1, 1, 1], [rx, 0, rz], coneTip(0.13)),
      );
      piece(
        new THREE.SphereGeometry(HEAD_R * 1.05, 24, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * 0.28),
        [0, 0.15, 0.01],
        [1, 1.04, 0.98],
        [0, 0, 0],
        () => 0,
        false,
      );
    } else if (hs2 === 'spikyXL') {
      // 大きなとげを放射状に
      hairCap(0.46);
      [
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
      ].forEach((d) => spikeAt(d, 0.058, 0.18));
      // 前髪
      for (const d of [
        [0.3, 0.45, -0.85],
        [-0.3, 0.45, -0.85],
      ]) {
        spikeAt(d, 0.045, 0.12, 1.02);
      }
      backHair(0.45, 0.3);
      sideburns();
    } else if (hs2 === 'wolf') {
      // ウルフカット。襟足と横に、下向きの房を段にして並べる
      hairCap(0.5);
      backHair(0.45, 0.36);
      [
        [-0.1, 0.03, 0.15, 0.25],
        [0, 0.0, 0.17, 0],
        [0.1, 0.03, 0.15, -0.25],
        [-0.17, 0.06, 0.05, 0.35],
        [0.17, 0.06, 0.05, -0.35],
        [-0.15, 0.04, 0.11, 0.3],
        [0.15, 0.04, 0.11, -0.3],
      ].forEach(([x, y, z, rz]) =>
        piece(
          new THREE.ConeGeometry(0.05, 0.17, 10),
          [x, y, z],
          [1, 1, 1],
          [Math.PI - (z > 0.12 ? 0.35 : 0), 0, rz],
          coneTip(0.17),
        ),
      );
      [
        [-0.11, 0.255, 0.35],
        [-0.04, 0.265, 0.12],
        [0.04, 0.262, -0.1],
        [0.11, 0.25, -0.35],
      ].forEach(([x, y, rz]) =>
        piece(
          new THREE.ConeGeometry(0.045, 0.14, 10),
          [x, y, -0.165],
          [1.35, 1, 0.6],
          [Math.PI + 0.3, 0, rz],
          (v) => smoothstep(0.25 * 0.14, 0.5 * 0.14, v.y),
          false,
        ),
      );
      sideburns();
    } else if (hs2 === 'perm') {
      // ゆるいパーマ。小さな玉を頭のまわりに並べる
      hairCap(0.5);
      for (let i = 0; i < 30; i++) {
        const yv = 1 - (i / 29) * 1.25;
        const r = Math.sqrt(Math.max(0, 1 - yv * yv));
        const a = i * 2.399;
        const d = [Math.cos(a) * r, yv, Math.sin(a) * r];
        if (d[1] < -0.25 || (d[2] < -0.35 && d[1] < 0.55)) continue; // 顔の前と下は空けておく
        const pos = [d[0] * HEAD_R * 1.08, 0.15 + d[1] * HEAD_R * 1.1, d[2] * HEAD_R * 1.05];
        piece(new THREE.SphereGeometry(0.058, 12, 9), pos, [1, 1, 1], [0, 0, 0], () => smoothstep(0.22, 0.02, pos[1]));
      }
      bangs(0.28, 0.3);
    } else if (hs2 === 'bob') {
      // ボブ。あごの近くまでの丸い髪
      hairCap(0.55);
      piece(
        new THREE.SphereGeometry(HEAD_R * 1.08, 24, 14, 0, Math.PI, Math.PI * 0.4, Math.PI * 0.42),
        [0, 0.15, 0.012],
        [1.02, 1.04, 1],
        [0, 0, 0],
        () => 0,
        false,
      );
      for (const s of [-1, 1]) piece(new THREE.SphereGeometry(0.075, 14, 10), [s * 0.17, 0.08, 0.02], [0.7, 1.45, 1.1]);
      for (const x of [-0.11, -0.055, 0, 0.055, 0.11]) {
        piece(new THREE.SphereGeometry(0.06, 12, 8), [x, 0.27, -0.16], [1, 0.62, 0.45], [0, 0, 0], () => 0, false);
      }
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
        [
          [0.075, 0, -0.03, 0.06],
          [0.07, 0, -0.1, 0.1],
          [0.06, 0, -0.19, 0.115],
          [0.045, 0, -0.27, 0.11],
        ].forEach(([r, x, y, z], i) =>
          piece(new THREE.SphereGeometry(r, 14, 10), [x, y, z], [1, 1.25, 1], [0, 0, 0], () => i / 3, true, tail),
        );
      } else {
        // はねた髪
        piece(
          new THREE.SphereGeometry(0.05, 10, 8),
          [0.03, 0.36, 0.02],
          [0.8, 1.3, 0.8],
          [0.3, 0, -0.4],
          () => 0,
          false,
        );
      }
    }
    if (p.headband) {
      rigid(
        head,
        new THREE.TorusGeometry(HEAD_R * 1.04, 0.016, 8, 32),
        toon(p.headband),
        [0, 0.22, -0.005],
        [1, 1, 0.94],
        [Math.PI / 2 - 0.25, 0, 0],
        false,
      );
    }
    if (p.visor) {
      const vm = toon(p.visor);
      // 髪がないときは、頭に沿うように小さく低くする。同じ大きさだと、浮いた輪に見える
      const bald = hs2 === 'none';
      rigid(
        head,
        new THREE.TorusGeometry(HEAD_R * (bald ? 0.99 : 1.08), bald ? 0.02 : 0.014, 8, 32),
        vm,
        [0, bald ? 0.21 : 0.235, 0],
        [1, 1, 0.95],
        [Math.PI / 2 - 0.15, 0, 0],
        false,
      );
      rigid(
        head,
        new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24, 1, false, Math.PI / 2, Math.PI),
        vm,
        [0, 0.27, -0.15],
        [1, 1, 0.75],
        [-0.25, 0, 0],
      );
    }
    // 手・靴・リストバンド・襟・スカート・小物
    for (const s of ['r', 'l']) {
      if (GH) continue; // おばけには手と靴がない
      const sx = s === 'r' ? 1 : -1;
      const hand = group(bones[`${s}H`], T);
      rigid(hand, new THREE.SphereGeometry(0.046, 14, 10), skinMat, [0, -0.045, 0], [0.75, 1.1, 0.55]);
      rigid(
        hand,
        new THREE.SphereGeometry(0.018, 8, 6),
        skinMat,
        [-sx * 0.028, -0.03, -0.022],
        [1, 1.4, 1],
        [0, 0, 0],
        false,
      );
      const foot = group(bones[`${s}F`], T);
      const shoeMat = toon(p.shoes);
      const acc2 = toon(p.shoeAccent);
      rigid(
        foot,
        new THREE.CapsuleGeometry(0.046, 0.13, 4, 12),
        shoeMat,
        [0, -0.012, -0.045],
        [1.05, 0.75, 1],
        [Math.PI / 2, 0, 0],
      );
      rigid(
        foot,
        new THREE.CapsuleGeometry(0.044, 0.13, 4, 12),
        toon(0x3a3f4a),
        [0, -0.04, -0.045],
        [1.1, 0.3, 1.04],
        [Math.PI / 2, 0, 0],
        false,
      );
      rigid(
        foot,
        new THREE.CapsuleGeometry(0.012, 0.08, 4, 8),
        acc2,
        [sx * 0.046, -0.005, -0.04],
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
        false,
      );
    }
    if (!GH) {
      rigid(
        group(bones.rLA, T),
        new THREE.TorusGeometry(0.039, 0.014, 8, 18),
        toon(p.band),
        [0, (-0.2 * L) / T, 0],
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
        false,
      );
    }
    const chestG = group(bones.chest, T);
    const yN = (0.2 * L) / T;
    const front = -0.168 * 0.72 - 0.004;
    if (!GH) {
      rigid(
        chestG,
        new THREE.TorusGeometry(0.068, 0.016, 8, 20),
        accMat,
        [0, yN, 0],
        [1, 0.8, 1],
        [Math.PI / 2, 0, 0],
        false,
      );
    }
    if (p.skirt) {
      rigid(
        bones.hips,
        new THREE.CylinderGeometry(0.155 * T, 0.23 * T, 0.2 * L, 24, 1, true),
        toon(p.bottoms, { side: THREE.DoubleSide }),
        [0, -0.09 * L, 0],
        [1, 1, 0.8],
      );
    }
    addExtras();

    // 小物（js/characters.js の extras）。頭の小物は head に、体の小物は骨のグループにつける。
    // head の中では、頭の中心が [0, 0.15, 0]、半径が HEAD_R
    function addExtras() {
      const ex = new Set(p.extras || []);
      if (!ex.size) return;
      const up = new THREE.Vector3(0, 1, 0);
      // 頭の表面の dir の方向に、外向きに立てて置く位置と回転。out は中心からの距離（頭の半径の何倍か）
      const onHead = (dir, out = 1) => {
        const d = new THREE.Vector3(...dir).normalize();
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
        return [
          [d.x * HEAD_R * out, 0.15 + d.y * HEAD_R * out * 1.04, d.z * HEAD_R * out * 0.96],
          [e.x, e.y, e.z],
        ];
      };
      if (ex.has('bandTails') && p.headband) {
        // 鉢巻きの結び目と、後ろに流れる2本の帯
        const bm = toon(p.headband);
        rigid(head, new THREE.SphereGeometry(0.032, 10, 8), bm, [0, 0.262, 0.19], [1.3, 0.9, 0.8], [0, 0, 0], false);
        for (const s of [-1, 1]) {
          rigid(
            head,
            new THREE.BoxGeometry(0.05, 0.22, 0.012),
            bm,
            [s * 0.05, 0.17, 0.255],
            [1, 1, 1],
            [-0.6, 0, s * 0.35],
          );
        }
      }
      if (ex.has('scarf')) {
        // マフラー。後ろに短い端が出る
        const sm = toon(p.scarf ?? p.accent);
        rigid(
          chestG,
          new THREE.TorusGeometry(0.082, 0.034, 10, 22),
          sm,
          [0, yN - 0.01, 0.005],
          [1, 1, 0.9],
          [Math.PI / 2, 0, 0],
        );
        rigid(chestG, new THREE.BoxGeometry(0.06, 0.16, 0.02), sm, [0.04, yN - 0.09, 0.1], [1, 1, 1], [-0.35, 0, 0.2]);
      }
      if (ex.has('tail') && p.tail) {
        // しっぽ。太ければ円すい（恐竜）、細ければ曲がった管（猫）
        const t = p.tail;
        const hipG = group(bones.hips, T);
        const tm = toon(t.color);
        if (t.r >= 0.08) {
          const a = Math.atan2(t.len, -t.up * t.len); // 後ろへ、少し下へ
          rigid(
            hipG,
            new THREE.ConeGeometry(t.r, t.len, 14),
            tm,
            [0, -0.04 + t.up * t.len * 0.5, 0.1 + t.len * 0.45],
            [1, 1, 0.85],
            [a, 0, 0],
          );
        } else {
          const pts = [
            [0, -0.03, 0.1],
            [0, -0.06, 0.2],
            [0, 0.02 + t.up * 0.08, 0.27],
            [0, 0.1 + t.up * 0.18, 0.26],
          ].map((q) => new THREE.Vector3(...q).multiplyScalar(t.len / 0.36));
          pts[0].set(0, -0.03, 0.1);
          rigid(hipG, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, t.r, 8), tm);
          rigid(
            hipG,
            new THREE.SphereGeometry(t.r * 1.25, 10, 8),
            toon(t.color2 ?? t.color),
            pts[3].toArray(),
            [1, 1.3, 1],
          );
        }
      }
      if (ex.has('backSpikes')) {
        // 恐竜の丸いとげ。頭の後ろから背中まで
        const km = toon(p.spikes ?? p.accent);
        for (const [d, r, h] of [
          [[0, 1, 0.2], 0.05, 0.09],
          [[0, 0.75, 0.66], 0.05, 0.09],
          [[0, 0.3, 0.95], 0.045, 0.08],
        ]) {
          const [pos, rot] = onHead(d, 0.97 + h * 2);
          rigid(head, new THREE.ConeGeometry(r, h, 10), km, pos, [1, 1, 0.55], rot);
        }
        const cg = group(bones.chest, T);
        const sg = group(bones.spine, T);
        for (const [g, y, z] of [
          [cg, yN * 0.72, 0.13],
          [cg, yN * 0.3, 0.15],
          [sg, 0.06, 0.15],
        ]) {
          rigid(g, new THREE.ConeGeometry(0.04, 0.08, 10), km, [0, y, z], [1, 1, 0.55], [Math.PI / 2 - 0.25, 0, 0]);
        }
      }
      if (ex.has('robotHead')) {
        // ロボの耳（丸い板）と、頭の上のアンテナ
        const em = toon(p.accent);
        const lm = toon(0xffffff);
        for (const s of [-1, 1]) {
          rigid(
            head,
            new THREE.CylinderGeometry(0.065, 0.065, 0.05, 22),
            em,
            [s * HEAD_R * 0.98, 0.15, 0.01],
            [1, 1, 1],
            [0, 0, Math.PI / 2],
          );
          rigid(
            head,
            new THREE.CylinderGeometry(0.035, 0.035, 0.056, 16),
            lm,
            [s * HEAD_R * 0.98, 0.15, 0.01],
            [1, 1, 1],
            [0, 0, Math.PI / 2],
            false,
          );
        }
        rigid(head, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), em, [0, 0.39, 0.02], [1, 1, 1], [0, 0, 0], false);
        rigid(
          head,
          new THREE.SphereGeometry(0.026, 12, 8),
          new THREE.MeshBasicMaterial({ color: 0xff5a6a }),
          [0, 0.445, 0.02],
        );
      }
      // 胸の星
      if (ex.has('chestStar')) {
        rigid(
          chestG,
          starGeo(0.075, 0.032),
          toon(p.accent, { side: THREE.DoubleSide }),
          [0, yN - 0.13, front - 0.012],
          [1, 1, 1],
          [0, Math.PI, 0],
          false,
        );
      }
    }
  }

  // ---------- ラケット ----------

  // 右手の骨につける。グリップ・フレーム・ガットからなる
  const racket = new THREE.Group();
  racket.rotation.y = Math.PI / 2;
  bones.rH.add(racket);
  // キャラやギアの色をかける材質
  const rkTint = [];
  // ラケットの頭の中心の y と、高さの半分（m）
  let rkHead = { cy: -0.46, b: 0.143 };
  const stringMat = () =>
    new THREE.MeshBasicMaterial({ map: racketStrings(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  if (RACKET_GLB) {
    // GLB のラケット。白いフレームにキャラの色をかける。黒いグリップは、色をかけても黒いまま。ガットは別に足す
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
    // a と b は頭の横と縦の半径（m）、k はそのうちガットを張る割合
    const h = head || { cy: -0.415, a: 0.154, b: 0.185, k: 0.9 };
    rkHead = h;
    rigid(
      racket,
      new THREE.CircleGeometry(1, 28),
      stringMat(),
      [0, h.cy, 0],
      [h.a * h.k, h.b * h.k, 1],
      [0, 0, 0],
      false,
    );
  } else {
    // 手づくりのラケット（GLB がないとき）
    rigid(racket, new THREE.CylinderGeometry(0.017, 0.016, 0.2, 10), toon(0x2b2b33), [0, -0.12, 0]);
    const rkM = toon(p.racket);
    rkTint.push(rkM);
    for (const s of [-1, 1]) {
      rigid(
        racket,
        new THREE.CylinderGeometry(0.009, 0.009, 0.13, 6),
        rkM,
        [s * 0.03, -0.27, 0],
        [1, 1, 1],
        [0, 0, s * 0.3],
        false,
      );
    }
    rigid(racket, new THREE.TorusGeometry(0.112, 0.012, 8, 32), rkM, [0, -0.46, 0], [1, 1.28, 1]);
    rigid(racket, new THREE.CircleGeometry(0.108, 28), stringMat(), [0, -0.46, 0], [1, 1.28, 1], [0, 0, 0], false);
  }

  // ラケットの位置を知るための目印。先 tipS とのど throatS の間に、光の帯（js/effects.js）を出す。
  // 芯 sweetS は、IK で腕を伸ばすときにボールへ合わせる点
  const tipS = new THREE.Object3D();
  const throatS = new THREE.Object3D();
  const sweetS = new THREE.Object3D();
  tipS.position.set(0, rkHead.cy - rkHead.b, 0);
  throatS.position.set(0, rkHead.cy + rkHead.b * 0.6, 0);
  sweetS.position.set(0, rkHead.cy, 0);
  racket.add(tipS, throatS, sweetS);
  // 頭の大きいキャラなので、本物の割合だとラケットが小さく見える。グリップを中心に大きくする
  racket.scale.setScalar(CONFIG.anim.racketScale);

  // 手づくりの体は部品が多いので、体に取りこむか、まとめて、描画の回数を減らす
  if (!MIX) {
    bakeRigid(root, M.outline, new Set([racket, tail].filter(Boolean)));
    mergeRigid(root, racket);
  }

  // おばけの体。胸の骨につけ、すそを地面から浮かせる。上下の揺れは update で足す。モデルを読めなかったときは、布をかぶった形を作る
  let ghostBody = null;
  let ghostY = 0;
  let ghostT = 0;
  let ghostEye = 0;
  const ghostMats = [];
  if (GH) {
    const G = CONFIG.models.ghost;
    ghostBody = new THREE.Group();
    if (p.ghostModel) {
      const { gltf, info } = p.ghostModel;
      const sc = gltf.scene.clone(true);
      const mats = new Map();
      ghostEye = 0.55 * (info.height || 1);
      sc.traverse((o) => {
        if (!o.isMesh) return;
        if (!mats.has(o.material)) {
          mats.set(
            o.material,
            bodyMaterial({ map: o.material.map || null, normalMap: o.material.normalMap || null }, p.modelId),
          );
        }
        o.material = mats.get(o.material);
        o.castShadow = true;
      });
      // モデルの正面 +Z を、キャラの正面 -Z に合わせる
      ghostBody.rotation.y = Math.PI;
      ghostBody.scale.setScalar(G.height / (info.height || 1));
      ghostBody.add(sc);
      ghostMats.push(...mats.values());
    } else {
      ghostEye = 0.55 * G.height;
      const prof = [
        [0.001, 1],
        [0.2, 0.97],
        [0.33, 0.86],
        [0.38, 0.7],
        [0.4, 0.45],
        [0.46, 0.15],
        [0.5, 0.02],
        [0.44, 0.0],
      ].map(([r, y]) => new THREE.Vector2(r * G.height * 0.75, y * G.height));
      const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), toon(p.shirt, { side: THREE.DoubleSide }));
      m.castShadow = true;
      ghostBody.add(m);
      ghostMats.push(m.material);
    }
    bones.chest.add(ghostBody);
    ghostY = G.float - W.chest.y; // 胸の骨から見た、すその高さ
    ghostBody.position.set(0, ghostY, G.dz || 0);
  }
  // おばけの念力。腕の代わりに、ラケットが浮いて動く。
  // ラケットとグリップが光り、体からグリップへ光の粒が流れ、ラケットの頭のまわりを粒が回る。振るときは強く光り、体も少し光る
  let psy = null;
  if (GH) {
    const P = CONFIG.models.ghost.psy;
    const col = new THREE.Color(P.color);
    const tex = psyTexture();
    const rs = CONFIG.anim.racketScale;
    // ラケットにつける光。ラケットの拡大率で割って、size を m のままにする
    const spr = (size, y) => {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          color: col,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      m.scale.setScalar(size / rs);
      m.position.set(0, y, 0);
      racket.add(m);
      return m;
    };
    // 光らせるフレームの材質。キャラごとに別の材質なので、ほかのキャラには影響しない
    const rkMats = [];
    racket.traverse((o) => {
      if (o.isMesh && o.material.emissive) rkMats.push(o.material);
    });
    const aura = spr(P.glow, rkHead.cy);
    const grip = spr(0.26, 0);
    // 体からグリップへ流れる粒と、ラケットの頭のまわりを回る4つ
    const n = P.dots + 4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 1,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('uniform float size;', 'uniform float size;\nattribute float aSize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    };
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    root.add(pts);
    psy = {
      P,
      col,
      aura,
      grip,
      pts,
      n,
      rkMats,
      dotC: col.clone().lerp(new THREE.Color(0xffffff), 0.35),
      k: P.idle,
      t: 0,
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      v: new THREE.Vector3(),
      tc: new THREE.Color(),
    };
  }
  // 念力の光と粒を dt 秒進める
  function psyStep(dt) {
    const s = psy;
    const P = s.P;
    s.t += dt;
    const want = act?.def.rk || act?.def.pre ? 1 : P.idle; // 振るときは強く光る
    s.k += (want - s.k) * (dt > 0 ? Math.min(1, dt * 8) : 0);
    const k = s.k;
    const pulse = 0.85 + 0.15 * Math.sin(s.t * 5.3);
    s.aura.material.opacity = (0.5 + 0.5 * k) * pulse;
    s.aura.scale.setScalar((P.glow / CONFIG.anim.racketScale) * (0.9 + 0.35 * k));
    s.grip.material.opacity = 0.6 + 0.4 * k;
    for (const m of s.rkMats) {
      m.emissive.copy(s.col);
      m.emissiveIntensity = (P.racket + (1 - P.racket) * k) * 0.6 * pulse;
    }
    // 待つときはラケットをゆっくり揺らす。振るときは、打つ位置がずれないように止める
    const f = 1 - k;
    racket.position.set(0, 0.03 * f * Math.sin(s.t * 2.1), 0.02 * f * Math.sin(s.t * 1.6));
    racket.rotation.z = 0.1 * f * Math.sin(s.t * 1.3);
    for (const m of ghostMats) {
      if (m.emissive) {
        m.emissive.copy(s.col);
        m.emissiveIntensity = ((P.body * Math.max(0, k - P.idle)) / (1 - P.idle)) * pulse;
      }
    }
    // 粒の位置（root の中の座標）
    root.updateMatrixWorld(true);
    const pos = s.pts.geometry.attributes.position;
    const colA = s.pts.geometry.attributes.color;
    const size = s.pts.geometry.attributes.aSize;
    ghostBody.localToWorld(s.a.set(0, ghostEye, 0));
    root.worldToLocal(s.a); // 目の高さ。体の中心
    racket.getWorldPosition(s.b);
    root.worldToLocal(s.b); // グリップ（見えない手）
    // 粒は体の中からではなく、体の端から出す
    s.v.subVectors(s.b, s.a);
    s.v.y = 0;
    const out = Math.min(P.from * CONFIG.models.ghost.height, s.v.length() * 0.7);
    if (s.v.lengthSq() > 1e-6) s.a.addScaledVector(s.v.normalize(), out);
    for (let i = 0; i < P.dots; i++) {
      const u = (s.t * P.speed + i / P.dots) % 1;
      const w = Math.sin(Math.PI * u);
      s.v.lerpVectors(s.a, s.b, u);
      s.v.y += 0.1 * w + 0.025 * Math.sin(u * 11 + s.t * 7);
      pos.setXYZ(i, s.v.x, s.v.y, s.v.z);
      s.tc.copy(s.dotC).multiplyScalar(w * (0.55 + 0.45 * k));
      colA.setXYZ(i, s.tc.r, s.tc.g, s.tc.b);
      size.setX(i, P.dot * (1 + 0.6 * k));
    }
    for (let j = 0; j < 4; j++) {
      // ラケットの頭のまわりを回る粒
      const ang = s.t * (3 + 3 * k) + (j * Math.PI) / 2;
      const R = rkHead.b * 1.35;
      racket.localToWorld(s.c.set(Math.cos(ang) * R * 0.85, rkHead.cy + Math.sin(ang) * R, 0));
      root.worldToLocal(s.c);
      const i = P.dots + j;
      pos.setXYZ(i, s.c.x, s.c.y, s.c.z);
      s.tc.copy(s.dotC).multiplyScalar(0.6 + 0.4 * k);
      colA.setXYZ(i, s.tc.r, s.tc.g, s.tc.b);
      size.setX(i, P.dot * (0.8 + 0.4 * k));
    }
    pos.needsUpdate = colA.needsUpdate = size.needsUpdate = true;
  }

  // 骨入りのモデル。手づくりの骨の動きをモデルの骨へ写し、ラケットはモデルの右手に持たせる
  const mix = MIX
    ? createMixamoBody(MIX, root, bones, {
        height: CONFIG.models.charHeight * (p.height || 1),
        blend: CONFIG.models.charBlend,
        grip: CONFIG.models.grip,
        look: p.modelId,
      })
    : null;
  if (mix) mix.holdRacket(racket);
  const feet = (opts.feet ?? FEET_ON) && mix ? createFeet(mix, root) : null; // 足を地面に止める
  const faceS = opts.face !== false && mix ? createFace(MIX, mix) : null; // 表情のシール
  const FEET = !!feet;
  const FT = CONFIG.anim.feet;
  // マイせんしゅのパーツ。先に読みこんだ（js/game/my-player.js）パーツだけがつく
  if (mix && p.myParts) createMyParts(mix.holder, CONFIG.my.bodies[p.myBody])?.set(p.myParts);
  // ラケットの元の拡大率。モデルの手の骨につけると、骨の拡大率に合わせて変わる。ギアの size は、この値に掛ける
  const rkBase = racket.scale.x;
  // ボールが当たったときのラケットの震え（CONFIG.hitFeel）。面の横の軸で小さく回し、だんだん弱める。
  // 当たった瞬間が一番大きいので、ヒットストップの間は、しなった形で止まって見える。おばけは念力で動かすので使わない
  const rkQ0 = racket.quaternion.clone();
  const flexS = { a: 0, t: 0 };
  const flexQ = new THREE.Quaternion();
  const FLEX_AX = new THREE.Vector3(1, 0, 0);
  function flexStep(dt) {
    if (flexS.a <= 0) return;
    const HF = CONFIG.hitFeel;
    const k = Math.exp(-(flexS.t += dt) / HF.flexDecay);
    if (k < 0.03) {
      flexS.a = 0;
      racket.quaternion.copy(rkQ0);
      return;
    }
    racket.quaternion
      .copy(rkQ0)
      .multiply(flexQ.setFromAxisAngle(FLEX_AX, flexS.a * k * Math.cos(Math.PI * 2 * HF.flexHz * flexS.t)));
  }
  // 靴のはきかえ（js/shoes.js）。最初にギアの靴をはくときに作る。null なら、はきかえられないキャラ
  let shoes;
  // おばけの靴。足がないので、すその下に2つ浮かべる。胸の骨につけて、体と一緒に動かす。
  // gs は { id, g（左右の靴）, y0 }。読みこみ中は g が null で、wait に Promise が入る。
  // gsWant は最後に頼まれた靴。読みこみ中に別の靴へ変わったら、古い方は捨てる
  let gs = null;
  let gsWant = null;
  let gsT = 0;
  let gsPh = 0;
  function ghostShoes(sd) {
    const id = sd?.model ? sd.name : null;
    if (id === gsWant) return gs?.wait || Promise.resolve();
    gsWant = id;
    if (gs?.g) gs.g.removeFromParent();
    gs = null;
    if (!id) return Promise.resolve();
    const G = CONFIG.models.ghost;
    const Sh = G.shoe;
    const wait = floatShoes(sd, Sh.len, Sh.x).then((g) => {
      if (gsWant !== id || !g) return;
      g.rotation.y = Math.PI; // つま先の +z を正面 -z に
      g.position.set(0, ghostY - Sh.y - Sh.len * 0.75, G.dz || 0);
      bones.chest.add(g);
      gs = { id, g, y0: g.position.y };
    });
    gs = { id, g: null, wait };
    return wait;
  }
  // IK で動かす腕の骨（肩・ひじ・手首）。骨入りのモデルなら、モデルの骨を使う
  const armChain = mix?.armChain || [bones.rUA, bones.rLA, bones.rH];
  const ikSaved = armChain.map(() => new THREE.Quaternion());
  // ラケットを持たない腕。待つ構えで、ラケットののどに手を添える
  const offChain = mix?.offChain || [bones.lUA, bones.lLA, bones.lH];
  const offEff = mix?.offEff || bones.lH;
  const offSaved = offChain.map(() => new THREE.Quaternion());

  // ---------- 動き ----------
  // 移動の状態。js/mixamo.js が動きの切りかえに使う。a は走る動きの強さ、step は横歩きと後ろ歩きの強さ（0〜1）、
  // speed は速さ（m/s）、ts は走る動きの再生速度（undefined なら js/mixamo.js が決める）
  const loco = { a: 0, back: false, speed: 0, step: 0 };
  let runPhase = 0;
  let stepPhase = 0;
  // いまの動き。def は動きの中身で、2種類ある。
  //   打つ動き      pre（ため）と post（前への振り）に分かれ、当たる時刻に合わせて切りかわる
  //   ほかの動き    keys を最初から最後まで通す
  // t は始めてからの秒数、cAt は当たる姿勢になる時刻（null ならまだためている）、hitAt は当たった時刻（0 ならまだ）、
  // aim は当たる位置、ikW は腕をボールへ伸ばす強さ、last は直前のポーズ
  let act = null;
  let blinkT = 2;
  let blinkOn = 0;
  let faceOverride = null;
  let faceTimer = 0;
  // 跳んでからの秒数（0.6 で着地し、0.8 で元の形に戻る）と、高さ（m）
  let jumpT = 9;
  let jumpH = 0;
  // 待つ間のくせ。qList はこのキャラのくせの名前。マイせんしゅは、タイプごとに決まる
  const QC = CONFIG.quirk;
  const qKey = String(p.modelId || '')
    .split('.')
    .pop();
  // 必殺ショットの決めポーズ
  const kimeP = KIME[p.modelId] || {
    face: 'happy',
    p: POSES[p.poseType || p.pose || TYPE_POSE[p.type] || 'balance'][1],
  };
  const qList =
    QUIRK_ON && opts.quirk !== false
      ? qKey.startsWith('my_')
        ? QC.my[p.type] || QC.my.other
        : QC.chars[qKey] || QC.my.other
      : null;
  // 止まっている時間と、くせを始めるまでの時間（秒）
  let idleT = 0;
  let idleNext = QC.after;
  // 台座の立ちポーズでの、息・揺れ・よそ見
  const life = { t: 0, lookT: 1, lookY: 0, lookS: 0, w: 0 };
  const face = {
    expr: 'normal',
    blink: false,
    gx: 0,
    gy: 0,
    eye: `#${C(p.eye).getHexString()}`,
    skinCss: `#${C(p.faceSkin ?? p.skin).getHexString()}`,
    eyeScale: S.eye * (p.eyeBig || 1),
    eyeShape: p.eyeShape,
    grin: p.grin,
    boldBrow: p.boldBrow,
    style: p.face,
  };
  let faceKey = '';
  const tailState = { ax: 0, az: 0, vx: 0, vz: 0, prev: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  // look は頭の向き、bank は体の左右の傾き。どちらも少し遅れて追いつく
  const AN = CONFIG.anim;
  const look = { yaw: 0, up: 0, w: 0 };
  const bank = { z: 0, vx: 0, vz: 0, ax: 0 };
  const gp = new THREE.Vector3();
  // 飛びこみで地面に合わせるときに使う、立ったときの足首の高さと頭の半径
  const ankleY = W.rF.y;
  const headR = 0.12 * (HS || 1);
  // 腕を伸ばす先（ボールに当たる位置）と、踏みこむ向きと長さ
  const aimV = new THREE.Vector3();
  const lungeV = new THREE.Vector3();
  const ikTarget = new THREE.Vector3();
  const _rkBall = new THREE.Vector3();
  // sample() に渡す基準の値
  const RK_BASE = { v: [0, 0, 0] };
  // このフレームで腕を伸ばした強さ。リプレイにも記録する
  let ikWeight = 0;
  // ラケットを持たない手を、のどに添える強さと位置。走る・打つ・ポーズの間は離す
  let offW = 0;
  const offT = new THREE.Vector3();
  // サーブを打つ前の立ち方の強さ（0〜1）
  let srvW = 0;
  // 体の大きさ（setSize で変える）。足の運びは速さを size で割って計算し、大きい体ほど歩幅が広く、ゆっくりに見せる
  let size = 1;
  // 以下は、足を地面に止めるときに使う。
  // twS は走る向きへの腰のひねり、runBack は後ろ向きに走っているか
  let twS = 0;
  let runBack = false;
  // 横歩き・後ろ歩き・走りの割合。滑らかに変える
  const gait = { sh: 0, bp: 0, rw: 0 };
  // 前後の加速で体を倒す量と、急に止まるときに腰を下げる量
  const lean = { az: 0, x: 0, brk: 0 };
  let lastYaw = 0;

  // 速度から、待つ・走る・横歩き・後ろ歩きのポーズを作る。js/mixamo.js に渡す値は loco に入れる
  function locomotion(dt, info) {
    const yaw = root.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const vx = info.vel.x / size;
    const vz = info.vel.z / size;
    // キャラから見た速度。lx は右、lz は後ろが正。左ききは骨の左右が逆なので反転する
    const lx = (c * vx - s * vz) * H;
    const lz = s * vx + c * vz;
    const speed = Math.hypot(lx, lz);
    const a = clamp(speed / 5.5, 0, 1);
    runPhase += dt * (5 + speed * 2.0);
    const back = lz > 0.5 * speed && speed > 0.5; // 後ろに下がっている
    // 横歩きは、ネットを向いたまま足を交差させずに横へ動く。速いときは、下半身をひねって走る。
    // ゆっくり下がるときは、小またで後ろ歩きをする
    const lat = speed > 0.3 ? Math.abs(lx) / speed : 0;
    let shW =
      smoothstep(0.55, 0.8, lat) *
      smoothstep(0.3, 0.9, speed) *
      (1 - smoothstep(AN.shuffleMax - 0.8, AN.shuffleMax, speed));
    let bpW = back
      ? smoothstep(0.3, 0.9, speed) * (1 - smoothstep(AN.backpedalMax - 0.6, AN.backpedalMax, speed)) * (1 - shW)
      : 0;
    if (FEET) {
      // 歩き方を滑らかに切りかえる。急に止まるときも、体のひねりが1フレームで戻らない
      const k = dt > 0 ? 1 - Math.exp(-dt / FT.gaitT) : 1;
      gait.sh += (shW - gait.sh) * k;
      gait.bp += (bpW - gait.bp) * k;
      shW = gait.sh;
      bpW = gait.bp;
    }
    stepPhase += dt * Math.PI * 2 * (1.4 + speed * 0.5);
    loco.a = a * (1 - shW - bpW);
    loco.back = back;
    loco.speed = speed;
    loco.step = shW + bpW;
    loco.ts = undefined;
    // 進む向きへ下半身をひねる角度
    let th = back ? 0 : clamp(Math.atan2(lx, -lz), -1.3, 1.3) * a * (1 - shW);
    // 上半身をネットの向きへ戻す角度。背骨と胸に、同じ角度ずつかける
    let tw = th * 0.5;
    if (FEET) {
      // runFrom〜runTo（m/s）の間で、モデルの走る動きへ切りかえる。それより遅いときは、js/feet.js が足を1歩ずつ置く
      gait.rw +=
        (smoothstep(FT.runFrom, FT.runTo, speed) * (1 - shW - bpW) - gait.rw) *
        (dt > 0 ? 1 - Math.exp(-dt / FT.gaitT) : 1);
      const rw = gait.rw;
      // 斜め後ろへは、腰を大きくひねって前向きに走る。真後ろに近いときだけ、後ろ向きに走る
      const phi = Math.atan2(lx, -lz); // 進む向き（0 が前、+π/2 が右）
      if (speed > 0.8) runBack = Math.abs(phi) > (runBack ? FT.backOff : FT.backOn);
      const want =
        speed < 0.3
          ? twS
          : runBack
            ? clamp(phi - Math.sign(phi) * Math.PI, -1.3, 1.3)
            : clamp(phi, -FT.twistMax, FT.twistMax);
      twS += (want - twS) * (1 - Math.exp(-dt * FT.twistSpeed));
      // 腰ごと進む向きへひねり、走る動きの足の向きをそろえる
      th = twS * rw;
      // 上半身は chestMax までネットへ戻す。残りは体ごと走る向きを向く
      tw = clamp(th, -FT.chestMax, FT.chestMax) * 0.5;
      loco.a = rw;
      loco.back = runBack;
      // 足が地面についている間の速さを、移動の速さに合わせる。合わないと足がすべって見える
      loco.ts = mix?.runU > 0 ? Math.max(0.35, speed / mix.runU) : undefined;
    }
    const sn = Math.sin(runPhase) * (back ? -1 : 1);
    const cs = Math.cos(runPhase);
    const R = srvW > 0.001 ? mixPose(READY, SERVE_WAIT, srvW, READY) : READY;
    const m = (x, y) => x + (y - x) * a;
    const bob = (t) => 0.5 + 0.5 * Math.sin(t);
    // 待つ間は、ひざで小さくリズムをとる。ひざを曲げた分だけ腰を下げ、足を地面から離さない
    const kb = AN.readyBounce * Math.abs(Math.sin(info.time * AN.readyBounceSpeed)) * (1 - a) * (1 - srvW);
    let pose = {
      hipY: m(R.hipY - 0.44 * kb, -0.02 + 0.04 * Math.abs(cs)),
      roll: 0,
      pv: 0,
      gnd: 0,
      air: 0,
      hips: [0, -th, 0],
      spine: [m(R.spine[0], -0.3), tw, 0],
      chest: [m(R.chest[0], -0.05), tw, Math.sin(info.time * 2.5) * 0.04 * (1 - a)],
      neck: [m(R.neck[0], 0.08), 0, 0],
      head: [m(R.head[0], 0.2), 0, Math.sin(info.time * 2.5 + 0.6) * 0.04 * (1 - a)],
      rUA: [m(R.rUA[0], -0.7 * sn + 0.25), m(R.rUA[1], 0), m(R.rUA[2], 0.15)],
      rLA: [m(R.rLA[0], 1.3), 0, 0],
      rH: [m(R.rH[0], 0.2), 0, 0],
      lUA: [m(R.lUA[0], 0.7 * sn + 0.25), 0, m(R.lUA[2], -0.15)],
      lLA: [m(R.lLA[0], 1.3), 0, 0],
      lH: [0, 0, 0],
      rUL: [m(R.rUL[0] + kb, 0.8 * sn + 0.2), 0, m(R.rUL[2], 0.03)],
      rLL: [m(R.rLL[0] - 2 * kb, -0.3 - 1.1 * bob(runPhase + 2.2)), 0, 0],
      rF: [m(R.rF[0] + kb, 0.25), 0, m(R.rF[2], 0)],
      lUL: [m(R.lUL[0] + kb, -0.8 * sn + 0.2), 0, m(R.lUL[2], -0.03)],
      lLL: [m(R.lLL[0] - 2 * kb, -0.3 - 1.1 * bob(runPhase + 2.2 + Math.PI)), 0, 0],
      lF: [m(R.lF[0] + kb, 0.25), 0, m(R.lF[2], 0)],
    };
    if (FEET) {
      // 脚は待つ構えのままにする。歩くときは js/feet.js が足を置き、走るときはモデルの動きを使う。動いている間は腰を少し下げる
      Object.assign(pose, {
        rUL: [R.rUL[0] + kb, 0, R.rUL[2]],
        rLL: [R.rLL[0] - 2 * kb, 0, 0],
        rF: [R.rF[0] + kb, 0, R.rF[2]],
        lUL: [R.lUL[0] + kb, 0, R.lUL[2]],
        lLL: [R.lLL[0] - 2 * kb, 0, 0],
        lF: [R.lF[0] + kb, 0, R.lF[2]],
      });
      pose.hipY = R.hipY - 0.44 * kb - FT.moveDip * smoothstep(0.3, 2, speed) * (1 - loco.a);
    }
    if (shW > 0.001 || bpW > 0.001) {
      // w は足の開き（0〜1）で、両足を同時に開いて閉じる。足は半周ずつ交代で上げ、横歩きでは進む側の足から上げる
      const ph = stepPhase;
      const w = 0.5 - 0.5 * Math.cos(ph);
      const up1 = Math.max(0, Math.sin(ph));
      const up2 = Math.max(0, -Math.sin(ph));
      const leadR = lx >= 0;
      const rUp = leadR ? up1 : up2;
      const lUp = leadR ? up2 : up1;
      const st = {
        ...R,
        hipY: -0.1 - 0.04 * Math.abs(Math.sin(ph)),
        spine: [-0.2, 0, 0],
        chest: [-0.06, 0, 0],
        head: [0.1, 0, 0],
      };
      if (shW > 0.001) {
        Object.assign(st, {
          rUL: [0.4 + 0.45 * rUp, 0, 0.1 + 0.32 * w],
          rLL: [-0.75 - 0.8 * rUp, 0, 0],
          rF: [0.35 + 0.25 * rUp, 0, 0],
          lUL: [0.4 + 0.45 * lUp, 0, -0.1 - 0.32 * w],
          lLL: [-0.75 - 0.8 * lUp, 0, 0],
          lF: [0.35 + 0.25 * lUp, 0, 0],
        });
      }
      // 後ろ歩き。上げた足を後ろへ小さく動かす
      const bp = {
        ...st,
        spine: [-0.1, 0, 0],
        rUL: [0.35 - 0.25 * Math.sin(ph), 0, 0.1],
        rLL: [-0.65 - 0.6 * up1, 0, 0],
        rF: [0.3 + 0.25 * up1, 0, 0],
        lUL: [0.35 + 0.25 * Math.sin(ph), 0, -0.1],
        lLL: [-0.65 - 0.6 * up2, 0, 0],
        lF: [0.3 + 0.25 * up2, 0, 0],
      };
      // 足は js/feet.js が置くので、上半身だけ横歩きと後ろ歩きの形にする
      if (FEET) {
        for (const q of [st, bp]) {
          q.hipY = -0.1;
          for (const n of LEG_NAMES) q[n] = pose[n];
        }
      }
      if (shW > 0.001) pose = mixPose(pose, st, shW, pose);
      if (bpW > 0.001) pose = mixPose(pose, bp, bpW, pose);
    }
    return pose;
  }

  // ラケットの芯を持っていく位置（ワールド座標）を out に、強さを ikWeight に入れる。
  // ため、当たる位置、振りぬきを、滑らかな曲線でつなぐ
  function racketPath(a, out) {
    const R = a.def.rk;
    const sc = p.height || 1;
    const d = a.def;
    const at = (n) =>
      n === 'c' && a.aimOn ? root.worldToLocal(_rkBall.copy(a.aim)).toArray() : R[n].map((v) => v * sc);
    if (a.cAt == null) {
      out.fromArray(at('tb'));
      ikWeight = AN.path * smoothstep(0.03, d.pre[d.pre.length - 1][0] + 0.06, a.t);
    } else {
      const keys = [
        [a.s0, { v: a.rk0 }],
        ...d.rkT.filter((k) => k[0] > a.s0 + 0.004).map(([t, n]) => [t, { v: at(n) }]),
      ];
      out.fromArray(sample(keys, a.s ?? 0, RK_BASE).v);
      ikWeight = Math.max(AN.path * (1 - smoothstep(0.28, 0.48, a.s ?? 0)), a.ikW);
    }
    root.localToWorld(out);
  }

  // ためから、前への振りを始める。cAt は当たる姿勢になる時刻（act.t の時計）。
  // いまの姿勢から始めるので、ためが終わっていなくても動きが飛ばない
  function startFwd(cAt) {
    act.cAt = cAt;
    const s0 = act.t - cAt;
    act.keys = [[s0, act.last], ...act.def.post.filter((k) => k[0] > s0 + 0.004)];
    act.s0 = s0;
    // ラケットの通り道も、いまの位置から始める
    act.rk0 = root.worldToLocal(sweetS.getWorldPosition(new THREE.Vector3())).toArray();
    // サーブとスマッシュは、前へ振りはじめると同時に跳ぶ。跳び上がりの頂点の近くで当たる
    if (act.def.jump) {
      jumpT = 0;
      jumpH = act.def.jump;
    }
  }

  // くせを始める。台座の立ちポーズ（hold）の間なら、そのポーズから始めて、終わったら戻る
  function playQuirk(name) {
    if (!QUIRK[name]) return false;
    const hold = act?.name === 'hold' ? act : null;
    const B = hold ? hold.def.keys[0][1] : READY;
    const q = QUIRK[name](B);
    const sp = QC.speed || 1;
    const K = (k) => (hold ? (k ? { ...B, ...k } : B) : k);
    act = {
      name: 'quirk',
      quirk: name,
      def: { keys: q.keys.map(([t, k]) => [t / sp, K(k)]), face: q.face, after: hold, noFade: true },
      t: 0,
      hitAt: 0,
      cAt: null,
      want: null,
      hitReq: false,
      aim: aimV,
      aimOn: false,
      ikW: 0,
      last: null,
      keys: null,
    };
    return true;
  }
  // くせを途中でやめ、0.2秒で元のポーズへ戻す
  function calmQuirk() {
    if (act?.name !== 'quirk' || act.calm) return;
    const d = act.def;
    const to = d.after ? d.after.def.keys[0][1] : null;
    if (!act.last) {
      act = d.after || null;
      return;
    }
    act = {
      ...act,
      calm: true,
      t: 0,
      def: {
        keys: [
          [0, act.last],
          [0.2, to],
        ],
        after: d.after,
        noFade: true,
      },
    };
  }

  // いまの動き act を dt 秒進めて、ポーズを返す。動きがなければ base（待つ・走る）を返す
  function actionPose(base, dt) {
    if (!act) return base;
    act.t += dt;
    const d = act.def;
    act.ikW = 0;
    if (d.pre) {
      // 2段の振り。ためて待ち、ボールが届く swingFwd 秒前に前へ振りはじめ、当たる瞬間に「当たる姿勢」になる。
      // 先読み（expect）と当たった知らせ（hit）は、時計を進めたこのフレームで受けとる。そうしないと、ゲームの時間と1フレームずれる
      if (act.want != null && act.cAt == null && !act.hitAt && act.want <= AN.swingFwd) startFwd(act.t + act.want);
      act.want = null;
      if (act.hitReq) {
        act.hitReq = false;
        const fresh = act.cAt == null;
        // 先読みできなかったときは、すぐに振る。サーブとスマッシュは late 秒かける
        if (fresh) startFwd(act.t + (d.late ?? AN.swingLate));
        // 先読みとずれて当たったときは、約0.01秒後に当たる姿勢へ合わせる
        if (!(fresh && d.late != null)) act.cAt = act.t - Math.max(Math.min(act.t - act.cAt, -0.008), -0.012);
      }
      let pose;
      let w = 1;
      if (act.cAt == null) {
        pose = sampleLag(d.pre, act.t, base, AN.lag);
        w = smoothstep(0, 0.07, act.t);
        // 当たらなくても、hold 秒待ったら振りきる
        if (act.t > d.pre[d.pre.length - 1][0] + d.hold) api.hit();
      } else {
        // 当たる瞬間を 0 とした時間（秒）
        let s = act.t - act.cAt;
        // 振りはじめたのに当たらないときは、当たる直前の姿勢で少し待つ
        if (!act.hitAt) {
          if (s > AN.swingWait) api.hit();
          s = Math.min(s, -0.008);
        }
        act.s = s;
        pose = sampleLag(act.keys, s, base, AN.lag);
        if (act.aimOn) {
          act.ikW = AN.ik * smoothstep(AN.ikFrom, AN.ikFrom * 0.15, s) * (1 - smoothstep(0.02, AN.ikTo, s));
        }
        if (s >= act.keys[act.keys.length - 1][0]) {
          act = null;
          return base;
        }
      }
      return (act.last = mixPose(base, pose, w, base));
    }
    const keys = d.keys;
    const end = keys[keys.length - 1][0];
    if (d.loop && act.t >= end) {
      act.t -= d.loop;
      act.looped = true;
    }
    const pose = sample(keys, act.t, base);
    const w = act.looped || d.noFade ? 1 : smoothstep(0, 0.07, act.t);
    if (!d.loop && act.t >= end) {
      // くせのあとは、台座の立ちポーズへ戻る
      act = d.after || null;
      if (act) {
        act.t = Math.max(act.t, 1);
        return actionPose(base, 0);
      }
      return base;
    }
    const out = mixPose(base, pose, w, base);
    // 途中でやめるときは、この姿勢から戻す
    if (act.name === 'quirk') act.last = out;
    return out;
  }

  const api = {
    root,
    bones,
    skeleton,
    hand: H, // 1 は右きき、-1 は左きき
    // ギアの見た目をつける。g は { racket, shoes }（それぞれ CONFIG.gear の1項目）か null。
    // ラケットは色と大きさが変わり、靴ははきかえる。返す Promise は、靴を読みこんではき終わると終わる
    setGear(g) {
      const rd = g?.racket;
      const sd = g?.shoes;
      for (const m of rkTint) m.color.set(rd?.color ?? p.racket ?? 0xffffff);
      racket.scale.setScalar(rkBase * (rd?.size ?? 1));
      if (GH) return ghostShoes(sd?.deco ? sd : null); // おばけは浮く靴
      if (shoes === undefined && sd?.deco) shoes = mix ? createShoes(mix.holder) : null;
      return shoes?.set(sd?.deco ? sd : null) || Promise.resolve();
    },
    // 顔写真などで使う、モデルの頭の骨。手づくりの体では null
    headBone: mix ? mix.headBone : null,
    // 動きを始める。name は 'fore'、'back'、'serve'、'smash'、'dive'、'cheer'、'sad'、'split'（相手が打った瞬間の小さな跳ね）、
    // 'pose'（決めポーズ）、'dance'（止めるまでくり返す）。
    // o.lane は打つ方向（-1 左、0 中央、1 右）、o.volley はボレーの小さな振り、
    // o.side と o.dur は飛びこみの向き（1 が右）と、起き上がるまでの時間（秒）
    act(name, o = {}) {
      if (name === 'split' && act && act.name !== 'split') return;
      // もう構えているときは、ためをやり直さない
      if (act && act.name === name && act.def.pre && !act.hitAt) return;
      // 左ききは骨の左右が逆なので反転する
      const lane = (o.lane || 0) * H;
      const vol = o.volley ? 0.5 : 1;
      let def;
      if (name === 'fore' || name === 'back') {
        const S = name === 'fore' ? FORE : BACK;
        const k = (pose) => (vol < 1 ? mixPose(READY, pose, vol, READY) : pose);
        const ft = addY(k(S.ft), 'chest', -lane * 0.25);
        const over = { ...ft, chest: [ft.chest[0], ft.chest[1] * 1.22, ft.chest[2]] };
        // post の時間は、当たる瞬間が 0。振りきったあと、少し止めてから構えに戻す
        const F = AN.swingFwd;
        const R = RACKET_PATH[name];
        // ボレーは小さく引く
        const rk = vol < 1 ? { ...R, tb: R.tb.map((v, i) => R.c[i] + (v - R.c[i]) * 0.45) } : R;
        def = {
          pre: [
            [0, null],
            [vol < 1 ? 0.1 : 0.2, k(S.tb)],
          ],
          hold: 0.5,
          post: [
            [-F, k(S.tb)],
            [0, addY(S.c, 'chest', -lane * 0.25)],
            [0.1, over],
            [0.21, ft],
            [0.45, ft],
            [0.67, null],
          ],
          rk,
          rkT: [
            [-F, 'tb'],
            [0, 'c'],
            [0.1, 'over'],
            [0.21, 'ft'],
            [0.45, 'ft'],
          ],
        };
      } else if (name === 'serve' || name === 'smash') {
        const pre = name === 'serve' ? 0.5 : 0.12;
        // サーブとスマッシュは跳んで打つ。先読みがないときは、hit() から late 秒（跳び上がりの頂点の近く）で当たる姿勢になる
        def = {
          pre: [
            [0, null],
            [pre, SERVE.trophy],
          ],
          hold: name === 'serve' ? 1.2 : 0.35,
          late: name === 'serve' ? 0.08 : 0.06,
          jump: name === 'serve' ? AN.serveJump : AN.smashJump,
          post: [
            [-0.07, SERVE.trophy],
            [0, SERVE.c],
            [0.16, SERVE.ft],
            [0.44, SERVE.ft],
            [0.69, null],
          ],
          face: 'effort',
          rk: RACKET_PATH.serve,
          rkT: [
            [-0.07, 'tb'],
            [0, 'c'],
            [0.16, 'ft'],
            [0.44, 'ft'],
          ],
        };
      } else if (name === 'dive') {
        // dur は動けるようになるまでの時間で、その瞬間に構えへ戻る。
        // 最後の diveSettle 秒で、しゃがんだ姿勢から構えへ。その前の diveRise 秒で、寝た姿勢からしゃがむまで起き上がる
        const sd = (o.side || 1) * H;
        const K = AN.diveKeys;
        const R = Math.max(0.6, o.dur ?? 0.9);
        const g = Math.max(K.land + 0.12, R - AN.diveSettle);
        const up = Math.max(K.land + 0.04, g - AN.diveRise);
        const end = Math.max(R, g + 0.15);
        def = {
          keys: [
            [0, null],
            [K.push, DIVE_PUSH(sd)],
            [K.fly, DIVE_FLY(sd)],
            [K.land, DIVE_LAND(sd)],
            [up, DIVE_LAND(sd)],
            [(up + g) / 2, DIVE_PUSHUP(sd)],
            [g, GETUP(sd)],
            [end, null],
          ],
          face: 'effort',
          side: o.side || 1,
        };
      } else if (name === 'cheer') {
        def = {
          keys: [
            [0, null],
            [0.15, CHEER[0]],
            [0.4, CHEER[1]],
            [0.6, CHEER[0]],
            [0.85, CHEER[1]],
            [1.3, null],
          ],
          face: 'happy',
        };
      } else if (name === 'sad') {
        def = {
          keys: [
            [0, null],
            [0.3, SAD],
            [1.0, SAD],
            [1.4, null],
          ],
          face: 'sad',
        };
      } else if (name === 'pose') {
        const PP = POSES[p.poseType || p.pose || TYPE_POSE[p.type] || 'balance'];
        def = {
          keys: [
            [0, null],
            [0.18, PP[0]],
            [0.35, PP[1]],
            [1.3, PP[1]],
            [1.6, null],
          ],
          face: 'happy',
        };
      } else if (name === 'dance') {
        def = {
          keys: [
            [0, DANCE[0]],
            [0.4, DANCE[1]],
            [0.8, DANCE[2]],
            [1.2, DANCE[3]],
            [1.6, DANCE[0]],
          ],
          face: 'happy',
          loop: 1.6,
        };
      } else if (name === 'split') {
        def = {
          keys: [
            [0, null],
            [0.1, { hipY: 0.05 }],
            [
              0.22,
              {
                hipY: -0.1,
                rUL: [0.45, 0, 0.18],
                lUL: [0.45, 0, -0.18],
                rLL: [-0.9, 0, 0],
                lLL: [-0.9, 0, 0],
                rF: [0.45, 0, 0],
                lF: [0.45, 0, 0],
              },
            ],
            [0.35, null],
          ],
        };
      }
      act = {
        name,
        def,
        t: 0,
        hitAt: 0,
        cAt: null,
        want: null,
        hitReq: false,
        aim: aimV,
        aimOn: false,
        ikW: 0,
        last: null,
        keys: null,
      };
    },
    // 先読み。あと tc 秒で、target（ワールド座標）でボールに当たりそうなことを伝える。
    // js/game/swing-timing.js が毎フレーム呼び、腕を target へ伸ばす
    expect(tc, target) {
      if (!act || !act.def.pre || act.hitAt) return;
      if (target) {
        act.aim.copy(target);
        act.aimOn = true;
      }
      if (act.cAt == null) act.want = tc;
    },
    // ボールを打った瞬間に呼ぶ。「当たる姿勢」になるように振りぬく。target はボールの位置（ワールド座標）
    hit(target) {
      if (!act || !act.def.pre || act.hitAt) return;
      act.hitAt = act.t || 1e-6;
      act.hitReq = true;
      if (target) {
        act.aim.copy(target);
        act.aimOn = true;
      }
      // 打った瞬間の表情
      if (faceS && !act.def.face) {
        faceOverride = 'effort';
        faceTimer = CONFIG.face.hitT;
      }
    },
    // ラケットの芯の位置（ワールド座標）。打った瞬間、ボールの絵をここへ寄せる
    racketCenter(out) {
      return sweetS.getWorldPosition(out);
    },
    // いまの動きの名前。なければ null
    actName() {
      return act ? act.name : null;
    },
    // 動作確認用。t は動きの時間、cAt は当たる姿勢になる時刻、hitAt は当たった時刻（秒）
    swingInfo() {
      return act ? { name: act.name, t: act.t, cAt: act.cAt, hitAt: act.hitAt, s: act.s } : null;
    },
    // 打ったあと、「当たる姿勢」になるまでの残りの秒数。0 以下ならもうなった。振っていなければ null
    contactIn() {
      if (!act || !act.def.pre || !act.hitAt) return null;
      return act.cAt == null || act.hitReq ? (act.def.late ?? AN.swingLate) : act.cAt - act.t;
    },
    // 打ってからの秒数。振っていなければ null。ラケットの光の帯に使う
    sinceHit() {
      return act && act.hitAt ? act.t - act.hitAt : null;
    },
    // ラケットののどと先の位置（ワールド座標）
    racketEnds(throat, tip) {
      throatS.getWorldPosition(throat);
      tipS.getWorldPosition(tip);
    },
    // 動作確認用。true は目を閉じる、false は開く、null は自動
    forceBlink(on) {
      blinkForce = on;
    },
    // ポーズを1つ、止めて見せる。null でやめる。fade が true なら、いまの姿勢から滑らかに移る
    holdPose(pose, fade = false) {
      act = pose
        ? {
            name: 'hold',
            def: {
              keys: [
                [0, pose],
                [1e9, pose],
              ],
            },
            t: fade ? 0 : 1,
            looped: !fade,
          }
        : null;
    },
    // seconds 秒の間だけ表情を変える。動きのほうに表情が決まっているときは、そちらを使う
    setFace(expr, seconds = 1) {
      faceOverride = expr;
      faceTimer = seconds;
    },
    // くせを1つ始める。name を省くと、このキャラの1つめのくせ。確認用のページで使う
    quirk(name) {
      return playQuirk(name || qList?.[0]);
    },
    // このキャラのくせの名前。くせを使わないときは null
    get quirks() {
      return qList;
    },
    // 足を置いた位置を忘れる。キャラの位置を飛ばしたときに呼ぶ
    resetFeet() {
      feet?.reset();
    },
    // 足を地面に止める部品。骨入りのモデルでないときや、使わないときは null
    get feet() {
      return feet;
    },
    // ジャンプ。h は高さ（m）で、0.6秒で着地する。うちゅうコートでは、jumpK で高く、timeK でゆっくりになる
    jump(h = 0.5) {
      jumpT = 0;
      jumpH = h * (CONFIG.physics.jumpK || 1);
    },
    // 体の大きさ（「きょだい」の色ちがいなど）。root ごと拡大するので、ラケットの芯や腕を伸ばす計算も合う
    setSize(k = 1) {
      size = k;
      root.scale.set(H * k, k, k);
    },
    get size() {
      return size;
    },
    // リプレイ用に、いまの姿勢を記録する。並びは root の位置・回転、腰の高さ、骨の回転、腕を伸ばした先と強さ、
    // 反対の手を添えた強さ、足の位置
    snapshot() {
      const a = new Float32Array(12 + NAMES.length * 3 + (feet ? feet.SNAP : 0));
      a.set([
        root.position.x,
        root.position.y,
        root.position.z,
        root.rotation.x,
        root.rotation.y,
        root.rotation.z,
        bones.hips.position.y,
      ]);
      NAMES.forEach((n, i) => {
        const r = bones[n].rotation;
        a[7 + i * 3] = r.x;
        a[8 + i * 3] = r.y;
        a[9 + i * 3] = r.z;
      });
      // モデルの骨は記録しないので、腕を伸ばした先と強さを残す
      const k = 7 + NAMES.length * 3;
      if (ikWeight > 0) a.set([ikTarget.x, ikTarget.y, ikTarget.z, ikWeight], k);
      // ラケットを持たない手を、のどに添えた強さ
      a[k + 4] = offW;
      if (feet) feet.snapshot(a, k + 5); // 足を置いた位置
      return a;
    },
    // snapshot() で記録した姿勢にする
    apply(a) {
      root.position.set(a[0], a[1], a[2]);
      root.rotation.set(a[3], a[4], a[5]);
      bones.hips.position.y = a[6];
      NAMES.forEach((n, i) => bones[n].rotation.set(a[7 + i * 3], a[8 + i * 3], a[9 + i * 3]));
      if (mix) {
        // リプレイでは、走る動きも手づくりの骨から写す
        mix.update(0, { full: true, hipY: a[6] - rest.hips.y });
        const k = 7 + NAMES.length * 3;
        if (a[k + 3] > 0) {
          root.updateMatrixWorld(true);
          reachIK(armChain, sweetS, aimV.set(a[k], a[k + 1], a[k + 2]), a[k + 3], ikSaved);
        }
        if (a[k + 4] > 0.01) {
          root.updateMatrixWorld(true);
          reachIK(offChain, offEff, throatS.getWorldPosition(offT), a[k + 4], offSaved);
        }
        if (feet && a.length >= k + 5 + feet.SNAP) feet.apply(a, k + 5, size);
      }
      if (psy) psyStep(0);
    },
    // ラケットを震わせる。a は一番しなる角度（ラジアン）
    flex(a) {
      if (!GH && a > 0) {
        flexS.a = a;
        flexS.t = 0;
      }
    },
    // 毎フレーム呼ぶ。info の中身は次のとおり。
    //   vel      移動の速度（m/s）
    //   ball     目で追う位置（ワールド座標）。ふつうはボール。serving の間は、手で持つ位置にもなる
    //   rally    ラリー中か
    //   time     時計（秒）
    //   serving  サーブを打つ前か
    //   idle     待つ間のくせをしてよいか
    //   kime     必殺ショットの決めポーズの割合（0〜1）
    update(dt, info) {
      flexStep(dt);
      if (qList) {
        // 待つ間のくせ。1つめのくせが、2つめより多く出る
        const sp = Math.hypot(info.vel.x, info.vel.z);
        const still = info.idle && (!act || act.name === 'hold') && sp < 0.15;
        if (still) {
          if ((idleT += dt) >= idleNext) {
            playQuirk(qList.length > 1 && Math.random() > 0.62 ? qList[1] : qList[0]);
            idleT = 0;
            idleNext = QC.gap[0] + Math.random() * (QC.gap[1] - QC.gap[0]);
          }
        } else if (act?.name !== 'quirk') {
          idleT = 0;
          idleNext = QC.after;
        }
        if (act?.name === 'quirk' && (!info.idle || sp > 0.4)) calmQuirk();
      }
      // 地面の高さ。ジャンプと飛びこみの高さは、このあとで足す
      const groundY = root.position.y;
      srvW += ((info.serving ? 1 : 0) - srvW) * (dt > 0 ? Math.min(1, dt / 0.15) : 1);
      // おばけの体をゆっくり上下させる
      if (ghostBody) {
        ghostT += dt;
        ghostBody.position.y =
          ghostY + Math.sin(ghostT * Math.PI * 2 * CONFIG.models.ghost.bobHz) * CONFIG.models.ghost.bob;
      }
      if (gs?.g) {
        // おばけの靴。体と少しずれて上下し、走ると交互に上がって、つま先が上を向く
        const Sh = CONFIG.models.ghost.shoe;
        const sp = Math.hypot(info.vel.x, info.vel.z);
        gsT += dt;
        gsPh += dt * Math.min(sp, 6) * 2.2;
        const run = Math.min(1, sp / 2);
        gs.g.children.forEach((o, i) => {
          const lift = run * Math.max(0, Math.sin(gsPh + i * Math.PI)) * Sh.step;
          o.position.y = Math.sin(gsT * Math.PI * 2 * Sh.hz + i * 1.4) * Sh.bob + lift;
          o.rotation.x = -lift * 4;
        });
      }
      const base = locomotion(dt, info);
      const pose = actionPose(base, dt);
      // 遠いボールには体ごと踏みこんで前へかがみ、低いボールではひざを曲げる。腕を伸ばす強さ ikW に合わせる
      const ikW = act?.ikW || 0;
      let lunge = 0;
      if (ikW > 0) {
        const dx = act.aim.x - root.position.x;
        const dz = act.aim.z - root.position.z;
        const L = Math.hypot(dx, dz);
        lunge = clamp(L - AN.lungeReach * (p.height || 1), 0, AN.lungeMax) * ikW;
        if (L > 1e-3) {
          lungeV.set((dx / L) * lunge, 0, (dz / L) * lunge);
        }
        pose.spine = [pose.spine[0] - 0.5 * lunge, pose.spine[1], pose.spine[2]];
        pose.hipY -= clamp((0.9 - act.aim.y) * 0.2, 0, 0.12) * ikW + 0.15 * lunge;
      }
      // 頭と目でボールを追う。-1.6 は目の高さ（m）
      root.updateMatrixWorld();
      tmp.copy(info.ball);
      root.worldToLocal(tmp);
      tmp.y -= 1.6;
      // 左右は lookYaw、上下は lookUp まで。少し遅れて滑らかに追う。左右は頭が6割、首が4割を受け持つ
      const k = 1 - Math.exp(-dt * AN.lookSpeed);
      const wantW = act && ['dive', 'sad', 'cheer', 'pose', 'dance', 'quirk'].includes(act.name) ? 0 : 1;
      look.yaw += (clamp(Math.atan2(tmp.x, -tmp.z), -AN.lookYaw, AN.lookYaw) - look.yaw) * k;
      look.up += (clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -AN.lookUp, AN.lookUp) - look.up) * k;
      look.w += (wantW - look.w) * k;
      pose.head = [pose.head[0] + look.up * look.w, pose.head[1] - look.yaw * 0.6 * look.w, pose.head[2]];
      pose.neck = [pose.neck[0], pose.neck[1] - look.yaw * 0.4 * look.w, pose.neck[2]];
      // 台座の立ちポーズ。息をし、体重を左右に移し、ときどきよそ見をする。何もしないと人形のように見える
      life.w += ((qList && info.idle && act?.name === 'hold' ? 1 : 0) - life.w) * (dt > 0 ? Math.min(1, dt / 0.4) : 1);
      if (life.w > 0.001) {
        const L = QC.life;
        const w = life.w;
        life.t += dt;
        if ((life.lookT -= dt) <= 0) {
          life.lookY = (Math.random() * 2 - 1) * L.look;
          life.lookT = L.lookGap[0] + Math.random() * (L.lookGap[1] - L.lookGap[0]);
        }
        life.lookS += (life.lookY - life.lookS) * (1 - Math.exp(-dt * 2.5));
        const br = Math.sin(life.t * TAU * L.breathHz) * L.breath * w;
        const sw = Math.sin(life.t * TAU * L.swayHz) * L.sway * w;
        pose.spine = [pose.spine[0] + br * 0.4, pose.spine[1], pose.spine[2] + sw];
        pose.chest = [pose.chest[0] + br, pose.chest[1], pose.chest[2] - sw * 0.5];
        pose.head = [pose.head[0] - br * 0.5, pose.head[1] + life.lookS * w, pose.head[2] - sw * 0.4];
        pose.neck = [pose.neck[0], pose.neck[1] + life.lookS * 0.4 * w, pose.neck[2]];
        pose.lUA = [pose.lUA[0], pose.lUA[1], pose.lUA[2] - br * 0.3];
        pose.rUA = [pose.rUA[0], pose.rUA[1], pose.rUA[2] + br * 0.3];
      }
      // 跳んでいる間は、ひざを曲げて足をたたむ
      if (jumpT < 0.6 && jumpH > 0) {
        const kk = Math.sin(Math.PI * clamp(jumpT / 0.6, 0, 1)) * clamp(jumpH / 0.4, 0.5, 1);
        for (const [ul, ll, f] of [
          ['rUL', 'rLL', 'rF'],
          ['lUL', 'lLL', 'lF'],
        ]) {
          pose[ul] = [pose[ul][0] + 0.45 * kk, pose[ul][1], pose[ul][2]];
          pose[ll] = [pose[ll][0] - 0.9 * kk, pose[ll][1], pose[ll][2]];
          pose[f] = [pose[f][0] + 0.35 * kk, pose[f][1], pose[f][2]];
        }
      }
      // 決めポーズを重ねる。頭の向きや台座の揺れより後に行い、決めポーズを優先する
      const kw = info.kime || 0;
      if (kw > 0.001) Object.assign(pose, mixPose(pose, kimeP.p, kw, pose));
      for (const n of NAMES) bones[n].rotation.set(pose[n][0], pose[n][1], pose[n][2]);
      bones.hips.position.y = rest.hips.y + pose.hipY;
      const side = act?.def.side || 1;
      // 横への加速に合わせて体を傾ける。飛びこみの間は傾けない
      if (dt > 0) {
        const yaw = root.rotation.y;
        const axw = (info.vel.x - bank.vx) / dt;
        const azw = (info.vel.z - bank.vz) / dt;
        bank.vx = info.vel.x;
        bank.vz = info.vel.z;
        // 体から見た左右の加速。急な変化をならす
        bank.ax += (Math.cos(yaw) * axw - Math.sin(yaw) * azw - bank.ax) * Math.min(1, dt * 12);
        const want = act?.name === 'dive' ? 0 : clamp(-bank.ax * AN.bankK, -AN.bankMax, AN.bankMax);
        bank.z += (want - bank.z) * Math.min(1, dt * AN.bankSpeed);
        if (FEET) {
          // 前後の加速で体を倒す。走りだしは前へ、止まるときは後ろへ。急に止まるときは腰を下げて踏んばる
          lean.az += (Math.sin(yaw) * axw + Math.cos(yaw) * azw - lean.az) * Math.min(1, dt * 12);
          const lw = act && !FEET_ACTS.has(act.name) ? 0 : clamp(lean.az * FT.leanK, -FT.leanMax, FT.leanMax);
          lean.x += (lw - lean.x) * Math.min(1, dt * AN.bankSpeed);
          const sp = Math.hypot(info.vel.x, info.vel.z);
          // 減速の強さ（m/s²）
          const dec = sp > 0.5 ? -(info.vel.x * axw + info.vel.z * azw) / sp : 0;
          lean.brk += ((dec > FT.brake && !act ? 1 : 0) - lean.brk) * Math.min(1, dt / (dec > FT.brake ? 0.06 : 0.25));
        }
      }
      root.rotation.z = -side * 1.25 * (pose.roll || 0) + bank.z;
      if (FEET) {
        root.rotation.x = lean.x;
        bones.hips.position.y -= FT.brakeDip * lean.brk;
      }
      root.scale.set(H * size, size, size);
      // 飛びこみ。pv の分だけ、倒れてずれた腰を元の位置へ戻す。次に、体の一番低い所を地面に合わせ、air だけ浮かせる
      const pv = pose.pv || 0;
      const gnd = pose.gnd || 0;
      if (pv > 0.001 || gnd > 0.001) {
        root.updateMatrixWorld(true);
        // 足もとの高さ。体を倒しても変わらないので、地面の高さとして使う
        const y0 = root.matrixWorld.elements[13];
        bones.hips.getWorldPosition(gp);
        root.position.x += (root.position.x - gp.x) * pv;
        root.position.z += (root.position.z - gp.z) * pv;
        let lo = Infinity;
        for (const [n, c] of GROUND) {
          bones[n].getWorldPosition(gp);
          lo = Math.min(lo, gp.y - c * size);
        }
        for (const n of ['rF', 'lF']) {
          bones[n].getWorldPosition(gp);
          lo = Math.min(lo, gp.y - ankleY * size);
        }
        bones.head.localToWorld(gp.set(0, headR, 0));
        // 頭の中心は、骨の少し上にある
        lo = Math.min(lo, gp.y - headR * size);
        root.position.y += gnd * (y0 - lo + (pose.air || 0) * size);
      }
      if (lunge > 0) root.position.add(lungeV);
      if (jumpT < 0.8) {
        jumpT += dt / (CONFIG.physics.timeK || 1);
        if (jumpT < 0.6) {
          root.position.y += size * jumpH * (jumpT < 0.1 ? jumpT / 0.1 : Math.max(0, 1 - ((jumpT - 0.1) / 0.5) ** 2));
          if (jumpT < 0.2) root.scale.set(0.96 * H * size, 1.07 * size, 0.96 * size); // 跳び上がりで縦に伸びる
        } else {
          const kk = 1 - (jumpT - 0.6) / 0.2; // 着地で沈む
          root.scale.set((1 + 0.06 * kk) * H * size, (1 - 0.1 * kk) * size, (1 + 0.06 * kk) * size);
          bones.hips.position.y -= 0.07 * kk;
        }
      }
      if (mix) {
        mix.update(dt, {
          run: loco.a,
          back: loco.back,
          speed: loco.speed,
          step: loco.step,
          act: act?.name,
          hipY: bones.hips.position.y - rest.hips.y,
          ts: loco.ts,
          hipClip: FEET ? loco.a : 0,
          // 決めポーズの間は、走る動きを弱めて、脚も手づくりの骨に合わせる
          kw,
        });
      }
      if (feet) {
        // 足を地面に止める。キャラ選びで体を回している間（毎秒3ラジアンより速い）は止めない
        const spin =
          dt > 0 &&
          Math.abs(Math.atan2(Math.sin(root.rotation.y - lastYaw), Math.cos(root.rotation.y - lastYaw))) / dt > 3;
        feet.update(dt, {
          vel: info.vel,
          run: loco.a,
          on: (!act || FEET_ACTS.has(act.name)) && !spin && kw < 0.5,
          air: (jumpT < 0.6 && jumpH > 0) || (pose.air || 0) > 0.01,
          ground: groundY,
          size,
          speed: loco.speed * size,
        });
      }
      lastYaw = root.rotation.y;
      // 腕を伸ばす。ラケットの芯を通り道（RACKET_PATH）に乗せ、当たる瞬間はボールの位置へ合わせる
      ikWeight = 0;
      if (act?.def.rk) {
        root.updateMatrixWorld(true);
        racketPath(act, ikTarget);
        // 決めポーズの間は、腕をボールへ伸ばさない
        ikWeight *= 1 - kw;
        if (ikWeight > 0) reachIK(armChain, sweetS, ikTarget, ikWeight, ikSaved);
      }
      // 待つ構えでは、ラケットを持たない手をのどに添える。横歩きと 'split' の間も添えたままにする
      const offWant = !act || act.name === 'split' ? AN.offHand * (1 - loco.a) * (1 - srvW) : 0;
      offW += (offWant - offW) * (dt > 0 ? Math.min(1, dt / 0.1) : 1);
      if (offW > 0.01) {
        root.updateMatrixWorld(true);
        reachIK(offChain, offEff, throatS.getWorldPosition(offT), offW, offSaved);
      }
      // サーブを打つまでは、ラケットを持たない手でボールを持つ
      if (srvW > 0.01 && !act) {
        root.updateMatrixWorld(true);
        reachIK(offChain, offEff, info.ball, srvW, offSaved);
      }
      if (psy) psyStep(dt);

      // 表情・まばたき・目線
      if (faceTimer > 0) faceTimer -= dt;
      else faceOverride = null;
      face.expr =
        act?.def.face && ((act.name !== 'serve' && act.name !== 'smash') || act.hitAt)
          ? act.def.face
          : faceOverride || (info.rally ? 'focus' : 'normal');
      if (kw > 0.4) face.expr = kimeP.face;
      blinkT -= dt;
      if (blinkT <= 0) {
        blinkOn = 0.12;
        blinkT = 2 + Math.random() * 3;
      }
      blinkOn -= dt;
      face.blink = blinkForce ?? blinkOn > 0;
      if (faceS) {
        // シールを切りかえる。色ちがい「ダーク」の光る目は、目を閉じている間は隠す
        faceS.set(face.expr, face.blink);
        const hb = mix.headBone;
        if (hb) for (const c of hb.children) if (c.userData.faceEye) c.visible = !faceS.eyesShut;
      }
      face.gx = Math.round(clamp(-tmp.x / 4, -1, 1) * 4) / 4;
      face.gy = Math.round(clamp(-tmp.y / 3, -1, 1) * 4) / 4;
      const key = `${face.expr}|${face.blink}|${face.gx}|${face.gy}`;
      if (key !== faceKey) {
        faceKey = key;
        drawFace(fctx, FW, FH, face);
        ftex.needsUpdate = true;
      }

      // ポニーテールの揺れ。頭の動きに、ばねで遅れてついてくる
      if (tail) {
        head.getWorldPosition(tmp);
        const mx = tmp.x - tailState.prev.x;
        const mz = tmp.z - tailState.prev.z;
        tailState.prev.copy(tmp);
        if (dt > 0) {
          const yaw = root.rotation.y;
          const cy = Math.cos(yaw);
          const sy = Math.sin(yaw);
          const lx = ((cy * mx - sy * mz) / dt) * H;
          const lz = (sy * mx + cy * mz) / dt;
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
