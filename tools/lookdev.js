// ライティング調整（lookdev）：本物のコート（js/scene.js・js/stadium.js）を使って、光・影・空・色・ポストプロセスを
// スライダーで探し、いちばん良い値を JSON で保存する。ゲーム本体は変えない（ここで決めた値を、あとでゲームが読む）
// ・URL：?reset（保存した値を使わない） ?post=0（ポストプロセスなし） ?gui=0（パネルなし）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  SMAAEffect,
  SMAAPreset,
  VignetteEffect,
  ToneMappingEffect,
  ToneMappingMode,
  HueSaturationEffect,
  BrightnessContrastEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { CONFIG } from '../js/config.js';
import { createWorld } from '../js/scene.js';
import { createStadium } from '../js/stadium.js';
import { ktx2Loader } from '../js/assets.js'; // KTX2 の 絵（VS-1b）：ゲームと 同じ 1つの 読みこみ係

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const ROOT = new URL('../', import.meta.url).href; // リポジトリのいちばん上
const HALF_L = CONFIG.court.length / 2;
const DW = CONFIG.court.doublesWidth / 2;
const toast = (s) => {
  const t = $('toast');
  t.textContent = s;
  t.style.opacity = 1;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (t.style.opacity = 0), 1800);
};

// ---------- 調整する値（この形のまま JSON で保存する） ----------
const DEFAULTS = {
  version: 1,
  env: {
    hdri: 'assets/hdri/sky_day_1k.hdr',
    on: true,
    intensity: 0.5,
    background: 'game',
    blurriness: 0.0,
    bgIntensity: 1.0,
  },
  hemi: { on: true, intensity: 1.0 },
  sun: {
    azimuth: 315,
    elevation: 60,
    intensity: 1.75,
    color: '#fff2df',
    mapSize: 2048,
    radius: 3,
    bias: -0.0004,
    normalBias: 0.02,
    fit: 1.0,
    helper: false,
    marker: false,
  },
  renderer: { toneMapping: 'ACESFilmic', exposure: 1.0 },
  fog: { on: true, color: '#b4bcca', near: 70, far: 170 },
  grade: { saturation: 0.0, contrast: 0.0, brightness: 0.0 },
  post: {
    on: true,
    ao: true,
    aoRadius: 1.5,
    aoIntensity: 2.0,
    aoFalloff: 1.0,
    aoHalfRes: true,
    aoQuality: 'Medium',
    bloom: true,
    bloomIntensity: 0.4,
    bloomThreshold: 0.92,
    bloomSmoothing: 0.15,
    smaa: true,
    vignette: true,
    vignetteOffset: 0.35,
    vignetteDarkness: 0.35,
  },
  models: { lineup: true, crowd: false, crowdYaw: 0 },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const merge = (a, b) => {
  for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  return a;
};
let S = clone(DEFAULTS);
// 保存場所：1) ブラウザ（localStorage） 2) リポジトリの assets/lookdev/default.json（Claude がコミットした決定版）
async function loadSettings() {
  if (Q.has('reset')) return;
  try {
    const r = await fetch(`${ROOT}assets/lookdev/default.json`, { cache: 'no-store' });
    if (r.ok) S = merge(S, await r.json());
  } catch {}
  try {
    const l = localStorage.getItem('lookdev');
    if (l) S = merge(S, JSON.parse(l));
  } catch {}
}
const save = () => {
  try {
    localStorage.setItem('lookdev', JSON.stringify(S));
  } catch {}
};

// ---------- 描画の準備（js/game/scene-setup.js と同じ） ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

createWorld(scene);
const stadium = createStadium(scene);
stadium.setScore([
  ['あなた', 0, 0],
  ['CPU', 0, 0],
]);
stadium.update(0, 0);

// ゲームが作った光と空を見つける（ゲームのコードは変えない）
let sun = null;
let hemi = null;
let skyDome = null;
const capsuleCrowd = [];
scene.traverse((o) => {
  if (o.isDirectionalLight) sun = o;
  if (o.isHemisphereLight) hemi = o;
  if (o.isMesh && o.material?.side === THREE.BackSide && o.geometry?.type === 'SphereGeometry') skyDome = o;
  if (o.isInstancedMesh) capsuleCrowd.push(o);
});
const gameBg = scene.background.clone();
scene.add(sun.target);

// ---------- 視点 ----------
const VIEWS = {
  'テレビ（いつもの）': { p: [0, 9.5, HALF_L + 13], l: [0, 0, -2] },
  選手の近く: { p: [3.2, 1.6, HALF_L + 3.5], l: [0, 1.0, HALF_L - 1] },
  ネット横: { p: [DW + 4, 2.2, 1.5], l: [0, 0.6, -3] },
  観客席: { p: [-DW - 2, 3.5, 4], l: [DW + 6, 1.5, -2] },
  空から: { p: [0, 45, 0.01], l: [0, 0, 0] },
  モデル並び: { p: [DW + 1, 2.4, 7], l: [DW + 3.5, 1.2, 0] },
  太陽の方: { sun: true },
};
function setView(name) {
  const v = VIEWS[name];
  if (!v) return;
  if (v.sun) {
    const d = sunDir();
    camera.position.set(0, 1.7, HALF_L + 6);
    controls.target.copy(camera.position).addScaledVector(d, 50);
  } else {
    camera.position.set(...v.p);
    controls.target.set(...v.l);
  }
  controls.update();
}

// ---------- HDRI ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const hdriCache = new Map();
let envRT = null;
let hdriTex = null;
let hdriSun = null;
async function loadHDRI(path) {
  if (!hdriCache.has(path)) {
    hdriCache.set(
      path,
      new RGBELoader()
        .setDataType(THREE.FloatType)
        .loadAsync(ROOT + path)
        .then((tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          return { tex, env: pmrem.fromEquirectangular(tex), sun: findSun(tex) };
        }),
    );
  }
  return hdriCache.get(path);
}
// HDRI のいちばん明るい所＝太陽の向き（three.js の正距円筒の向きの決まり：u = atan2(z, x)/2π + 0.5、v = asin(y)/π + 0.5）
function findSun(tex) {
  const { data, width: W, height: H } = tex.image;
  let best = -1;
  let bi = 0;
  for (let i = 0; i < W * H; i++) {
    const l = data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722;
    if (l > best) {
      best = l;
      bi = i;
    }
  }
  const col = bi % W;
  const row = Math.floor(bi / W);
  const u = (col + 0.5) / W;
  const v = 1 - (row + 0.5) / H; // ファイルの1行目が上（空）
  const theta = (u - 0.5) * Math.PI * 2;
  const lat = (v - 0.5) * Math.PI;
  const d = new THREE.Vector3(Math.cos(lat) * Math.cos(theta), Math.sin(lat), Math.cos(lat) * Math.sin(theta));
  return {
    dir: d,
    azimuth: (THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z)) + 360) % 360,
    elevation: THREE.MathUtils.radToDeg(lat),
    peak: best,
  };
}

// ---------- 太陽 ----------
const sunDir = () => {
  const az = THREE.MathUtils.degToRad(S.sun.azimuth);
  const el = THREE.MathUtils.degToRad(S.sun.elevation);
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
};
const sunMarker = new THREE.Mesh(
  new THREE.SphereGeometry(6, 16, 8),
  new THREE.MeshBasicMaterial({ color: 0xff2bd6, fog: false, depthTest: false }),
);
sunMarker.renderOrder = 10;
scene.add(sunMarker);
let shadowHelper = null;
// 影のカメラ：コート（＋後ろに下がれる所）がちょうど入る大きさに絞る（影の細かさが上がる）。太陽の向きに合わせて計算
function fitShadow() {
  const d = sunDir();
  sun.position.copy(d).multiplyScalar(40);
  sun.target.position.set(0, 0, 0);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const halfX = DW + 2.5;
  const halfZ = HALF_L + CONFIG.court.backRoom + 1;
  const top = 3.5; // 影を落とす物がある範囲（人・ネット・審判台）
  const view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0));
  const inv = view.clone().invert();
  const box = new THREE.Box3();
  for (const x of [-halfX, halfX]) {
    for (const y of [0, top]) {
      for (const z of [-halfZ, halfZ]) {
        box.expandByPoint(new THREE.Vector3(x, y, z).sub(sun.position).applyMatrix4(inv));
      }
    }
  }
  const c = sun.shadow.camera;
  const f = S.sun.fit;
  c.left = box.min.x * f;
  c.right = box.max.x * f;
  c.bottom = box.min.y * f;
  c.top = box.max.y * f;
  c.near = Math.max(0.5, -box.max.z - 5);
  c.far = -box.min.z + 5;
  c.updateProjectionMatrix();
}

// ---------- モデル（マニフェストの素材を、実際の大きさで並べる） ----------
const gltf = new GLTFLoader()
  .setDRACOLoader(
    new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/'),
  )
  .setMeshoptDecoder(MeshoptDecoder);
if (ktx2Loader()) gltf.setKTX2Loader(ktx2Loader());
const lineup = new THREE.Group();
scene.add(lineup);
const crowdGroup = new THREE.Group();
crowdGroup.visible = false;
scene.add(crowdGroup);
const modelInfo = [];
async function loadModels() {
  let manifest;
  try {
    manifest = await (await fetch(`${ROOT}assets/pipeline.json`, { cache: 'no-store' })).json();
  } catch {
    return;
  }
  const models = manifest.assets.filter((a) => a.kind === 'model');
  const loaded = [];
  for (const a of models) {
    try {
      const g = await gltf.loadAsync(ROOT + a.out);
      loaded.push({ a, g });
    } catch {
      /* まだない素材は飛ばす */
    }
  }
  // 大きさ比べ用の人（1.75m）
  const ref = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 1.75 - 0.44, 4, 12),
    new THREE.MeshStandardMaterial({ color: 0xff6b3d, roughness: 0.7 }),
  );
  ref.position.set(DW + 2.2, 0.875, -5.5);
  ref.castShadow = true;
  lineup.add(ref);
  let z = -4.5;
  for (const { a, g } of loaded) {
    const o = g.scene;
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = m.receiveShadow = true;
      }
    });
    const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    o.position.set(DW + 2.2, 0, z + size.z / 2);
    z += Math.max(size.z, 0.6) + 0.5;
    lineup.add(o);
    modelInfo.push(`${a.id} ${size.y.toFixed(2)}m`);
  }
  // 観客の差しかえ見本：ゲームの観客（カプセル）の席に、Tripo の観客を InstancedMesh で（種類ごとに描画1回）
  const crowds = loaded.filter(({ a }) => a.id.startsWith('crowd.'));
  if (crowds.length && capsuleCrowd.length) {
    const body = capsuleCrowd[0];
    const N = body.count;
    const m4 = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const seats = [];
    for (let i = 0; i < N; i++) {
      body.getMatrixAt(i, m4);
      p.setFromMatrixPosition(m4);
      seats.push(new THREE.Vector3(p.x, p.y - 0.36, p.z));
    }
    crowds.forEach(({ g }, k) => {
      let mesh = null;
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((m) => {
        if (m.isMesh && !mesh) mesh = m;
      });
      if (!mesh) return;
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      const mine = seats.filter((_, i) => i % crowds.length === k);
      const im = new THREE.InstancedMesh(geo, mesh.material, mine.length);
      im.castShadow = true;
      im.receiveShadow = true;
      im.userData.seats = mine;
      crowdGroup.add(im);
    });
  }
  placeCrowd();
}
function placeCrowd() {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  for (const im of crowdGroup.children) {
    im.userData.seats.forEach((p, i) => {
      // 席の向き：横の席はコートの方（±x）、奥の席は手前（+z）を向く。モデルの正面のずれは crowdYaw で直す
      const face = Math.abs(p.x) > DW + 4 && Math.abs(p.z) < HALF_L + 2 ? Math.atan2(-Math.sign(p.x), 0) : 0;
      q.setFromAxisAngle(up, face + THREE.MathUtils.degToRad(S.models.crowdYaw));
      m4.compose(p, q, s);
      im.setMatrixAt(i, m4);
    });
    im.instanceMatrix.needsUpdate = true;
  }
}

// ---------- ポストプロセス（pmndrs/postprocessing ＋ N8AO） ----------
const TM = {
  None: THREE.NoToneMapping,
  Linear: THREE.LinearToneMapping,
  Reinhard: THREE.ReinhardToneMapping,
  ACESFilmic: THREE.ACESFilmicToneMapping,
  AgX: THREE.AgXToneMapping,
};
const TM_PP = {
  None: ToneMappingMode.LINEAR,
  Linear: ToneMappingMode.LINEAR,
  Reinhard: ToneMappingMode.REINHARD,
  ACESFilmic: ToneMappingMode.ACES_FILMIC,
  AgX: ToneMappingMode.AGX,
};
const fx = {};
let composer = null;
function buildComposer() {
  if (composer) composer.dispose();
  composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const P = S.post;
  if (P.ao) {
    fx.ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
    fx.ao.configuration.gammaCorrection = false; // 色の変換はあとの EffectPass がする
    composer.addPass(fx.ao);
  } else fx.ao = null;
  const effects = [];
  if (P.bloom) {
    effects.push(
      (fx.bloom = new BloomEffect({
        mipmapBlur: true,
        intensity: P.bloomIntensity,
        luminanceThreshold: P.bloomThreshold,
        luminanceSmoothing: P.bloomSmoothing,
      })),
    );
  }
  effects.push((fx.hue = new HueSaturationEffect({ saturation: S.grade.saturation })));
  effects.push((fx.bc = new BrightnessContrastEffect({ brightness: S.grade.brightness, contrast: S.grade.contrast })));
  effects.push((fx.tm = new ToneMappingEffect({ mode: TM_PP[S.renderer.toneMapping] })));
  if (P.vignette) {
    effects.push((fx.vig = new VignetteEffect({ offset: P.vignetteOffset, darkness: P.vignetteDarkness })));
  }
  composer.addPass(new EffectPass(camera, ...effects));
  // SMAA は「まわりの画素を見る」効果なので、別の EffectPass に（色調整のあと）
  if (P.smaa) composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));
  composer.setSize(innerWidth, innerHeight);
}

// ---------- 値をシーンに反映 ----------
const envMaterials = () => {
  const s = new Set();
  scene.traverse((o) => {
    if (o.isMesh) for (const m of [].concat(o.material)) if (m && 'envMapIntensity' in m) s.add(m);
  });
  return s;
};
async function applyEnv() {
  const E = S.env;
  envRT = null;
  hdriTex = null;
  hdriSun = null;
  if (E.on && E.hdri) {
    try {
      const h = await loadHDRI(E.hdri);
      envRT = h.env;
      hdriTex = h.tex;
      hdriSun = h.sun;
    } catch {
      toast(`HDRI を読めない：${E.hdri}`);
    }
  }
  scene.environment = envRT ? envRT.texture : null;
  // three 0.160 には scene.environmentIntensity（r163〜）がないので、材質ごとに envMapIntensity を変える
  for (const m of envMaterials()) m.envMapIntensity = E.intensity;
  const bgHDRI = E.background === 'hdri' && hdriTex;
  skyDome.visible = E.background === 'game';
  scene.background = bgHDRI ? hdriTex : E.background === 'game' ? gameBg : new THREE.Color(S.fog.color);
  scene.backgroundBlurriness = bgHDRI ? E.blurriness : 0;
  scene.backgroundIntensity = E.bgIntensity;
}
function apply() {
  hemi.visible = S.hemi.on;
  hemi.intensity = S.hemi.intensity;
  sun.intensity = S.sun.intensity;
  sun.color.set(S.sun.color);
  if (sun.shadow.mapSize.x !== S.sun.mapSize) {
    sun.shadow.mapSize.set(S.sun.mapSize, S.sun.mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  sun.shadow.radius = S.sun.radius;
  sun.shadow.bias = S.sun.bias;
  sun.shadow.normalBias = S.sun.normalBias;
  fitShadow();
  sunMarker.visible = S.sun.marker;
  if (S.sun.helper && !shadowHelper) {
    shadowHelper = new THREE.CameraHelper(sun.shadow.camera);
    scene.add(shadowHelper);
  }
  if (shadowHelper) {
    shadowHelper.visible = S.sun.helper;
    shadowHelper.update();
  }
  scene.fog = S.fog.on ? new THREE.Fog(S.fog.color, S.fog.near, S.fog.far) : null;
  renderer.toneMappingExposure = S.renderer.exposure;
  renderer.toneMapping = S.post.on ? THREE.NoToneMapping : TM[S.renderer.toneMapping];
  if (fx.ao) {
    Object.assign(fx.ao.configuration, {
      aoRadius: S.post.aoRadius,
      intensity: S.post.aoIntensity,
      distanceFalloff: S.post.aoFalloff,
      halfRes: S.post.aoHalfRes,
    });
    fx.ao.setQualityMode(S.post.aoQuality);
  }
  if (fx.bloom) {
    fx.bloom.intensity = S.post.bloomIntensity;
    fx.bloom.luminanceMaterial.threshold = S.post.bloomThreshold;
    fx.bloom.luminanceMaterial.smoothing = S.post.bloomSmoothing;
  }
  if (fx.hue) fx.hue.saturation = S.grade.saturation;
  if (fx.bc) {
    fx.bc.brightness = S.grade.brightness;
    fx.bc.contrast = S.grade.contrast;
  }
  if (fx.tm) fx.tm.mode = TM_PP[S.renderer.toneMapping];
  if (fx.vig) {
    fx.vig.offset = S.post.vignetteOffset;
    fx.vig.darkness = S.post.vignetteDarkness;
  }
  lineup.visible = S.models.lineup;
  crowdGroup.visible = S.models.crowd;
  for (const c of capsuleCrowd) c.visible = !S.models.crowd || !crowdGroup.children.length;
  placeCrowd();
  save();
}

// ---------- 調整パネル（lil-gui） ----------
function buildGUI(hdris) {
  const gui = new GUI({ title: 'ライティング調整' });
  const on =
    (fn = apply) =>
    () =>
      fn();
  const fEnv = gui.addFolder('空の光（HDRI）');
  fEnv
    .add(S.env, 'on')
    .name('HDRI を使う')
    .onChange(() => applyEnv().then(apply));
  fEnv
    .add(S.env, 'hdri', hdris)
    .name('HDRI')
    .onChange(() => applyEnv().then(apply));
  fEnv
    .add(S.env, 'intensity', 0, 3, 0.01)
    .name('映りこみの強さ')
    .onChange(() => applyEnv());
  fEnv
    .add(S.env, 'background', ['game', 'hdri', 'color'])
    .name('背景')
    .onChange(() => applyEnv());
  fEnv
    .add(S.env, 'blurriness', 0, 1, 0.01)
    .name('背景のぼかし')
    .onChange(() => applyEnv());
  fEnv
    .add(S.env, 'bgIntensity', 0, 2, 0.01)
    .name('背景の明るさ')
    .onChange(() => applyEnv());
  const fSun = gui.addFolder('太陽と影');
  fSun.add(S.sun, 'azimuth', 0, 360, 1).name('方角（度）').onChange(on()).listen();
  fSun.add(S.sun, 'elevation', 5, 89, 1).name('高さ（度）').onChange(on()).listen();
  fSun
    .add(
      {
        match() {
          if (!hdriSun) return toast('HDRI が読めていない');
          S.sun.azimuth = Math.round(hdriSun.azimuth);
          S.sun.elevation = Math.round(Math.max(5, hdriSun.elevation));
          apply();
          toast(`HDRI の太陽：方角 ${S.sun.azimuth}° 高さ ${S.sun.elevation}°`);
        },
      },
      'match',
    )
    .name('☀ HDRI の太陽に合わせる');
  fSun.add(S.sun, 'intensity', 0, 6, 0.01).name('強さ').onChange(on());
  fSun.addColor(S.sun, 'color').name('色').onChange(on());
  fSun.add(S.sun, 'mapSize', [1024, 2048, 4096]).name('影の細かさ').onChange(on());
  fSun.add(S.sun, 'radius', 0, 10, 0.1).name('影のふちのやわらかさ').onChange(on());
  fSun.add(S.sun, 'fit', 0.6, 1.6, 0.01).name('影の範囲（小さいほど細かい）').onChange(on());
  fSun.add(S.sun, 'bias', -0.003, 0.001, 0.0001).name('bias').onChange(on());
  fSun.add(S.sun, 'normalBias', 0, 0.1, 0.001).name('normalBias').onChange(on());
  fSun.add(S.sun, 'helper').name('影の範囲を表示').onChange(on());
  fSun.add(S.sun, 'marker').name('太陽の位置に印').onChange(on());
  const fSky = gui.addFolder('空の色の光・霧');
  fSky.add(S.hemi, 'on').name('空と地面の光（Hemisphere）').onChange(on());
  fSky.add(S.hemi, 'intensity', 0, 3, 0.01).name('その強さ').onChange(on());
  fSky.add(S.fog, 'on').name('霧').onChange(on());
  fSky.addColor(S.fog, 'color').name('霧の色').onChange(on());
  fSky.add(S.fog, 'near', 0, 200, 1).name('霧の始まり').onChange(on());
  fSky.add(S.fog, 'far', 20, 400, 1).name('霧の終わり').onChange(on());
  const fCol = gui.addFolder('色（トーンマップ・露出・彩度）');
  fCol.add(S.renderer, 'toneMapping', Object.keys(TM)).name('トーンマップ').onChange(on());
  fCol.add(S.renderer, 'exposure', 0.2, 3, 0.01).name('露出').onChange(on());
  fCol.add(S.grade, 'saturation', -1, 1, 0.01).name('彩度（ポストON時）').onChange(on());
  fCol.add(S.grade, 'contrast', -1, 1, 0.01).name('コントラスト（ポストON時）').onChange(on());
  fCol.add(S.grade, 'brightness', -1, 1, 0.01).name('明るさ（ポストON時）').onChange(on());
  const fPost = gui.addFolder('ポストプロセス');
  const rebuild = () => {
    buildComposer();
    apply();
  };
  fPost.add(S.post, 'on').name('使う').onChange(rebuild);
  fPost.add(S.post, 'ao').name('AO（接地の陰）').onChange(rebuild);
  fPost.add(S.post, 'aoRadius', 0.1, 5, 0.05).name('AO の半径（m）').onChange(on());
  fPost.add(S.post, 'aoIntensity', 0, 8, 0.05).name('AO の濃さ').onChange(on());
  fPost.add(S.post, 'aoFalloff', 0.1, 3, 0.05).name('AO の距離の落ち方').onChange(on());
  fPost.add(S.post, 'aoHalfRes').name('AO を半分の解像度で（軽い）').onChange(on());
  fPost.add(S.post, 'aoQuality', ['Performance', 'Low', 'Medium', 'High', 'Ultra']).name('AO の品質').onChange(on());
  fPost.add(S.post, 'bloom').name('Bloom（光のにじみ）').onChange(rebuild);
  fPost.add(S.post, 'bloomIntensity', 0, 3, 0.01).name('Bloom の強さ').onChange(on());
  fPost.add(S.post, 'bloomThreshold', 0, 1.5, 0.01).name('Bloom のしきい値').onChange(on());
  fPost.add(S.post, 'bloomSmoothing', 0, 1, 0.01).name('Bloom のなめらかさ').onChange(on());
  fPost.add(S.post, 'smaa').name('SMAA（ジャギー消し）').onChange(rebuild);
  fPost.add(S.post, 'vignette').name('Vignette（四隅を暗く）').onChange(rebuild);
  fPost.add(S.post, 'vignetteOffset', 0, 1, 0.01).name('Vignette の範囲').onChange(on());
  fPost.add(S.post, 'vignetteDarkness', 0, 1, 0.01).name('Vignette の濃さ').onChange(on());
  const fMod = gui.addFolder('モデル');
  fMod.add(S.models, 'lineup').name('素材を並べて見る').onChange(on());
  fMod.add(S.models, 'crowd').name('観客を Tripo 版に').onChange(on());
  fMod.add(S.models, 'crowdYaw', -180, 180, 1).name('観客の向きの補正（度）').onChange(on());
  const fSave = gui.addFolder('保存');
  fSave
    .add(
      {
        dl() {
          const b = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(b);
          a.download = 'lookdev.json';
          a.click();
        },
      },
      'dl',
    )
    .name('💾 JSON をダウンロード');
  fSave
    .add(
      {
        async cp() {
          await navigator.clipboard.writeText(JSON.stringify(S, null, 2));
          toast('コピーした。Claude に貼りつけて「これを決定版に」と伝える');
        },
      },
      'cp',
    )
    .name('📋 JSON をコピー');
  fSave
    .add(
      {
        reset() {
          localStorage.removeItem('lookdev');
          location.search = '?reset';
        },
      },
      'reset',
    )
    .name('↺ 最初の値にもどす');
  for (const f of [fSun, fSky, fCol, fPost, fMod, fSave]) f.close();
  return gui;
}

// ---------- 表示 ----------
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
let frames = 0;
let fps = 0;
let t0 = performance.now();
function hud() {
  const i = renderer.info.render;
  $('hud').textContent =
    `${fps.toFixed(0)} fps  描画 ${i.calls}回  三角形 ${i.triangles.toLocaleString()}\n` +
    `太陽 方角${S.sun.azimuth}° 高さ${S.sun.elevation}°${hdriSun ? `（HDRI の太陽 ${hdriSun.azimuth.toFixed(0)}° / ${hdriSun.elevation.toFixed(0)}°）` : ''}\n${
      modelInfo.length ? `素材 ${modelInfo.length}個` : ''
    }`;
}
function loop() {
  controls.update();
  if (sunMarker.visible) sunMarker.position.copy(camera.position).addScaledVector(sunDir(), 160); // 空（無限遠）と同じに見えるよう、カメラから
  renderer.info.autoReset = false;
  renderer.info.reset();
  if (S.post.on && composer) composer.render();
  else renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - t0 > 500) {
    fps = (frames * 1000) / (now - t0);
    frames = 0;
    t0 = now;
    hud();
  }
  requestAnimationFrame(loop);
}

// ---------- 始める ----------
await loadSettings();
if (Q.get('post') === '0') S.post.on = false;
const manifestHdris = await fetch(`${ROOT}assets/pipeline.json`, { cache: 'no-store' })
  .then((r) => r.json())
  .then((m) => m.assets.filter((a) => a.kind === 'hdri').map((a) => a.out))
  .catch(() => []);
const hdris = [...new Set([S.env.hdri, ...manifestHdris])];
resize();
buildComposer();
await applyEnv();
await loadModels();
apply();
for (const m of envMaterials()) m.envMapIntensity = S.env.intensity; // あとから読んだモデルにも
if (Q.get('gui') !== '0') buildGUI(hdris);
const views = $('views');
for (const n of Object.keys(VIEWS)) {
  const b = document.createElement('button');
  b.textContent = n;
  b.onclick = () => setView(n);
  views.appendChild(b);
}
setView('テレビ（いつもの）');
loop();

// 自動撮影（tools/pipeline の shots）から使う
window.__lookdev = {
  ready: true,
  views: () => Object.keys(VIEWS),
  setView,
  get: () => clone(S),
  async set(next) {
    S = merge(clone(DEFAULTS), next);
    buildComposer();
    await applyEnv();
    apply();
  },
  hdriSun: () => hdriSun && { azimuth: hdriSun.azimuth, elevation: hdriSun.elevation },
};
