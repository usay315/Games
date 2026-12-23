// なかまカプセルの マシン（docs/gacha-events.md の 3）
// ・形は Tripo の マシン（prop.capsule_machine）。読めるまで・ないときは プログラムで 描いた マシン（下の 手づくりの 体）
// ・ハンドルと 出る カプセルは、どちらの ときも プログラムで 描く（ゲームが 回す・動かす）。場所は CONFIG.capsule.machine の glb / code
// ・台座の となり（キャラ選びの カメラから 見て 左）。メニュー・カプセルの 画面の 間だけ 見える（main.js が setVisible）
// ・形：赤い 台（金の ふち）・すきとおった まるい 玉（中に 小さな カプセルが 18こ）・前に ハンドル と 出口・てっぺんに 星
// ・出る カプセル：上が レア度の 色（青・銀・金）、下が 白。出口から ころんと 出て、台座へ ぴょんと のる → ゆれて 待つ → タップで パカッ
//   ★★ は 銀に 光る、★★★ は 金で にじ色に 光る（うしろの まるい 光の 色が かわる）
// ・10回 まとめて（K-1）：小さい カプセル 10こが 出口から つぎつぎ 出て、台座の 上に わの ように ならぶ（レア度の 色）
//   openSmall で 1こずつ ゆれて パカッ（★★ いじょうは ゆっくり）。さいごの 1こ（★★ いじょう かくてい）は 前の まん中
// ・スペシャル（K-1）：にじいろの カプセル（rainbow）・マシンの うしろが 金色に 光る（setSpecial）
// ・光（ライト）は 足さない。光るのは 色の 数字だけ
// ・数字は js/config.js の CONFIG.capsule（machine・time・tier・multi・special）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from './config.js';
import { loadModel, modelParts, single } from './assets.js';
import { clamp01 } from './util.js';
import { query } from './url-params.js';

const C = CONFIG.capsule;
const outCubic = (u) => 1 - (1 - u) ** 3;

// まるい ぼんやりした 光の絵（カプセルの うしろ）
function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
// 星の 形（てっぺん）
function starGeometry(r = 0.16, depth = 0.05) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2);
}
// 0〜1 の 数を じゅんばんに（いつも 同じ ならびに なるように）
function seeded(seed) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

// ped：台座の 上の まん中（カプセルが のる 所。world の 位置）
export function createMachine({ scene, ped }) {
  const M = C.machine;
  const root = new THREE.Group();
  root.name = 'capsuleMachine';
  root.position.fromArray(M.pos);
  root.rotation.y = M.ry;
  root.scale.setScalar(M.scale);
  root.visible = false;
  scene.add(root);
  // shell：マシン ぜんたい（ハンドルを 回すと 少し ゆれる）。body：手づくりの 体（Tripo の マシンが 読めたら かくす）
  const shell = new THREE.Group();
  const body = new THREE.Group();
  root.add(shell);
  shell.add(body);

  const std = (color, rough = 0.4, metal = 0.1, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  const red = std(0xff4d5e, 0.35, 0.05);
  const gold = std(0xffc93c, 0.3, 0.6);
  const navy = std(0x1c2540, 0.5, 0.2);
  const white = std(0xffffff, 0.3, 0.0);
  const dark = std(0x0b1020, 0.8, 0.0);
  const add = (geo, mat, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 台：あし（紺）・からだ（赤）・金の ふち
  add(new RoundedBoxGeometry(1.06, 0.1, 0.92, 2, 0.03), navy, 0, 0.05, 0);
  add(new RoundedBoxGeometry(0.96, 0.86, 0.82, 4, 0.1), red, 0, 0.53, 0);
  add(new RoundedBoxGeometry(1.0, 0.07, 0.86, 2, 0.03), gold, 0, 0.97, 0);
  // 前の しるし：コインの 入れ口（右上）・出口（下）
  add(new RoundedBoxGeometry(0.13, 0.22, 0.03, 2, 0.012), gold, 0.3, 0.8, -0.415);
  add(new THREE.BoxGeometry(0.05, 0.15, 0.02), dark, 0.3, 0.8, -0.43);
  add(new RoundedBoxGeometry(0.4, 0.28, 0.04, 2, 0.02), gold, 0, 0.25, -0.41);
  add(new THREE.BoxGeometry(0.3, 0.19, 0.02), dark, 0, 0.25, -0.428);
  // 玉の 下の わ（金）と すきとおった 玉
  add(new THREE.CylinderGeometry(0.36, 0.42, 0.12, 40), gold, 0, 1.06, 0);
  const GR = 0.5;
  const GY = 1.5;
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(GR, 40, 24),
    new THREE.MeshStandardMaterial({
      color: 0xe6f6ff,
      roughness: 0.04,
      metalness: 0.15,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  glass.position.set(0, GY, 0);
  glass.renderOrder = 2;
  body.add(glass);
  // てっぺん：赤い ふた・金の 星（回る）
  add(new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, GY + GR - 0.06, 0);
  const star = add(starGeometry(), gold, 0, GY + GR + 0.28, 0);
  star.material = std(0xffd23f, 0.25, 0.5, { emissive: 0x6a4a00 });

  // 中の 小さな カプセル 18こ（上の 半分は 色・下の 半分は 白。2つの まとめ描き）
  const smallTop = new THREE.SphereGeometry(0.085, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const smallBot = new THREE.SphereGeometry(0.085, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const N = 18;
  const pile = new THREE.Group();
  pile.position.set(0, GY, 0);
  body.add(pile);
  const tops = new THREE.InstancedMesh(smallTop, std(0xffffff, 0.35, 0.1), N);
  const bots = new THREE.InstancedMesh(smallBot, std(0xffffff, 0.35, 0.0), N);
  const COLS = [C.tier[1].top, C.tier[1].top, C.tier[2].top, C.tier[3].top, '#ff6ad5', '#3dd68c', '#ff8a3d'];
  {
    const rnd = seeded(7);
    const pts = [];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const m = new THREE.Matrix4();
    const one = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();
    for (let tries = 0; pts.length < N && tries < 4000; tries++) {
      const p = new THREE.Vector3((rnd() * 2 - 1) * 0.36, -0.36 + rnd() * 0.32, (rnd() * 2 - 1) * 0.36);
      if (p.length() > GR - 0.1 || pts.some((o) => o.distanceTo(p) < 0.16)) continue;
      pts.push(p);
    }
    pts.forEach((p, i) => {
      q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6));
      m.compose(p, q, one);
      tops.setMatrixAt(i, m);
      bots.setMatrixAt(i, m);
      tops.setColorAt(i, col.set(COLS[i % COLS.length]));
    });
    tops.count = bots.count = pts.length;
  }
  pile.add(tops, bots);

  // ハンドル（前・まん中）：金の まるい 板・白い うで・赤い にぎり。前の 向き（-z）を 軸に 回る
  const crank = new THREE.Group();
  // P：ハンドルの 中心・出口の 場所（マシンの 中の 位置）・カプセルが 出て いく 向き
  const P = { crank: new THREE.Vector3(), chute: new THREE.Vector3(), out: new THREE.Vector3(0, 0, -1) };
  // L：CONFIG の code / glb。xf：Tripo の 形（向き・大きさ）。L の 位置は 形の 中の 位置なので、形の 向き・大きさを かける
  //   crankYaw / chuteYaw：その 面の 向き（0 ＝ 前（-z）。形の 中の 向き）
  function usePlace(L, xf = null) {
    P.crank.fromArray(L.crank);
    P.chute.fromArray(L.chute);
    let ry = 0;
    if (xf) {
      xf.updateMatrix();
      P.crank.applyMatrix4(xf.matrix);
      P.chute.applyMatrix4(xf.matrix);
      ry = xf.rotation.y;
    }
    crank.position.copy(P.crank);
    crank.rotation.y = ry + (L.crankYaw || 0);
    crank.scale.setScalar(L.crankScale || 1);
    const a = ry + (L.chuteYaw || 0);
    P.out.set(-Math.sin(a), 0, -Math.cos(a));
  }
  usePlace(M.code);
  shell.add(crank);
  // reach：マシンの 右はし（world の +x。キャラ選びの カメラでは 画面の 左はし）が、マシンの 中心から どれだけ 出て いるか（m）。カメラが 見切れない ように つかう
  let reach = 0;
  const measure = (obj) => {
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj, true).expandByObject(crank, true);
    reach = b.max.x - root.position.x;
  };
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 36).rotateX(Math.PI / 2), gold, 0, 0, 0, crank);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 20).rotateX(Math.PI / 2), white, 0, 0, -0.04, crank);
  add(new RoundedBoxGeometry(0.08, 0.32, 0.05, 2, 0.02), white, 0, 0.14, -0.07, crank);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 20).rotateX(Math.PI / 2), red, 0, 0.28, -0.13, crank);
  measure(body);

  // Tripo の マシン：読めたら 手づくりの 体を かくして 入れかえる。ハンドル・出口の 場所は M.glb に（形に あわせる）
  //   ?nomodels で 手づくりの マシンの まま
  if (!query.has('nomodels')) {
    loadModel('prop.capsule_machine').then((t) => {
      const parts = t && modelParts(t.gltf, { height: t.info.height });
      if (!parts?.length) return;
      const g = single(parts);
      g.name = 'capsuleMachineModel';
      g.rotation.y = M.glb.ry || 0;
      g.scale.setScalar(M.glb.scale || 1);
      shell.add(g);
      body.visible = false;
      usePlace(M.glb, g);
      measure(g);
    });
  }

  // ---------- 出る カプセル（大きい） ----------
  const R = 0.17;
  const capMat = {
    top: std(0xffffff, 0.25, 0.35, { transparent: true }),
    bot: std(0xffffff, 0.3, 0.0, { transparent: true }),
    band: std(0x1c2540, 0.5, 0.2, { transparent: true }),
  };
  const cap = new THREE.Group();
  const capTop = new THREE.Group();
  const capBot = new THREE.Group();
  cap.visible = false;
  scene.add(cap);
  cap.add(capTop, capBot);
  const mk = (geo, mat, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  mk(new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), capMat.top, capTop);
  mk(new THREE.TorusGeometry(R * 1.005, 0.018, 8, 40).rotateX(Math.PI / 2), capMat.band, capTop);
  mk(new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), capMat.bot, capBot);
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
  );
  glow.scale.setScalar(1.1);
  glow.renderOrder = 3;
  cap.add(glow);

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  // st：いまの ようす。phase：idle → drop（出口から 出る）→ roll（台座へ）→ wait（まつ）→ shake（ゆれる）→ open（パカッ）→ idle
  const st = {
    phase: 'idle',
    t: 0,
    tier: 1,
    angle: 0,
    roll: 0,
    cb: null,
    burst: null,
    spinT: 0,
    rattle: 0,
    rainbow: false,
    special: 0,
    sp: false,
  };
  const T = C.time;
  const restY = () => ped.y + R; // 台座の 上に のった ときの 高さ

  // にじいろ（スペシャル）：上の 半分・光の 色が ぐるぐる かわる
  function rainbow(clock) {
    tint.setHSL((clock * (C.special?.rainbow || 0.6)) % 1, 0.9, 0.62);
    capMat.top.color.copy(tint);
    capMat.top.emissive.copy(tint).multiplyScalar(0.3);
    glow.material.color.copy(tint);
  }
  function setTier(tier) {
    st.tier = tier;
    const L = C.tier[tier] || C.tier[1];
    capMat.top.color.set(L.top);
    capMat.top.metalness = tier >= 2 ? 0.75 : 0.35;
    capMat.top.roughness = tier >= 2 ? 0.18 : 0.25;
    capMat.top.emissive.set(tier >= 3 ? 0x5a3c00 : tier === 2 ? 0x223040 : 0x000000);
    glow.material.color.set(L.glow);
  }
  function resetCap() {
    cap.visible = false;
    capTop.position.set(0, 0, 0);
    capTop.rotation.set(0, 0, 0);
    capBot.position.set(0, 0, 0);
    capBot.rotation.set(0, 0, 0);
    cap.rotation.set(0, 0, 0);
    cap.scale.setScalar(1);
    for (const m of Object.values(capMat)) m.opacity = 1;
    glow.material.opacity = 0;
    glow.scale.setScalar(1.1);
  }

  // ---------- スペシャル：マシンの うしろの 金色の 光（K-1）----------
  //   マシンの まん中に まるい 光（カメラを むく 板）。マシンの 前の 半分が 光を かくすので、まわりと うしろが 光って 見える
  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(C.special?.glow || '#ffd23f'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
  );
  aura.position.set(0, 1.1, 0);
  aura.scale.setScalar(3.2);
  aura.renderOrder = 1;
  aura.visible = false;
  root.add(aura);

  // ---------- 10回 まとめて：小さい カプセル（K-1）----------
  //   レア度ごとに 上の 半分の 色（材質は レア度ごとに 1つ。★★★ は みんなで にじいろに 光る）。うしろの 光は 1こずつ
  const MU = C.multi || { n: 10, ring: 0.78, size: 0.6, open: 0.32, slow: 2.2 };
  const rs = R * MU.size;
  const sGeo = {
    top: new THREE.SphereGeometry(rs, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    bot: new THREE.SphereGeometry(rs, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    band: new THREE.TorusGeometry(rs * 1.005, 0.012, 6, 28).rotateX(Math.PI / 2),
  };
  const tierMat = {};
  const topMat = (t) => {
    if (tierMat[t]) return tierMat[t];
    const m = std(C.tier[t]?.top || 0xffffff, t >= 2 ? 0.18 : 0.25, t >= 2 ? 0.75 : 0.35);
    m.emissive.set(t >= 3 ? 0x5a3c00 : t === 2 ? 0x223040 : 0x000000);
    return (tierMat[t] = m);
  };
  const sBot = std(0xffffff, 0.3, 0.0);
  const sBand = std(0x1c2540, 0.5, 0.2);
  let smalls = []; // { g, top, bot, light, tier, phase, t, delay, from, to, slow, onPop }
  const sTint = new THREE.Color();
  // i ばんめの 場所（台座の 上の わ）。さいごの 1こが 前（カメラの 方 ＝ -z）の まん中。そこから 右 → おく → 左 と まわる
  const slot = (i, n, out) => {
    const a = ((n - 1 - i) / n) * Math.PI * 2;
    return out.set(ped.x + Math.sin(a) * MU.ring, ped.y + rs, ped.z - Math.cos(a) * MU.ring);
  };
  function clearSmalls() {
    for (const s of smalls) {
      scene.remove(s.g);
      s.light.material.dispose();
    }
    smalls = [];
  }
  function updateSmalls(dt, clock) {
    if (tierMat[3]) {
      sTint.setHSL((clock * 0.35) % 1, 0.9, 0.62);
      tierMat[3].emissive.copy(sTint).multiplyScalar(0.25);
    }
    const pulse = 0.5 + 0.5 * Math.sin(clock * 4);
    for (const s of smalls) {
      if (s.phase === 'gone') continue;
      s.t += dt;
      const g = s.g;
      const base = s.tier >= 3 ? 0.7 : s.tier === 2 ? 0.45 : 0.18;
      if (s.phase === 'wait0') {
        if (s.t >= s.delay) {
          s.phase = 'drop';
          s.t = 0;
          g.visible = true;
          g.position.copy(s.from);
        }
        continue;
      }
      if (s.phase === 'drop') {
        // 出口から 前へ ころん → 台座の 上の 場所へ ぴょん
        const u = clamp01(s.t / (T.drop * 0.6));
        g.position.lerpVectors(s.from, s.mid, u);
        g.position.y = THREE.MathUtils.lerp(s.from.y, s.mid.y, u * u) + 0.08 * Math.sin(Math.PI * u);
        g.scale.setScalar(0.55 + 0.45 * outCubic(u));
        g.rotation.x -= dt * 8;
        if (u >= 1) {
          s.phase = 'hop';
          s.t = 0;
          s.from.copy(g.position);
        }
      } else if (s.phase === 'hop') {
        const u = clamp01(s.t / (T.roll * 0.8));
        const e = 1 - (1 - u) ** 2;
        g.position.lerpVectors(s.from, s.to, e);
        g.position.y = THREE.MathUtils.lerp(s.from.y, s.to.y, e) + 0.6 * 4 * u * (1 - u);
        g.rotation.x -= dt * 9;
        if (u >= 1) {
          s.phase = 'rest';
          s.t = 0;
          g.rotation.set(0, 0, 0);
          s.onLand?.();
        }
      } else if (s.phase === 'rest') {
        const land = Math.max(0, 1 - s.t / 0.3);
        g.position.y = s.to.y + Math.abs(Math.sin(s.t * 14)) * 0.05 * land;
        g.rotation.z = Math.sin(clock * 3 + s.i) * 0.08;
        s.light.material.opacity = base * (0.8 + 0.2 * pulse);
      } else if (s.phase === 'shake') {
        // ゆれて……（★★ いじょうは ゆっくり・光が 大きく なる）
        const u = clamp01(s.t / s.dur);
        g.rotation.z = Math.sin(s.t * 38) * 0.35 * (0.3 + u);
        g.position.y = s.to.y + 0.02 * u * Math.abs(Math.sin(s.t * 19));
        s.light.material.opacity = Math.min(1, base + u * 0.6);
        s.light.scale.setScalar(rs * (s.tier >= 3 ? 9 : 7) * (1 + u * 0.6));
        if (u >= 1) {
          s.phase = 'pop';
          s.t = 0;
          g.rotation.z = 0;
          const cb = s.onPop;
          s.onPop = null;
          cb?.(g.position.clone());
        }
      } else if (s.phase === 'pop') {
        // パカッ：上は 回って 上へ・ぜんぶ 小さく なって きえる・光が ぱっと 広がる
        const u = clamp01(s.t / 0.35);
        s.top.position.y = 1.6 * s.t - 2 * s.t * s.t;
        s.top.rotation.x = s.t * 9;
        s.top.scale.setScalar(1 - u);
        s.bot.scale.setScalar(1 - u);
        s.light.material.opacity = Math.max(0, 1 - u);
        s.light.scale.setScalar(rs * 10 * (1 + 2 * outCubic(u)));
        if (u >= 1) {
          s.phase = 'gone';
          g.visible = false;
        }
      }
    }
  }

  return {
    root,
    get phase() {
      return st.phase;
    },
    get angle() {
      return st.angle;
    },
    get tier() {
      return st.tier;
    },
    get reach() {
      return reach;
    },
    // カメラで 見る 所（マシンの まん中 と カプセル）
    center(out) {
      return root.localToWorld(out.set(0, 0.95, 0));
    },
    capPos(out) {
      return out.copy(cap.position);
    },
    setVisible(v) {
      root.visible = v;
      if (!v) {
        cap.visible = false;
        for (const s of smalls) s.g.visible = false;
      }
    },
    // スペシャル：マシンが 金色に 光る（on：光る・false：ゆっくり きえる）
    setSpecial(on) {
      st.sp = !!on;
      if (on) aura.visible = true;
    },
    // 10回 まとめて：小さい カプセルを tiers（[★, …]）の じゅんに 出す。onLand：さいごの 1こが 台座に のった とき
    dispenseMulti(tiers, { onLand } = {}) {
      clearSmalls();
      resetCap();
      st.phase = 'multi';
      st.t = 0;
      const n = tiers.length;
      const out = new THREE.Vector3();
      root.localToWorld(from.copy(P.chute));
      tiers.forEach((t, i) => {
        const g = new THREE.Group();
        const top = new THREE.Group();
        const bot = new THREE.Group();
        const mk2 = (geo, mat, par) => {
          const m = new THREE.Mesh(geo, mat);
          m.castShadow = true;
          par.add(m);
          return m;
        };
        mk2(sGeo.top, topMat(t), top);
        mk2(sGeo.band, sBand, top);
        mk2(sGeo.bot, sBot, bot);
        const light = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: C.tier[t]?.glow || 0xffffff,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0,
          }),
        );
        light.scale.setScalar(rs * (t >= 3 ? 9 : 7));
        light.renderOrder = 3;
        g.add(top, bot, light);
        g.visible = false;
        scene.add(g);
        const mid = from.clone().addScaledVector(P.out, 0.3).setY(rs);
        smalls.push({
          i,
          g,
          top,
          bot,
          light,
          tier: t,
          phase: 'wait0',
          t: 0,
          delay: i * 0.13,
          from: from.clone(),
          mid,
          to: slot(i, n, out).clone(),
          onLand: i === n - 1 ? onLand : null,
        });
      });
    },
    // i ばんめの 小さい カプセルを あける。slow：ゆれる 長さを 何ばいに するか。onPop(位置)：パカッと ひらいた とき
    openSmall(i, { slow = 1, onPop } = {}) {
      const s = smalls[i];
      if (!s || s.phase !== 'rest') return false;
      s.phase = 'shake';
      s.t = 0;
      s.dur = MU.open * slow;
      s.onPop = onPop || null;
      return true;
    },
    smallPos(i, out) {
      const s = smalls[i];
      return s ? out.copy(s.to) : out.set(ped.x, ped.y, ped.z);
    },
    // ハンドルの 角度（ラジアン。スワイプ・ボタンで 回す）
    setAngle(a) {
      st.rattle = Math.min(1, st.rattle + Math.abs(a - st.angle) * 1.5);
      st.angle = a;
      crank.rotation.z = -a;
      pile.rotation.y = a * 0.35;
    },
    // カプセルを 出す（tier：レア度）。onLand：台座に のった とき
    dispense(tier, { onLand, rainbow: rb = false } = {}) {
      clearSmalls();
      resetCap();
      setTier(tier);
      st.phase = 'drop';
      st.t = 0;
      st.cb = onLand || null;
      st.rainbow = rb;
      glow.material.opacity = rb ? 0.5 : 0;
      root.localToWorld(from.copy(P.chute));
      root.localToWorld(to.copy(P.chute).addScaledVector(P.out, 0.33));
      to.y = R;
      cap.position.copy(from);
      cap.visible = true;
    },
    // あける（shake → open）。onBurst：パカッと ひらいた とき（ここで キャラを 出す）
    open({ onBurst } = {}) {
      if (st.phase !== 'wait') return false;
      st.phase = 'shake';
      st.t = 0;
      st.burst = onBurst || null;
      return true;
    },
    // おしまい（画面を はなれた）
    reset() {
      st.phase = 'idle';
      st.t = 0;
      st.cb = st.burst = null;
      st.rainbow = false;
      st.sp = false;
      st.special = 0;
      aura.visible = false;
      aura.material.opacity = 0;
      resetCap();
      clearSmalls();
    },
    // 画面の (x, y) が カプセルの 近くか（タップで あける。小さい子の 指でも 当たるよう 広め）
    near(camera, x, y, W, H) {
      if (!cap.visible) return false;
      v1.copy(cap.position).project(camera);
      v2.copy(cap.position)
        .setY(cap.position.y + R * 2)
        .project(camera);
      const px = ((v1.x + 1) / 2) * W;
      const py = ((1 - v1.y) / 2) * H;
      const r = Math.max(56, Math.abs(((v2.y - v1.y) / 2) * H) * 2.2);
      return Math.hypot(x - px, y - py) < r;
    },
    update(dt, clock) {
      if (!root.visible) return;
      star.rotation.y += dt * (1.2 + 5 * st.special);
      // スペシャル：金色の 光が ふわっと ついて、どくどく 光る（はなすと ゆっくり きえる）
      st.special = clamp01(st.special + (st.sp ? dt * 2 : -dt * 1.2));
      if (st.special > 0) {
        const p = 0.5 + 0.5 * Math.sin(clock * 5);
        aura.material.opacity = st.special * (0.45 + 0.35 * p);
        aura.scale.setScalar(3.2 * (0.95 + 0.1 * p));
      } else aura.visible = false;
      if (smalls.length) updateSmalls(dt, clock);
      // ハンドルを 回すと、マシンが 少し がたがた ゆれる（足もとを 中心に）
      st.rattle = Math.max(0, st.rattle - dt * 3);
      shell.rotation.z = Math.sin(clock * 47) * M.rattle * st.rattle;
      shell.rotation.x = Math.sin(clock * 31 + 1) * M.rattle * 0.6 * st.rattle;
      if (st.phase === 'idle' || st.phase === 'multi') return;
      st.t += dt;
      if (st.rainbow && st.phase !== 'open') rainbow(clock); // スペシャル：ずっと にじいろ
      if (st.phase === 'drop') {
        // 出口から ころん：前へ 出て 地面へ（小さく ぴょん）・大きく なる
        const u = clamp01(st.t / T.drop);
        cap.position.lerpVectors(from, to, u);
        cap.position.y = THREE.MathUtils.lerp(from.y, to.y, u * u) + 0.12 * Math.sin(Math.PI * u);
        cap.scale.setScalar(0.55 + 0.45 * outCubic(u));
        cap.rotation.x -= dt * 6;
        if (u >= 1) {
          st.phase = 'roll';
          st.t = 0;
          from.copy(cap.position);
          to.set(ped.x, restY(), ped.z);
        }
      } else if (st.phase === 'roll') {
        // 台座へ：ころがりながら ぴょんと のる（よこの 動きに あわせて 回る）
        const u = clamp01(st.t / T.roll);
        const e = 1 - (1 - u) ** 2;
        v1.copy(cap.position);
        cap.position.lerpVectors(from, to, e);
        cap.position.y = THREE.MathUtils.lerp(from.y, to.y, e) + 0.55 * 4 * u * (1 - u);
        v2.subVectors(cap.position, v1).setY(0);
        const d = v2.length();
        if (d > 1e-5) {
          axis.crossVectors(Y, v2).normalize();
          cap.rotateOnWorldAxis(axis, d / R);
        }
        if (u >= 1) {
          st.phase = 'wait';
          st.t = 0;
          cap.rotation.set(0, 0, 0);
          const cb = st.cb;
          st.cb = null;
          cb?.();
        }
      } else if (st.phase === 'wait') {
        // まつ：ぽよん と ゆれる・うしろが 光る（★★★ は にじ色）
        const land = Math.max(0, 1 - st.t / 0.35);
        cap.position.y = restY() + Math.abs(Math.sin(st.t * 14)) * 0.08 * land + 0.02 * Math.sin(st.t * 3);
        cap.rotation.z = Math.sin(st.t * 3.2) * 0.12;
        cap.rotation.y += dt * 0.8;
        const pulse = 0.5 + 0.5 * Math.sin(clock * 4);
        glow.material.opacity =
          st.tier >= 3 ? 0.75 + 0.25 * pulse : st.tier === 2 ? 0.5 + 0.3 * pulse : 0.28 + 0.12 * pulse;
        glow.scale.setScalar((st.tier >= 3 ? 1.5 : st.tier === 2 ? 1.25 : 1.05) * (0.92 + 0.08 * pulse));
        if (st.tier >= 3 && !st.rainbow) {
          tint.setHSL((clock * 0.35) % 1, 0.9, 0.62);
          glow.material.color.copy(tint);
          capMat.top.emissive.copy(tint).multiplyScalar(0.25);
        }
        if (st.rainbow) {
          glow.material.opacity = 0.9 + 0.1 * pulse;
          glow.scale.setScalar(1.8 * (0.92 + 0.08 * pulse));
        }
      } else if (st.phase === 'shake') {
        // ゆれて ゆれて……
        const u = clamp01(st.t / T.shake);
        cap.rotation.z = Math.sin(st.t * 38) * 0.32 * (0.3 + u);
        cap.position.y = restY() + 0.03 * u * Math.abs(Math.sin(st.t * 19));
        glow.material.opacity = Math.min(1, glow.material.opacity + dt * 1.5);
        glow.scale.setScalar(glow.scale.x + dt * 0.8);
        if (u >= 1) {
          st.phase = 'open';
          st.t = 0;
          cap.rotation.z = 0;
          const cb = st.burst;
          st.burst = null;
          cb?.();
        }
      } else if (st.phase === 'open') {
        // パカッ：上は 回りながら 上へ・下は しずむ・光が ぱっと 広がって 消える
        const s = st.t;
        const u = clamp01(s / 0.8);
        capTop.position.y = 2.6 * s - 3.2 * s * s;
        capTop.rotation.x = s * 7;
        capTop.position.z = -0.6 * s;
        capBot.position.y = -0.9 * s * s;
        capBot.rotation.x = -s * 2;
        for (const m of Object.values(capMat)) m.opacity = 1 - u;
        glow.material.opacity = Math.max(0, 1 - u * 1.3);
        glow.scale.setScalar(1.5 + 4 * outCubic(u));
        if (u >= 1) {
          st.phase = 'idle';
          resetCap();
        }
      }
    },
  };
}
