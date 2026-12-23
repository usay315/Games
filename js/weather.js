// ハプニング天気（風・雨・かみなり）の動きと見た目
//
// 天気を選ぶと、js/stages.js が WEATHERS の happen を set() に渡す。
// 風は CONFIG.physics.wind（m/s）を変える。ボールの計算、CPU の読み、軌道の線は、どれもこの値を見るのでずれない。
// 雨の日の滑りやすさ、低いバウンド、ぬれたコートは、js/stages.js の phys・grip・wet で決まる。
// 雨つぶ、水の輪、木の葉は、それぞれ1回で描く。動きはシェーダーで計算し、使わないときは隠す。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { setFlagWind } from './flags.js';

const WC = CONFIG.weather;
const P = CONFIG.physics;
const rnd = (a, b) => a + Math.random() * (b - a);
const STRENGTH = ['', '弱い', 'ふつう', '強い'];

// 四角を n 個まとめた形を作る。place(p) が、1個ずつ位置を決める。
// 同じ四角の4つの頂点は、position と aSeed（0〜1 の乱数）が同じで、aCorner（横 -1 か 1、縦 0 か 1）だけがちがう
function quads(n, place) {
  const pos = new Float32Array(n * 12);
  const corner = new Float32Array(n * 8);
  const seed = new Float32Array(n * 4);
  const idx = new Uint16Array(n * 6);
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    place(p);
    const s = Math.random();
    for (let k = 0; k < 4; k++) {
      const j = i * 4 + k;
      pos[j * 3] = p.x;
      pos[j * 3 + 1] = p.y;
      pos[j * 3 + 2] = p.z;
      corner[j * 2] = k & 1 ? 1 : -1;
      corner[j * 2 + 1] = k >> 1;
      seed[j] = s;
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
// 雨つぶ・水の輪・木の葉に共通の設定。裏から見ても消えないように両面を描く
const shared = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
// シーンに足して、隠しておく。位置はシェーダーで決まるので、画面の外かどうかの判定は切る
const add = (scene, mesh) => {
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  return mesh;
};

export function createWeather({ scene, camera, renderer, world, fx, sfx }) {
  const R = WC.rain;
  const Wd = WC.wind;
  const S = WC.storm;
  // シェーダーに渡す値。time は秒、px は 1m 先にある 1m の物の画素数、off は木の葉が風で流れた距離（m）
  const time = { value: 0 };
  const px = { value: 800 };
  const off = { value: new THREE.Vector2() };

  // ---------- 雨つぶ ----------
  // 箱の底まで落ちたら、上へもどす。細い帯に見えるように、幅は画面上で落ちる向きと直角に付ける
  const box = new THREE.Vector3(...R.box);
  const at = new THREE.Vector3(R.at[0] - R.box[0] / 2, 0, R.at[1] - R.box[2] / 2);
  const rain = add(
    scene,
    new THREE.Mesh(
      quads(R.count, (p) => p.set(Math.random() * box.x, Math.random() * box.y, Math.random() * box.z)),
      shared({
        uniforms: {
          uTime: time,
          uBox: { value: box },
          uAt: { value: at },
          uSpeed: { value: R.speed },
          uLen: { value: R.len },
          uSlant: { value: new THREE.Vector2(R.slant, R.slant * 0.3) },
          uWidth: { value: R.width },
          uAlpha: { value: R.alpha },
          uColor: { value: new THREE.Color(0xd2dceb) },
        },
        vertexShader: `attribute vec2 aCorner; attribute float aSeed;
uniform float uTime, uSpeed, uLen, uWidth, uAlpha; uniform vec3 uBox, uAt; uniform vec2 uSlant;
varying float vA; varying float vEnd;
void main() {
  float sp = uSpeed * (0.8 + 0.4 * aSeed);
  vec3 p = position; p.y = mod(p.y - uTime * sp, uBox.y);
  vec3 top = uAt + p, dir = normalize(vec3(uSlant.x, -sp, uSlant.y));
  vec4 v0 = viewMatrix * vec4(top, 1.0), v1 = viewMatrix * vec4(top + dir * uLen * (0.7 + 0.6 * aSeed), 1.0);
  vec4 vp = mix(v0, v1, aCorner.y);
  vec2 d = v1.xy - v0.xy; float dl = length(d);
  vp.xy += (dl > 1e-5 ? vec2(-d.y, d.x) / dl : vec2(1.0, 0.0)) * aCorner.x * uWidth * 0.5;
  gl_Position = projectionMatrix * vp;
  float z = -vp.z;
  vA = uAlpha * smoothstep(0.6, 2.5, z) * (1.0 - smoothstep(30.0, 55.0, z)) * (0.55 + 0.45 * aSeed);
  vEnd = aCorner.y;
}`,
        fragmentShader: `uniform vec3 uColor; varying float vA; varying float vEnd;
void main() { gl_FragColor = vec4(uColor, vA * (1.0 - 0.75 * vEnd)); }`,
      }),
    ),
  );

  // ---------- 水の輪 ----------
  // コートの上に寝かせた四角に描く。広がって消えるたびに、少しずれた所に出る
  const splash = add(
    scene,
    new THREE.Mesh(
      quads(R.splash, (p) => p.set(rnd(-13, 13), 0.02, rnd(-24, 24))),
      shared({
        uniforms: {
          uTime: time,
          uSize: { value: 0.24 },
          uAlpha: { value: R.splashAlpha },
          uColor: { value: new THREE.Color(0xe6eefa) },
        },
        vertexShader: `attribute vec2 aCorner; attribute float aSeed;
uniform float uTime, uSize, uAlpha;
varying vec2 vQ; varying float vA;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float ph = uTime * (1.1 + 0.8 * aSeed) + aSeed * 17.0, cyc = floor(ph), f = fract(ph);
  vec3 c = position + vec3(h(cyc + aSeed * 91.0) - 0.5, 0.0, h(cyc * 1.7 + aSeed * 53.0) - 0.5) * 3.0;
  float r = uSize * (0.25 + smoothstep(0.0, 0.35, f));
  vQ = vec2(aCorner.x, aCorner.y * 2.0 - 1.0);
  vec4 mv = viewMatrix * vec4(c + vec3(vQ.x, 0.0, vQ.y) * r, 1.0);
  gl_Position = projectionMatrix * mv;
  vA = (f < 0.35 ? 1.0 - f / 0.35 : 0.0) * uAlpha * (1.0 - smoothstep(25.0, 45.0, -mv.z));
}`,
        fragmentShader: `uniform vec3 uColor; varying vec2 vQ; varying float vA;
void main() {
  float r = length(vQ);
  float ring = smoothstep(0.5, 0.78, r) * (1.0 - smoothstep(0.82, 1.0, r));
  if (vA <= 0.0 || ring < 0.01) discard;
  gl_FragColor = vec4(uColor, ring * vA);
}`,
      }),
    ),
  );

  // ---------- 木の葉 ----------
  // 風の向きに飛ばし、箱の端まで来たら反対側へもどす。端に近いほど薄くする。形は、くるくる回るだ円
  const lbox = new THREE.Vector3(64, 9, 64);
  const lat = new THREE.Vector3(-32, 0.3, -36);
  const lg = new THREE.BufferGeometry();
  const ln = Wd.leaves;
  const lp = new Float32Array(ln * 3);
  const ls = new Float32Array(ln);
  for (let i = 0; i < ln; i++) {
    lp[i * 3] = Math.random() * lbox.x;
    lp[i * 3 + 1] = Math.random() * lbox.y;
    lp[i * 3 + 2] = Math.random() * lbox.z;
    ls[i] = Math.random();
  }
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lg.setAttribute('aSeed', new THREE.BufferAttribute(ls, 1));
  const leaves = add(
    scene,
    new THREE.Points(
      lg,
      shared({
        uniforms: {
          uTime: time,
          uPx: px,
          uOff: off,
          uBox: { value: lbox },
          uAt: { value: lat },
          uSize: { value: Wd.size },
        },
        vertexShader: `attribute float aSeed;
uniform float uTime, uPx, uSize; uniform vec2 uOff; uniform vec3 uBox, uAt;
varying float vRot; varying vec3 vCol; varying float vA;
void main() {
  vec3 p = position; float k = 0.75 + 0.5 * aSeed;
  p.x = mod(p.x + uOff.x * k, uBox.x); p.z = mod(p.z + uOff.y * k, uBox.z);
  p.y += sin(uTime * (1.2 + aSeed) + aSeed * 30.0) * 0.6;
  vec4 mv = viewMatrix * vec4(uAt + p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPx / max(1.0, -mv.z);
  vRot = uTime * (2.0 + 3.0 * aSeed) + aSeed * 10.0;
  vCol = mix(vec3(0.36, 0.62, 0.16), vec3(0.95, 0.66, 0.16), fract(aSeed * 7.0));
  vec2 e = min(p.xz, uBox.xz - p.xz);
  vA = smoothstep(0.0, 4.0, min(e.x, e.y)) * (1.0 - smoothstep(38.0, 60.0, -mv.z));
}`,
        fragmentShader: `varying float vRot; varying vec3 vCol; varying float vA;
void main() {
  vec2 q = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot);
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); q.x *= 2.2;
  float r = length(q) * 2.0;
  if (r > 1.0 || vA <= 0.0) discard;
  gl_FragColor = vec4(vCol * (0.8 + 0.25 * (1.0 - r)), vA);
}`,
      }),
    ),
  );

  // ---------- 風 ----------
  // 向きは8方向、強さは3段階。画面の右上に矢印（#windHud）を出す。
  // 試合のカメラは自分のうしろにあるので、矢印は画面の右が +x、下が +z になる

  // dir は向き（0〜7。まだ決めていなければ -1）、level は強さ（1〜3）、n は終わったポイントの数、t は経過時間（秒）。
  // flashT は稲光が始まってからの秒（光っていなければ -1）、base はその前の明るさ。
  // spin はハプニング「かぜグルグル」で、1ポイントごとに回す量（45度単位。0 なら起きていない）
  const st = { kind: null, dir: -1, level: 0, n: 0, t: 0, flashT: -1, nextFlash: 0, base: null, spin: 0 };
  const hud = typeof document !== 'undefined' ? document.getElementById('windHud') : null;
  function paintHud(pulse) {
    if (!hud) return;
    hud.style.setProperty('--wa', `${Math.atan2(P.wind.z, P.wind.x).toFixed(3)}rad`);
    hud.style.setProperty('--ws', (0.75 + 0.2 * st.level).toFixed(2));
    hud.querySelector('.wn').textContent = STRENGTH[st.level] || '';
    if (pulse) {
      hud.classList.remove('pulse');
      void hud.offsetWidth;
      hud.classList.add('pulse');
    }
  }
  // 風の向きと強さを決める。turn があれば、強さはそのままで向きだけを回す。なければ、今とちがう向きを選ぶ。
  // 「かぜグルグル」の強さは CONFIG.happen.level で決まっている。pulse が true なら矢印を目立たせる
  function pickWind(pulse, turn = 0) {
    let d;
    if (turn && st.dir >= 0) d = (st.dir + turn) % 8;
    else {
      do {
        d = Math.floor(Math.random() * 8);
      } while (d === st.dir);
    }
    st.dir = d;
    st.level = st.spin
      ? Math.min(Wd.speeds.length, Math.max(1, CONFIG.happen.level))
      : 1 + Math.floor(Math.random() * Wd.speeds.length);
    const a = (d * Math.PI) / 4;
    const sp = Wd.speeds[st.level - 1];
    P.wind.x = Math.cos(a) * sp;
    P.wind.z = Math.sin(a) * sp;
    const k = st.level / Wd.speeds.length;
    setFlagWind(k);
    sfx.ambLoop('wind', Wd.sound * (0.45 + 0.55 * k));
    paintHud(pulse);
  }

  // ---------- かみなり ----------
  // 0〜0.12秒と 0.2〜0.45秒の2回、空の光と空の絵を明るくする。雷鳴は少し遅れて鳴る。
  // bump() は、時間 t が a〜b の間だけ 0 → 1 → 0 と変わる
  const bump = (t, a, b) => (t < a || t > b ? 0 : t - a < 0.03 ? (t - a) / 0.03 : 1 - (t - a - 0.03) / (b - a - 0.03));
  function startFlash() {
    st.flashT = 0;
    st.base = { hemi: world.hemi.intensity, sky: world.sky.material.color.clone() };
    if (S.screen > 0) fx.flash(`rgba(228,234,255,${S.screen})`);
    sfx.thunder(rnd(S.thunder[0], S.thunder[1]), rnd(0.75, 1));
    st.nextFlash = st.t + rnd(S.every[0], S.every[1]);
  }
  function endFlash() {
    if (st.flashT < 0) return;
    world.hemi.intensity = st.base.hemi;
    world.sky.material.color.copy(st.base.sky);
    st.flashT = -1;
  }

  // 風が吹いているか。天気が風のときと、「かぜグルグル」の間
  const windy = () => st.kind === 'wind' || st.spin > 0;
  // 木の葉、旗、風の音、矢印を、風があるかどうかに合わせる
  function setWindy() {
    const on = windy();
    leaves.visible = on;
    if (on) {
      st.dir = -1;
      pickWind(false);
    } else {
      P.wind.x = P.wind.z = 0;
      setFlagWind(0);
      sfx.ambLoop('wind', 0);
    }
    document.body.classList.toggle('windy', on);
  }

  const v2 = new THREE.Vector2();
  return {
    get kind() {
      return st.kind;
    },
    // kind は 'wind'・'rain'・'storm'。null ならふつうの天気
    set(kind = null) {
      if (kind === st.kind) return;
      endFlash();
      st.kind = kind;
      const wet = kind === 'rain' || kind === 'storm';
      rain.visible = splash.visible = wet;
      setWindy();
      sfx.ambLoop('rain', wet ? (kind === 'storm' ? S.sound : R.sound) : 0);
      if (kind === 'storm') {
        sfx.prepare('thunder');
        st.nextFlash = st.t + rnd(2.5, 5);
      }
    },
    // 「かぜグルグル」を始める。turn は1ポイントごとに回す量で、0 ならやめる。雨やかみなりとも同時に起きる
    spin(turn = 0) {
      if (turn === st.spin) return;
      st.spin = turn;
      st.n = -1;
      setWindy();
    },
    // 試合の初めに呼ぶ。風を選びなおす
    start() {
      st.n = -1;
      if (windy()) pickWind(false);
    },
    // ポイントの初めのサーブで呼ぶ（セカンドサーブでは呼ばない）。
    // CONFIG.weather.wind.every ポイントごとに風を変え、変えたら true を返す。
    // 「かぜグルグル」の間は毎ポイント向きを回し、'turn' を返す
    point() {
      if (!windy()) return false;
      if (++st.n <= 0) return false; // 最初のサーブは数えない
      if (st.spin) {
        pickWind(true, st.spin);
        return 'turn';
      }
      if (st.n % Wd.every) return false;
      pickWind(true);
      return true;
    },
    // active は試合中とデモの間だけ true。稲光はその間だけ出す
    update(dt, active = true) {
      st.t += dt;
      time.value = st.t % 1000;
      if (windy()) {
        renderer.getDrawingBufferSize(v2);
        px.value = v2.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        off.value.x = (off.value.x + P.wind.x * dt) % 6400;
        off.value.y = (off.value.y + P.wind.z * dt) % 6400;
        world.sky.rotation.y +=
          THREE.MathUtils.degToRad(Wd.sky * (st.level / Wd.speeds.length)) * dt * (P.wind.x >= 0 ? -1 : 1);
      }
      if (st.kind === 'storm' && active && st.flashT < 0 && st.t >= st.nextFlash) startFlash();
      if (st.flashT >= 0) {
        st.flashT += dt;
        const e = Math.max(bump(st.flashT, 0, 0.12), 0.7 * bump(st.flashT, 0.2, 0.45));
        world.hemi.intensity = st.base.hemi + S.flash * e;
        world.sky.material.color.copy(st.base.sky).multiplyScalar(1 + 1.1 * e);
        if (st.flashT > 0.5) endFlash();
      }
    },
    // 動作確認用
    flash: () => {
      if (st.flashT < 0) startFlash();
    },
    state: () => ({
      kind: st.kind,
      spin: st.spin,
      wind: { ...P.wind },
      level: st.level,
      dir: st.dir,
      n: st.n,
      grip: P.grip,
      flashing: st.flashT >= 0,
    }),
  };
}
