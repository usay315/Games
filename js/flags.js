// 育つスタジアム（docs/screens-3d.md の E）：トロフィーの 絵・ゆれる 旗・観客席の 旗
// ・トロフィーの 絵（trophyAtlas）：24こまでの トロフィーの アイコン（js/icons.js）を 1まいの 絵に ならべる（色つき・灰色）。旗と ずかんの 棚の 名札で 同じ 絵を つかう
//   アイコンは SVG の 絵なので 読みこみを まってから 描く（それまでは 色の 丸だけ）
//   灰色は 色つきを 写して 1つずつ 色を ぬく（Safari の canvas は filter が きかない）
// ・旗（createFlagMesh）：ポールと 布を 1つの 形にして、何本でも まとめて1回で 描く（InstancedMesh）
//   布は シェーダーの 中で 波のように ゆらす（CPU は 時計を 進めるだけ）。旗ごとに 波の ずれ（立つ 場所から）
// ・観客席の 旗（createStadiumFlags）：とった トロフィー 1こに 1本（その アイコンの 旗）。おくの 観客席の うしろ（スコアボードの 横）から、横の 観客席の おく半分へ
//   試合の カメラから 見える 所だけに 立てる（描く回数 +1）。新しく ふえた 旗は 地面から にょきっと 生える
// ・数字は js/config.js の CONFIG.flags
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { iconURL } from './icons.js';
import { clamp01 } from './util.js';

const F = CONFIG.flags;
const TC = 6;
const TR = 4;
const PX = CONFIG.texSize?.flagPx || 128; // トロフィーは 6れつ × 4だん（24こまで。12/10 に 21こめを 足して 5れつ から ふやした）。1こまの 点の 数は CONFIG.texSize（VS-1c：128 → 64）
const COLS = TC * 2;
const ROWS = TR + 1; // 左の 6れつ：色つき、右の 6れつ：灰色（まだ とっていない）。いちばん下の だん：1色（白・ポール・まるい 光）
const TROPHY_MAX = TC * TR;

// trophies：js/trophies.js の TROPHIES（24こまで・6×4 に ならべる）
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
  // 灰色：色つきを 写して、色を ぬいて 暗く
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
  g.fillRect(0, TR * PX, PX, PX); // 0：白
  g.fillStyle = F.poleColor;
  g.fillRect(PX, TR * PX, PX, PX); // 1：ポール
  // 2：まるい 光（まん中が 明るく、まわりは うすく。ずかんの 棚の うしろの 光）
  const gr = g.createRadialGradient(2.5 * PX, (TR + 0.42) * PX, 0, 2.5 * PX, (TR + 0.42) * PX, PX * 0.62);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.45, 'rgb(150,150,150)');
  gr.addColorStop(1, 'rgb(46,46,46)');
  g.fillStyle = gr;
  g.fillRect(2 * PX, TR * PX, PX, PX);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // アイコン（SVG）を 読んでから 白い 丸の 上に 描く → 灰色も 作りなおす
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
    // i ばんめの トロフィーの 絵の 左下（UV）。gray：灰色の 方
    tile: (i, gray = false, out = new THREE.Vector2()) =>
      out.set(((i % TC) + (gray ? TC : 0)) / COLS, 1 - (Math.floor(i / TC) + 1) / ROWS),
    // 1色の 所の まん中（0：白・1：ポール）
    solid: (k, out = new THREE.Vector2()) => out.set((k + 0.5) / COLS, 0.5 / ROWS),
    // まるい 光の 絵の 左下（UV）
    halo: (out = new THREE.Vector2()) => out.set(2 / COLS, 0),
  };
}

// 旗の 時計（ぜんぶの 旗で 1つ）。かぜ（ハプニング天気：setFlagWind 0〜1）で 時計が はやく・波が 大きく（ゆっくり かわる）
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

// 形：ポール（根もと y=0）と 布（ポールの てっぺんから +X へ。表は +Z）。aFlag：布は 1・ポールは 0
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
      // 絵：布は その トロフィーの 絵（aTile.z < 0 は 左右を 入れかえる：うらから 見る 旗）。ポールは 1色
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vec2 fuv = vec2(aTile.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y) * 0.92 + 0.04;
  vMapUv = aFlag > 0.5 ? aTile.xy + fuv * uTile : uPole;
#endif`,
      )
      // 波：ポールから はなれるほど 大きく（布の 向き ＝ 光の 当たり方も 波に あわせる）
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

// n 本の 旗（まだ 0本）。setFlag(k, 場所, 向き, トロフィーの 番号, うら, 大きさ)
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

// 観客席の 旗：set(とった トロフィーの 番号の 列) で 本数が かわる
export function createStadiumFlags({ scene, art }) {
  const S = F.stand;
  const slots = [];
  // 左右 こうごに。布は 手前（+Z）を 向いて 外へ なびく（右は 表、左は うらを 手前に 向けて 絵を 左右 入れかえる）
  for (const [x, z] of S.slots) {
    for (const side of [-1, 1]) {
      slots.push({ pos: new THREE.Vector3(side * x, 0, z), yaw: side < 0 ? Math.PI : 0, back: side < 0 });
    }
  }
  const mesh = createFlagMesh(art, slots.length);
  mesh.frustumCulled = false; // 本数で 大きさが かわるので（観客席の ぐるりに いつも ある）
  scene.add(mesh);
  let list = [];
  let grow = [];
  const place = (k, sy) => {
    const s = slots[k];
    mesh.setFlag(k, s.pos, s.yaw, list[k], s.back, 1, sy);
  };
  return {
    mesh,
    // ids：トロフィーの 番号（0〜19）の 列。pop：ふえた 旗を 生やす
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
        const e = u < 1 ? 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) : 1; // ぐっと のびて 少し もどる
        place(g.k, Math.max(0.001, e));
      }
      grow = grow.filter((g) => g.t < S.pop);
    },
  };
}
