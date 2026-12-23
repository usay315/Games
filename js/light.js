// 光（Phase 1）：空の光（HDRI）・太陽と影・霧・露出。値は tools/lookdev.html で決めた assets/lookdev/default.json
// ・計算は tools/lookdev.js と同じ（調整ページで見たとおりの見た目になる）
// ・three.js 0.160 には scene.environmentIntensity がないので、材質ごとの envMapIntensity で空の光の強さを決める
// ・空の向きは回さない。太陽の向き（方角・高さ）を HDRI の太陽に合わせる（lookdev の「HDRI の太陽に合わせる」）
// ・URL：?debug=1（調整パネル。値を JSON でコピーできる）
// ・HDRI が読めないときは、空の光なしで描く（ゲームは止まらない）
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CONFIG } from './config.js';
import { manager } from './assets.js';
import { query } from './url-params.js';

const C = CONFIG.court;
const ROOT = (p) => new URL(`../${p}`, import.meta.url).href.split('?')[0] + new URL(import.meta.url).search;

// default.json がない・読めないときの光。default.json に無い項目も、ここの値で補う。形は lookdev.js の DEFAULTS と同じ
const FALLBACK_LOOK = {
  version: 1,
  env: {
    hdri: 'assets/hdri/sky_day_1k.hdr',
    on: false,
    intensity: 0.5,
    background: 'game',
    blurriness: 0,
    bgIntensity: 1,
  },
  hemi: { on: true, intensity: 1.0, sky: '#d2e6fa', ground: '#5e8a50' }, // sky・ground：空と地面の光の色（js/scene.js と同じ。てんきで変える）
  sun: {
    azimuth: 315,
    elevation: 60,
    intensity: 1.75,
    color: '#fff2df',
    mapSize: 2048,
    radius: 1,
    bias: -0.0004,
    normalBias: 0.02,
    fit: 0,
  },
  renderer: { toneMapping: 'None', exposure: 1.0 },
  fog: { on: true, color: '#b4bcca', near: 70, far: 170 },
  grade: { saturation: 0, contrast: 0, brightness: 0 },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const merge = (a, b) => {
  for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  return a;
};

// 決めた値（1回だけ読む。js/post.js も使う）
let lookP = null;
export function loadLook() {
  if (!lookP) {
    lookP = (async () => {
      try {
        const r = await fetch(ROOT('assets/lookdev/default.json'));
        if (r.ok) return merge(clone(FALLBACK_LOOK), await r.json());
      } catch {
        /* なければ前の光 */
      }
      return clone(FALLBACK_LOOK);
    })();
  }
  return lookP;
}

// 太陽の向き（lookdev.js と同じ）：方角 0°＝+Z（手前）、90°＝+X
export function sunDir(S) {
  const az = THREE.MathUtils.degToRad(S.sun.azimuth);
  const el = THREE.MathUtils.degToRad(S.sun.elevation);
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
}

// world：createWorld の返り値 { sun, hemi, sky }。onTone：トーンマップ・露出・色が変わったとき（js/post.js に知らせる）
// 空の 光（HDRI・半分の 浮動小数）を、よこ width まで 小さく する（となりの 点を 平均。明るさの 合計は かわらない）
//   映りこみ用の 絵（PMREM）の 大きさは HDRI の はばの 1/4 なので、1024 → 512 で GPU の 絵が 6MB → 1.5MB（VS-1c・CONFIG.texSize.envWidth）
//   空の 絵（背景）には もとの 大きさの HDRI を 使う
function shrinkHDR(tex, width) {
  const im = tex.image;
  const f = width ? Math.round((im?.width || 0) / width) : 0;
  if (f < 2 || !(im.data instanceof Uint16Array) || im.width % f || im.height % f) return tex;
  const W = im.width;
  const w = W / f;
  const h = im.height / f;
  const src = im.data;
  const ch = src.length / (W * im.height);
  const n = f * f;
  const { fromHalfFloat: from, toHalfFloat: to } = THREE.DataUtils;
  const out = new Uint16Array(w * h * ch);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        for (let dy = 0; dy < f; dy++) {
          for (let dx = 0; dx < f; dx++) sum += from(src[((y * f + dy) * W + x * f + dx) * ch + c]);
        }
        out[(y * w + x) * ch + c] = to(sum / n);
      }
    }
  }
  const t = new THREE.DataTexture(out, w, h, tex.format, tex.type);
  Object.assign(t, {
    mapping: tex.mapping,
    colorSpace: tex.colorSpace,
    flipY: tex.flipY,
    minFilter: tex.minFilter,
    magFilter: tex.magFilter,
    generateMipmaps: false,
  });
  t.needsUpdate = true;
  return t;
}

export async function createLight(scene, renderer, world, { onTone } = {}) {
  const S = await loadLook();
  const { sun, hemi, sky } = world;
  scene.add(sun.target);
  const gameBg = scene.background;
  let envRT = null;
  let hdriTex = null;
  let hdriPath = null;
  let shadowCap = Infinity; // 影の 絵の 大きさの 上限（画質ごと：CONFIG.post.quality の shadowSize。main.js の applyDetail が きめる）
  const aimV = new THREE.Vector3();

  // 影のカメラ：影を落とす物（人・ネット・審判台・ベンチ）がある範囲が、ちょうど入る大きさ（lookdev.js の fitShadow と同じ。横はベンチまで）
  function fitShadow(d = sunDir(S)) {
    sun.position.copy(d).multiplyScalar(40);
    sun.target.position.set(0, 0, 0);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    const c = sun.shadow.camera;
    if (!S.sun.fit) {
      Object.assign(c, { left: -16, right: 16, top: 20, bottom: -20, near: 1, far: 70 });
      c.updateProjectionMatrix();
      return;
    } // 前の範囲
    const halfX = C.doublesWidth / 2 + 3.5;
    const halfZ = C.length / 2 + C.backRoom + 1;
    const top = 3.5;
    const view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0));
    const inv = view.clone().invert();
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const x of [-halfX, halfX]) {
      for (const y of [0, top]) {
        for (const z of [-halfZ, halfZ]) box.expandByPoint(p.set(x, y, z).sub(sun.position).applyMatrix4(inv));
      }
    }
    const f = S.sun.fit;
    c.left = box.min.x * f;
    c.right = box.max.x * f;
    c.bottom = box.min.y * f;
    c.top = box.max.y * f;
    c.near = Math.max(0.5, -box.max.z - 5);
    c.far = -box.min.z + 5;
    c.updateProjectionMatrix();
  }

  // 空の光の強さ：材質ごと（あとから足した物にも patch でつける）
  const patch = (root) =>
    root.traverse((o) => {
      for (const m of [].concat(o.material || [])) if (m && 'envMapIntensity' in m) m.envMapIntensity = S.env.intensity;
    });

  async function applyEnv() {
    const E = S.env;
    if (E.on && E.hdri && E.hdri !== hdriPath) {
      try {
        // HalfFloat：iPad の Safari は 32bit の浮動小数の絵をなめらかに引きのばせない
        const tex = await new RGBELoader(manager).setDataType(THREE.HalfFloatType).loadAsync(ROOT(E.hdri));
        tex.mapping = THREE.EquirectangularReflectionMapping;
        envRT?.dispose();
        hdriTex?.dispose();
        // 映りこみ用の 絵を 作る 係は、使ったら すてる（とちゅうの 絵 約6MB を GPU に のこさない）
        const pmrem = new THREE.PMREMGenerator(renderer);
        const small = shrinkHDR(tex, CONFIG.texSize?.envWidth);
        envRT = pmrem.fromEquirectangular(small);
        hdriTex = tex;
        hdriPath = E.hdri;
        pmrem.dispose();
        if (small !== tex) small.dispose();
      } catch (e) {
        console.warn('HDRI を読みこめなかった（空の光なしで描く）', e?.message || e);
        E.on = false;
      }
    }
    scene.environment = E.on && envRT ? envRT.texture : null;
    const bgHDRI = E.background === 'hdri' && E.on && hdriTex;
    sky.visible = E.background === 'game';
    scene.background = bgHDRI ? hdriTex : E.background === 'game' ? gameBg : new THREE.Color(S.fog.color);
    scene.backgroundBlurriness = bgHDRI ? E.blurriness : 0;
    scene.backgroundIntensity = E.bgIntensity;
    if (!bgHDRI) hdriTex?.dispose(); // 空の 絵に 使わない ときは、もとの HDRI を GPU から おろす（約4MB。使う ときは 自動で のせなおす）
    patch(scene);
  }

  // 影の 絵の 大きさ：見た目の 決まり（S.sun.mapSize）と 画質の 上限の 小さい ほう。かわったら 作りなおす
  function shadowSize() {
    const n = Math.min(S.sun.mapSize, shadowCap);
    if (sun.shadow.mapSize.x !== n) {
      sun.shadow.mapSize.set(n, n);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  }

  function apply() {
    hemi.visible = S.hemi.on;
    hemi.intensity = S.hemi.intensity;
    if (S.hemi.sky) hemi.color.set(S.hemi.sky);
    if (S.hemi.ground) hemi.groundColor.set(S.hemi.ground);
    sun.intensity = S.sun.intensity;
    sun.color.set(S.sun.color);
    shadowSize();
    sun.shadow.radius = S.sun.radius;
    sun.shadow.bias = S.sun.bias;
    sun.shadow.normalBias = S.sun.normalBias;
    fitShadow();
    scene.fog = S.fog.on ? new THREE.Fog(S.fog.color, S.fog.near, S.fog.far) : null;
    onTone?.({ toneMapping: S.renderer.toneMapping, exposure: S.renderer.exposure, grade: S.grade });
  }

  await applyEnv();
  apply();

  const api = {
    look: S,
    patch,
    async set(next) {
      merge(S, next);
      await applyEnv();
      apply();
    },
    // 画質ごとの 影の 絵の 大きさの 上限（1024 など。なし＝見た目の 決まり どおり）
    shadowCap(n) {
      shadowCap = n > 0 ? n : Infinity;
      shadowSize();
    },
    // 太陽の 向きを (az, el)（度）へ k だけ よせる（影の 範囲も その向きで 合わせ直す）。k＝0 で てんきの 向きに もどす
    //   キャラ選び・ずかん：太陽は 手前の うしろ（キャラの せなか）に あって、顔が 暗かった → 前から 当てる（main.js の studioLight）
    aim(k, az, el) {
      if (!(k > 0.001)) {
        fitShadow();
        return;
      }
      aimV
        .copy(sunDir(S))
        .lerp(sunDir({ sun: { azimuth: az, elevation: el } }), Math.min(1, k))
        .normalize();
      fitShadow(aimV);
    },
    // ?debug=1：調整パネル（lil-gui はこのときだけ読む）
    async debug() {
      const { default: GUI } = await import('three/addons/libs/lil-gui.module.min.js');
      const gui = new GUI({ title: '光の調整（?debug=1）' });
      const on = () => apply();
      const env = () => applyEnv();
      const fC = gui.addFolder('色・露出');
      fC.add(S.renderer, 'toneMapping', ['None', 'Linear', 'Reinhard', 'ACESFilmic', 'AgX'])
        .name('トーンマップ')
        .onChange(on);
      fC.add(S.renderer, 'exposure', 0.2, 3, 0.01).name('露出').onChange(on);
      fC.add(S.grade, 'saturation', -1, 1, 0.01).name('彩度（画質 高〜軽い）').onChange(on);
      fC.add(S.grade, 'contrast', -1, 1, 0.01).name('コントラスト（画質 高〜軽い）').onChange(on);
      fC.add(S.grade, 'brightness', -1, 1, 0.01).name('明るさ（画質 高〜軽い）').onChange(on);
      const fE = gui.addFolder('空の光（HDRI）');
      fE.add(S.env, 'on').name('使う').onChange(env);
      fE.add(S.env, 'intensity', 0, 3, 0.01).name('強さ').onChange(env);
      fE.add(S.hemi, 'intensity', 0, 3, 0.01).name('空と地面の光（Hemisphere）').onChange(on);
      const fS = gui.addFolder('太陽と影');
      fS.add(S.sun, 'azimuth', 0, 360, 1).name('方角（度）').onChange(on);
      fS.add(S.sun, 'elevation', 5, 89, 1).name('高さ（度）').onChange(on);
      fS.add(S.sun, 'intensity', 0, 6, 0.01).name('強さ').onChange(on);
      fS.addColor(S.sun, 'color').name('色').onChange(on);
      fS.add(S.sun, 'radius', 0, 10, 0.1).name('影のふちのやわらかさ').onChange(on);
      fS.add(S.sun, 'fit', 0, 1.6, 0.01).name('影の範囲（0＝前の範囲）').onChange(on);
      fS.add(S.sun, 'bias', -0.003, 0.001, 0.0001).name('bias').onChange(on);
      fS.add(S.sun, 'normalBias', 0, 0.1, 0.001).name('normalBias').onChange(on);
      const fF = gui.addFolder('霧');
      fF.add(S.fog, 'on').name('使う').onChange(on);
      fF.addColor(S.fog, 'color').name('色').onChange(on);
      fF.add(S.fog, 'near', 0, 200, 1).name('始まり').onChange(on);
      fF.add(S.fog, 'far', 20, 400, 1).name('終わり').onChange(on);
      gui
        .add(
          {
            async cp() {
              const txt = JSON.stringify(S, null, 2);
              try {
                await navigator.clipboard.writeText(txt);
                alert('コピーしました。Claude に貼りつけて「これを決定版に」と伝えてください');
              } catch {
                prompt('この文字をコピーしてください', txt);
              }
            },
          },
          'cp',
        )
        .name('📋 値を JSON でコピー');
      for (const f of [fE, fS, fF]) f.close();
      return gui;
    },
  };
  if (query.get('debug') === '1') api.debug();
  return api;
}
