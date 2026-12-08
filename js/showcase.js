// 画面ごとの「場所」（docs/screens-3d.md の B）：メニュー・タイトルの間だけ スタジアムに 出す 小道具
// ・キャラ選びの 台座：キャラの 足もとの 丸い台。ふちの輪と 足もとの光が テーマ色（タイプの色）
// ・タワー：スタジアムの 外・左おくに 10かいぶんの 塔。勝った かいの 窓は 金色、いまの かいは ピンクに 点めつ、まだの かいは 暗い。ぜんぶ 勝つと 屋根の玉が 光る
// ・表彰台：コートの 左おく。1い レジェンド・2い スター・3い ルーキー の カップ。ゆうしょう した カップだけ 金・銀・銅に 光り、上から 光の すじ
//   カップの 形は Tripo の トロフィー（prop.trophy。白っぽい 銀の 絵に 色を かける）。読めるまで・ないときは コードで 作った カップ
// ・カメラ：画面ごとの 見る場所（view）。見る所を 画面の どこに出すか（fx・fy）を 決めて、板に かくれない ように する
// ・重さ：試合の間は ぜんぶ かくす（setVisible）。光（ライト）は 足さない。光るのは 色の 数字だけ（シェーダーを 作り直さない）
// ・数字は js/config.js の CONFIG.showcase
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';

const S = CONFIG.showcase;

// まるい ぼんやりした 光の絵（足もとの光）
function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

// 表彰台の 前の 数字（2・1・3）。1まいの絵を 3つに 分けて使う
function numberTexture() {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 128;
  const g = cv.getContext('2d');
  ['2', '1', '3'].forEach((n, i) => {
    g.fillStyle = ['#cfd8e6', '#ffd23f', '#e39a5c'][i]; g.fillRect(i * 128, 0, 128, 128);
    g.fillStyle = '#1c2540'; g.font = 'bold 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, i * 128 + 64, 70);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// カップの形（まわして作る）：台・柄・おわん・取っ手。高さ 約0.75m。Tripo の トロフィーが 読めるまでの 代わり
function cupGeometry() {
  const P = [[0, 0], [0.16, 0], [0.16, 0.035], [0.11, 0.055], [0.05, 0.075], [0.035, 0.1], [0.03, 0.2], [0.06, 0.225], [0.035, 0.255],
    [0.05, 0.29], [0.14, 0.33], [0.19, 0.42], [0.2, 0.52], [0.215, 0.545], [0.195, 0.545], [0.175, 0.45], [0.06, 0.34], [0, 0.33]];
  const lathe = new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const parts = [lathe];
  for (const s of [-1, 1]) {
    const h = new THREE.TorusGeometry(0.085, 0.018, 8, 20, Math.PI);
    h.rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2);
    h.translate(s * 0.205, 0.44, 0);
    parts.push(h);
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  g.scale(1.4, 1.4, 1.4);
  return g;
}

export function createShowcase({ scene, home }) {
  const root = new THREE.Group();
  root.name = 'showcase';
  scene.add(root);
  const glowTex = glowTexture();
  const tmp = new THREE.Color();

  // ---------- キャラ選びの 台座 ----------
  const PD = S.pedestal;
  const ped = new THREE.Group();
  ped.position.copy(home);
  {
    const a = new THREE.CylinderGeometry(PD.r * 0.98, PD.r * 1.1, PD.h * 0.8, 48).translate(0, PD.h * 0.4, 0);
    const b = new THREE.CylinderGeometry(PD.r * 0.9, PD.r * 0.98, PD.h * 0.2, 48).translate(0, PD.h * 0.9, 0);
    const body = new THREE.Mesh(mergeGeometries([a, b]), new THREE.MeshStandardMaterial({ color: 0x222c4a, roughness: 0.45, metalness: 0.35 }));
    body.castShadow = body.receiveShadow = true;
    const ringTop = new THREE.TorusGeometry(PD.r * 0.87, 0.028, 8, 96).rotateX(Math.PI / 2).translate(0, PD.h + 0.004, 0);
    const ringBot = new THREE.TorusGeometry(PD.r * 1.1, 0.03, 8, 96).rotateX(Math.PI / 2).translate(0, 0.03, 0);
    const ring = new THREE.Mesh(mergeGeometries([ringTop, ringBot]), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    const glow = new THREE.Mesh(new THREE.CircleGeometry(PD.r * 2.1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.position.y = 0.015; glow.renderOrder = 2;
    ped.add(body, ring, glow);
    ped.userData = { ring, glow };
  }
  root.add(ped);
  const theme = new THREE.Color(0xff7a3d), themeNow = new THREE.Color(0xff7a3d);

  // ---------- タワー（10かい） ----------
  const T = S.tower, floors = 10;
  const tower = new THREE.Group();
  tower.position.fromArray(T.pos);
  const winColors = [];
  let winGeo = null, orb = null;
  {
    const parts = [new THREE.CylinderGeometry(T.r + 0.9, T.r + 1.3, 1.2, 8).translate(0, 0.6, 0)];
    const win = { pos: [], col: [] };
    const radius = (y) => T.r - (y / T.floorH) * T.shrink;
    for (let i = 0; i < floors; i++) {
      const y0 = 1.2 + i * T.floorH, r0 = radius(i * T.floorH), r1 = radius((i + 1) * T.floorH);
      parts.push(new THREE.CylinderGeometry(r1, r0, T.floorH * 0.86, 8).translate(0, y0 + T.floorH * 0.43, 0));
      parts.push(new THREE.CylinderGeometry(r1 + 0.32, r1 + 0.32, T.floorH * 0.14, 8).translate(0, y0 + T.floorH * 0.93, 0));
      // 窓：8つの面に 1つずつ（面の まん中・少し 外へ）
      const rm = (r0 + r1) / 2, ap = rm * Math.cos(Math.PI / 8) + 0.07, hw = rm * Math.sin(Math.PI / 8) * 0.5, yc = y0 + T.floorH * 0.45, hh = T.floorH * 0.22;
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * Math.PI * 2 / 8, nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
        const c = [ap * nx, ap * nz];
        const v = (u, w) => [c[0] + tx * u, yc + w, c[1] + tz * u];
        for (const p of [v(-hw, -hh), v(hw, -hh), v(hw, hh), v(-hw, -hh), v(hw, hh), v(-hw, hh)]) { win.pos.push(...p); win.col.push(0, 0, 0); }
      }
    }
    const topY = 1.2 + floors * T.floorH, rTop = radius(floors * T.floorH);
    parts.push(new THREE.ConeGeometry(rTop * 0.95, 4.2, 8).translate(0, topY + 2.1, 0));
    const body = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0x3a4568, roughness: 0.7, metalness: 0.15 }));
    winGeo = new THREE.BufferGeometry();
    winGeo.setAttribute('position', new THREE.Float32BufferAttribute(win.pos, 3));
    winGeo.setAttribute('color', new THREE.Float32BufferAttribute(win.col, 3));
    const wins = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }));
    orb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14), new THREE.MeshBasicMaterial({ color: 0x555a70, toneMapped: false }));
    orb.position.y = topY + 4.6;
    tower.add(body, wins, orb);
    for (let i = 0; i < floors; i++) winColors.push(new THREE.Color(T.lock));
  }
  root.add(tower);
  const towerState = { floor: 1, clears: 0 };

  // ---------- 表彰台と カップ ----------
  const PO = S.podium;
  const podium = new THREE.Group();
  podium.position.fromArray(PO.pos); podium.rotation.y = PO.ry;
  // 段：2い（左）・1い（まん中）・3い（右）
  const steps = [{ x: -1.25, h: 0.62 }, { x: 0, h: 0.9 }, { x: 1.25, h: 0.42 }];
  const cups = [];
  {
    const parts = [new THREE.BoxGeometry(4.2, 0.12, 1.6).translate(0, 0.06, 0)];
    for (const s of steps) parts.push(new THREE.BoxGeometry(1.2, s.h, 1.0).translate(s.x, 0.12 + s.h / 2, 0));
    const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.6 }));
    body.castShadow = body.receiveShadow = true;
    // 前の 数字（1まいの絵を 3つに 分ける）
    const plates = steps.map((s, i) => {
      const g = new THREE.PlaneGeometry(0.62, 0.36);
      const uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / 3);
      return g.translate(s.x, 0.12 + s.h * 0.55, 0.505);
    });
    const nums = new THREE.Mesh(mergeGeometries(plates), new THREE.MeshStandardMaterial({ map: numberTexture(), roughness: 0.5 }));
    podium.add(body, nums);
    // カップ（2い スター・1い レジェンド・3い ルーキー）
    const geo = cupGeometry();
    const ids = ['star', 'legend', 'rookie'], colors = ['#cfd8e6', '#ffd23f', '#e39a5c'];
    steps.forEach((s, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PO.dull, metalness: 0.3, roughness: 0.75 }));
      m.position.set(s.x, 0.12 + s.h, 0);
      m.castShadow = true;
      m.userData = { id: ids[i], color: new THREE.Color(colors[i]), won: false };
      podium.add(m);
      cups.push(m);
    });
    // 上からの 光の すじ（ゆうしょう した カップだけ。足し算の 色なので、黒は 見えない）
    const cones = [], col = [];
    steps.forEach((s, i) => {
      const c = new THREE.CylinderGeometry(0.12, 0.85, 3.4, 24, 1, true).translate(s.x, 0.12 + s.h + 1.7, 0).toNonIndexed();
      const pos = c.attributes.position;
      for (let j = 0; j < pos.count; j++) col.push(i, pos.getY(j) > 0.12 + s.h + 1.7 ? 0.32 : 0.03, 0); // r：何ばんめ、g：明るさ（上ほど 明るく、カップの 所で うすく）
      cones.push(c);
    });
    const cg = mergeGeometries(cones);
    cg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(cg.attributes.position.count * 3), 3));
    cg.userData = { key: col };
    const beams = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    beams.renderOrder = 3;
    podium.add(beams);
    podium.userData = { beams };
  }
  root.add(podium);
  // Tripo の トロフィー：形と 絵を 入れかえる（色・光り方は setCups の まま。絵は 白っぽい 銀なので、色を かけると 金・銀・銅に なる）
  loadModel('prop.trophy').then((t) => {
    const part = t && modelParts(t.gltf, { height: t.info.height })[0];
    if (!part) return;
    for (const m of cups) {
      m.geometry = part.geometry;
      m.material.map = part.material.map || null;
      m.material.needsUpdate = true;
    }
  });

  // カップの 光の すじの 色（ゆうしょう した カップだけ）
  function paintBeams() {
    const g = podium.userData.beams.geometry, key = g.userData.key, c = g.attributes.color;
    for (let j = 0; j < c.count; j++) {
      const cup = cups[key[j * 3]], k = cup.userData.won ? key[j * 3 + 1] : 0;
      c.setXYZ(j, cup.userData.color.r * k, cup.userData.color.g * k, cup.userData.color.b * k);
    }
    c.needsUpdate = true;
  }
  paintBeams();

  // 窓の 色を 書く（i かいめ：勝った・いま・まだ）
  function paintTower(blink) {
    const c = winGeo.attributes.color;
    for (let i = 0; i < floors; i++) {
      const done = towerState.clears || i + 1 < towerState.floor, now = !towerState.clears && i + 1 === towerState.floor;
      tmp.set(done ? T.won : now ? T.now : T.lock);
      const k = done ? 1.5 : now ? 0.6 + 1.2 * blink : 0.55;
      for (let v = 0; v < 48; v++) c.setXYZ(i * 48 + v, tmp.r * k, tmp.g * k, tmp.b * k);
    }
    c.needsUpdate = true;
  }

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let clock = 0;
  return {
    root,
    pedTop: PD.h,
    get pedestal() { return ped; },
    get tower() { return tower; },
    get podium() { return podium; },
    get cups() { return cups; },
    setVisible(on) { root.visible = !!on; },
    // 台座の色（キャラの タイプの色）
    setTheme(c) { theme.set(c); },
    get theme() { return themeNow; },
    // タワーの 進み具合：floor（いまの かい 1〜10）・clears（ぜんぶ 勝った回数）
    setTower({ floor = 1, clears = 0 } = {}) {
      towerState.floor = floor; towerState.clears = clears;
      orb.material.color.set(clears ? T.won : '#555a70').multiplyScalar(clears ? 2.2 : 1);
      paintTower(1);
    },
    // カップ：{ rookie: 勝った回数, star, legend }
    setCups(wins = {}) {
      for (const m of cups) {
        const won = (wins[m.userData.id] || 0) > 0;
        m.userData.won = won;
        m.material.color.copy(won ? m.userData.color : tmp.set(PO.dull));
        m.material.metalness = won ? 1 : 0.3; m.material.roughness = won ? 0.22 : 0.75;
      }
      paintBeams();
    },
    update(dt) {
      if (!root.visible) return;
      clock += dt;
      themeNow.lerp(theme, Math.min(1, dt * 4));
      const pulse = 0.85 + 0.15 * Math.sin(clock * 2.4);
      ped.userData.ring.material.color.copy(themeNow).multiplyScalar(PD.ring * pulse);
      ped.userData.glow.material.color.copy(themeNow).multiplyScalar(PD.glow);
      if (!towerState.clears) paintTower(0.5 + 0.5 * Math.sin(clock * Math.PI * T.blink));
      for (const m of cups) if (m.userData.won) m.rotation.y += dt * PO.spin; // とった カップだけ 回る
    },
    // カメラ：pos から look を見て、look が 画面の (fx, fy) に 来るように 見る所を ずらす（-1〜1。0 ＝ まん中）
    frame(camera, pos, look, fx, fy, outLook) {
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
      outLook.copy(look);
      for (let it = 0; it < 2; it++) {
        fwd.subVectors(outLook, pos).normalize();
        right.crossVectors(fwd, Y).normalize(); up.crossVectors(right, fwd);
        const d = v1.subVectors(look, pos).dot(fwd);
        outLook.copy(look).addScaledVector(right, -fx * d * th).addScaledVector(up, -fy * d * tv);
      }
      return outLook;
    },
    // 画面の カメラ（CONFIG.showcase.view）。t：ゆらす 時計
    view(name, portrait, camera, t, outPos, outLook) {
      const V = S.view[name];
      if (!V) return false;
      const W = portrait ? V.port : V.land;
      outPos.fromArray(W.pos);
      outPos.x += Math.sin(t * 0.23) * V.sway; outPos.y += Math.sin(t * 0.31) * V.sway * 0.3;
      this.frame(camera, outPos, v2.fromArray(W.look), W.fx, W.fy, outLook);
      return true;
    },
  };
}
