// 手づくりの体の顔。canvas に描いて、顔の前に貼る。
// 骨入りのモデルの表情は js/face.js が作る
import * as THREE from 'three';

const W = 320;
const H = 200;
const FULL = Math.PI * 2;
const INK = '#2a1d17';
// まばたきをする表情。happy と effort は、もとから目を閉じた形
const BLINKS = ['normal', 'focus', 'sad', 'surprised'];

// 顔の絵を作る。draw(state) で描きなおす。
// state は { expr（表情）, blink（目を閉じているか）, gx・gy（目線、-1〜1）, eye（目の色）, skinCss（肌の色）,
// eyeScale・eyeShape（目の大きさと形）, grin（歯を見せて笑う）, boldBrow（太い眉）, style（'screen' ならロボの顔） }
export function createFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return {
    texture,
    draw(state) {
      g.clearRect(0, 0, W, H);
      if (state.style === 'screen') drawScreenFace(g, W, H, state);
      else drawFace(g, state);
      texture.needsUpdate = true;
    },
  };
}

// ---------- 人の顔 ----------

function drawFace(g, st) {
  const cx = W / 2;
  // 目の中心の高さと、真ん中からの距離。これより上げると、目が前髪にかかる
  const eyeY = H * 0.53;
  const eyeX = 54 * (1 + (st.eyeScale - 1) * 0.3);
  g.lineCap = g.lineJoin = 'round';
  drawCheeks(g, cx, st.expr);
  drawBrows(g, cx, eyeX, st);
  const closed = st.blink && BLINKS.includes(st.expr);
  for (const s of [-1, 1]) {
    const x = cx + s * eyeX;
    if (closed || st.expr === 'happy' || st.expr === 'effort') drawShutEye(g, x, eyeY, s, st.expr);
    else drawOpenEye(g, x, eyeY, s, st);
  }
  drawMouth(g, cx, H * 0.86, st);
}

function drawCheeks(g, cx, expr) {
  g.fillStyle = `rgba(255,120,130,${expr === 'happy' ? 0.45 : 0.28})`;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + s * 84, H * 0.72, 20, 11, 0, 0, FULL);
    g.fill();
  }
}

// 表情ごとの眉の [上下の位置, 傾き]。傾きが正なら内側が下がって引きしまった顔、負なら内側が上がって困った顔になる
const BROWS = { focus: [4, 0.6], happy: [-6, -0.2], sad: [-4, -0.8], effort: [6, 1], surprised: [-12, -0.1] };
function drawBrows(g, cx, eyeX, st) {
  g.strokeStyle = INK;
  g.lineWidth = st.boldBrow ? 10 : 6;
  const [dy, baseTilt] = BROWS[st.expr] || [0, 0];
  const tilt = baseTilt + (st.eyeShape === 'tsuri' ? 0.35 : 0);
  for (const s of [-1, 1]) {
    const x = cx + s * eyeX;
    const y = H * 0.3 + dy;
    g.beginPath();
    g.moveTo(x - s * 20, y + tilt * 12);
    g.quadraticCurveTo(x, y - 8, x + s * 20, y - tilt * 4);
    g.stroke();
  }
}

// 線だけの目。喜び（＾＾）、力を入れた顔（＞＜）、まばたき
function drawShutEye(g, x, y, s, expr) {
  g.lineWidth = expr === 'effort' ? 7 : 6;
  g.beginPath();
  if (expr === 'happy') {
    g.moveTo(x - 18, y + 6);
    g.quadraticCurveTo(x, y - 16, x + 18, y + 6);
  } else if (expr === 'effort') {
    g.moveTo(x - s * 16, y - 14);
    g.lineTo(x + s * 14, y);
    g.lineTo(x - s * 16, y + 14);
  } else {
    g.moveTo(x - 18, y);
    g.quadraticCurveTo(x, y + 10, x + 18, y);
  }
  g.stroke();
}

// 目の形ごとの、縦と横の倍率。tsuri は目尻（外側）が上がったアーモンド形、round は丸い目
const EYE_SHAPE = { normal: { w: 1, h: 1 }, tsuri: { w: 1.22, h: 0.85 }, round: { w: 1.22, h: 1.05 } };
// 上のまぶたを下げる割合
const LID = { focus: 0.35, sad: 0.45 };
function drawOpenEye(g, x, y, s, st) {
  const { expr, eyeScale, eyeShape } = st;
  const wide = expr === 'surprised';
  const ry = (wide ? 34 : 30) * eyeScale * EYE_SHAPE[eyeShape].h;
  const rx = (wide ? 25 : 23) * eyeScale * EYE_SHAPE[eyeShape].w;
  // 白目。この形の中にだけ、ひとみとまぶたを描く
  g.save();
  g.beginPath();
  if (eyeShape === 'tsuri') {
    g.moveTo(x - s * rx, y + ry * 0.25);
    g.quadraticCurveTo(x - s * rx * 0.1, y - ry * 1.25, x + s * rx, y - ry * 0.45);
    g.quadraticCurveTo(x + s * rx * 0.3, y + ry * 1.1, x - s * rx, y + ry * 0.25);
  } else {
    g.ellipse(x, y, rx, ry, 0, 0, FULL);
  }
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.clip();
  drawIris(g, x + st.gx * 7, y + st.gy * 6 + (expr === 'sad' ? 6 : 0), st);
  const lid = LID[expr];
  if (lid) {
    g.fillStyle = st.skinCss;
    g.fillRect(x - rx * 1.3, y - ry * 1.4, rx * 2.6, ry * 2 * lid + ry * 0.4);
  }
  g.restore();
  // 上のまつ毛
  g.lineWidth = eyeShape === 'normal' ? 5 : 7;
  g.strokeStyle = INK;
  g.beginPath();
  if (eyeShape === 'tsuri') {
    g.moveTo(x - s * rx, y + ry * 0.2);
    g.quadraticCurveTo(x - s * rx * 0.1, y - ry * 1.25, x + s * rx * 1.15, y - ry * 0.6);
  } else {
    g.ellipse(x, y, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
  }
  g.stroke();
}

function irisRadius(st) {
  if (st.expr === 'surprised') return 13 * st.eyeScale;
  return (st.eyeShape === 'round' ? 21 : 18) * st.eyeScale;
}
// ひとみと、白い光
function drawIris(g, x, y, st) {
  const r = irisRadius(st);
  const dot = (color, cx, cy, radius) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, radius, 0, FULL);
    g.fill();
  };
  dot(st.eye, x, y, r);
  dot('#140d0a', x, y, r * 0.42);
  dot('#ffffff', x - r * 0.3, y - r * 0.36, r * 0.27);
  if (st.eyeShape === 'round') dot('#ffffff', x + r * 0.35, y + r * 0.35, r * 0.13);
}

function drawMouth(g, cx, y, st) {
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.fillStyle = '#b5313f';
  g.beginPath();
  switch (st.expr) {
    case 'happy':
      drawSmile(g, cx, y, st.grin ? 30 : 26, 34, st.grin);
      return;
    case 'effort':
      g.ellipse(cx, y + 4, 14, 18, 0, 0, FULL);
      g.fill();
      break;
    case 'surprised':
      g.ellipse(cx, y + 2, 9, 11, 0, 0, FULL);
      g.fill();
      break;
    case 'sad':
      g.moveTo(cx - 16, y + 8);
      g.quadraticCurveTo(cx, y - 6, cx + 16, y + 8);
      break;
    case 'focus':
      g.moveTo(cx - 12, y + 2);
      g.lineTo(cx + 12, y + 2);
      break;
    default:
      if (st.grin) {
        drawSmile(g, cx, y, 19, 20, true);
        return;
      }
      g.moveTo(cx - 16, y);
      g.quadraticCurveTo(cx, y + 12, cx + 16, y);
  }
  g.stroke();
}
// 開けて笑う口。w は幅の半分、h は深さ。teeth なら上の歯を見せる
function drawSmile(g, cx, y, w, h, teeth) {
  g.beginPath();
  g.moveTo(cx - w, y - 6);
  g.quadraticCurveTo(cx, y + h, cx + w, y - 6);
  g.closePath();
  g.fill();
  if (teeth) {
    g.save();
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(cx - w, y - 8, w * 2, h * 0.3);
    g.restore();
  }
  g.stroke();
}

// ---------- ロボの顔 ----------

// 濃い色の画面に、光る目と口を描く。案内役のロボマル（js/navi.js）も使う。width と height は絵の大きさ
export function drawScreenFace(g, width, height, st) {
  const cx = width / 2;
  g.fillStyle = '#152640';
  g.beginPath();
  g.roundRect(cx - 150, height * 0.12, 300, height * 0.84, 46);
  g.fill();
  g.strokeStyle = 'rgba(120,200,255,.55)';
  g.lineWidth = 6;
  g.stroke();
  g.strokeStyle = g.fillStyle = st.eye;
  g.shadowColor = st.eye;
  g.shadowBlur = 18;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 12;
  for (const s of [-1, 1]) drawScreenEye(g, cx + s * 56, height * 0.5, s, st);
  g.lineWidth = 8;
  drawScreenMouth(g, cx, height * 0.8, st.expr);
  g.shadowBlur = 0;
}

function drawScreenEye(g, x, y, s, { expr, blink }) {
  g.beginPath();
  if (expr === 'happy') {
    g.moveTo(x - 22, y + 10);
    g.quadraticCurveTo(x, y - 22, x + 22, y + 10);
  } else if (blink && BLINKS.includes(expr)) {
    g.moveTo(x - 22, y);
    g.lineTo(x + 22, y);
  } else if (expr === 'effort') {
    g.moveTo(x - s * 18, y - 16);
    g.lineTo(x + s * 16, y);
    g.lineTo(x - s * 18, y + 16);
  } else if (expr === 'sad') {
    g.moveTo(x - 20, y - s * 8);
    g.lineTo(x + 20, y + s * 8);
  } else {
    // 集中しているときは細くする
    const r = expr === 'surprised' ? 26 : 20;
    const half = r * (expr === 'focus' ? 0.6 : 1.2);
    g.roundRect(x - r * 0.8, y - half, r * 1.6, half * 2, 10);
    g.fill();
    return;
  }
  g.stroke();
}

function drawScreenMouth(g, cx, y, expr) {
  g.beginPath();
  if (expr === 'happy') {
    g.moveTo(cx - 28, y - 6);
    g.quadraticCurveTo(cx, y + 18, cx + 28, y - 6);
  } else if (expr === 'surprised' || expr === 'effort') {
    g.ellipse(cx, y, 10, 12, 0, 0, FULL);
  } else if (expr === 'sad') {
    g.moveTo(cx - 18, y + 6);
    g.quadraticCurveTo(cx, y - 8, cx + 18, y + 6);
  } else {
    g.moveTo(cx - 16, y);
    g.lineTo(cx + 16, y);
  }
  g.stroke();
}
