// トロフィーの旗。トロフィーを1つ取るごとに、観客席のうしろの旗が1本増える
//
//   trophyAtlas         トロフィーのアイコンを1枚の絵に並べる。旗と、ずかんの棚の名札で使う
//   createFlagMesh      ポールと布の旗を何本でも1回でまとめて描く。布の揺れはシェーダーで計算する
//   createStadiumFlags  観客席の旗。試合のカメラに映る所だけに立てる
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { iconURL } from './icons.js';
import { clamp01 } from './util.js';

const F = CONFIG.flags;
// トロフィーの絵は横6、縦4の24個まで。PX は1個の大きさ（px）
const TC = 6;
const TR = 4;
const PX = CONFIG.texSize?.flagPx || 128;
// 絵の左半分は色つき、右半分は灰色（まだ取っていないもの）。一番下の段は、白、ポールの色、丸い光
const COLS = TC * 2;
const ROWS = TR + 1;
const TROPHY_MAX = TC * TR;

// trophies は js/trophies.js の TROPHIES。25個目からは入らない
export function trophyAtlas(trophies) {
  const cv = document.createElement('canvas');
  cv.width = COLS * PX;
  cv.height = ROWS * PX;
  const g = cv.getContext('2d');
  const list = trophies.slice(0, TROPHY_MAX);
  const at = (i) => [(i % TC) * PX, Math.floor(i / TC) * PX];
  list.forEach((t, i) => {
    const [x, y] = at(i);
    g.fillStyle = F.palette[i % F.palette.length];
    g.fillRect(x, y, PX, PX);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath();
    g.arc(x + PX / 2, y + PX / 2, PX * 0.37, 0, Math.PI * 2);
    g.fill();
  });
  // 色つきの絵を右半分に写し、灰色にして暗くする。Safari の canvas は filter に対応していないので、画素ごとに計算する
  const gray = () => {
    const img = g.getImageData(0, 0, TC * PX, TR * PX);
    const d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      d[k] = d[k + 1] = d[k + 2] = (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) * F.grayK;
    }
    g.putImageData(img, TC * PX, 0);
  };
  gray();
  g.fillStyle = '#ffffff';
  g.fillRect(0, TR * PX, PX, PX); // 白
  g.fillStyle = F.poleColor;
  g.fillRect(PX, TR * PX, PX, PX); // ポールの色
  // 丸い光。ずかんの棚で、くぼみの背景に使う
  const gr = g.createRadialGradient(2.5 * PX, (TR + 0.42) * PX, 0, 2.5 * PX, (TR + 0.42) * PX, PX * 0.62);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.45, 'rgb(150,150,150)');
  gr.addColorStop(1, 'rgb(46,46,46)');
  g.fillStyle = gr;
  g.fillRect(2 * PX, TR * PX, PX, PX);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // アイコンの SVG は読みこみを待ってから描き、灰色の絵も作り直す。それまでは色の丸だけが見える
  const S = Math.round(PX * 0.6);
  Promise.all(
    list.map((t) => {
      const im = new Image();
      im.src = iconURL(t.icon, S);
      return im.decode().then(
        () => im,
        () => null,
      );
    }),
  ).then((ims) => {
    ims.forEach((im, i) => {
      if (!im) return;
      const [x, y] = at(i);
      g.drawImage(im, x + (PX - S) / 2, y + (PX - S) / 2, S, S);
    });
    gray();
    tex.needsUpdate = true;
  });
  return {
    tex,
    size: new THREE.Vector2(1 / COLS, 1 / ROWS),
    // i 番目のトロフィーの絵の左下（UV）。gray が true なら灰色の絵
    tile: (i, gray = false, out = new THREE.Vector2()) =>
      out.set(((i % TC) + (gray ? TC : 0)) / COLS, 1 - (Math.floor(i / TC) + 1) / ROWS),
    // 1色で塗った所の中心（UV）。k は 0 が白、1 がポールの色
    solid: (k, out = new THREE.Vector2()) => out.set((k + 0.5) / COLS, 0.5 / ROWS),
    // 丸い光の絵の左下（UV）
    halo: (out = new THREE.Vector2()) => out.set(2 / COLS, 0),
  };
}

// 旗を揺らす時計。全部の旗で共通に使う。
// 風が強いほど（setFlagWind に 0〜1 で渡す）速く進み、波も大きくなる。強さはゆっくり変わる
const clock = { value: 0 };
let wave = null;
let windK = 0;
let windWant = 0;
export const tickFlags = (dt) => {
  windK += (windWant - windK) * Math.min(1, dt * 1.5);
  const k = windK * CONFIG.weather.wind.flag;
  clock.value = (clock.value + dt * (1 + k * 1.5)) % 1000;
  if (wave) wave.value.x = F.wave.amp * (1 + k);
};
export const setFlagWind = (k) => {
  windWant = clamp01(k || 0);
};

// 旗1本の形。ポールの根もとが原点で、布はポールの上端から +X へ伸びる（表は +Z）。
// aFlag は布の頂点が 1、ポールの頂点が 0
let baseGeo = null;
function flagGeometry() {
  if (baseGeo) return baseGeo;
  const P = F.pole;
  const W = F.cloth;
  const mark = (geo, v) =>
    geo.setAttribute(
      'aFlag',
      new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(v), 1),
    );
  const cloth = mark(new THREE.PlaneGeometry(W.w, W.h, 12, 2).translate(P.r + W.w / 2, P.h - W.h / 2 - 0.06, 0), 1);
  const pole = mark(new THREE.CylinderGeometry(P.r, P.r * 1.3, P.h, 8, 1).translate(0, P.h / 2, 0), 0);
  const tip = mark(new THREE.SphereGeometry(P.r * 2.2, 10, 6).translate(0, P.h + P.r, 0), 0);
  baseGeo = mergeGeometries([cloth, pole, tip]);
  return baseGeo;
}

let flagMat = null;
function flagMaterial(art) {
  if (flagMat) return flagMat;
  const m = new THREE.MeshStandardMaterial({ map: art.tex, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = clock;
    sh.uniforms.uTile = { value: art.size };
    sh.uniforms.uPole = { value: art.solid(1) };
    sh.uniforms.uWave = wave ||= { value: new THREE.Vector4(F.wave.amp, F.wave.k, F.wave.speed, F.cloth.w) };
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aFlag;
attribute vec3 aTile;
uniform float uTime;
uniform vec2 uTile, uPole;
uniform vec4 uWave;`,
      )
      // 布にはトロフィーの絵、ポールには1色を貼る。aTile.z が負の旗は裏から見えるので、絵の左右を入れかえる
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vec2 fuv = vec2(aTile.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y) * 0.92 + 0.04;
  vMapUv = aFlag > 0.5 ? aTile.xy + fuv * uTile : uPole;
#endif`,
      )
      // 布の波。ポールから離れるほど大きく揺れる。光の当たり方も変わるように、法線を波に合わせる
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
  float fPh0 = 0.0;
#ifdef USE_INSTANCING
  fPh0 = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.55;
#endif
  float fL = max(position.x, 0.0) * aFlag / uWave.w;
  float fPh = fL * uWave.w * uWave.y - uTime * uWave.z + fPh0;
  float fZ = uWave.x * fL * sin(fPh);
  float fD = uWave.x * (sin(fPh) / uWave.w + fL * uWave.y * cos(fPh)) * aFlag;
  objectNormal = mix(objectNormal, normalize(vec3(-fD, 0.0, 1.0)), aFlag);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  transformed.z += fZ;
  transformed.y -= fL * fL * uWave.x * 0.7;`,
      );
  };
  m.customProgramCacheKey = () => 'flag-wave';
  flagMat = m;
  return m;
}

// 旗を n 本まで置けるメッシュ。最初は0本。
// setFlag の引数は、何本目か、位置、向き、トロフィーの番号、裏から見えるか、大きさ、縦の伸び
export function createFlagMesh(art, n) {
  const base = flagGeometry();
  const geo = new THREE.BufferGeometry();
  geo.index = base.index;
  for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  geo.setAttribute('aTile', tiles);
  const mesh = new THREE.InstancedMesh(geo, flagMaterial(art), n);
  mesh.count = 0;
  mesh.name = 'flags';
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const s3 = new THREE.Vector3();
  const uv = new THREE.Vector2();
  mesh.setFlag = (k, pos, yaw, trophy, back = false, scale = 1, sy = 1) => {
    q.setFromAxisAngle(Y, yaw);
    mesh.setMatrixAt(k, m4.compose(pos, q, s3.set(scale, scale * sy, scale)));
    art.tile(trophy, false, uv);
    tiles.setXYZ(k, uv.x, uv.y, back ? -1 : 1);
    tiles.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}

// 観客席の旗。set に渡したトロフィーの数だけ立てる
export function createStadiumFlags({ scene, art }) {
  const S = F.stand;
  const slots = [];
  // 左右交互に並べる。布はどちらも外側へなびく。左の旗は裏が手前になるので、絵の左右を入れかえる
  for (const [x, z] of S.slots) {
    for (const side of [-1, 1]) {
      slots.push({ pos: new THREE.Vector3(side * x, 0, z), yaw: side < 0 ? Math.PI : 0, back: side < 0 });
    }
  }
  const mesh = createFlagMesh(art, slots.length);
  // 本数を変えても境界の球は計算し直されないので、視野の外なら描かない処理を切る
  mesh.frustumCulled = false;
  scene.add(mesh);
  let list = [];
  let grow = [];
  const place = (k, sy) => {
    const s = slots[k];
    mesh.setFlag(k, s.pos, s.yaw, list[k], s.back, 1, sy);
  };
  return {
    mesh,
    // ids はトロフィーの番号の配列。pop が true なら、増えた旗を0.25秒ずつずらして地面から生やす
    set(ids, { pop = false } = {}) {
      const before = mesh.count;
      list = ids.slice(0, slots.length);
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      grow = [];
      list.forEach((_, k) => {
        if (pop && k >= before) {
          grow.push({ k, t: -0.25 * (k - before) });
          place(k, 0.001);
        } else place(k, 1);
      });
    },
    update(dt) {
      if (!grow.length) return;
      for (const g of grow) {
        g.t += dt;
        const u = Math.min(1, Math.max(0, g.t) / S.pop);
        const e = u < 1 ? 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) : 1; // 少し伸びすぎてから戻る
        place(g.k, Math.max(0.001, e));
      }
      grow = grow.filter((g) => g.t < S.pop);
    },
  };
}
