// 画面ごとの「場所」（docs/screens-3d.md の B）：メニュー・タイトルの間だけ スタジアムに 出す 小道具
// ・キャラ選びの 台座：キャラの 足もとの 丸い台。ふちの輪と 足もとの光が テーマ色（タイプの色）
// ・タワー：スタジアムの 外・左おくに 10かいぶんの 塔。勝った かいの 窓は 金色、いまの かいは ピンクに 点めつ、まだの かいは 暗い。ぜんぶ 勝つと 屋根の玉が 光る
// ・表彰台：コートの 左おく。1い レジェンド・2い スター・3い ルーキー の カップ。ゆうしょう した カップだけ 金・銀・銅に 光り、上から 光の すじ
//   カップの 形は Tripo の トロフィー（prop.trophy。白っぽい 銀の 絵に 色を かける）。読めるまで・ないときは コードで 作った カップ
// ・カメラ：画面ごとの 見る場所（view）。見る所を 画面の どこに出すか（fx・fy）を 決めて、板に かくれない ように する
// ・トロフィー棚（E）：コートの 右おく（表彰台の 反対）。ずかんの「きろく・トロフィー」で カメラが ここへ。6×4 の くぼみに トロフィー（いまは 21こ。12/10 に 5×4 から ふやした）
//   とった ものは 金・銀・銅で 回り、うしろが その色に 光る。まだの ものは 灰色の かげ。新しい ものは うしろが 点めつして はねる
//   くぼみの 下の 板に 名札（トロフィーの アイコン。js/flags.js の 絵）。トロフィーは 2つに 分けて まとめて 描く（とった・まだ）
// ・タワーの 旗（E）：ぜんぶ 勝つと 屋根の 玉の 上に 🏆 の 旗
// ・重さ：試合の間は ぜんぶ かくす（setVisible）。光（ライト）は 足さない。光るのは 色の 数字だけ（シェーダーを 作り直さない）
// ・数字は js/config.js の CONFIG.showcase
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { loadModel, modelParts } from './assets.js';
import { createFlagMesh } from './flags.js';

const S = CONFIG.showcase;

// まるい ぼんやりした 光の絵（足もとの光）
function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

// 表彰台の 前の 数字（2・1・3）。1まいの絵を 3つに 分けて使う
function numberTexture() {
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 128;
  const g = cv.getContext('2d');
  ['2', '1', '3'].forEach((n, i) => {
    g.fillStyle = ['#cfd8e6', '#ffd23f', '#e39a5c'][i];
    g.fillRect(i * 128, 0, 128, 128);
    g.fillStyle = '#1c2540';
    g.font = 'bold 96px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, i * 128 + 64, 70);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// カップの形（まわして作る）：台・柄・おわん・取っ手。高さ 約0.75m。Tripo の トロフィーが 読めるまでの 代わり
function cupGeometry() {
  const P = [
    [0, 0],
    [0.16, 0],
    [0.16, 0.035],
    [0.11, 0.055],
    [0.05, 0.075],
    [0.035, 0.1],
    [0.03, 0.2],
    [0.06, 0.225],
    [0.035, 0.255],
    [0.05, 0.29],
    [0.14, 0.33],
    [0.19, 0.42],
    [0.2, 0.52],
    [0.215, 0.545],
    [0.195, 0.545],
    [0.175, 0.45],
    [0.06, 0.34],
    [0, 0.33],
  ];
  const lathe = new THREE.LatheGeometry(
    P.map(([x, y]) => new THREE.Vector2(x, y)),
    40,
  );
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

// art：トロフィーの 絵（js/flags.js の trophyAtlas）。trophies：js/trophies.js の TROPHIES
export function createShowcase({ scene, home, art = null, trophies = [] }) {
  const root = new THREE.Group();
  root.name = 'showcase';
  scene.add(root);
  const glowTex = glowTexture();
  const tmp = new THREE.Color();
  let clock = 0;

  // ---------- キャラ選びの 台座 ----------
  const PD = S.pedestal;
  const ped = new THREE.Group();
  ped.position.copy(home);
  {
    const a = new THREE.CylinderGeometry(PD.r * 0.98, PD.r * 1.1, PD.h * 0.8, 48).translate(0, PD.h * 0.4, 0);
    const b = new THREE.CylinderGeometry(PD.r * 0.9, PD.r * 0.98, PD.h * 0.2, 48).translate(0, PD.h * 0.9, 0);
    const body = new THREE.Mesh(
      mergeGeometries([a, b]),
      new THREE.MeshStandardMaterial({ color: 0x222c4a, roughness: 0.45, metalness: 0.35 }),
    );
    body.castShadow = body.receiveShadow = true;
    const ringTop = new THREE.TorusGeometry(PD.r * 0.87, 0.028, 8, 96)
      .rotateX(Math.PI / 2)
      .translate(0, PD.h + 0.004, 0);
    const ringBot = new THREE.TorusGeometry(PD.r * 1.1, 0.03, 8, 96).rotateX(Math.PI / 2).translate(0, 0.03, 0);
    const ring = new THREE.Mesh(
      mergeGeometries([ringTop, ringBot]),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    );
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(PD.r * 2.1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.position.y = 0.015;
    glow.renderOrder = 2;
    ped.add(body, ring, glow);
    ped.userData = { ring, glow };
  }
  root.add(ped);
  const theme = new THREE.Color(0xff7a3d);
  const themeNow = new THREE.Color(0xff7a3d);

  // ---------- タワー（10かい） ----------
  const T = S.tower;
  const floors = 10;
  const tower = new THREE.Group();
  tower.position.fromArray(T.pos);
  const winColors = [];
  let winGeo = null;
  let orb = null;
  {
    const parts = [new THREE.CylinderGeometry(T.r + 0.9, T.r + 1.3, 1.2, 8).translate(0, 0.6, 0)];
    const win = { pos: [], col: [] };
    const radius = (y) => T.r - (y / T.floorH) * T.shrink;
    for (let i = 0; i < floors; i++) {
      const y0 = 1.2 + i * T.floorH;
      const r0 = radius(i * T.floorH);
      const r1 = radius((i + 1) * T.floorH);
      parts.push(new THREE.CylinderGeometry(r1, r0, T.floorH * 0.86, 8).translate(0, y0 + T.floorH * 0.43, 0));
      parts.push(
        new THREE.CylinderGeometry(r1 + 0.32, r1 + 0.32, T.floorH * 0.14, 8).translate(0, y0 + T.floorH * 0.93, 0),
      );
      // 窓：8つの面に 1つずつ（面の まん中・少し 外へ）
      const rm = (r0 + r1) / 2;
      const ap = rm * Math.cos(Math.PI / 8) + 0.07;
      const hw = rm * Math.sin(Math.PI / 8) * 0.5;
      const yc = y0 + T.floorH * 0.45;
      const hh = T.floorH * 0.22;
      for (let k = 0; k < 8; k++) {
        const a = ((k + 0.5) * Math.PI * 2) / 8;
        const nx = Math.sin(a);
        const nz = Math.cos(a);
        const tx = Math.cos(a);
        const tz = -Math.sin(a);
        const c = [ap * nx, ap * nz];
        const v = (u, w) => [c[0] + tx * u, yc + w, c[1] + tz * u];
        for (const p of [v(-hw, -hh), v(hw, -hh), v(hw, hh), v(-hw, -hh), v(hw, hh), v(-hw, hh)]) {
          win.pos.push(...p);
          win.col.push(0, 0, 0);
        }
      }
    }
    const topY = 1.2 + floors * T.floorH;
    const rTop = radius(floors * T.floorH);
    parts.push(new THREE.ConeGeometry(rTop * 0.95, 4.2, 8).translate(0, topY + 2.1, 0));
    const body = new THREE.Mesh(
      mergeGeometries(parts.map((p) => p.toNonIndexed())),
      new THREE.MeshStandardMaterial({ color: 0x3a4568, roughness: 0.7, metalness: 0.15 }),
    );
    winGeo = new THREE.BufferGeometry();
    winGeo.setAttribute('position', new THREE.Float32BufferAttribute(win.pos, 3));
    winGeo.setAttribute('color', new THREE.Float32BufferAttribute(win.col, 3));
    const wins = new THREE.Mesh(
      winGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }),
    );
    orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0x555a70, toneMapped: false }),
    );
    orb.position.y = topY + 4.6;
    tower.add(body, wins, orb);
    for (let i = 0; i < floors; i++) winColors.push(new THREE.Color(T.lock));
  }
  root.add(tower);
  const towerState = { floor: 1, clears: 0 };

  // ---------- 表彰台と カップ ----------
  const PO = S.podium;
  const podium = new THREE.Group();
  podium.position.fromArray(PO.pos);
  podium.rotation.y = PO.ry;
  // 段：2い（左）・1い（まん中）・3い（右）
  const steps = [
    { x: -1.25, h: 0.62 },
    { x: 0, h: 0.9 },
    { x: 1.25, h: 0.42 },
  ];
  const cups = [];
  {
    const parts = [new THREE.BoxGeometry(4.2, 0.12, 1.6).translate(0, 0.06, 0)];
    for (const s of steps) parts.push(new THREE.BoxGeometry(1.2, s.h, 1.0).translate(s.x, 0.12 + s.h / 2, 0));
    const body = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.6 }),
    );
    body.castShadow = body.receiveShadow = true;
    // 前の 数字（1まいの絵を 3つに 分ける）
    const plates = steps.map((s, i) => {
      const g = new THREE.PlaneGeometry(0.62, 0.36);
      const uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / 3);
      return g.translate(s.x, 0.12 + s.h * 0.55, 0.505);
    });
    const nums = new THREE.Mesh(
      mergeGeometries(plates),
      new THREE.MeshStandardMaterial({ map: numberTexture(), roughness: 0.5 }),
    );
    podium.add(body, nums);
    // カップ（2い スター・1い レジェンド・3い ルーキー）
    const geo = cupGeometry();
    const ids = ['star', 'legend', 'rookie'];
    const colors = ['#cfd8e6', '#ffd23f', '#e39a5c'];
    steps.forEach((s, i) => {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: PO.dull, metalness: 0.3, roughness: 0.75 }),
      );
      m.position.set(s.x, 0.12 + s.h, 0);
      m.castShadow = true;
      m.userData = { id: ids[i], color: new THREE.Color(colors[i]), won: false };
      podium.add(m);
      cups.push(m);
    });
    // 上からの 光の すじ（ゆうしょう した カップだけ。足し算の 色なので、黒は 見えない）
    const cones = [];
    const col = [];
    steps.forEach((s, i) => {
      const c = new THREE.CylinderGeometry(0.12, 0.85, 3.4, 24, 1, true)
        .translate(s.x, 0.12 + s.h + 1.7, 0)
        .toNonIndexed();
      const pos = c.attributes.position;
      for (let j = 0; j < pos.count; j++) col.push(i, pos.getY(j) > 0.12 + s.h + 1.7 ? 0.32 : 0.03, 0); // r：何ばんめ、g：明るさ（上ほど 明るく、カップの 所で うすく）
      cones.push(c);
    });
    const cg = mergeGeometries(cones);
    cg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(cg.attributes.position.count * 3), 3));
    cg.userData = { key: col };
    const beams = new THREE.Mesh(
      cg,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
      }),
    );
    beams.renderOrder = 3;
    podium.add(beams);
    podium.userData = { beams };
  }
  root.add(podium);

  // ---------- タワーの 旗（ぜんぶ 勝つと）----------
  let towerFlag = null;
  if (art) {
    const FT = CONFIG.flags.tower;
    const FP = CONFIG.flags.pole;
    const champ = Math.max(
      0,
      trophies.findIndex((t) => t.id === 'champ'),
    );
    towerFlag = createFlagMesh(art, 1);
    // ポールの 先が 玉の 上 up m。ポールの 下は 屋根の 中に かくれる。布の 表は スタジアムの 方へ
    towerFlag.setFlag(
      0,
      new THREE.Vector3(0, orb.position.y + FT.up - (FP.h + FP.r) * FT.scale, 0),
      Math.atan2(-T.pos[0], -T.pos[2]),
      champ,
      false,
      FT.scale,
    );
    towerFlag.count = 1;
    towerFlag.visible = false;
    tower.add(towerFlag);
  }

  // ---------- トロフィー棚（ずかん）----------
  const SH = S.shelf;
  const COLS = SH.cols;
  const ROWS = SH.rows;
  const NT = Math.min(COLS * ROWS, trophies.length);
  const rowH = SH.board + SH.ch;
  const SW = COLS * SH.cw + (COLS + 1) * SH.post;
  const innerH = ROWS * rowH + SH.post;
  const SHH = SH.base + innerH + 0.24; // はば・中の 高さ・ぜんぶの 高さ
  const cellX = (i) => -SW / 2 + SH.post + SH.cw / 2 + (i % COLS) * (SH.cw + SH.post); // i ばんめの くぼみの まん中
  const cellY = (i) => SH.base + (ROWS - 1 - Math.floor(i / COLS)) * rowH + SH.board; // くぼみの 床（0 は いちばん上の だん）
  const shelf = new THREE.Group();
  shelf.position.fromArray(SH.pos);
  shelf.rotation.y = SH.ry;
  const tierColor = (t) => new THREE.Color(SH.tiers[t?.tier] || SH.tiers.gold);
  let glowGeo = null;
  let gotIM = null;
  let dullIM = null;
  let cupScale = 1;
  let cupBase = 0;
  const shelfState = { got: new Set(), fresh: new Set(), slots: [], focus: -1, focusT: 0 };
  {
    // 本体：台・せなか・柱・板・天板（頂点の 色。1回で 描く）
    const boxes = [];
    const vc = new THREE.Color();
    const box = (w, h, d, x, y, z, color) => {
      const b = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
      vc.set(color);
      b.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(
          new Float32Array(b.attributes.position.count * 3).map((_, k) => [vc.r, vc.g, vc.b][k % 3]),
          3,
        ),
      );
      boxes.push(b);
    };
    const dark = new THREE.Color(SH.wood).multiplyScalar(0.7);
    box(SW + 0.24, SH.base, SH.depth + 0.2, 0, SH.base / 2, 0, dark);
    box(SW + 0.26, 0.05, 0.03, 0, SH.base - 0.06, (SH.depth + 0.2) / 2 + 0.01, SH.trim);
    box(SW, innerH, 0.06, 0, SH.base + innerH / 2, -SH.depth / 2 + 0.03, SH.wood);
    for (let c = 0; c <= COLS; c++) {
      box(SH.post, innerH, SH.depth, -SW / 2 + SH.post / 2 + c * (SH.cw + SH.post), SH.base + innerH / 2, 0, SH.wood);
    }
    for (let r = 0; r < ROWS; r++) box(SW, SH.board, SH.depth, 0, SH.base + r * rowH + SH.board / 2, 0, SH.wood);
    box(SW, SH.post, SH.depth, 0, SH.base + ROWS * rowH + SH.post / 2, 0, SH.wood);
    box(SW + 0.24, 0.24, SH.depth + 0.16, 0, SH.base + innerH + 0.12, 0, SH.trim);
    const cab = new THREE.Mesh(
      mergeGeometries(boxes),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }),
    );
    cab.castShadow = cab.receiveShadow = true;
    shelf.add(cab);
    // くぼみの うしろの 光と 名札（光る 色 × トロフィーの 絵。1回で 描く）。1つの くぼみに 12頂点（うしろ 6・名札 6）
    const pos = [];
    const uv = [];
    const quad = (cx, cy, z, w, h, u0, v0, du, dv) => {
      const P = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ];
      for (const [a, b] of P) {
        pos.push(cx + (a * w) / 2, cy + (b * h) / 2, z);
        uv.push(u0 + ((a + 1) / 2) * du, v0 + ((b + 1) / 2) * dv);
      }
    };
    const halo = art ? art.halo() : new THREE.Vector2();
    const hs = art ? art.size : new THREE.Vector2();
    for (let i = 0; i < NT; i++) {
      quad(
        cellX(i),
        cellY(i) + SH.ch / 2,
        -SH.depth / 2 + 0.065,
        SH.cw,
        SH.ch,
        halo.x + hs.x * 0.03,
        halo.y + hs.y * 0.03,
        hs.x * 0.94,
        hs.y * 0.94,
      );
      quad(cellX(i), cellY(i) - SH.board / 2, SH.depth / 2 + 0.006, SH.plate, SH.plate, 0, 0, 0, 0);
    }
    glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    glowGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    const glow = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({ map: art?.tex || null, vertexColors: true, toneMapped: false }),
    );
    shelf.add(glow);
    // トロフィー：とった（金・銀・銅の 金ぞく）と まだ（灰色の かげ）
    const geo = cupGeometry();
    gotIM = new THREE.InstancedMesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: SH.metal, roughness: 0.3 }),
      Math.max(1, NT),
    );
    dullIM = new THREE.InstancedMesh(
      geo,
      new THREE.MeshStandardMaterial({ color: SH.dull, metalness: 0.15, roughness: 0.85 }),
      Math.max(1, NT),
    );
    for (let i = 0; i < NT; i++) gotIM.setColorAt(i, tmp.set(0xffffff));
    gotIM.count = dullIM.count = 0;
    shelf.add(gotIM, dullIM);
  }
  root.add(shelf);
  // トロフィーの 形の 大きさ（高さ cupH に）
  function fitCup(geo) {
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    cupScale = SH.cupH / Math.max(0.01, b.max.y - b.min.y);
    cupBase = -b.min.y * cupScale;
  }
  fitCup(gotIM.geometry);
  // くぼみの 色と 名札の 絵。k：新しい ものの 点めつ（0〜1）
  const glowC = new THREE.Color();
  const dimC = new THREE.Color(SH.dim);
  const uvT = new THREE.Vector2();
  function paintShelf(k = 0, uvToo = false) {
    const c = glowGeo.attributes.color;
    const u = glowGeo.attributes.uv;
    for (let i = 0; i < NT; i++) {
      const got = shelfState.got.has(i);
      const fresh = shelfState.fresh.has(i);
      const foc = shelfState.focus === i ? shelfState.focusT : 0;
      if (got) {
        glowC
          .set(SH.halo[trophies[i].tier] || SH.halo.gold)
          .multiplyScalar(SH.glow + (fresh ? (SH.fresh - SH.glow) * k : 0) + foc * 0.8);
      } else glowC.copy(dimC).multiplyScalar(1 + foc * 1.5);
      for (let v = 0; v < 6; v++) c.setXYZ(i * 12 + v, glowC.r, glowC.g, glowC.b);
      const p = got ? 0.95 : 0.8 + foc * 0.4;
      for (let v = 6; v < 12; v++) c.setXYZ(i * 12 + v, p, p, p);
      if (uvToo && art) {
        art.tile(i, !got, uvT);
        const P = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ];
        P.forEach(([a, b], v) =>
          u.setXY(i * 12 + 6 + v, uvT.x + (0.04 + a * 0.92) * art.size.x, uvT.y + (0.04 + b * 0.92) * art.size.y),
        );
      }
    }
    c.needsUpdate = true;
    if (uvToo) u.needsUpdate = true;
  }
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const p4 = new THREE.Vector3();
  const s4 = new THREE.Vector3();
  const Yaxis = new THREE.Vector3(0, 1, 0);
  // トロフィーを ならべる（とった ものは 回る・はねる）
  function placeCups(t) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < NT; i++) {
      const got = shelfState.got.has(i);
      const fresh = shelfState.fresh.has(i);
      const foc = shelfState.focus === i ? shelfState.focusT : 0;
      const hop =
        (fresh ? Math.abs(Math.sin(t * 3.2 + i)) * SH.hop * 0.6 : 0) +
        Math.abs(Math.sin(foc * Math.PI * 2)) * SH.hop * foc;
      p4.set(cellX(i), cellY(i) + cupBase + hop, -0.04);
      q4.setFromAxisAngle(Yaxis, got ? t * SH.spin + i * 0.7 : 0.5);
      m4.compose(p4, q4, s4.setScalar(cupScale));
      if (got) gotIM.setMatrixAt(a++, m4);
      else dullIM.setMatrixAt(b++, m4);
    }
    gotIM.instanceMatrix.needsUpdate = dullIM.instanceMatrix.needsUpdate = true;
  }
  function setShelf(gotIds = [], freshIds = []) {
    const idx = (id) => trophies.findIndex((t) => t.id === id);
    shelfState.got = new Set(gotIds.map(idx).filter((i) => i >= 0 && i < NT));
    shelfState.fresh = new Set(freshIds.map(idx).filter((i) => shelfState.got.has(i)));
    let a = 0;
    for (let i = 0; i < NT; i++) if (shelfState.got.has(i)) gotIM.setColorAt(a++, tierColor(trophies[i]));
    gotIM.count = shelfState.got.size;
    dullIM.count = NT - shelfState.got.size;
    gotIM.visible = gotIM.count > 0;
    dullIM.visible = dullIM.count > 0;
    if (gotIM.instanceColor) gotIM.instanceColor.needsUpdate = true;
    placeCups(clock);
    gotIM.computeBoundingSphere();
    dullIM.computeBoundingSphere();
    for (const im of [gotIM, dullIM]) if (im.boundingSphere) im.boundingSphere.radius += 0.4; // 回る・はねる ぶん
    paintShelf(0, true);
  }
  setShelf();

  // Tripo の トロフィー：形と 絵を 入れかえる（色・光り方は setCups の まま。絵は 白っぽい 銀なので、色を かけると 金・銀・銅に なる）
  //   ずかんの 棚の トロフィーも 同じ 形に（とった ものは 絵も）
  loadModel('prop.trophy').then((t) => {
    const part = t && modelParts(t.gltf, { height: t.info.height })[0];
    if (!part) return;
    for (const m of cups) {
      m.geometry = part.geometry;
      m.material.map = part.material.map || null;
      m.material.needsUpdate = true;
    }
    gotIM.geometry = dullIM.geometry = part.geometry;
    gotIM.material.map = part.material.map || null;
    gotIM.material.needsUpdate = true;
    fitCup(part.geometry);
    setShelf(
      [...shelfState.got].map((i) => trophies[i].id),
      [...shelfState.fresh].map((i) => trophies[i].id),
    );
  });

  // カップの 光の すじの 色（ゆうしょう した カップだけ）
  function paintBeams() {
    const g = podium.userData.beams.geometry;
    const key = g.userData.key;
    const c = g.attributes.color;
    for (let j = 0; j < c.count; j++) {
      const cup = cups[key[j * 3]];
      const k = cup.userData.won ? key[j * 3 + 1] : 0;
      c.setXYZ(j, cup.userData.color.r * k, cup.userData.color.g * k, cup.userData.color.b * k);
    }
    c.needsUpdate = true;
  }
  paintBeams();

  // 窓の 色を 書く（i かいめ：勝った・いま・まだ）
  function paintTower(blink) {
    const c = winGeo.attributes.color;
    for (let i = 0; i < floors; i++) {
      const done = towerState.clears || i + 1 < towerState.floor;
      const now = !towerState.clears && i + 1 === towerState.floor;
      tmp.set(done ? T.won : now ? T.now : T.lock);
      const k = done ? 1.5 : now ? 0.6 + 1.2 * blink : 0.55;
      for (let v = 0; v < 48; v++) c.setXYZ(i * 48 + v, tmp.r * k, tmp.g * k, tmp.b * k);
    }
    c.needsUpdate = true;
  }

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  return {
    root,
    pedTop: PD.h,
    get pedestal() {
      return ped;
    },
    get tower() {
      return tower;
    },
    get podium() {
      return podium;
    },
    get cups() {
      return cups;
    },
    get shelf() {
      return shelf;
    },
    get towerFlag() {
      return towerFlag;
    },
    setVisible(on) {
      root.visible = !!on;
    },
    // 台座の色（キャラの タイプの色）
    setTheme(c) {
      theme.set(c);
    },
    get theme() {
      return themeNow;
    },
    // タワーの 進み具合：floor（いまの かい 1〜10）・clears（ぜんぶ 勝った回数）
    setTower({ floor = 1, clears = 0 } = {}) {
      towerState.floor = floor;
      towerState.clears = clears;
      orb.material.color.set(clears ? T.won : '#555a70').multiplyScalar(clears ? 2.2 : 1);
      if (towerFlag) towerFlag.visible = clears > 0;
      paintTower(1);
    },
    // カップ：{ rookie: 勝った回数, star, legend }
    setCups(wins = {}) {
      for (const m of cups) {
        const won = (wins[m.userData.id] || 0) > 0;
        m.userData.won = won;
        m.material.color.copy(won ? m.userData.color : tmp.set(PO.dull));
        m.material.metalness = won ? 1 : 0.3;
        m.material.roughness = won ? 0.22 : 0.75;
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
      // トロフィー棚：とった ものは 回る。新しい ものは 点めつ。タップした ものは はねる
      if (shelfState.focusT > 0) shelfState.focusT = Math.max(0, shelfState.focusT - dt / 1.2);
      if (gotIM.count || shelfState.focusT) placeCups(clock);
      if (shelfState.fresh.size || shelfState.focusT || shelfState.focus >= 0) {
        paintShelf(0.5 + 0.5 * Math.sin(clock * 5));
        if (!shelfState.focusT) shelfState.focus = -1;
      }
    },
    // トロフィー棚：gotIds（とった トロフィーの id）・freshIds（新しい＝まだ 見ていない もの）
    setShelf,
    // i ばんめの くぼみを 光らせて はねさせる（ずかんの 一覧で タップ）
    focusShelf(i) {
      shelfState.focus = i;
      shelfState.focusT = 1;
    },
    // トロフィー棚を 見る カメラ。region：板の ない あき（画面の -1〜1 の 四角 { x0, x1, y0, y1 }）に 棚が ちょうど 入る きょりから
    shelfView(camera, region, t, outPos, outLook) {
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const th = tv * camera.aspect;
      const d = THREE.MathUtils.clamp(
        Math.max((SW * SH.margin) / ((region.x1 - region.x0) * th), (SHH * SH.margin) / ((region.y1 - region.y0) * tv)),
        3,
        18,
      );
      const fx = Math.sin(SH.ry);
      const fz = Math.cos(SH.ry);
      const sw = Math.sin(t * 0.23) * SH.sway * d;
      v2.set(shelf.position.x + (fx * SH.depth) / 2, SHH / 2, shelf.position.z + (fz * SH.depth) / 2); // 棚の まん中（前の 面）
      outPos.set(v2.x + fx * d + fz * sw, v2.y + SH.lift, v2.z + fz * d - fx * sw);
      this.frame(camera, outPos, v2, (region.x0 + region.x1) / 2, (region.y0 + region.y1) / 2, outLook);
      return true;
    },
    // カメラ：pos から look を見て、look が 画面の (fx, fy) に 来るように 見る所を ずらす（-1〜1。0 ＝ まん中）
    frame(camera, pos, look, fx, fy, outLook) {
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const th = tv * camera.aspect;
      outLook.copy(look);
      for (let it = 0; it < 2; it++) {
        fwd.subVectors(outLook, pos).normalize();
        right.crossVectors(fwd, Y).normalize();
        up.crossVectors(right, fwd);
        const d = v1.subVectors(look, pos).dot(fwd);
        outLook
          .copy(look)
          .addScaledVector(right, -fx * d * th)
          .addScaledVector(up, -fy * d * tv);
      }
      return outLook;
    },
    // 画面の カメラ（CONFIG.showcase.view）。t：ゆらす 時計。shift：見る所を 出す 場所（fx・fy）を その時の 板に 合わせて かえる（メニュー。null の 方は view の まま）
    view(name, portrait, camera, t, outPos, outLook, shift = null) {
      const V = S.view[name];
      if (!V) return false;
      const W = portrait ? V.port : V.land;
      outPos.fromArray(W.pos);
      outPos.x += Math.sin(t * 0.23) * V.sway;
      outPos.y += Math.sin(t * 0.31) * V.sway * 0.3;
      this.frame(camera, outPos, v2.fromArray(W.look), shift?.fx ?? W.fx, shift?.fy ?? W.fy, outLook);
      return true;
    },
  };
}
