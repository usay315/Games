// コート、ネット、看板、空、遠くの景色、木、ボールを作る
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, netHeight } from './ball.js';
import { modelParts, instanced, place, manager, loadSky, pbrTexture } from './assets.js';

const C = CONFIG.court;

// 画像の置き場所。このファイルからの相対で引くので、ゲームでも tools のページでも同じ場所を指す。
// 画像は Poly Haven の CC0（assets/tex/CREDITS.md）
const TEX = (f) => new URL(`../assets/tex/${f}`, import.meta.url).href;
// 読みこみの進み具合に数えるため、js/assets.js の manager を渡す
const loader = new THREE.TextureLoader(manager);
// assets/tex/ の画像を、くり返して貼れるテクスチャにする。preloadPBR() が先に読んだ KTX2 があれば、それを使う。
// KTX2 は画素を書きかえられないので、onLoad で塗りかえる画像（芝生の色）は JPG を読む
function texture(f, { color = false, onLoad } = {}) {
  const k = !onLoad && pbrTexture(f);
  const t = k || loader.load(TEX(f), onLoad);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  else if (k) t.colorSpace = THREE.NoColorSpace;
  return t;
}
// 幅 w、高さ h（m）の面の UV を、tile（m）で1枚になるように書きかえる。面の大きさが変わっても、模様の細かさがそろう
function uvMeters(geo, w, h, tile) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  return geo;
}
// キャンバスに描いた絵をテクスチャにする。draw は w×h の座標で描く。
// scale（数か [横, 縦]）は画素数の倍率で、絵の形を変えずに GPU のメモリを減らす（CONFIG.texSize）
function canvasTex(w, h, draw, { repeat = false, color = true, scale = [1, 1] } = {}) {
  const [sx, sy] = typeof scale === 'number' ? [scale, scale] : scale;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * sx);
  cv.height = Math.round(h * sy);
  const g = cv.getContext('2d');
  g.scale(cv.width / w, cv.height / h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 画像の明るさのむらだけを残し、色を dark から light の間に塗りかえる。
// Poly Haven の芝生は茶色っぽいので、葉の模様だけを借りる。ビーチの砂（js/beach.js）にも使う
export function gradientMap(tex, dark, light, contrast = 1.6) {
  const img = tex.image;
  const w = img.width;
  const h = img.height;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h);
  const px = d.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
  const mean = sum / (px.length / 4);
  const a = new THREE.Color(dark);
  const b = new THREE.Color(light);
  for (let i = 0; i < px.length; i += 4) {
    const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    const t = Math.min(1, Math.max(0, 0.5 + ((l - mean) / 255) * contrast * 2));
    px[i] = (a.r + (b.r - a.r) * t) * 255;
    px[i + 1] = (a.g + (b.g - a.g) * t) * 255;
    px[i + 2] = (a.b + (b.b - a.b) * t) * 255;
  }
  g.putImageData(d, 0, 0);
  tex.image = cv;
  tex.needsUpdate = true;
}

// 観客席などのコンクリートの材質。画像は最初の1回だけ読み、材質どうしで共有する
let concrete = null;
export function concreteMaterial(color) {
  if (!concrete) {
    concrete = {
      map: texture('concrete_wall_003_diff.jpg', { color: true }),
      nor: texture('concrete_wall_003_nor_gl.jpg'),
    };
    concrete.map.repeat.set(8, 1);
    concrete.nor.repeat.set(8, 1);
  }
  return new THREE.MeshStandardMaterial({
    color,
    map: concrete.map,
    normalMap: concrete.nor,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.9,
  });
}

// コートと景色をシーンに足し、光・空・地面・setCourt() などをまとめた world を返す。
// models は loadModels()（js/assets.js）の結果 { 素材id: { gltf, info } | null }。
// 木のモデルが1つもなければ、簡単な形の木を置く
export function createWorld(scene, models = {}) {
  const DW = C.doublesWidth / 2;
  const SL = C.serviceLine;
  // コートの外まわりの面（エプロン）の幅と長さ
  const AW = C.doublesWidth + 8;
  const AL = C.length + 2 * (C.backRoom + 2);

  // ---------- 空 ----------
  scene.background = new THREE.Color(0xb4bcca);
  scene.fog = new THREE.Fog(0xb4bcca, 70, 170);
  // 空の絵を読みおわるまで貼っておく、霧と同じ色の1画素
  const skyHold = new THREE.DataTexture(new Uint8Array([180, 188, 202, 255]), 1, 1);
  skyHold.colorSpace = THREE.SRGBColorSpace;
  skyHold.needsUpdate = true;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(170, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: skyHold, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  // 晴れの空。天気を変えるとき（js/stages.js）も、この Promise を待って同じ絵を使う
  const daySky = loadSky('sky.day', 'assets/tex/sky.jpg').then((t) => {
    if (!t) return null;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    if (sky.material.map === skyHold) sky.material.map = t;
    return t;
  });
  sky.rotation.y = 2.2; // 雲の多い側を奥に向ける
  sky.renderOrder = -1;
  scene.add(sky);

  // ---------- 遠くの景色 ----------
  const ring = scenery();
  scene.add(ring);

  // ---------- 光 ----------
  // 空の光と太陽。向き・強さ・影の範囲は、あとから js/light.js が決めた値に変える
  const hemi = new THREE.HemisphereLight(0xd2e6fa, 0x5e8a50, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2df, 1.75);
  sun.position.set(-9, 22, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 20, bottom: -20, near: 1, far: 70 });
  scene.add(sun);

  // ---------- 地面 ----------
  // 芝生の画像（pbr/grass）から葉の模様と凹凸を借り、色は明るい緑に塗りかえる
  const grass = texture('pbr/grass/grass_diff.jpg', { color: true, onLoad: (t) => gradientMap(t, 0x4f9c45, 0x8fd06e) });
  const ground = new THREE.Mesh(
    uvMeters(new THREE.PlaneGeometry(220, 220), 220, 220, 2.5),
    new THREE.MeshStandardMaterial({
      map: grass,
      normalMap: texture('pbr/grass/grass_nor_gl.jpg'),
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: texture('pbr/grass/grass_rough.jpg'),
      roughness: 1.0,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 地面に重ねる面の前後。n が大きいほど手前になる（外まわり1、コート2、すり減り3、ライン4）。
  // 高さの差は数 mm しかない。ずらさないと、遠くや低い角度から見たときに深さの精度が足りず、下の面がまだらに透ける
  const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -4 * n });

  // ---------- コートの面 ----------
  // 塗装（アクリル）の細かい凹凸とつやのむら。画像（pbr/court）は 2.4m で1枚
  const nor = texture('pbr/court/court_nor_gl.jpg');
  const rough = texture('pbr/court/court_rough.jpg');
  const mott = texture('pbr/court/court_diff.jpg'); // 色のむら。aoMap で薄く重ねる
  const paint = (color) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.78,
      roughnessMap: rough,
      normalMap: nor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      aoMap: mott,
      aoMapIntensity: 0.55,
      ...layer(2),
    });
  // 外まわりの面。凹凸とつやはアスファルト（pbr/apron）、色のむらはコートと同じ画像を使う
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x3a9a68,
    roughness: 0.82,
    roughnessMap: texture('pbr/apron/apron_rough.jpg'),
    normalMap: texture('pbr/apron/apron_nor_gl.jpg'),
    normalScale: new THREE.Vector2(0.35, 0.35),
    aoMap: mott,
    aoMapIntensity: 0.5,
    ...layer(1),
  });
  const apron = new THREE.Mesh(uvMeters(new THREE.PlaneGeometry(AW, AL), AW, AL, 2.4), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.002;
  apron.receiveShadow = true;
  scene.add(apron);
  const surface = new THREE.Mesh(
    uvMeters(new THREE.PlaneGeometry(C.doublesWidth, C.length), C.doublesWidth, C.length, 2.4),
    paint(0x2f74c9),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.004;
  surface.receiveShadow = true;
  scene.add(surface);

  // すり減り。人がよく立つベースラインの中央と、サービスラインの前を白っぽくし、くつの黒い跡を散らす。
  // X と Z は、コートの位置（m）をキャンバスの座標に直す
  const wear = canvasTex(256, 512, (g, w, h) => {
    const X = (x) => ((x + AW / 2) / AW) * w;
    const Z = (z) => ((z + AL / 2) / AL) * h;
    const S = w / AW;
    const blot = (x, z, rx, rz, col, a) => {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rx * S);
      gr.addColorStop(0, `rgba(${col},${a})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.save();
      g.translate(X(x), Z(z));
      g.scale(1, rz / rx);
      g.translate(-X(x), -Z(z));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(X(x), Z(z), rx * S, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    for (const s of [-1, 1]) {
      blot(0, s * (HALF_L + 0.9), 2.6, 1.6, '235,245,255', 0.16);
      blot(s * 0.8, s * (HALF_L + 0.6), 1.2, 0.8, '235,245,255', 0.1);
      blot(0, s * (SL - 0.6), 1.6, 1.2, '235,245,255', 0.07);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = `rgba(20,24,40,${0.05 + Math.random() * 0.06})`;
        g.lineWidth = 1 + Math.random() * 1.5;
        const x = (Math.random() - 0.5) * 6;
        const z = s * (HALF_L + (Math.random() - 0.2) * 2.4);
        g.beginPath();
        g.moveTo(X(x), Z(z));
        g.quadraticCurveTo(
          X(x + (Math.random() - 0.5) * 0.8),
          Z(z + 0.3),
          X(x + (Math.random() - 0.5) * 1.2),
          Z(z + (Math.random() - 0.5) * 0.8),
        );
        g.stroke();
      }
    }
  });
  const wearMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(AW, AL),
    new THREE.MeshStandardMaterial({ map: wear, transparent: true, depthWrite: false, roughness: 0.9, ...layer(3) }),
  );
  wearMesh.rotation.x = -Math.PI / 2;
  wearMesh.position.y = 0.006;
  wearMesh.receiveShadow = true;
  scene.add(wearMesh);

  // ---------- ライン ----------
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xf6f7f2,
    roughness: 0.62,
    normalMap: nor,
    normalScale: new THREE.Vector2(0.25, 0.25),
    ...layer(4),
  });
  const line = (x1, z1, x2, z2, w = 0.05) => {
    const len = Math.hypot(x2 - x1, z2 - z1) + w;
    const gw = x1 === x2 ? w : len;
    const gh = x1 === x2 ? len : w;
    const m = new THREE.Mesh(uvMeters(new THREE.PlaneGeometry(gw, gh), gw, gh, 2.4), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, 0.008, (z1 + z2) / 2);
    m.receiveShadow = true;
    scene.add(m);
  };
  line(-DW, HALF_L, DW, HALF_L, 0.1);
  line(-DW, -HALF_L, DW, -HALF_L, 0.1);
  for (const x of [-DW, DW, -HALF_W, HALF_W]) line(x, -HALF_L, x, HALF_L);
  line(-HALF_W, SL, HALF_W, SL);
  line(-HALF_W, -SL, HALF_W, -SL);
  line(0, -SL, 0, SL);
  line(0, HALF_L - 0.15, 0, HALF_L);
  line(0, -HALF_L, 0, -HALF_L + 0.15);

  // ---------- ネット ----------
  const NW = DW + 0.914;
  const mesh = canvasTex(
    64,
    64,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(25,28,34,1)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 2);
      g.lineTo(w, 2);
      g.moveTo(2, 0);
      g.lineTo(2, h);
      g.stroke();
    },
    { repeat: true },
  );
  mesh.repeat.set(1 / 0.07, 1 / 0.07); // 網目は 7cm（UV は m 単位）
  // 縦 NR 段、横 NC 列に分けた網。ボールが当たったときに、ふくらませて揺らすため
  const NR = 6;
  const NC = 40;
  const netPos = [];
  const netUv = [];
  const netIdx = [];
  const netTop = [];
  for (let i = 0; i <= NC; i++) {
    const x = -NW + (2 * NW * i) / NC;
    const top = netHeight(x) - 0.05;
    netTop.push(top);
    for (let j = 0; j <= NR; j++) {
      const y = (top * j) / NR;
      netPos.push(x, y, 0);
      netUv.push(x, y);
    }
  }
  for (let i = 0; i < NC; i++) {
    for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j;
      const b = a + NR + 1;
      netIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netPos, 3));
  netGeo.setAttribute('uv', new THREE.Float32BufferAttribute(netUv, 2));
  netGeo.setIndex(netIdx);
  netGeo.computeVertexNormals();
  const net = new THREE.Mesh(
    netGeo,
    new THREE.MeshStandardMaterial({
      map: mesh,
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
      roughness: 0.9,
      depthWrite: false,
    }),
  );
  scene.add(net);
  // 網の揺れ（CONFIG.hitFeel.net）。hit() で当たった所がふくらみ、揺れながらもどる。上の白帯と地面の高さは動かさない
  const netSway = (() => {
    const HN = CONFIG.hitFeel.net;
    const pos = netGeo.attributes.position;
    const hits = [];
    let moved = false;
    return {
      // x は当たった位置、dir はボールの進む向き（z の符号）、speed は球の速さ（m/s）。
      // cord は白帯をかすったときに true
      hit(x, dir, speed = 15, cord = false) {
        const amp = cord ? HN.cord : Math.min(HN.amp[1], Math.max(HN.amp[0], speed * HN.speed));
        hits.push({ x, a: amp * (dir || 1), t: 0 });
        if (hits.length > 3) hits.shift();
      },
      update(dt) {
        if (!hits.length && !moved) return;
        for (const h of hits) h.t += dt;
        while (hits.length && Math.exp(-hits[0].t / HN.decay) < 0.02) hits.shift();
        for (let i = 0; i <= NC; i++) {
          const x = -NW + (2 * NW * i) / NC;
          let d = 0;
          for (const h of hits) {
            const g = Math.exp(-(((x - h.x) / HN.width) ** 2));
            const k = Math.exp(-h.t / HN.decay);
            d += h.a * g * k * Math.cos(Math.PI * 2 * HN.hz * h.t) * Math.min(1, h.t / 0.03); // 0.03秒かけてふくらむ
          }
          for (let j = 0; j <= NR; j++) pos.setZ(i * (NR + 1) + j, d * Math.sin((Math.PI * j) / NR)); // 中ほどの高さがいちばん動く
        }
        pos.needsUpdate = true;
        moved = hits.length > 0;
      },
    };
  })();
  const white = new THREE.MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.55, side: THREE.DoubleSide });
  // 白帯。幅 6cm の帯を、ネットのたるみに沿わせる
  const band = [];
  const bandIdx = [];
  for (let i = 0; i <= 40; i++) {
    const x = -NW + (2 * NW * i) / 40;
    const y = netHeight(x);
    band.push(x, y + 0.012, 0, x, y - 0.052, 0);
    if (i) bandIdx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(band, 3));
  bandGeo.setIndex(bandIdx);
  bandGeo.computeVertexNormals();
  for (const dz of [-0.012, 0.012]) {
    const b = new THREE.Mesh(bandGeo, white);
    b.position.z = dz;
    b.castShadow = true;
    scene.add(b);
  }
  const cordTop = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        Array.from({ length: 21 }, (_, i) => {
          const x = -NW + (2 * NW * i) / 20;
          return new THREE.Vector3(x, netHeight(x) + 0.012, 0);
        }),
      ),
      40,
      0.013,
      6,
    ),
    white,
  );
  scene.add(cordTop);
  const strap = new THREE.Mesh(new THREE.PlaneGeometry(0.05, C.netCenter), white); // 中央のストラップ
  strap.position.set(0, C.netCenter / 2, 0);
  scene.add(strap);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1f3a2c, roughness: 0.45, metalness: 0.3 });
  for (const x of [-NW, NW]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, C.netPost + 0.06, 16), postMat);
    post.position.set(x, (C.netPost + 0.06) / 2, 0);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), postMat);
    cap.position.set(x, C.netPost + 0.06, 0);
    const winch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.07), postMat);
    winch.position.set(x + Math.sign(x) * 0.06, 0.75, 0);
    scene.add(post, cap, winch);
  }

  // ---------- コートを囲む低い壁と看板 ----------
  const boards = canvasTex(
    4096,
    256,
    (g, w, h) => {
      // どれも架空の名前にする。実在の会社や大会は出さない
      const items = [
        ['テニスゲーム', '#ffd23f'],
        ['JUST!', '#ffffff'],
        ['ACE TOUR', '#7ee0ff'],
        ['ひっさつショット', '#ff9ab8'],
        ['NICE SHOT', '#ffffff'],
        ['PRO COURT', '#ffd23f'],
        ['GRAND OPEN', '#9dffb0'],
        ['ナイスラリー', '#ffb77a'],
      ];
      const pw = w / items.length;
      items.forEach(([t, c], i) => {
        g.fillStyle = i % 2 ? '#183153' : '#1d3a63';
        g.fillRect(i * pw, 0, pw, h);
        let size = 96;
        const font = () => `900 ${size}px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
        g.font = font();
        // 区画に収まるまで字を小さくする
        while (size > 20 && g.measureText(t).width > pw * 0.86) {
          size -= 2;
          g.font = font();
        }
        g.fillStyle = c;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(t, i * pw + pw / 2, h / 2 + 4);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(i * pw, 0, 4, h);
      });
    },
    { repeat: true, scale: CONFIG.texSize.boards },
  );
  const wallH = 1.0;
  // ラリー・フィーバー（js/fever.js）で光らせる材質。boards は看板の文字、edges は壁の上のふち。
  // ふだんは emissive が黒なので光らない。emissiveMap は初めから付けておく。
  // あとから付けるとシェーダーが作り直され、画面が一瞬止まる
  const neon = { boards: [], edges: [] };
  const wall = (w, x, z, ry) => {
    // 看板1組（8区画）は約 16m。壁の長さに整数の組が入るように1組の長さを合わせ、端で区画が切れないようにする
    const sets = Math.max(1, Math.round(w / 16));
    const geo = uvMeters(new THREE.PlaneGeometry(w, wallH), w, 1, w / sets);
    geo.attributes.uv.array.forEach((v, i, arr) => {
      if (i % 2 === 1) arr[i] = arr[i] * (w / sets);
    });
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: boards, roughness: 0.7, emissiveMap: boards, emissive: 0x000000 }),
    );
    neon.boards.push(m.material);
    m.position.set(x, wallH / 2, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(w, wallH, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x14243a, roughness: 0.8, emissive: 0x000000 }),
    );
    neon.edges.push(back.material);
    back.position.set(x - Math.sin(ry) * 0.07, wallH / 2, z - Math.cos(ry) * 0.07);
    back.rotation.y = ry;
    scene.add(m, back);
  };
  wall(AW, 0, -AL / 2, 0);
  // 手前（自分のうしろ）の壁。低いので試合中のカメラには映らず、得点のアップで自分のうしろに見える
  wall(AW, 0, AL / 2, Math.PI);
  wall(AL, -AW / 2, 0, Math.PI / 2);
  wall(AL, AW / 2, 0, -Math.PI / 2);

  // ---------- コートの種類 ----------
  // COURTS（js/stages.js）に合わせて、色・つや・すり減り・芝の刈りあとを変える。形と描画の回数は変えない
  const court0 = {
    surface: surface.material.color.getHex(),
    apron: apronMat.color.getHex(),
    rough: surface.material.roughness,
    apronRough: apronMat.roughness,
  };
  let mow = null;
  // 芝の刈りあと。ネットと平行に、明るい帯と暗い帯が period（m）ごとに1組並ぶ。dark は暗い帯の明るさ（0〜255）。
  // ネットとベースラインが帯の境目に来る。
  // コートと外まわりは UV の原点がちがうので、同じ絵を別々の量だけずらし、帯がつながるようにする
  const mowTex = (period, dark) => {
    if (mow) return mow;
    const t0 = canvasTex(
      4,
      64,
      (g, w, h) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h / 2);
        g.fillStyle = `rgb(${dark},${dark},${dark})`;
        g.fillRect(0, h / 2, w, h / 2);
      },
      { repeat: true },
    );
    const r = 2.4 / period;
    const phase = (v) => -(((v * r) % 1) + 1) % 1; // v が境目に来るずらし量
    const onCourt = t0;
    const onApron = t0.clone();
    onCourt.repeat.set(1, r);
    onCourt.offset.set(0, phase(C.length / 2 / 2.4));
    onApron.repeat.set(1, r);
    onApron.offset.set(0, phase(AL / 2 / 2.4));
    return (mow = { onCourt, onApron });
  };
  // 塗装の画像。S はコート、A は外まわり。ビーチからほかのコートへ移るときに、これにもどす
  const maps0 = {
    S: {
      normalMap: surface.material.normalMap,
      roughnessMap: surface.material.roughnessMap,
      aoMap: surface.material.aoMap,
    },
    A: { normalMap: apronMat.normalMap, roughnessMap: apronMat.roughnessMap, aoMap: apronMat.aoMap },
  };
  // tex（砂の画像 { map, normal, rough }。js/beach.js が読む）があれば貼りかえ、なければ m0 にもどす
  const setMaps = (M, m0, tex) => {
    const want = tex ? { normalMap: tex.normal, roughnessMap: tex.rough, aoMap: null } : m0;
    for (const k in want) {
      if (M[k] !== want[k]) {
        M[k] = want[k];
        M.needsUpdate = true;
      }
    }
  };
  // c は COURTS の1行。c.wet（0〜1）は雨のぬれ具合で、ざらつきを減らしてつやを出し、色を少し濃くする。
  // 映りこみの計算は使わない
  function setCourt(c = {}) {
    const S = surface.material;
    const A = apronMat;
    const wet = c.wet || 0;
    const W = CONFIG.court.wet;
    S.color.setHex(c.surface ?? court0.surface);
    A.color.setHex(c.apron ?? court0.apron);
    S.roughness = c.rough ?? court0.rough;
    A.roughness = c.apronRough ?? court0.apronRough;
    if (wet) {
      S.color.multiplyScalar(1 - W.dark * wet);
      A.color.multiplyScalar(1 - W.dark * wet);
      S.roughness *= 1 - W.gloss * wet;
      A.roughness *= 1 - W.gloss * wet;
    }
    lineMat.roughness = wet ? 0.62 * (1 - W.gloss * wet) : 0.62;
    // うちゅうコートのラインは水色に光らせる。glow は [色, 強さ]
    lineMat.color.setHex(c.glow ? 0xc8f6ff : 0xf6f7f2);
    lineMat.emissive.setHex(c.glow ? c.glow[0] : 0x000000);
    lineMat.emissiveIntensity = c.glow ? c.glow[1] : 1;
    const m = c.mow ? mowTex(c.mow.period, c.mow.dark) : null;
    const mapS = c.tex?.map ?? m?.onCourt ?? null;
    const mapA = c.tex?.map ?? m?.onApron ?? null;
    if (S.map !== mapS) {
      S.map = mapS;
      S.needsUpdate = true;
    }
    if (A.map !== mapA) {
      A.map = mapA;
      A.needsUpdate = true;
    }
    setMaps(S, maps0.S, c.tex);
    setMaps(A, maps0.A, c.tex);
    wearMesh.material.color.setHex(c.wear ?? 0xffffff);
  }
  // ground はまわりの地面、ring は遠くの景色の筒、trees は木。
  // ビーチとうちゅうコートでは、js/beach.js と js/space.js が ground と ring のテクスチャを貼りかえ、木を入れかえたり隠したりする
  const world = { sun, hemi, sky, daySky, setCourt, ground, ring, trees: null, neon, net: netSway };
  // ---------- 木 ----------
  if (['tree.round', 'tree.tall', 'tree.pine', 'tree.palm', 'tree.birch'].some((id) => models[id])) {
    world.trees = tripoTrees(scene, models);
    return world;
  }
  // モデルがないときの、幹と丸い葉だけの木
  const trunk = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.9 });
  const leaf = [0x3f8f45, 0x4b9e4c, 0x367f3c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (DW + 10.5 + (i % 3) * 2.6 + Math.random());
    const z = -26 + i * 2.6;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 8), trunk);
    t.position.set(x, 0.8, z);
    const s = 1.3 + (i % 4) * 0.3;
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), leaf[i % 3]);
    l.position.set(x, 2.4 + s * 0.5, z);
    l.scale.y = 1.15;
    l.castShadow = true;
    scene.add(t, l);
  }
  return world;
}

// 遠くの景色（山・街・丘・森）を描いた筒。半径 R、高さ H、下の端が Y0（m）。霧で少しかすんで見える。
// 左右の端がつながるように、整数回の波を重ねて描く。
// u（絵の横の位置 0〜1）は、0 が +Z（自分のうしろ）、0.5 が -Z（CPU のうしろ。試合中のカメラの正面）
function scenery() {
  const R = 105;
  const H = 26;
  const Y0 = -1;
  const tex = canvasTex(
    4096,
    512,
    (g, w, h) => {
      const PX = h / H;
      const base = h + Y0 * PX; // 地面（y=0）の高さ
      const TAU = Math.PI * 2;
      // 波を重ねた尾根の高さ（m）。f は [回数, 振幅, 位相] の並び
      const ridge = (u, f) => f.reduce((y, [n, a, ph]) => y + a * Math.sin(TAU * n * u + ph), 0);
      const fill = (color, hAt) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w; x += 4) g.lineTo(x, base - hAt(x / w) * PX);
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      };
      g.clearRect(0, 0, w, h);
      // 遠くの山。最後の項で、とがった峰を3つ足す
      fill(
        '#8ea6bf',
        (u) =>
          10 +
          ridge(u, [
            [2, 4, 0.4],
            [5, 3, 1.3],
            [11, 1.6, 2.1],
            [23, 0.7, 0.3],
          ]) +
          4 * Math.pow(Math.max(0, Math.sin(TAU * 3 * u + 0.9)), 6),
      );
      // 街。CPU のうしろに四角いビルを並べる。bw は幅（キャンバスの座標）、bh は高さ（m）
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let u = 0.38; u < 0.62; u += 0.004 + rnd() * 0.006) {
        const k = Math.sin((Math.PI * (u - 0.38)) / 0.24); // 中央ほど高い
        const bw = (4 + rnd() * 6) * (w / (TAU * R));
        const bh = (3 + rnd() * 9) * k + 2;
        g.fillStyle = rnd() < 0.5 ? '#a7b6c6' : '#9aabbd';
        g.fillRect(u * w, base - bh * PX, bw, bh * PX);
      }
      // 丘
      fill(
        '#7d9f8c',
        (u) =>
          5 +
          ridge(u, [
            [3, 2.2, 2.0],
            [7, 1.2, 0.7],
            [17, 0.5, 1.1],
          ]),
      );
      // 森。木の頭を小さな丸で並べる
      g.fillStyle = '#5d8a5c';
      for (let x = 0; x < w; x += 9) {
        const u = x / w;
        const y =
          2.6 +
          ridge(u, [
            [4, 0.9, 0.2],
            [9, 0.5, 2.6],
          ]) +
          (((x * 7919) % 13) / 13) * 0.9;
        g.beginPath();
        g.arc(x, base - y * PX, (1.2 + (((x * 104729) % 7) / 7) * 0.8) * PX, 0, TAU);
        g.fill();
      }
      g.fillRect(0, base - 2.8 * PX, w, h);
    },
    { color: true, scale: CONFIG.texSize.scenery },
  );
  tex.wrapS = THREE.RepeatWrapping;
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, H, 96, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, alphaTest: 0.5 }),
  );
  ring.position.y = Y0 + H / 2;
  return ring;
}

// Tripo の木のモデルを、種類ごとに InstancedMesh で置く（描画は材質ごとに1回）。
// 向きと大きさを少しばらつかせる。遠くにあるので影は落とさない
function tripoTrees(scene, models) {
  const DW = C.doublesWidth / 2;
  const zBack = -(HALF_L + C.backRoom + 2.6); // 奥の観客席の位置
  const NS = CONFIG.models.nearStand; // 手前の観客席の位置
  const spots = {};
  // list のうちモデルがある種類を、順番に返す関数を作る。丸い木だけだと形がそろって見えるので、松・ヤシ・白樺も混ぜる
  const mix = (list) => {
    const ok = list.filter((id) => models[id]);
    return (i) => (ok.length ? ok[i % ok.length] : null);
  };
  // group はまとめて描く単位。手前の木を分けておくと、試合中は画面の外と判定され、描かずにすむ
  const put = (id, x, z, group = '') => {
    if (id) (spots[`${id}|${group}`] ||= []).push([x, z]);
  };
  // 横。観客席の外に3列
  const side = mix(['tree.round', 'tree.pine', 'tree.tall', 'tree.birch', 'tree.pine', 'tree.round']);
  for (let i = 0; i < 22; i++) {
    put(side(i), (i % 2 ? 1 : -1) * (DW + 10.5 + (i % 3) * 2.6 + Math.random()), -26 + i * 2.6);
  }
  // 奥。スコアボードのうしろに1列
  const back = mix(['tree.pine', 'tree.round', 'tree.palm', 'tree.tall', 'tree.birch', 'tree.pine']);
  for (let i = 0; i < 12; i++) {
    put(back(i), -24 + i * (48 / 11) + (Math.random() - 0.5) * 1.5, zBack - 8 - (i % 2) * 2.4 - Math.random());
  }
  // 手前。手前の観客席のうしろに1列。得点のアップで自分のうしろに見える
  const near = mix(['tree.palm', 'tree.pine', 'tree.round', 'tree.birch', 'tree.palm', 'tree.tall']);
  for (let i = 0; i < 10; i++) {
    put(
      near(i),
      -20 + i * (40 / 9) + (Math.random() - 0.5) * 1.5,
      NS.z + NS.rows * 1.1 + 4 + (i % 2) * 2.4 + Math.random(),
      'near',
    );
  }
  // 低い木。観客席と木の間に置く
  for (let i = 0; i < 24; i++) {
    put(
      models['tree.shrub'] ? 'tree.shrub' : null,
      (i % 2 ? 1 : -1) * (DW + 8.7 + Math.random() * 0.9),
      -21 + (i >> 1) * 3.6 + Math.random(),
    );
  }
  const meshes = [];
  const palmAt = { '': [], near: [] };
  const grp = new THREE.Group(); // 木全体。うちゅうコートで隠す
  scene.add(grp);
  for (const [key, list] of Object.entries(spots)) {
    const [id, group] = key.split('|');
    const m = models[id];
    const mats = list.map(([x, z]) => place(x, 0, z, Math.random() * Math.PI * 2, 0.85 + Math.random() * 0.3));
    const ims = instanced(modelParts(m.gltf, { height: m.info.height }), mats, { receiveShadow: false });
    // 低い木は三角形が多いので、画質「いちばん軽い」では隠す（js/ui/settings-screen.js）
    if (id === 'tree.shrub') {
      for (const im of ims) im.userData.liteHide = true;
    } else {
      meshes.push(...ims);
      palmAt[group].push(...list);
    }
    grp.add(...ims);
  }
  // ビーチ用のヤシの木。低い木以外と同じ場所に、初めてビーチを選んだときに作る。
  // 1本が約2,000三角形と重いので、3本に1本を抜く。間から海も見える
  let palms = null;
  const makePalms = () => {
    const m = models['tree.palm'];
    if (!m) return [];
    const parts = modelParts(m.gltf, { height: m.info.height });
    return Object.values(palmAt)
      .map((l) => l.filter((_, i) => i % 3 !== 2))
      .filter((l) => l.length)
      .flatMap((list) => {
        const ims = instanced(
          parts,
          list.map(([x, z]) => place(x, 0, z, Math.random() * Math.PI * 2, 0.8 + Math.random() * 0.4)),
          { receiveShadow: false },
        );
        grp.add(...ims);
        return ims;
      });
  };
  return {
    setBeach(on) {
      if (on && !palms) palms = makePalms();
      if (!palms?.length) return;
      for (const im of meshes) im.visible = !on;
      for (const im of palms) im.visible = !!on;
    },
    setSpace(on) {
      grp.visible = !on;
    },
  };
}

// ボールと、その真下に出す丸い影
export function createBall(scene) {
  const r = CONFIG.physics.ballRadius;
  // 縫い目の白い曲線を描いて貼る
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#dfff3a';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  for (let x = 0; x <= 128; x += 2) g.lineTo(x, 32 + 16 * Math.sin((x / 128) * Math.PI * 4));
  g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 24, 16),
    new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.85,
      // フェルトの毛羽立ち
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xf4ffb0),
      emissive: 0x2a3a00,
    }),
  );
  mesh.castShadow = true;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(r * 1.2, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(mesh, shadow);
  return { mesh, shadow };
}

// 地面に置く輪（落下点の予告、バウンドの跡）。作ったときは隠れている
export function createRing(scene, color, radius = 0.35) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.7, radius, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  m.visible = false;
  scene.add(m);
  return m;
}
