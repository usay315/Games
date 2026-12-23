// 光の設定。空の光（HDRI）、太陽と影、霧、露出
//
// 値は tools/lookdev.html で決めた assets/lookdev/default.json にある。計算は tools/lookdev.js と同じなので、調整ページの見た目がそのまま出る。
// three.js 0.160 には scene.environmentIntensity がないため、空の光の強さは材質ごとの envMapIntensity で決める。
// 空の向きは回せないので、太陽の方角と高さのほうを HDRI の太陽に合わせてある。
// HDRI が読めないときは、空の光なしで描く。?debug=1 で調整パネルを出し、値を JSON でコピーできる。
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { CONFIG } from './config.js';
import { manager } from './assets.js';
import { query } from './url-params.js';

const C = CONFIG.court;
// 素材の URL に、このファイルと同じ ?v= をつける。古いファイルが使い回されるのを防ぐ
const ROOT = (p) => new URL(`../${p}`, import.meta.url).href.split('?')[0] + new URL(import.meta.url).search;

// default.json が読めないときの光。default.json にない項目も、この値で補う。形は tools/lookdev.js の DEFAULTS と同じ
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
  // sky と ground は、空と地面から来る光の色。天気で変わる
  hemi: { on: true, intensity: 1.0, sky: '#d2e6fa', ground: '#5e8a50' },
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

// 光の設定を読む。読むのは1回だけで、js/post.js も同じものを使う
let lookP = null;
export function loadLook() {
  if (!lookP) {
    lookP = (async () => {
      try {
        const r = await fetch(ROOT('assets/lookdev/default.json'));
        if (r.ok) return merge(clone(FALLBACK_LOOK), await r.json());
      } catch {
        /* 読めなければ、下の FALLBACK_LOOK を使う */
      }
      return clone(FALLBACK_LOOK);
    })();
  }
  return lookP;
}

// 太陽の向き。方角は 0°が +Z（手前）、90°が +X（tools/lookdev.js と同じ）
export function sunDir(S) {
  const az = THREE.MathUtils.degToRad(S.sun.azimuth);
  const el = THREE.MathUtils.degToRad(S.sun.elevation);
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
}

// 空の光の絵（HDRI）を、幅が width になるまで縮める。隣りあう画素の平均をとるので、明るさの合計は変わらない。
// 映りこみ用の絵（PMREM）の大きさは HDRI の幅で決まり、幅を半分にすると GPU のメモリは4分の1になる。
// 背景に出す絵には、縮める前の HDRI を使う。対象は半精度の浮動小数の絵だけで、それ以外はそのまま返す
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

// world は createWorld の返り値（sun・hemi・sky を使う）。
// onTone は、トーンマップ、露出、色の仕上げが変わったときに呼ぶ。js/post.js に伝えるために使う
export async function createLight(scene, renderer, world, { onTone } = {}) {
  const S = await loadLook();
  const { sun, hemi, sky } = world;
  scene.add(sun.target);
  const gameBg = scene.background;
  let envRT = null;
  let hdriTex = null;
  let hdriPath = null;
  // 影の絵の大きさの上限。画質（CONFIG.post.quality の shadowSize）に合わせて、js/ui/settings-screen.js の applyDetail が決める
  let shadowCap = Infinity;
  const aimV = new THREE.Vector3();

  // 影のカメラの範囲を、影を落とす物（人・ネット・審判台・ベンチ）がちょうど入る大きさに合わせる。
  // fit は範囲の倍率で、0 なら決まった範囲を使う。tools/lookdev.js の fitShadow と同じ計算だが、横はベンチまで入れる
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
    }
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

  // 空の光の強さを材質につける。あとから足した物にも、これを呼ぶ
  const patch = (root) =>
    root.traverse((o) => {
      for (const m of [].concat(o.material || [])) if (m && 'envMapIntensity' in m) m.envMapIntensity = S.env.intensity;
    });

  async function applyEnv() {
    const E = S.env;
    if (E.on && E.hdri && E.hdri !== hdriPath) {
      try {
        // HalfFloat にするのは、iPad の Safari が 32bit の浮動小数の絵をなめらかに拡大縮小できないため
        const tex = await new RGBELoader(manager).setDataType(THREE.HalfFloatType).loadAsync(ROOT(E.hdri));
        tex.mapping = THREE.EquirectangularReflectionMapping;
        envRT?.dispose();
        hdriTex?.dispose();
        // PMREMGenerator は使いおわったらすぐ捨てる。途中で作った絵（約 6MB）を GPU に残さない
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
    // 背景に使わない HDRI は、GPU から下ろす（約 4MB）。使うときは three.js が載せなおす
    if (!bgHDRI) hdriTex?.dispose();
    patch(scene);
  }

  // 影の絵の大きさは、設定の値（S.sun.mapSize）と画質の上限の小さいほう。変わったら影の絵を作りなおす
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
    // 影の絵の大きさの上限を決める。0 や省略なら上限なし
    shadowCap(n) {
      shadowCap = n > 0 ? n : Infinity;
      shadowSize();
    },
    // 太陽の向きを、方角 az・高さ el（度）へ k（0〜1）だけ寄せる。影の範囲も合わせ直す。k が 0 なら天気の設定の向きにもどす。
    // 台座のキャラは太陽に背を向けていて顔が暗くなるので、前から当てるために使う（js/game/portrait-light.js）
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
    // ?debug=1 の調整パネル。lil-gui はこのときだけ読みこむ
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
