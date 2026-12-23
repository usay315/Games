// ハプニング天気（12/9。docs/next-ideas.md の「ハプニング天気 の 設計」）：かぜ・あめ・かみなりの 動きと 見た目
// ・どの てんきかは js/stages.js の WEATHERS（happen）。えらぶと stages.js が set(kind) を よぶ
// ・かぜ：CONFIG.physics.wind（m/s）を かえる（ボールの 計算は js/ball.js の air。ショットの 計算・CPU の 読み・軌道の 線も 同じ）
//   試合の はじめ（start）と、every 点ごと（point）に 向き・強さが かわる。右上の 矢印（#windHud）・観客席の 旗（js/flags.js）
//   木の葉の つぶ・空の 雲が ゆっくり 回る・風の 音
// ・あめ：雨つぶの 帯（細い 四角 1800本を 1回で 描く。落ちるのは シェーダー）・コートの 水の 輪（ねかせた 四角）・雨の 音
//   ぬれた コート・すべる・ひくく はねるは js/stages.js（WEATHERS の phys・grip・wet）
// ・かみなり：あめ ＋ ときどき ピカッ（空と 空の光・画面が 一しゅん 明るく。2回 ちらっ）→ 少し あとで ゴロゴロ。試合中・デモの ときだけ
// 描く 回数：あめ 2（雨つぶ・水の輪）、かぜ 1（木の葉）。ふだんは かくす
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { setFlagWind } from './flags.js';

const WC = CONFIG.weather;
const P = CONFIG.physics;
const rnd = (a, b) => a + Math.random() * (b - a);
const STRENGTH = ['', '弱い', 'ふつう', '強い'];

// 四角を n こ：1こに 4つの 角（aCorner：横 −1/＋1・たて 0/1）と、同じ 場所（position）・同じ 数（aSeed）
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
const shared = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }); // 四角の 向き（うら・おもて）は 気にしない
// 見える物に する（どこに あっても 消さない：場所は シェーダーで 決める）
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
  const time = { value: 0 };
  const px = { value: 800 };
  const off = { value: new THREE.Vector2() };

  // ---------- 雨つぶ：上から 落ちて、下まで 来たら 上へ（mod）。カメラから 見て 細い 帯に なるよう、横は 画面の 向きで ひろげる ----------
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

  // ---------- 水の輪：コートの 上に ねかせた 四角。ぽつっと ひろがって 消える → つぎは 少し ずれた 所に ----------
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

  // ---------- 木の葉：風の 向きに とんでいく（はこの はしで 反対へ もどる。はしは うすく）。くるくる 回る だ円 ----------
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

  // ---------- かぜ：向き 8つ × 強さ 3つ。右上の 矢印（画面の 右 ＝ +x、画面の 下 ＝ 手前 +z：試合の カメラは じぶんの うしろ）----------
  const st = { kind: null, dir: -1, level: 0, n: 0, t: 0, flashT: -1, nextFlash: 0, base: null, spin: 0 }; // spin：イベント球の かぜグルグル（1点 ごとに 8方向の いくつ まわるか。0 は なし）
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
  // turn：いまの 向きから まわす（かぜグルグル。強さは そのまま）。なし：向き・強さを くじで（かぜグルグルの 強さは level）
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

  // ---------- かみなり：2回 ちらっ（0〜0.12秒・0.2〜0.45秒）。空の光・空の 絵・画面 ----------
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

  // 風が ふいているか（かぜの 天気・かぜグルグル）：木の葉・旗・風の 音・右上の 矢印
  const windy = () => st.kind === 'wind' || st.spin > 0;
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
    // kind：null（ふつう）・'wind'・'rain'・'storm'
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
    // イベント球の かぜグルグル（turn：1点 ごとに まわる 向き。0 で やめる）。雨・かみなりとも いっしょに おきる
    spin(turn = 0) {
      if (turn === st.spin) return;
      st.spin = turn;
      st.n = -1;
      setWindy();
    },
    // 試合の はじめ：風を 新しく（矢印は ゆらさない）
    start() {
      st.n = -1;
      if (windy()) pickWind(false);
    },
    // 1点 おわって つぎの サーブ（セカンドサーブは 数えない）：every 点ごとに 風が かわる → true（「かぜが かわった！」）
    //   かぜグルグル：1点 ごとに spin だけ まわる → 'turn'
    point() {
      if (!windy()) return false;
      if (++st.n <= 0) return false; // 試合の はじめの サーブは 数えない
      if (st.spin) {
        pickWind(true, st.spin);
        return 'turn';
      }
      if (st.n % Wd.every) return false;
      pickWind(true);
      return true;
    },
    // active：試合中・デモ（かみなりの ピカッは そのときだけ）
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
