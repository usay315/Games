// 顔の表情。体のテクスチャに描かれた顔の上に、表情の絵（シール）を重ねる
//
// Tripo のモデルは目と口がテクスチャの絵なので、動かせない。そこで体の材質のシェーダーに処理を足し、
// まばたきや笑顔の絵を、正面から顔に投影する。投影の座標には骨で動かす前の頂点の位置を使うので、絵は顔についてくる。
//
// 絵は実行時に作る。もとの顔を GPU で正面から描いて読み出し、目と口を周りの肌の色で塗りつぶして、その上に線で描く。
// モデル1つにつき、表情を並べた絵（576×384）と、塗りつぶした所の凹凸をならす法線の絵（192×192）ができる。
//
// 目と口の位置は、キャラごとに CONFIG.face.chars で決める。調整には tools/face-sheet.html を使う。
// 有効にするかどうかは CONFIG.face.on で決まり、URL の ?vs=1 と ?vs=0 で切りかえられる。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { smoothstep } from './util.js';
import { featureOn } from './url-params.js';

// 道具のページが読みこんだあとに CONFIG.face.on を書きかえるので、キャラを作るたびに調べる
const faceOn = () => featureOn(CONFIG.face);

// 顔を正面から描くのに使う、ゲームの WebGLRenderer。setFaceRenderer で渡す。ないときは表情を出さない
let R = null;
// 最後に絵を作った時刻（performance.now の値）。何人もの絵を同じフレームで作らないために使う
let lastBuild = -1e9;
export function setFaceRenderer(r) {
  R = r;
}

// 表情の絵の並べ方。横3×縦2のマスに、EXPRS の順に入れる（最後の1マスは空き）
const COLS = 3;
const ROWS = 2;
const EXPRS = ['blink', 'happy', 'effort', 'sad', 'surprised'];
const TILE = Object.fromEntries(EXPRS.map((e, i) => [e, i]));

// ---------- モデルごとの値 ----------
// 投影に使う値を一度だけ計算し、gltf.userData.face に置く。シールを使わないモデルは null。
// 位置と向きは、メッシュの中の座標で表す。
//   f・u・r       顔の前・上・右（正面から見て右）の単位ベクトル
//   O             頭の骨の位置（骨で動かす前）。cx・cy・zMin は、ここから測る
//   cx・cy・half  投影する正方形の中央と、1辺の長さの半分
//   zMin          これより後ろの面には投影しない
function modelData(gltf, key) {
  const ud = gltf.userData;
  if (ud.face !== undefined) return ud.face;
  ud.face = null;
  const cfg = CONFIG.face?.chars?.[key];
  if (!cfg || cfg.off) return null;
  let mesh = null;
  gltf.scene.traverse((o) => {
    if (!mesh && o.isSkinnedMesh) mesh = o;
  });
  if (!mesh?.material?.map) return null;
  const hi = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name));
  if (hi < 0) return null;
  gltf.scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(gltf.scene.matrixWorld).invert().multiply(mesh.matrixWorld).invert();
  const f = new THREE.Vector3(0, 0, 1).transformDirection(inv);
  const u = new THREE.Vector3(0, 1, 0).transformDirection(inv);
  const r = new THREE.Vector3().crossVectors(u, f).normalize();
  const O = new THREE.Vector3()
    .setFromMatrixPosition(new THREE.Matrix4().copy(mesh.skeleton.boneInverses[hi]).invert())
    // bindMatrixInverse は体の今の位置に合わせて変わる（bindMode が attached のため）ので、bindMatrix から作る
    .applyMatrix4(new THREE.Matrix4().copy(mesh.bindMatrix).invert());
  // 投影する正方形。目からはみ出す線や涙と、口が入る大きさにする
  const C = CONFIG.face;
  const cov = cfg.cover || C.cover;
  const [ex, ey, erx, ery] = cfg.eye;
  const M = cfg.mouth;
  const x1 = ex + erx * cov[0] + 0.004;
  const yTop = ey + ery * Math.max(cov[1], 1.6) + 0.004;
  const yBot = Math.min(
    ey - ery * 2.6,
    M ? M[0] - Math.max(M[2] * (cfg.mouthCover || C.mouthCover)[1], M[1] * 0.4) - 0.004 : Infinity,
  );
  const half = Math.max(x1, (yTop - yBot) / 2);
  const cx = cfg.cx || 0;
  const cy = (yTop + yBot) / 2;
  // zMin を決める。目と口の範囲ごとに頂点の奥行きの中央値を取り、いちばん後ろの値から depth だけ下げる。
  // 最も前の頂点を使うと、目の前にある前髪が基準になってしまう
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();
  const zs = [[], [], []];
  const els = [
    [cx - ex, ey, erx, ery],
    [cx + ex, ey, erx, ery],
  ];
  if (M) els.push([cx, M[0], M[1], Math.max(M[2], M[1] * 0.3)]);
  for (let i = 0; i < pos.count; i++) {
    d.subVectors(v.fromBufferAttribute(pos, i), O);
    const s = d.dot(r);
    const t = d.dot(u);
    els.forEach(([x, y, a, b], k) => {
      if (((s - x) / a) ** 2 + ((t - y) / b) ** 2 < 1) zs[k].push(d.dot(f));
    });
  }
  const meds = zs.filter((z) => z.length).map((z) => z.sort((a, b) => a - b)[z.length >> 1]);
  if (!meds.length) return null;
  const zMin = Math.min(...meds) - C.depth;
  return (ud.face = {
    key,
    cfg,
    mesh,
    map: mesh.material.map,
    O,
    f,
    u,
    r,
    cx,
    cy,
    half,
    zMin,
    tex: null,
    failed: false,
  });
}

// ---------- 顔を正面から描いて読み出す ----------
// モデルのテクスチャは KTX2 で圧縮されていて JS から画素を読めないので、GPU で描いてから読む。
//
// テクスチャの色を、光を当てずに sRGB で書き出すシェーダー
const FRONT_VS =
  'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRONT_FS = `uniform sampler2D map;
varying vec2 vUv;
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() { gl_FragColor = vec4(toSRGB(texture2D(map, vUv).rgb), 1.0); }`;
// 法線を、顔の右・上・前の成分に直し、0〜1 で書き出すシェーダー
const NRM_VS =
  'varying vec3 vN;\nvoid main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const NRM_FS = `uniform vec3 uR; uniform vec3 uU; uniform vec3 uF;
varying vec3 vN;
void main() { vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); gl_FragColor = vec4(vec3(dot(n, uR), dot(n, uU), dot(n, uF)) * 0.5 + 0.5, 1.0); }`;
// D は modelData の値、T は1辺の画素数。返り値の col は色（sRGB）、nrm は法線。
// どちらも T×T×4 の配列で、上の行から並ぶ。モデルがない所は a が 0
function renderFront(D, T) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: D.map } },
    vertexShader: FRONT_VS,
    fragmentShader: FRONT_FS,
    side: THREE.DoubleSide,
  });
  const nmat = new THREE.ShaderMaterial({
    uniforms: { uR: { value: D.r }, uU: { value: D.u }, uF: { value: D.f } },
    vertexShader: NRM_VS,
    fragmentShader: NRM_FS,
    side: THREE.DoubleSide,
  });
  const sc = new THREE.Scene();
  const mesh = new THREE.Mesh(D.mesh.geometry, mat);
  sc.add(mesh);
  const cam = new THREE.OrthographicCamera(D.cx - D.half, D.cx + D.half, D.cy + D.half, D.cy - D.half, 0.01, 1);
  new THREE.Matrix4()
    .makeBasis(D.r, D.u, D.f)
    .setPosition(D.O.clone().addScaledVector(D.f, 0.5))
    .decompose(cam.position, cam.quaternion, cam.scale);
  cam.updateMatrixWorld(true);
  const rt = new THREE.WebGLRenderTarget(T, T, { depthBuffer: true });
  const prevRT = R.getRenderTarget();
  const cc = R.getClearColor(new THREE.Color());
  const ca = R.getClearAlpha();
  const auto = R.autoClear;
  const buf = new Uint8Array(T * T * 4);
  const nbuf = new Uint8Array(T * T * 4);
  try {
    R.setRenderTarget(rt);
    R.setClearColor(0x000000, 0);
    R.autoClear = true;
    R.render(sc, cam);
    R.readRenderTargetPixels(rt, 0, 0, T, T, buf);
    mesh.material = nmat;
    R.render(sc, cam);
    R.readRenderTargetPixels(rt, 0, 0, T, T, nbuf);
  } finally {
    R.setRenderTarget(prevRT);
    R.setClearColor(cc, ca);
    R.autoClear = auto;
    rt.dispose();
    mat.dispose();
    nmat.dispose();
  }
  // 読み出した画素は下の行から並ぶので、上の行からに直す
  const flip = (b) => {
    const out = new Uint8ClampedArray(T * T * 4);
    const row = T * 4;
    for (let y = 0; y < T; y++) out.set(b.subarray((T - 1 - y) * row, (T - y) * row), y * row);
    return out;
  };
  return { col: flip(buf), nrm: flip(nbuf) };
}

// ---------- 目と口の塗りつぶし ----------
// unk の画素の色を、周りの色からなめらかに補う（ラプラス方程式を解く）。img を書きかえる。
// img は T×T×4 の画像、unk は補う画素の番号、src は参照してよい画素が 1 の配列
function inpaint(img, unk, src, T) {
  const N = T * T;
  const st = new Uint8Array(N); // 0 使わない、1 参照元、2 補う画素
  for (let i = 0; i < N; i++) st[i] = src[i] ? 1 : 0;
  for (const i of unk) st[i] = 2;
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    col[i * 3] = img[i * 4];
    col[i * 3 + 1] = img[i * 4 + 1];
    col[i * 3 + 2] = img[i * 4 + 2];
  }
  // 初期値。上下左右でいちばん近い参照元の色を、近いほど重くして平均する
  const DX = [1, -1, 0, 0];
  const DY = [0, 0, 1, -1];
  for (const i of unk) {
    const x = i % T;
    const y = (i / T) | 0;
    let w = 0;
    let r0 = 0;
    let g0 = 0;
    let b0 = 0;
    for (let d = 0; d < 4; d++) {
      let k = 1;
      let xx = x + DX[d];
      let yy = y + DY[d];
      while (xx >= 0 && xx < T && yy >= 0 && yy < T && st[yy * T + xx] !== 1) {
        k++;
        xx += DX[d];
        yy += DY[d];
        if (k > T) break;
      }
      if (xx < 0 || xx >= T || yy < 0 || yy >= T || k > T) continue;
      const j = yy * T + xx;
      const ww = 1 / k;
      r0 += col[j * 3] * ww;
      g0 += col[j * 3 + 1] * ww;
      b0 += col[j * 3 + 2] * ww;
      w += ww;
    }
    if (w > 0) {
      col[i * 3] = r0 / w;
      col[i * 3 + 1] = g0 / w;
      col[i * 3 + 2] = b0 / w;
    }
  }
  // SOR 法で40回くり返してならす。使わない画素（st が 0）は、隣にあっても計算に入れない
  const n = unk.length;
  for (let it = 0; it < 40; it++) {
    for (let q = 0; q < n; q++) {
      const i = unk[q];
      const x = i % T;
      let c = 0;
      let r0 = 0;
      let g0 = 0;
      let b0 = 0;
      if (x > 0 && st[i - 1]) {
        r0 += col[i * 3 - 3];
        g0 += col[i * 3 - 2];
        b0 += col[i * 3 - 1];
        c++;
      }
      if (x < T - 1 && st[i + 1]) {
        r0 += col[i * 3 + 3];
        g0 += col[i * 3 + 4];
        b0 += col[i * 3 + 5];
        c++;
      }
      if (i >= T && st[i - T]) {
        const j = (i - T) * 3;
        r0 += col[j];
        g0 += col[j + 1];
        b0 += col[j + 2];
        c++;
      }
      if (i < N - T && st[i + T]) {
        const j = (i + T) * 3;
        r0 += col[j];
        g0 += col[j + 1];
        b0 += col[j + 2];
        c++;
      }
      if (!c) continue;
      col[i * 3] += 1.7 * (r0 / c - col[i * 3]);
      col[i * 3 + 1] += 1.7 * (g0 / c - col[i * 3 + 1]);
      col[i * 3 + 2] += 1.7 * (b0 / c - col[i * 3 + 2]);
    }
  }
  for (const i of unk) {
    img[i * 4] = col[i * 3];
    img[i * 4 + 1] = col[i * 3 + 1];
    img[i * 4 + 2] = col[i * 3 + 2];
    img[i * 4 + 3] = 255;
  }
}

// ---------- 表情の絵を作る ----------
// EXPRS の表情を並べたテクスチャを返す。法線の絵は D.ntex に入れる
function buildAtlas(D) {
  const C = CONFIG.face;
  const cfg = D.cfg;
  const T = C.tile;
  const W = T * COLS;
  const H = T * ROWS;
  const t0 = performance.now();
  const { col: base, nrm } = renderFront(D, T);
  const t1 = performance.now();
  const px = (x) => ((x - (D.cx - D.half)) / (2 * D.half)) * T;
  const py = (y) => ((D.cy + D.half - y) / (2 * D.half)) * T;
  const pl = (l) => (l / (2 * D.half)) * T;
  const [ex, ey, erx, ery] = cfg.eye;
  const M = cfg.mouth;
  const cov = cfg.cover || C.cover;
  // X・Y は目の中央、A・B は横と縦の半径（画素）。s は顔の外側の向きで、絵の左の目が -1
  const eyes = [-1, 1].map((s) => ({ s, X: px(D.cx + s * ex), Y: py(ey), A: pl(erx), B: pl(ery) }));
  const mouth = M ? { X: px(D.cx), Y: py(M[0]), A: pl(M[1]), B: pl(M[2]) } : null;
  // もとの目と口を隠す楕円 [中央x, 中央y, 横半径, 縦半径]
  const eyeEl = eyes.map((e) => [e.X, e.Y, e.A * cov[0], e.B * cov[1]]);
  const mc = cfg.mouthCover || C.mouthCover;
  const mouthEl = mouth ? [[mouth.X, mouth.Y, mouth.A * mc[0], Math.max(mouth.B * mc[1], mouth.A * 0.35)]] : [];
  // 楕円の中心からの距離の2乗（ふちが 1）を、画素ごとに求める。どの楕円からも遠い画素は 9
  const qMap = (els) => {
    const q = new Float32Array(T * T).fill(9);
    for (const [X, Y, a, b] of els) {
      for (let y = Math.max(0, Math.floor(Y - b)); y < Math.min(T, Math.ceil(Y + b)); y++) {
        for (let x = Math.max(0, Math.floor(X - a)); x < Math.min(T, Math.ceil(X + a)); x++) {
          const v = ((x + 0.5 - X) / a) ** 2 + ((y + 0.5 - Y) / b) ** 2;
          if (v < q[y * T + x]) q[y * T + x] = v;
        }
      }
    }
    return q;
  };
  // 画素の明るさ（0〜255）
  const lum = (i) => 0.299 * base[i * 4] + 0.587 * base[i * 4 + 1] + 0.114 * base[i * 4 + 2];
  // 楕円の中を周りの色で塗りつぶす。すぐ外側の明るさの中央値と比べ、暗すぎる画素（眉・まつげ・口の影）と
  // 明るすぎる画素（光る目のにじみ）は、色の参照元にしない。
  // 返り値の a は塗りつぶす濃さ。ふちの近くを薄くして、もとの絵につなぐ
  const fill = (q) => {
    const img = new Uint8ClampedArray(base);
    const unk = [];
    const ring = [];
    for (let i = 0; i < T * T; i++) {
      if (q[i] < 1) unk.push(i);
      else if (q[i] < 1.6 && base[i * 4 + 3]) ring.push(lum(i));
    }
    ring.sort((x, y) => x - y);
    const med = ring[ring.length >> 1] || 0;
    const lo = med * (cfg.dark ?? 0.62);
    // 上限が効くのは、光る目がにじむ暗い顔だけ。明るい顔では 255 を超える
    const hi = med * 2.2 + 40;
    const src = new Uint8Array(T * T);
    for (let i = 0; i < T * T; i++) {
      const l = lum(i);
      src[i] = base[i * 4 + 3] && q[i] >= 1 && l >= lo && l <= hi ? 1 : 0;
    }
    inpaint(img, unk, src, T);
    const a = new Float32Array(T * T);
    for (const i of unk) a[i] = 1 - smoothstep(0.86, 1, q[i]);
    return { img, a };
  };
  const qE = qMap(eyeEl);
  const qM = mouth ? qMap(mouthEl) : null;
  const eyeF = fill(qE);
  const mouthF = qM ? fill(qM) : null;
  // 法線も、目と口の範囲を周りから補う。目のふくらみや唇の凹凸のない面になる
  const nunk = [];
  const nsrc = new Uint8Array(T * T);
  for (let i = 0; i < T * T; i++) {
    if (qE[i] < 1 || (qM && qM[i] < 1)) nunk.push(i);
    else if (nrm[i * 4 + 3]) nsrc[i] = 1;
  }
  inpaint(nrm, nunk, nsrc, T);
  const ntex = new THREE.DataTexture(new Uint8Array(nrm.buffer), T, T, THREE.RGBAFormat, THREE.UnsignedByteType);
  ntex.flipY = false;
  ntex.generateMipmaps = false;
  ntex.minFilter = ntex.magFilter = THREE.LinearFilter;
  ntex.needsUpdate = true;
  ntex.name = `face-nrm-${D.key}`;
  D.ntex = ntex;
  const t2 = performance.now();

  // 目と口の線を canvas に描く。表情ごとに、1枚の中の決まったマスへ描く
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.lineCap = g.lineJoin = 'round';
  // ロボのように顔が画面のキャラ。線を光らせ、頬の赤みはつけない
  const screen = cfg.style === 'screen';
  const ink = cfg.ink || C.ink;
  const lw = Math.max(1.6, Math.min(...eyes.map((e) => e.B)) * (screen ? 0.42 : 0.3));
  const line = (w = 1) => {
    g.strokeStyle = ink;
    g.lineWidth = lw * w;
    if (screen) {
      g.shadowColor = ink;
      g.shadowBlur = lw * 1.6;
    } else g.shadowBlur = 0;
    g.stroke();
  };
  const blush = (e) => {
    if (screen) return;
    g.fillStyle = 'rgba(255,110,120,0.32)';
    g.shadowBlur = 0;
    g.beginPath();
    g.ellipse(e.X + e.s * e.A * 0.2, e.Y + e.B * 1.75, e.A * 0.6, e.B * 0.38, 0, 0, Math.PI * 2);
    g.fill();
  };
  const draw = {
    blink() {
      for (const e of eyes) {
        g.beginPath();
        g.moveTo(e.X - e.A * 0.95, e.Y + e.B * 0.05);
        g.quadraticCurveTo(e.X, e.Y + e.B * 0.8, e.X + e.A * 0.95, e.Y + e.B * 0.05);
        line(1.1);
        g.beginPath();
        g.moveTo(e.X + e.s * e.A * 0.9, e.Y + e.B * 0.1);
        g.lineTo(e.X + e.s * e.A * 1.18, e.Y - e.B * 0.22);
        line(0.8); // 目じりのまつげ
      }
    },
    happy() {
      for (const e of eyes) {
        blush(e);
        g.beginPath();
        g.moveTo(e.X - e.A * 0.85, e.Y + e.B * 0.45);
        g.quadraticCurveTo(e.X, e.Y - e.B * 1.15, e.X + e.A * 0.85, e.Y + e.B * 0.45);
        line(1.25);
      }
    },
    effort() {
      for (const e of eyes) {
        // 「＞＜」の形。とがった方が顔の内側
        g.beginPath();
        g.moveTo(e.X + e.s * e.A * 0.75, e.Y - e.B * 0.8);
        g.lineTo(e.X - e.s * e.A * 0.6, e.Y);
        g.lineTo(e.X + e.s * e.A * 0.75, e.Y + e.B * 0.8);
        line(1.3);
      }
    },
    sad() {
      for (const e of eyes) {
        // 閉じた目。顔の内側の端が上がる
        g.beginPath();
        g.moveTo(e.X + e.s * e.A * 0.9, e.Y + e.B * 0.45);
        g.quadraticCurveTo(e.X, e.Y + e.B * 0.75, e.X - e.s * e.A * 0.85, e.Y - e.B * 0.2);
        line(1.15);
      }
      const e = eyes[1]; // 絵の右側の目の下に、涙を描く
      const tx = e.X + e.s * e.A * 0.55;
      const ty = e.Y + e.B * 1.15;
      const tr = Math.max(2, e.B * 0.42);
      g.shadowBlur = 0;
      g.beginPath();
      g.moveTo(tx, ty - tr * 1.9);
      g.quadraticCurveTo(tx + tr, ty - tr * 0.2, tx, ty + tr);
      g.quadraticCurveTo(tx - tr, ty - tr * 0.2, tx, ty - tr * 1.9);
      g.fillStyle = screen ? ink : '#8fd3ff';
      g.fill();
      g.strokeStyle = screen ? ink : '#ffffff';
      g.lineWidth = Math.max(1, lw * 0.4);
      g.stroke();
      if (mouth) {
        // への字の口
        const h = mouth.A * 0.28;
        g.beginPath();
        g.moveTo(mouth.X - mouth.A * 0.5, mouth.Y + h * 0.7);
        g.quadraticCurveTo(mouth.X, mouth.Y - h, mouth.X + mouth.A * 0.5, mouth.Y + h * 0.7);
        line(1);
      }
    },
    surprised() {
      if (!mouth) return;
      g.beginPath();
      g.ellipse(mouth.X, mouth.Y + mouth.A * 0.05, mouth.A * 0.22, mouth.A * 0.3, 0, 0, Math.PI * 2);
      g.fillStyle = screen ? ink : '#6b2b26';
      g.shadowBlur = screen ? lw * 1.6 : 0;
      g.shadowColor = ink;
      g.fill();
      if (!screen) line(0.7);
    },
  };
  // 表情ごとの、[目, 口] を塗りつぶすかどうか
  const hides = { blink: [1, 0], happy: [1, 0], effort: [1, 0], sad: [1, 1], surprised: [0, 1] };
  EXPRS.forEach((e, i) => {
    const ox = (i % COLS) * T;
    const oy = ((i / COLS) | 0) * T;
    g.save();
    g.beginPath();
    g.rect(ox, oy, T, T);
    g.clip();
    g.translate(ox, oy);
    draw[e]();
    g.restore();
  });
  const ink2 = g.getImageData(0, 0, W, H).data;
  const t3 = performance.now();

  // 塗りつぶした色の上に線を重ねて、1枚にまとめる。透明な所にも、もとの絵の色を入れておく。
  // 黒のままだと、縮小して描くときに隣の画素と混ざり、ふちが黒くなる
  const out = new Uint8Array(W * H * 4);
  EXPRS.forEach((e, i) => {
    const ox = (i % COLS) * T;
    const oy = ((i / COLS) | 0) * T;
    const [hE, hM] = hides[e];
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const s = y * T + x;
        const o = ((oy + y) * W + ox + x) * 4;
        let cr = base[s * 4];
        let cg = base[s * 4 + 1];
        let cb = base[s * 4 + 2];
        let ca = 0;
        if (hE && eyeF.a[s] > 0) {
          cr = eyeF.img[s * 4];
          cg = eyeF.img[s * 4 + 1];
          cb = eyeF.img[s * 4 + 2];
          ca = eyeF.a[s];
        }
        if (hM && mouthF && mouthF.a[s] > ca) {
          cr = mouthF.img[s * 4];
          cg = mouthF.img[s * 4 + 1];
          cb = mouthF.img[s * 4 + 2];
          ca = mouthF.a[s];
        }
        const sa = ink2[o + 3] / 255;
        const oa = sa + ca * (1 - sa);
        if (oa > 0) {
          out[o] = (ink2[o] * sa + cr * ca * (1 - sa)) / oa;
          out[o + 1] = (ink2[o + 1] * sa + cg * ca * (1 - sa)) / oa;
          out[o + 2] = (ink2[o + 2] * sa + cb * ca * (1 - sa)) / oa;
        } else {
          out[o] = cr;
          out[o + 1] = cg;
          out[o + 2] = cb;
        }
        out[o + 3] = Math.round(oa * 255);
      }
    }
  });
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  tex.name = `face-${D.key}`;
  // 作るのにかかった時間（ミリ秒）。tools/face-sheet.html に表示する
  D.ms = { front: t1 - t0, fill: t2 - t1, ink: t3 - t2, mix: performance.now() - t3 };
  return tex;
}

// ---------- 体の材質への組みこみ ----------
// 体の材質のシェーダーに、シールの投影を足す。もとの onBeforeCompile があれば、その後に処理する。
//   uFaceBox    cx、cy、half、zMin
//   uFaceTile   xy は表情のマスの位置、z は出すかどうか、w は凹凸をならす強さ
const FRAG_HEAD = `varying vec3 vFaceP;
varying vec3 vFaceN;
varying vec3 vFaceAR;
varying vec3 vFaceAU;
varying vec3 vFaceAF;
uniform sampler2D uFaceNrm;
uniform sampler2D uFaceMap;
uniform vec3 uFaceO;
uniform vec3 uFaceR;
uniform vec3 uFaceU;
uniform vec3 uFaceF;
uniform vec4 uFaceBox;
uniform vec4 uFaceTile;`;
const FRAG_MAP = `float faceA = 0.0;
  vec2 faceUV = vec2(0.5);
  if (uFaceTile.z > 0.5) {
    vec3 fd = vFaceP - uFaceO;
    vec2 fst = (vec2(dot(fd, uFaceR), dot(fd, uFaceU)) - uFaceBox.xy) / uFaceBox.z * 0.5 + 0.5;
    vec2 fuv = clamp(fst, 0.003, 0.997);
    faceUV = fuv;
    vec4 fc = texture2D(uFaceMap, vec2((uFaceTile.x + fuv.x) / ${COLS}.0, (uFaceTile.y + 1.0 - fuv.y) / ${ROWS}.0));
    float fin = step(0.0, fst.x) * step(fst.x, 1.0) * step(0.0, fst.y) * step(fst.y, 1.0) * step(uFaceBox.w, dot(fd, uFaceF));
    faceA = fc.a * fin * smoothstep(-0.35, -0.05, dot(normalize(vFaceN), uFaceF));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * fc.rgb, faceA);
  }`;
const PATCHED = new WeakSet();
function patch(m, U) {
  if (!m || PATCHED.has(m)) return;
  PATCHED.add(m);
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFaceP;\nvarying vec3 vFaceN;\nvarying vec3 vFaceAR;\nvarying vec3 vFaceAU;\nvarying vec3 vFaceAF;\nuniform vec3 uFaceR;\nuniform vec3 uFaceU;\nuniform vec3 uFaceF;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFaceP = position; vFaceN = normal;')
      // 顔の右・上・前の向きを、骨で動かしたあとのカメラ座標で渡す
      .replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
#ifdef USE_SKINNING
  mat3 faceSk = mat3(skinMatrix);
#else
  mat3 faceSk = mat3(1.0);
#endif
  vFaceAR = normalMatrix * (faceSk * uFaceR); vFaceAU = normalMatrix * (faceSk * uFaceU); vFaceAF = normalMatrix * (faceSk * uFaceF);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n  ${FRAG_MAP}`)
      // シールを貼った所は、凹凸をならした法線で光を計算する（強さは CONFIG.face.flat）。
      // そのままだと、もとの目やまつげ、唇の凹凸が線になって見える
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  if (faceA > 0.0) {
    vec3 fsn = texture2D(uFaceNrm, vec2(faceUV.x, 1.0 - faceUV.y)).xyz * 2.0 - 1.0;
    normal = normalize(mix(normal, normalize(fsn.x * vFaceAR + fsn.y * vFaceAU + fsn.z * vFaceAF), faceA * uFaceTile.w));
  }`,
      );
  };
  m.customProgramCacheKey = function () {
    return `${prevKey.call(this)}|face`;
  };
  m.needsUpdate = true;
}

// キャラ1人分の表情を作る。シールを使わないキャラや、機能が OFF のときは null を返す。
// model は { gltf, info }（js/assets.js の loadModel の返り値）、mix は createMixamoBody の返り値
export function createFace(model, mix) {
  if (!faceOn() || !model?.gltf || !mix?.holder) return null;
  const key = String(model.info?.id || '')
    .split('.')
    .pop();
  const D = modelData(model.gltf, key);
  if (!D || D.cfg.off) return null;
  let body = null;
  mix.holder.traverse((o) => {
    if (!body && o.isSkinnedMesh) body = o;
  });
  if (!body) return null;
  const U = {
    uFaceMap: { value: null },
    uFaceO: { value: D.O },
    uFaceR: { value: D.r },
    uFaceU: { value: D.u },
    uFaceF: { value: D.f },
    uFaceBox: { value: new THREE.Vector4(D.cx, D.cy, D.half, D.zMin) },
    uFaceTile: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFaceNrm: { value: null },
  };
  patch(body.material, U);
  let cur = -1;
  let curOn = 0;
  const hasMouth = !!D.cfg.mouth;
  return {
    key,
    // 表情（expr）とまばたき（blink）に合うシールを出す。毎フレーム呼ぶ
    set(expr, blink) {
      // 絵は、キャラを出してすぐに作る。必要になってから作ると、試合の途中で画面が止まるため。
      // 何人もいるときは、gapMs ミリ秒ずつ間をあけて1人ずつ作る
      if (!D.tex && !D.failed && R && performance.now() - lastBuild > (CONFIG.face.gapMs ?? 150)) {
        try {
          D.tex = buildAtlas(D);
        } catch (e) {
          D.failed = true;
          console.warn('顔の シールを 作れなかった', key, e?.message || e);
        }
        lastBuild = performance.now();
      }
      let t = -1;
      if (expr === 'happy' || expr === 'effort' || expr === 'sad') t = TILE[expr];
      else if (blink) t = TILE.blink;
      else if (expr === 'surprised' && hasMouth) t = TILE.surprised;
      const on = t >= 0 && D.tex ? 1 : 0;
      if (t === cur && on === curOn) return;
      cur = t;
      curOn = on;
      U.uFaceMap.value = D.tex;
      U.uFaceNrm.value = D.ntex || null;
      U.uFaceTile.value.set(
        Math.max(t, 0) % COLS,
        (Math.max(t, 0) / COLS) | 0,
        on,
        D.cfg.flat ?? CONFIG.face.flat ?? 0,
      );
    },
    // 今のシールの番号（EXPRS の順）。出していなければ -1
    get tile() {
      return cur;
    },
    // 目を閉じたシールを出しているか。「びっくり」だけは目を隠さない
    get eyesShut() {
      return curOn === 1 && cur !== TILE.surprised;
    },
  };
}
