// キャラの光。ふちの光（リムライト）、つや、画面の色の仕上げ（LUT）の3つ。値は CONFIG.look
//
// まだ既定で有効にしていないので、?vs=1 か ?look=1 をつけたときだけ働く。無効なら、キャラの材質はつやのない Lambert になる。
// どれも描画の回数を増やさない。色や強さは全キャラが同じ uniform を見るので、天気や画質で変えても材質を作り直さない。
//   ふちの光    材質の自己発光（emissive）に、カメラから見た輪郭の明るさを足す
//   つや        材質を Lambert から Phong に変え、太陽の反射光を足す。体の色の計算は同じで、影の中には出ない
//   色の仕上げ  コードで作る 3D の表（LookupTexture）を、トーンマップのあとの色に1回引く。js/post.js の EffectPass に入る
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { smoothstep } from './util.js';
import { query, featureOn } from './url-params.js';

const L = CONFIG.look;
const LOOK_ON = featureOn(L, 'look');
// ?lookOff= に書いた部分だけを消す（rim・gloss・lut）。どれが効いているかを見くらべるときに使う
const OFF = new Set((query.get('lookOff') || '').split(','));
export const LOOK_LUT = LOOK_ON && !OFF.has('lut');
const RIM = OFF.has('rim') ? 0 : 1;

const R = L.rim;
// 全キャラの材質が共有する uniform
const U = {
  lookRimC: { value: new THREE.Color(R.color) },
  lookRimK: { value: new THREE.Vector4(R.pow, R.k * RIM, R.up, R.albedo) },
  lookRimD: { value: new THREE.Vector3(...R.dir).normalize() },
  lookGloss: { value: 1 },
};

// 材質にふちの光とつやの計算を足す。ほかのファイルが設定した onBeforeCompile があれば、そのあとに続けて実行する。
// gloss はつやの強さで、0 ならつやなし。three.js の Phong は逆光のとき、フレネルの計算で白く光りすぎる。
// そこで材質の specular を白にしてフレネルを効かせず、強さはシェーダーの中で gloss を掛けて決める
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

// キャラの体の材質を作る（js/mixamo.js、js/avatar.js のおばけ、マイせんしゅのパーツ）。
// opts は map・normalMap・side など。key は素材 id（char.robo など）で、キャラごとのつやの強さを選ぶ
export function bodyMaterial(opts, key) {
  if (!LOOK_ON) return new THREE.MeshLambertMaterial(opts);
  if (OFF.has('gloss')) return addRim(new THREE.MeshLambertMaterial(opts), 0);
  const G = { ...L.gloss, ...(L.gloss.chars?.[key] || {}) };
  const m = new THREE.MeshPhongMaterial({ ...opts, shininess: G.shine, specular: 0xffffff });
  return addRim(m, G.spec);
}

// js/assets.js が作った Lambert の材質を、ふちの光とつやのある材質に置きかえる。マイせんしゅのパーツとくつに使う。
// 同じ材質からは1回だけ作る
const conv = new WeakMap();
export function lookOf(m, key) {
  if (!LOOK_ON || !m?.isMeshLambertMaterial) return m;
  if (!conv.has(m)) {
    conv.set(m, bodyMaterial({ map: m.map, normalMap: m.normalMap, color: m.color, side: m.side }, key));
  }
  return conv.get(m);
}

// 天気に合わせて、ふちの光の色と強さを変える。key は js/stages.js の WEATHERS のキー
export function setLookWeather(key) {
  const w = R.weather?.[key] || {};
  U.lookRimC.value.set(w.color ?? R.color);
  U.lookRimK.value.y = R.k * (w.k ?? 1) * RIM;
}
// 画質に合わせて、つやを出すかどうかを決める。tier は js/post.js の画質のキー
let tierG = 1;
let studioG = 1;
export function setLookTier(tier) {
  tierG = L.gloss.tiers.includes(tier) ? 1 : 0;
  U.lookGloss.value = tierG * studioG;
}
// 台座のキャラやアップを写すときに、つやを弱める。前から照らす光（js/game/portrait-light.js）が加わり、顔が白く光るため。
// k は 0（ふだんどおり）〜 1（いちばん弱い）
export function setLookStudio(k) {
  studioG = 1 - (L.gloss.studio ?? 0) * k;
  U.lookGloss.value = tierG * studioG;
}

// 色の仕上げに使う表を作る。画面の色（0〜1）を引くと、仕上げたあとの色が返る。LookupTexture は postprocessing のクラス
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
    // 薄い色だけをあざやかにする。もともと濃い色は変えない
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const k = 1 + T.vibrance * (1 - sat);
    r = lum + (r - lum) * k;
    g = lum + (g - lum) * k;
    b = lum + (b - lum) * k;
    // 暗い所は少し青く、明るい所は少し暖かくする
    const sh = 1 - smoothstep(0, 0.55, lum);
    const hi = smoothstep(0.5, 1, lum);
    r += T.shadow[0] * sh + T.high[0] * hi;
    g += T.shadow[1] * sh + T.high[1] * hi;
    b += T.shadow[2] * sh + T.high[2] * hi;
    // 真っ黒を濃い紺にする
    r = T.lift[0] + r * (1 - T.lift[0]);
    g = T.lift[1] + g * (1 - T.lift[1]);
    b = T.lift[2] + b * (1 - T.lift[2]);
    d[i] = Math.min(1, Math.max(0, r));
    d[i + 1] = Math.min(1, Math.max(0, g));
    d[i + 2] = Math.min(1, Math.max(0, b));
  }
  lut.name = 'look';
  // 8bit の表なら、どの GPU でもなめらかに引ける
  lut.convertToUint8();
  return lut;
}
