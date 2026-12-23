// 画面の仕上げ（ポストプロセス）と、画質の切りかえ
//
// 描画の順番は RenderPass → N8AO（物が接する所の陰）→ 壊れた画素の除去 → EffectPass（Bloom、色の調整、トーンマップ、ビネット）
// → EffectPass（ジャギー消し）。値は CONFIG.post を、assets/lookdev/default.json の値で上書きして使う。
// postprocessing か n8ao が読めないときは、ポストプロセスなしで描く。
//
// 画質（CONFIG.post.quality）
//   high    すべて使う
//   normal  AO を半分の解像度で計算する
//   light   AO なし。Bloom は半分の大きさで、ジャギー消しは FXAA
//   off     ポストプロセスなし
//   lowest  off に加えて、影をなくし、解像度も下げる
// 「自動」（auto）のときは、はじめの画質から始めて、遅い状態が続いたら1段ずつ下げる。
// 試合中は画質を下げる前に、描く解像度を少しずつ下げてみる（動的解像度。CONFIG.post.dynRes）。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { loadLook } from './light.js';
import { LOOK_LUT, lookLUT } from './look.js';

const PC = CONFIG.post;
// 「自動」で下げていく順番
const ORDER = ['high', 'normal', 'light', 'off', 'lowest'];
const KEY = 'tennis.quality';
const AUTO_KEY = 'tennis.qualityAuto';
const AUTO_V_KEY = 'tennis.qualityAutoV';
const BROKEN_KEY = 'tennis.postBroken';
// ゲームの版（index.html の ?v=）
const VER = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const DR = PC.dynRes || { on: false };
const TM = {
  None: THREE.NoToneMapping,
  Linear: THREE.LinearToneMapping,
  Reinhard: THREE.ReinhardToneMapping,
  ACESFilmic: THREE.ACESFilmicToneMapping,
  AgX: THREE.AgXToneMapping,
};
// js/storage.js と違い、null を書くと項目を消す
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* 保存できなくても遊べる */
    }
  },
};

// 半透明の材質の見え方を、ポストプロセスのあり・なしでそろえる。
// なしのときは画面の色（sRGB）のまま重なり、ありのときは光の量（リニア）で重なるので、薄い物（レーンや軌道の線など）が明るく出る。
// そこで、ありのときは透明度を alphaGamma 乗して合わせる。alphaK が 1 なら何も変えない
const alphaK = { value: 1 };
const patched = new WeakSet();
function patchMaterial(m) {
  if (!m || !m.transparent || patched.has(m)) return;
  patched.add(m);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    const tag = sh.fragmentShader.includes('#include <dithering_fragment>')
      ? '#include <dithering_fragment>'
      : sh.fragmentShader.includes('#include <premultiplied_alpha_fragment>')
        ? '#include <premultiplied_alpha_fragment>'
        : null;
    if (!tag) return;
    sh.uniforms.alphaK = alphaK;
    sh.fragmentShader = `uniform float alphaK;\n${sh.fragmentShader.replace(
      tag,
      `${tag}\n  gl_FragColor.a = pow(max(gl_FragColor.a, 0.0), alphaK);`,
    )}`;
  };
  // 元の onBeforeCompile が違う材質どうしで、シェーダーを共有させない
  m.customProgramCacheKey = () => `${prev ? prev.toString() : ''}|alphaK`;
  m.needsUpdate = true;
}
// root の中の、半透明の材質すべてに当てる。あとから足した物には、もう一度呼ぶ
export function patchTransparent(root) {
  root.traverse((o) => {
    for (const m of [].concat(o.material || [])) patchMaterial(m);
  });
}

// 調整ページで決めた値（assets/lookdev/default.json）。CONFIG.post より優先する
async function lookdevValues() {
  const j = await loadLook();
  return { ...(j.post || {}), toneMapping: j.renderer.toneMapping, exposure: j.renderer.exposure, grade: j.grade };
}

// 壊れた画素を直す材質。NaN と無限大は黒にし、明るすぎる値は maxHDR で止める
function sanitizeMaterial(renderer) {
  const nan = renderer.capabilities.isWebGL2 ? 'any(isnan(c)) || any(isinf(c))' : 'any(notEqual(c, c))';
  return new THREE.ShaderMaterial({
    name: 'Sanitize',
    uniforms: { inputBuffer: { value: null } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,1.0,1.0);}',
    fragmentShader: `uniform sampler2D inputBuffer;varying vec2 vUv;
void main(){vec4 c=texture2D(inputBuffer,vUv);if(${nan})c=vec4(0.0,0.0,0.0,1.0);gl_FragColor=vec4(clamp(c.rgb,0.0,${PC.maxHDR.toFixed(1)}),c.a);}`,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
}

// ポストプロセスを使わない画質（off・lowest）の、色の仕上げ。彩度、明るさ、コントラストの計算を
// three.js のトーンマップ（CustomToneMapping）に書きこむ。材質の色を出すときに一緒に計算するので、描画の回数は増えない。
//
// 式と順番は postprocessing に合わせてある。彩度は光の量のまま計算して 1 で止め、画面の色（sRGB）に直してから
// 明るさとコントラストをかけ、光の量にもどして ACES に渡す。光の量のままコントラストをかけると、暗い所が暗くなりすぎる。
// AO とビネットがないぶん、PC.offGrade を足して少しくっきりさせる。ACES のときだけ働く。
// 負の数の pow は GPU によって NaN になるので、0 で下を止める。彩度を上げると、色の成分が負になることがある。
// 値はシェーダーに直接書きこむので、材質を作り直すまで反映されない（調整パネルで動かしても、すぐには変わらない）。
const CHUNK0 = THREE.ShaderChunk.tonemapping_pars_fragment;
const CUSTOM0 = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
const glf = (x) => (Number.isFinite(x) ? x : 0).toFixed(5);
function gradeToneMapping(toneMapping, grade) {
  const add = PC.offGrade || {};
  const S = (grade?.saturation || 0) + (add.saturation || 0);
  const B = (grade?.brightness || 0) + (add.brightness || 0);
  const C = (grade?.contrast || 0) + (add.contrast || 0);
  if (toneMapping !== 'ACESFilmic' || !CHUNK0.includes(CUSTOM0) || (!S && !B && !C) || S >= 1 || C >= 1) {
    return TM[toneMapping] ?? THREE.NoToneMapping;
  }
  const sat = S > 0 ? `color += diff * (1.0 - 1.0 / (1.001 - ${glf(S)}));` : `color += diff * ${glf(-S)};`;
  const con = C > 0 ? `color /= ${glf(1 - C)};` : `color *= ${glf(1 + C)};`;
  const bc =
    B || C
      ? `color = mix( pow( max( color, vec3( 0.0 ) ), vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), color * 12.92, vec3( lessThanEqual( color, vec3( 0.0031308 ) ) ) );
	color += ${glf(B - 0.5)};
	${con}
	color += 0.5;
	color = mix( pow( max( color * 0.9478672986 + vec3( 0.0521327014 ), vec3( 0.0 ) ), vec3( 2.4 ) ), color * 0.0773993808, vec3( lessThanEqual( color, vec3( 0.04045 ) ) ) );`
      : '';
  THREE.ShaderChunk.tonemapping_pars_fragment = CHUNK0.replace(
    CUSTOM0,
    `vec3 CustomToneMapping( vec3 color ) {
	vec3 diff = vec3( ( color.r + color.g + color.b ) / 3.0 ) - color;
	${
    S
      ? `${sat}
	color = min( color, 1.0 );`
      : ''
  }
	${bc}
	return ACESFilmicToneMapping( color );
}`,
  );
  return THREE.CustomToneMapping;
}

// touch はタブレットやスマホか。force は URL の ?quality= で、保存した設定より優先する
export async function createPost(renderer, scene, camera, { touch = false, force = null } = {}) {
  const V = { ...PC, ...(await lookdevValues()) };
  let lib = null;
  try {
    const [pp, n8] = await Promise.all([import('postprocessing'), import('n8ao')]);
    lib = { ...pp, N8AOPostPass: n8.N8AOPostPass };
  } catch (e) {
    console.warn('ポストプロセスを読みこめなかった（なしで描く）', e?.message || e);
  }

  // 選んである画質。なければ「自動」
  const saved = store.get(KEY);
  let choice = force && PC.quality[force] ? force : saved && (saved === 'auto' || PC.quality[saved]) ? saved : 'auto';
  const autoStart = touch ? PC.touchDefault : PC.pcDefault;
  // 2つの画質のうち、軽いほう
  const lower = (a, b) => ORDER[Math.max(ORDER.indexOf(a), ORDER.indexOf(b))];
  // 画面が黒くなり、この端末では使えないと判断した画質。端末に保存し、「自動」では選ばない
  const broken = new Set(
    (() => {
      try {
        return JSON.parse(store.get(BROKEN_KEY) || '[]');
      } catch {
        return [];
      }
    })(),
  );
  const usable = (t) => (PC.quality[t].post ? !!lib && !broken.has(t) : true);
  // t が使えないときに、t より軽い画質から使えるものを選ぶ
  const safe = (t) => {
    let i = ORDER.indexOf(t);
    while (i >= 0 && i < ORDER.length - 1 && !usable(ORDER[i])) i++;
    return i >= 0 ? ORDER[i] : t;
  };
  // 前に自動で下げた画質は、同じ版のときだけ引き継ぐ。新しい版は軽くなっているかもしれないので、はじめの画質から試しなおす
  if (store.get(AUTO_KEY) && store.get(AUTO_V_KEY) !== VER) {
    store.set(AUTO_KEY, null);
    store.set(AUTO_V_KEY, null);
  }
  let tier =
    choice === 'auto'
      ? safe(ORDER.includes(store.get(AUTO_KEY)) ? lower(store.get(AUTO_KEY), autoStart) : autoStart)
      : choice;
  if (!lib && PC.quality[tier].post) tier = 'off';

  let composer = null;
  let fx = {};
  let size = { w: 1, h: 1 };
  const listeners = [];
  const T = () => PC.quality[tier];
  // 描く解像度の倍率（動的解像度）。1 なら画質の上限（pixelRatio）のまま。どの倍率でも、DR.floor より粗くしない
  let scale = 1;
  const ratio = () => {
    const base = Math.min(window.devicePixelRatio || 1, T().pixelRatio);
    return scale >= 1 ? base : Math.min(base, Math.max(DR.floor ?? 0, Math.round(base * scale * 100) / 100));
  };

  // 今の画質に合わせて、描画の手順を組み直す
  function build() {
    if (composer) {
      composer.dispose();
      composer = null;
    }
    fx = {};
    check = null;
    renderer.setPixelRatio(ratio());
    renderer.toneMappingExposure = V.exposure;
    alphaK.value = T().post && lib ? V.alphaGamma : 1;
    if (!T().post || !lib) {
      // 色の仕上げもトーンマップの中で行う
      renderer.toneMapping = gradeToneMapping(V.toneMapping, V.grade);
      renderer.setSize(size.w, size.h);
      return;
    }
    // トーンマップは EffectPass の中で1回だけかける
    renderer.toneMapping = THREE.NoToneMapping;
    const {
      EffectComposer,
      RenderPass,
      EffectPass,
      ShaderPass,
      BloomEffect,
      SMAAEffect,
      SMAAPreset,
      FXAAEffect,
      VignetteEffect,
      ToneMappingEffect,
      ToneMappingMode,
      HueSaturationEffect,
      BrightnessContrastEffect,
      N8AOPostPass,
    } = lib;
    composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    composer.addPass(new RenderPass(scene, camera));
    if (T().ao) {
      const ao = (fx.ao = new N8AOPostPass(scene, camera, size.w, size.h));
      // 色の変換は、あとの EffectPass が行う
      ao.configuration.gammaCorrection = false;
      Object.assign(ao.configuration, {
        aoRadius: V.aoRadius,
        intensity: V.aoIntensity,
        distanceFalloff: V.aoFalloff,
        halfRes: T().aoHalfRes,
      });
      ao.setQualityMode(V.aoQuality);
      composer.addPass(ao);
    }
    // 壊れた画素が残っていると、Bloom が画面全体に広げて真っ黒になる
    composer.addPass(new ShaderPass(sanitizeMaterial(renderer)));
    const effects = [];
    effects.push(
      (fx.bloom = new BloomEffect({
        mipmapBlur: true,
        intensity: V.bloomIntensity,
        luminanceThreshold: V.bloomThreshold,
        luminanceSmoothing: V.bloomSmoothing,
        resolutionScale: T().bloomScale ?? 1,
      })),
    );
    if (V.grade?.saturation) effects.push((fx.hue = new HueSaturationEffect({ saturation: V.grade.saturation })));
    if (V.grade?.brightness || V.grade?.contrast) {
      effects.push(
        (fx.bc = new BrightnessContrastEffect({
          brightness: V.grade.brightness || 0,
          contrast: V.grade.contrast || 0,
        })),
      );
    }
    const TMP = {
      None: ToneMappingMode.LINEAR,
      Linear: ToneMappingMode.LINEAR,
      Reinhard: ToneMappingMode.REINHARD,
      ACESFilmic: ToneMappingMode.ACES_FILMIC,
      AgX: ToneMappingMode.AGX,
    };
    effects.push(new ToneMappingEffect({ mode: TMP[V.toneMapping] ?? ToneMappingMode.LINEAR }));
    // 色の仕上げ（js/look.js）。トーンマップのあとの色で、3D の表を引く。同じ EffectPass に入れるので、描画の回数は増えない
    if (LOOK_LUT && lib.LUT3DEffect && lib.LookupTexture) {
      effects.push((fx.lut = new lib.LUT3DEffect(lookLUT(lib.LookupTexture))));
    }
    effects.push(new VignetteEffect({ offset: V.vignetteOffset, darkness: V.vignetteDarkness }));
    composer.addPass(new EffectPass(camera, ...effects));
    // ジャギー消しはまわりの画素を見る効果なので、色が決まったあとの別の EffectPass に置く。FXAA は SMAA より軽く、1回で描ける
    composer.addPass(
      new EffectPass(
        camera,
        T().aa === 'fxaa' && FXAAEffect ? new FXAAEffect() : new SMAAEffect({ preset: SMAAPreset.HIGH }),
      ),
    );
    composer.setSize(size.w, size.h);
    check = { f: 0, n: 0, dark: 0 };
  }
  // 画面が黒くなっていないかの検査。端末によっては、ポストプロセスの画面が真っ暗になる（Safari で起きる）。
  // 手順を組み直してからの数秒だけ、数フレームごとに画面の中央付近 12 点の明るさを読む
  let check = null;
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const brightness = () => {
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    let sum = 0;
    for (const fy of [0.3, 0.5, 0.7]) {
      for (const fx2 of [0.2, 0.4, 0.6, 0.8]) {
        gl.readPixels(Math.floor(w * fx2), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        sum += (px[0] * 0.3 + px[1] * 0.59 + px[2] * 0.11) / 255;
      }
    }
    return sum / 12;
  };
  function checkBlack() {
    if (!check || !composer || ++check.f % PC.blackCheck.every) return;
    const now = brightness();
    if (now < PC.blackCheck.dark) {
      // ポストプロセスなしで描いて、明るさを比べる。このフレームの画面には、そちらの絵が出る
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
      if (choice !== 'auto') {
        choice = 'auto';
        store.set(KEY, 'auto');
      }
      check = null;
      setTier(safe(tier), 'broken');
      return;
    }
    // しばらく問題がなければ、検査をやめる
    if (++check.n >= PC.blackCheck.count) check = null;
  }

  // Bloom を一瞬強める（必殺ショットや得点）。k は何倍にするか、dur はもとにもどるまでの秒数
  let pulse = { k: 1, t: 0, dur: 1 };
  // 「自動」のときに画質を下げるための、速さの記録。t が負の間は測らない
  let watch = { t: -PC.warmup, n: 0, sum: 0, slow: 0 };
  // 動的解像度のための、速さの記録。hold は、次に解像度を上げてよい時刻。wait は、下げたあとに待つ秒数で、上げてすぐ下がると延びる
  let dr = { t: -PC.warmup, n: 0, sum: 0, slow: 0, good: 0, hold: 0, wait: DR.hold || 0, lastUp: -1 };
  let clock = 0;
  // why は変えた理由。'choose'（設定で選んだ）、'auto'（遅いので下げた）、'broken'（画面が黒い）
  const setTier = (t, why) => {
    tier = !lib && PC.quality[t].post ? 'off' : t;
    watch = { t: -PC.warmup, n: 0, sum: 0, slow: 0 };
    scale = 1;
    dr = { ...dr, t: -PC.warmup, n: 0, sum: 0, slow: 0, good: 0, hold: 0 };
    build();
    for (const f of listeners) f(api.state(), why);
  };
  // 解像度の倍率を変える。描き先の大きさだけを変え、手順は組み直さない
  const setScale = (s, why) => {
    const prev = scale;
    scale = Math.max(DR.min, Math.min(1, Math.round(s * 100) / 100));
    if (scale === prev) return false;
    api.setSize(size.w, size.h);
    console.info(`画面の 細かさ：×${prev} → ×${scale}（${why}）`);
    // 大きさを変えた直後のフレームは数えない
    watch = { t: -1, n: 0, sum: 0, slow: 0 };
    dr = { ...dr, t: -1, n: 0, sum: 0, slow: 0, good: 0 };
    return true;
  };
  // DR.window 秒ごとに速さを見る。DR.down より遅いか、遅れたフレームが多ければ、解像度を1段下げる。
  // DR.up より速い状態が DR.upAfter 回続いたら、1段上げる
  function dynRes(dt) {
    dr.t += dt;
    if (dr.t < 0) return;
    dr.n++;
    dr.sum += dt;
    if (dt > PC.slowFrame) dr.slow++;
    if (dr.t < DR.window) return;
    const fps = dr.n / dr.sum;
    const slow = dr.slow / dr.n;
    dr.t = 0;
    dr.n = 0;
    dr.sum = 0;
    dr.slow = 0;
    if (fps < DR.down || slow > DR.maxSlow) {
      dr.good = 0;
      // 上げてすぐ遅くなったときは、次に上げるまでの時間を倍にする。上げ下げをくり返さないため
      if (dr.lastUp >= 0 && clock - dr.lastUp < DR.window * 2.5) dr.wait = Math.min(DR.holdMax, dr.wait * 2);
      // とても遅いときは、一度にいちばん粗くする
      setScale(fps < PC.minFps * PC.jumpBelow ? DR.min : scale - DR.step, `${fps.toFixed(1)} fps`);
      dr.hold = clock + dr.wait;
    } else if (fps >= DR.up && slow <= DR.maxSlow / 2 && scale < 1) {
      if (++dr.good >= DR.upAfter && clock >= dr.hold && setScale(scale + DR.step, `${fps.toFixed(1)} fps`)) {
        dr.lastUp = clock;
      }
    } else dr.good = 0;
  }

  const api = {
    get tier() {
      return tier;
    },
    get choice() {
      return choice;
    },
    state: () => ({ choice, tier, label: PC.quality[tier].label, available: !!lib, broken: [...broken], scale }),
    onChange(fn) {
      listeners.push(fn);
    },
    // 画質を選ぶ。c は 'auto' か、CONFIG.post.quality のキー
    choose(c) {
      choice = c;
      store.set(KEY, c);
      if (c === 'auto') {
        store.set(AUTO_KEY, null);
        store.set(AUTO_V_KEY, null);
        setTier(safe(autoStart), 'choose');
      } else {
        // 黒くなったことのある画質でも、自分で選んだときはもう一度試す。だめなら、また軽い画質にもどる
        if (broken.delete(c)) store.set(BROKEN_KEY, JSON.stringify([...broken]));
        setTier(c, 'choose');
      }
    },
    setSize(w, h) {
      size = { w, h };
      renderer.setPixelRatio(ratio());
      if (composer) composer.setSize(w, h);
      else renderer.setSize(w, h);
    },
    // トーンマップ、露出、色の仕上げを変える（js/light.js から呼ぶ）。効果を足すか外すときだけ、手順を組み直す
    setTone({ toneMapping, exposure, grade }) {
      const g = grade || {};
      const had = { hue: !!fx.hue, bc: !!fx.bc };
      const need =
        toneMapping !== V.toneMapping || had.hue !== !!g.saturation || had.bc !== !!(g.brightness || g.contrast);
      V.toneMapping = toneMapping;
      V.exposure = exposure;
      V.grade = { ...g };
      renderer.toneMappingExposure = exposure;
      if (need) {
        build();
        return;
      }
      if (fx.hue) fx.hue.saturation = g.saturation;
      if (fx.bc) {
        fx.bc.brightness = g.brightness || 0;
        fx.bc.contrast = g.contrast || 0;
      }
    },
    // 画面が黒くないかの検査をやりなおす。読みこみのあとや試合の始まりに呼ぶ。起動した直後は、まだ物がそろっていないことがある
    recheck() {
      if (composer) check = { f: 0, n: 0, dark: 0 };
    },
    pulse(k, dur = 0.6) {
      if (k >= pulse.k * (1 - pulse.t / pulse.dur)) pulse = { k, t: 0, dur };
    },
    // 毎フレーム呼ぶ。dt は実際にかかった秒数、active は速さを測ってよいとき（試合中など）に true
    render(dt, active = true) {
      if (fx.bloom) {
        pulse.t = Math.min(pulse.dur, pulse.t + dt);
        const e = 1 - pulse.t / pulse.dur;
        fx.bloom.intensity = V.bloomIntensity * (1 + (pulse.k - 1) * e * e);
      }
      if (composer) {
        composer.render(dt);
        checkBlack();
      } else renderer.render(scene, camera);
      // 「自動」のときに画質を決める。PC.fpsWindow 秒の平均が PC.minFps より遅いか、遅れたフレームが多ければ下げて、端末に保存する
      if (choice !== 'auto' || !active || document.hidden || dt <= 0 || dt > 0.25) return;
      clock += dt;
      if (DR.on) dynRes(dt);
      watch.t += dt;
      if (watch.t < 0) return;
      watch.n++;
      watch.sum += dt;
      if (dt > PC.slowFrame) watch.slow++;
      if (watch.t >= PC.fpsWindow) {
        const fps = watch.n / watch.sum;
        const slow = watch.slow / watch.n;
        const i = ORDER.indexOf(tier);
        // まだ解像度を下げられるなら、画質は下げずに動的解像度に任せる
        const room = DR.on && scale > DR.min + 1e-6;
        if (!room && (fps < PC.minFps || slow > PC.maxSlow) && i >= 0 && i < ORDER.length - 1) {
          // とても遅いときは2段下げて、がたつく時間を短くする
          const step = fps < PC.minFps * PC.jumpBelow ? 2 : 1;
          const next = safe(ORDER[Math.min(ORDER.length - 1, i + step)]);
          store.set(AUTO_KEY, next);
          store.set(AUTO_V_KEY, VER);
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
