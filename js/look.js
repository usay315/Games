// VS-5 光：キャラの ふちの 光（リムライト）・つや、画面の 色の 仕上げ（LUT）。値は CONFIG.look
// ・スイッチ：?vs=1 で ON・?vs=0 で OFF（ふだんは CONFIG.look.on）。OFF の ときは いまと 同じ 材質（Lambert）
// ・ふちの 光：材質の 光りの 足し算（emissive）に、カメラから 見た ふちの 明るさを 足す（variants.js の ふちの 色と 同じ 場所）
//   色と 強さは みんなで 1つ（てんきで かわる）。描く 回数は ふえない
// ・つや：Lambert を Phong に かえる。体の 色の 光り方（拡散）は 同じ 計算で、太陽の 白い 光り（影の 中は 出ない）だけ ふえる
//   強さは みんなで 1つの 数を かける（画質で 0 に できる。材質を 作り直さない）
// ・色の 仕上げ：その場で 作る 3D の 表（LookupTexture）を、トーンマップの あと（画面の 色）に 1回 引く。js/post.js の EffectPass に 入る
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { smoothstep } from './util.js';
import { query, featureOn } from './url-params.js';

const L = CONFIG.look;
// ?look=1 / ?look=0 は 光だけを 切りかえる（?vs=1&look=0 で 光の 前と 後を くらべる）
const LOOK_ON = featureOn(L, 'look');
// ?lookOff=rim,gloss,lut：その 部分だけ 消す（どれが 効いて いるか 見くらべる）
const OFF = new Set((query.get('lookOff') || '').split(','));
export const LOOK_LUT = LOOK_ON && !OFF.has('lut');
const RIM = OFF.has('rim') ? 0 : 1;

const R = L.rim;
const U = {
  lookRimC: { value: new THREE.Color(R.color) },
  lookRimK: { value: new THREE.Vector4(R.pow, R.k * RIM, R.up, R.albedo) },
  lookRimD: { value: new THREE.Vector3(...R.dir).normalize() },
  lookGloss: { value: 1 },
};

// 前の onBeforeCompile の あとに（face.js・shoes.js・variants.js と 同じ やり方）
// gloss：つやの 強さ（0 で つや なし）。three.js の Phong は 光が 後ろから 来ると（フレネル）白く 光りすぎる（台座で 顔が 白っぽく なった）。
// そこで 材質の specular は 白に して（フレネルが 効かない）、強さは ここで かける
function addRim(m, gloss) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  const chained = prev !== THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = function (sh, r) {
    if (chained) prev.call(this, sh, r);
    Object.assign(sh.uniforms, U, { lookSpec: { value: gloss || 0 } });
    let f = `uniform vec3 lookRimC;\nuniform vec4 lookRimK;\nuniform vec3 lookRimD;\nuniform float lookGloss;\nuniform float lookSpec;\n${
      sh.fragmentShader
    }`;
    f = f.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
  { float lrF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float lrU = clamp(dot(normal, lookRimD) * 0.5 + 0.5, 0.0, 1.0);
    totalEmissiveRadiance += lookRimC * mix(vec3(1.0), diffuseColor.rgb, lookRimK.w) * pow(lrF, lookRimK.x) * mix(1.0 - lookRimK.z, 1.0, lrU) * lookRimK.y; }`,
    );
    if (m.isMeshPhongMaterial) {
      f = f.replace(
        '#include <lights_phong_fragment>',
        '#include <lights_phong_fragment>\n  material.specularStrength *= lookGloss * lookSpec;',
      );
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = function () {
    return chained ? `${prevKey.call(this)}|lookRim` : 'lookRim';
  };
  return m;
}

// キャラの 体の 材質（mixamo.js・avatar.js の おばけ・マイせんしゅの パーツ）。opts：map・normalMap・side。key：modelId（つやの 強さ）
export function bodyMaterial(opts, key) {
  if (!LOOK_ON) return new THREE.MeshLambertMaterial(opts);
  if (OFF.has('gloss')) return addRim(new THREE.MeshLambertMaterial(opts), 0);
  const G = { ...L.gloss, ...(L.gloss.chars?.[key] || {}) };
  const m = new THREE.MeshPhongMaterial({ ...opts, shininess: G.shine, specular: 0xffffff });
  return addRim(m, G.spec);
}

// いまの Lambert（assets.js の simpleMaterial）を つやの ある 材質に（マイせんしゅの パーツ・Tripo の くつ。同じ 材質は 1回だけ 作る）
const conv = new WeakMap();
export function lookOf(m, key) {
  if (!LOOK_ON || !m?.isMeshLambertMaterial) return m;
  if (!conv.has(m)) {
    conv.set(m, bodyMaterial({ map: m.map, normalMap: m.normalMap, color: m.color, side: m.side }, key));
  }
  return conv.get(m);
}

// てんき（js/stages.js の WEATHERS の かぎ）：ふちの 光の 色と 強さ
export function setLookWeather(key) {
  const w = R.weather?.[key] || {};
  U.lookRimC.value.set(w.color ?? R.color);
  U.lookRimK.value.y = R.k * (w.k ?? 1) * RIM;
}
// 画質（js/post.js の tier）：つやを 出すか
let tierG = 1;
let studioG = 1;
export function setLookTier(tier) {
  tierG = L.gloss.tiers.includes(tier) ? 1 : 0;
  U.lookGloss.value = tierG * studioG;
}
// 台座（キャラ選び・ずかん）・アップの カメラ：前からの 強い 光（js/main.js の cutFill）が 足されるので、つやを へらす（顔が 白く 光らない）。k：0〜1
export function setLookStudio(k) {
  studioG = 1 - (L.gloss.studio ?? 0) * k;
  U.lookGloss.value = tierG * studioG;
}

// 色の 仕上げの 表（画面の 色 0〜1 → 0〜1）。LookupTexture：postprocessing の もの
let lut = null;
export function lookLUT(LookupTexture) {
  if (lut) return lut;
  const T = L.lut;
  const n = T.size;
  lut = LookupTexture.createNeutral(n);
  const d = lut.image.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    // うすい 色だけ あざやかに（もう こい 色は そのまま）
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const k = 1 + T.vibrance * (1 - sat);
    r = lum + (r - lum) * k;
    g = lum + (g - lum) * k;
    b = lum + (b - lum) * k;
    // 暗い 所は 少し 青く・明るい 所は 少し あたたかく
    const sh = 1 - smoothstep(0, 0.55, lum);
    const hi = smoothstep(0.5, 1, lum);
    r += T.shadow[0] * sh + T.high[0] * hi;
    g += T.shadow[1] * sh + T.high[1] * hi;
    b += T.shadow[2] * sh + T.high[2] * hi;
    // まっ黒を こい 紺に
    r = T.lift[0] + r * (1 - T.lift[0]);
    g = T.lift[1] + g * (1 - T.lift[1]);
    b = T.lift[2] + b * (1 - T.lift[2]);
    d[i] = Math.min(1, Math.max(0, r));
    d[i + 1] = Math.min(1, Math.max(0, g));
    d[i + 2] = Math.min(1, Math.max(0, b));
  }
  lut.name = 'look';
  lut.convertToUint8(); // 8bit の 表（どの GPU でも なめらかに 引ける）
  return lut;
}
