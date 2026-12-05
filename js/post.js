// 画面の仕上げ（ポストプロセス）：AO（接地のうすい陰）・Bloom（光のにじみ）・トーンマップ・ビネット・SMAA（ジャギー消し）
// ・組み方は tools/lookdev.js と同じ：RenderPass → N8AOPostPass → EffectPass（Bloom・色・トーンマップ・ビネット）→ EffectPass（SMAA）
// ・値：CONFIG.post（js/config.js）。assets/lookdev/default.json（js/light.js の loadLook）の post・renderer・grade が上書きする
// ・画質：高（ぜんぶ）／ふつう（AO は半分の解像度）／軽い（AO なし・Bloom は半分・ジャギー消しは FXAA）／なし（ポストプロセスなし）／いちばん軽い（なし＋影なし・画面を あらく）
//   「じどう」は、はじめの画質から、遅い状態が続いたら1段ずつ下げる（いちばん軽い まで）
// ・黒い画面の見はり：ポストプロセスの画面が、ふつうに描いた画面よりずっと暗いとき（Safari の GPU で起きた）は、
//   その画質はこの きかい では使えないと覚えて「なし」にする。光の量が こわれた点（NaN・無限大）は、Bloom の前に消す
// ・postprocessing・n8ao が読めないときは、ポストプロセスなしで描く（ゲームは止まらない）
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadLook } from './light.js';

const PC = CONFIG.post;
const ORDER = ['high', 'normal', 'light', 'off', 'lowest']; // 「じどう」で下げていく順
const KEY = 'tennis.quality', AUTO_KEY = 'tennis.qualityAuto', BROKEN_KEY = 'tennis.postBroken';
const TM = { None: THREE.NoToneMapping, Linear: THREE.LinearToneMapping, Reinhard: THREE.ReinhardToneMapping, ACESFilmic: THREE.ACESFilmicToneMapping, AgX: THREE.AgXToneMapping };
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 保存できなくても遊べる */ } },
};

// 半とうめいの重ね方を、いままでの見た目にそろえる
// ・ポストプロセスなし：色を画面の色（sRGB）のまま重ねる。あり：光の量（リニア）で重ねる → うすい重ね（レーン・軌道など）が明るく出る
// ・ポストプロセスありのときは、とうめい度を alpha^alphaGamma にして、いままでと同じくらいの見え方にする
const alphaK = { value: 1 };
const patched = new WeakSet();
function patchMaterial(m) {
  if (!m || !m.transparent || patched.has(m)) return;
  patched.add(m);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    const tag = sh.fragmentShader.includes('#include <dithering_fragment>') ? '#include <dithering_fragment>' : sh.fragmentShader.includes('#include <premultiplied_alpha_fragment>') ? '#include <premultiplied_alpha_fragment>' : null;
    if (!tag) return;
    sh.uniforms.alphaK = alphaK;
    sh.fragmentShader = 'uniform float alphaK;\n' + sh.fragmentShader.replace(tag, `${tag}\n  gl_FragColor.a = pow(max(gl_FragColor.a, 0.0), alphaK);`);
  };
  m.customProgramCacheKey = () => `${prev ? prev.toString() : ''}|alphaK`; // 元の onBeforeCompile ごとに別のシェーダー
  m.needsUpdate = true;
}
// root の中の半とうめいの材質ぜんぶ（あとから足したものは、もう一度よぶ）
export function patchTransparent(root) {
  root.traverse((o) => { for (const m of [].concat(o.material || [])) patchMaterial(m); });
}

// 決めた値（lookdev で作る assets/lookdev/default.json）。ないときは CONFIG.post のまま
async function lookdevValues() {
  const j = await loadLook();
  return { ...(j.post || {}), toneMapping: j.renderer.toneMapping, exposure: j.renderer.exposure, grade: j.grade };
}

// 光の量の こわれた点を消す材質（NaN・無限大は黒に、とても大きい値は maxHDR まで）
function sanitizeMaterial(renderer) {
  const nan = renderer.capabilities.isWebGL2 ? 'any(isnan(c)) || any(isinf(c))' : 'any(notEqual(c, c))';
  return new THREE.ShaderMaterial({
    name: 'Sanitize',
    uniforms: { inputBuffer: { value: null } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,1.0,1.0);}',
    fragmentShader: `uniform sampler2D inputBuffer;varying vec2 vUv;
void main(){vec4 c=texture2D(inputBuffer,vUv);if(${nan})c=vec4(0.0,0.0,0.0,1.0);gl_FragColor=vec4(clamp(c.rgb,0.0,${PC.maxHDR.toFixed(1)}),c.a);}`,
    depthWrite: false, depthTest: false, toneMapped: false,
  });
}

// 「なし」「いちばん軽い」（ポストプロセスなし）の色の仕上げ（6-C）：ポストプロセスの色の効果（あざやかさ・コントラスト・明るさ）と
// 同じ計算を、three.js のトーンマップ（CustomToneMapping）の中でする。描く回数はふえない（材質の色を出すときに一緒に計算）
// ・式と順番は postprocessing と同じ：あざやかさ（光の量のまま・1 で頭うち）→ 画面の色（sRGB）にして 明るさ・コントラスト → 光の量にもどして ACES
//   （BrightnessContrastEffect は画面の色で計算する。光の量のまま計算すると、暗いところが暗くなりすぎて、色がこくなりすぎた）
// ・grade に PC.offGrade を足す（AO・ビネットがないぶん、少しだけくっきり）。ACES のときだけ（ほかのトーンマップは そのまま）
// ・pow は負の数で NaN になる GPU があるので、0 で下をおさえる（あざやかさを上げると、色の1つが負になることがある）
// ・値はシェーダーに書きこむので、組み直さないと変わらない（lookdev のつまみは「なし」では すぐには効かない）
const CHUNK0 = THREE.ShaderChunk.tonemapping_pars_fragment, CUSTOM0 = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
const glf = (x) => (Number.isFinite(x) ? x : 0).toFixed(5);
function gradeToneMapping(toneMapping, grade) {
  const add = PC.offGrade || {}, S = (grade?.saturation || 0) + (add.saturation || 0), B = (grade?.brightness || 0) + (add.brightness || 0), C = (grade?.contrast || 0) + (add.contrast || 0);
  if (toneMapping !== 'ACESFilmic' || !CHUNK0.includes(CUSTOM0) || (!S && !B && !C) || S >= 1 || C >= 1) return TM[toneMapping] ?? THREE.NoToneMapping;
  const sat = S > 0 ? `color += diff * (1.0 - 1.0 / (1.001 - ${glf(S)}));` : `color += diff * ${glf(-S)};`;
  const con = C > 0 ? `color /= ${glf(1 - C)};` : `color *= ${glf(1 + C)};`;
  const bc = B || C ? `color = mix( pow( max( color, vec3( 0.0 ) ), vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), color * 12.92, vec3( lessThanEqual( color, vec3( 0.0031308 ) ) ) );
	color += ${glf(B - 0.5)};
	${con}
	color += 0.5;
	color = mix( pow( max( color * 0.9478672986 + vec3( 0.0521327014 ), vec3( 0.0 ) ), vec3( 2.4 ) ), color * 0.0773993808, vec3( lessThanEqual( color, vec3( 0.04045 ) ) ) );` : '';
  THREE.ShaderChunk.tonemapping_pars_fragment = CHUNK0.replace(CUSTOM0, `vec3 CustomToneMapping( vec3 color ) {
	vec3 diff = vec3( ( color.r + color.g + color.b ) / 3.0 ) - color;
	${S ? `${sat}
	color = min( color, 1.0 );` : ''}
	${bc}
	return ACESFilmicToneMapping( color );
}`);
  return THREE.CustomToneMapping;
}

// renderer・scene・camera：ゲームのもの。touch：タブレット・スマホか。force：URL の ?quality=（high・normal・light・off・lowest）
export async function createPost(renderer, scene, camera, { touch = false, force = null } = {}) {
  const V = { ...PC, ...(await lookdevValues()) };
  let lib = null;
  try {
    const [pp, n8] = await Promise.all([import('postprocessing'), import('n8ao')]);
    lib = { ...pp, N8AOPostPass: n8.N8AOPostPass };
  } catch (e) { console.warn('ポストプロセスを読みこめなかった（なしで描く）', e?.message || e); }

  // 画質：選んだもの（なければ「じどう」）
  const saved = store.get(KEY);
  let choice = force && PC.quality[force] ? force : saved && (saved === 'auto' || PC.quality[saved]) ? saved : 'auto';
  const autoStart = touch ? PC.touchDefault : PC.pcDefault;
  // 「じどう」：前に下げた画質と、はじめの画質の、軽いほう
  const lower = (a, b) => ORDER[Math.max(ORDER.indexOf(a), ORDER.indexOf(b))];
  // この きかい で黒くなった画質（覚えておく。「じどう」では使わない）
  const broken = new Set((() => { try { return JSON.parse(store.get(BROKEN_KEY) || '[]'); } catch { return []; } })());
  const usable = (t) => (PC.quality[t].post ? !!lib && !broken.has(t) : true);
  const safe = (t) => { let i = ORDER.indexOf(t); while (i >= 0 && i < ORDER.length - 1 && !usable(ORDER[i])) i++; return i >= 0 ? ORDER[i] : t; };
  let tier = choice === 'auto' ? safe(ORDER.includes(store.get(AUTO_KEY)) ? lower(store.get(AUTO_KEY), autoStart) : autoStart) : choice;
  if (!lib && PC.quality[tier].post) tier = 'off';

  let composer = null, fx = {}, size = { w: 1, h: 1 };
  const listeners = [];
  const T = () => PC.quality[tier];

  function build() {
    if (composer) { composer.dispose(); composer = null; }
    fx = {}; check = null;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, T().pixelRatio));
    renderer.toneMappingExposure = V.exposure;
    alphaK.value = T().post && lib ? V.alphaGamma : 1;
    if (!T().post || !lib) {
      renderer.toneMapping = gradeToneMapping(V.toneMapping, V.grade); // 色の仕上げも、トーンマップの中で
      renderer.setSize(size.w, size.h);
      return;
    }
    renderer.toneMapping = THREE.NoToneMapping; // トーンマップは EffectPass の中で1回だけ
    const { EffectComposer, RenderPass, EffectPass, ShaderPass, BloomEffect, SMAAEffect, SMAAPreset, FXAAEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode,
      HueSaturationEffect, BrightnessContrastEffect, N8AOPostPass } = lib;
    composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    composer.addPass(new RenderPass(scene, camera));
    if (T().ao) {
      const ao = fx.ao = new N8AOPostPass(scene, camera, size.w, size.h);
      ao.configuration.gammaCorrection = false; // 色の変換はあとの EffectPass がする
      Object.assign(ao.configuration, { aoRadius: V.aoRadius, intensity: V.aoIntensity, distanceFalloff: V.aoFalloff, halfRes: T().aoHalfRes });
      ao.setQualityMode(V.aoQuality);
      composer.addPass(ao);
    }
    // 光の量が こわれた点（NaN・無限大・とても大きい値）を消す。Bloom がそれを画面じゅうに広げると、真っ黒になる
    composer.addPass(new ShaderPass(sanitizeMaterial(renderer)));
    const effects = [];
    effects.push(fx.bloom = new BloomEffect({ mipmapBlur: true, intensity: V.bloomIntensity, luminanceThreshold: V.bloomThreshold, luminanceSmoothing: V.bloomSmoothing, resolutionScale: T().bloomScale ?? 1 }));
    if (V.grade?.saturation) effects.push(fx.hue = new HueSaturationEffect({ saturation: V.grade.saturation }));
    if (V.grade?.brightness || V.grade?.contrast) effects.push(fx.bc = new BrightnessContrastEffect({ brightness: V.grade.brightness || 0, contrast: V.grade.contrast || 0 }));
    const TMP = { None: ToneMappingMode.LINEAR, Linear: ToneMappingMode.LINEAR, Reinhard: ToneMappingMode.REINHARD, ACESFilmic: ToneMappingMode.ACES_FILMIC, AgX: ToneMappingMode.AGX };
    effects.push(new ToneMappingEffect({ mode: TMP[V.toneMapping] ?? ToneMappingMode.LINEAR }));
    effects.push(new VignetteEffect({ offset: V.vignetteOffset, darkness: V.vignetteDarkness }));
    composer.addPass(new EffectPass(camera, ...effects));
    // ジャギー消しは「まわりの画素を見る」効果なので、別の EffectPass に（色を決めたあと）。軽いときは FXAA（1回で描ける）
    composer.addPass(new EffectPass(camera, T().aa === 'fxaa' && FXAAEffect ? new FXAAEffect() : new SMAAEffect({ preset: SMAAPreset.HIGH })));
    composer.setSize(size.w, size.h);
    check = { f: 0, n: 0, dark: 0 };
  }
  // ポストプロセスの画面が黒くなっていないか（組み直したあと、はじめの数秒だけ見る）
  let check = null;
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const brightness = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    let sum = 0;
    for (const fy of [0.3, 0.5, 0.7]) for (const fx2 of [0.2, 0.4, 0.6, 0.8]) {
      gl.readPixels(Math.floor(w * fx2), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      sum += (px[0] * 0.3 + px[1] * 0.59 + px[2] * 0.11) / 255;
    }
    return sum / 12;
  };
  function checkBlack() {
    if (!check || !composer || ++check.f % PC.blackCheck.every) return;
    const now = brightness();
    if (now < PC.blackCheck.dark) {
      // ふつうに描いて（ポストプロセスなし）くらべる。この1コマは、ふつうの画面がうつる
      renderer.toneMapping = TM[V.toneMapping] ?? THREE.NoToneMapping;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      const ref = brightness();
      renderer.toneMapping = THREE.NoToneMapping;
      if (ref > PC.blackCheck.dark && now < ref * PC.blackCheck.ratio) check.dark++;
      else check.dark = 0;
    } else check.dark = 0;
    if (check.dark >= PC.blackCheck.times) {
      console.warn(`画質「${PC.quality[tier].label}」の画面が黒い（${now.toFixed(3)}）：この きかい では使わない`);
      broken.add(tier);
      store.set(BROKEN_KEY, JSON.stringify([...broken]));
      if (choice !== 'auto') { choice = 'auto'; store.set(KEY, 'auto'); }
      check = null;
      setTier(safe(tier), 'broken');
      return;
    }
    if (++check.n >= PC.blackCheck.count) check = null; // しばらく大丈夫なら、もう見ない
  }

  // Bloom を一瞬強める（必殺ショット・得点）。k：何倍まで、dur：もとに戻るまでの秒数
  let pulse = { k: 1, t: 0, dur: 1 };
  // 「じどう」のときの速さの見はり
  let watch = { t: -PC.warmup, n: 0, sum: 0, slow: 0 };
  const setTier = (t, why) => {
    tier = !lib && PC.quality[t].post ? 'off' : t;
    watch = { t: -PC.warmup, n: 0, sum: 0, slow: 0 };
    build();
    for (const f of listeners) f(api.state(), why);
  };

  const api = {
    get tier() { return tier; },
    get choice() { return choice; },
    state: () => ({ choice, tier, label: PC.quality[tier].label, available: !!lib, broken: [...broken] }),
    onChange(fn) { listeners.push(fn); },
    // 画質を選ぶ（'auto'・'high'・'normal'・'light'・'off'）
    choose(c) {
      choice = c;
      store.set(KEY, c);
      if (c === 'auto') { store.set(AUTO_KEY, null); setTier(safe(autoStart), 'choose'); } else {
        // 前に黒くなった画質を、自分で選びなおしたとき：もう一度ためす（だめなら、また「なし」にもどる）
        if (broken.delete(c)) store.set(BROKEN_KEY, JSON.stringify([...broken]));
        setTier(c, 'choose');
      }
    },
    setSize(w, h) {
      size = { w, h };
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, T().pixelRatio));
      if (composer) composer.setSize(w, h); else renderer.setSize(w, h);
    },
    // 色・露出（js/light.js の調整パネルから）。トーンマップ・色の効果の有無が変わったときだけ組み直す
    setTone({ toneMapping, exposure, grade }) {
      const g = grade || {}, had = { hue: !!fx.hue, bc: !!fx.bc };
      const need = toneMapping !== V.toneMapping || had.hue !== !!g.saturation || had.bc !== !!(g.brightness || g.contrast);
      V.toneMapping = toneMapping; V.exposure = exposure; V.grade = { ...g };
      renderer.toneMappingExposure = exposure;
      if (need) { build(); return; }
      if (fx.hue) fx.hue.saturation = g.saturation;
      if (fx.bc) { fx.bc.brightness = g.brightness || 0; fx.bc.contrast = g.contrast || 0; }
    },
    // 画面が黒くないか、もう一度しばらく見る（読みこみが終わったとき・試合が始まったとき。はじめの数秒は、まだ物がそろっていないことがある）
    recheck() { if (composer) check = { f: 0, n: 0, dark: 0 }; },
    pulse(k, dur = 0.6) { if (k >= pulse.k * (1 - pulse.t / pulse.dur)) pulse = { k, t: 0, dur }; },
    // 毎フレーム。dt：実際の秒数。active：試合中など、速さを見はってよいとき
    render(dt, active = true) {
      if (fx.bloom) {
        pulse.t = Math.min(pulse.dur, pulse.t + dt);
        const e = 1 - pulse.t / pulse.dur;
        fx.bloom.intensity = V.bloomIntensity * (1 + (pulse.k - 1) * e * e);
      }
      if (composer) { composer.render(dt); checkBlack(); } else renderer.render(scene, camera);
      // 「じどう」：fpsWindow 秒の平均が minFps より遅ければ、1段下げる（覚えておく）
      if (choice !== 'auto' || !active || document.hidden || dt <= 0 || dt > 0.25) return;
      watch.t += dt;
      if (watch.t < 0) return;
      watch.n++; watch.sum += dt;
      if (dt > PC.slowFrame) watch.slow++;
      if (watch.t >= PC.fpsWindow) {
        const fps = watch.n / watch.sum, slow = watch.slow / watch.n;
        const i = ORDER.indexOf(tier);
        if ((fps < PC.minFps || slow > PC.maxSlow) && i >= 0 && i < ORDER.length - 1) {
          const step = fps < PC.minFps * PC.jumpBelow ? 2 : 1; // とても遅いときは2段いっぺんに下げる（カクカクの時間を短く）
          const next = safe(ORDER[Math.min(ORDER.length - 1, i + step)]);
          store.set(AUTO_KEY, next);
          console.info(`画質を下げた：${tier} → ${next}（${fps.toFixed(1)} fps・コマ落ち ${Math.round(slow * 100)}%）`);
          setTier(next, 'auto');
          return;
        }
        watch = { t: 0, n: 0, sum: 0, slow: 0 };
      }
    },
  };
  size = { w: window.innerWidth, h: window.innerHeight };
  build();
  return api;
}
