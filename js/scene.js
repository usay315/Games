// 見た目づくり：コート、ネット、キャラクター、ボール
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, netHeight } from './ball.js';
import { modelParts, instanced, place, manager } from './assets.js';

const C = CONFIG.court;
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });

// 画像（Poly Haven の CC0：assets/tex/CREDITS.md）。ゲームでも tools のページでも同じ場所を指すように
const TEX = (f) => new URL(`../assets/tex/${f}`, import.meta.url).href;
const loader = new THREE.TextureLoader(manager); // 読みこみのバー（js/assets.js）にも数える
function texture(f, { color = false, onLoad } = {}) {
  const t = loader.load(TEX(f), onLoad);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 面の UV を「メートル÷tile」にする（同じ画像を、どの大きさの面にも同じ細かさでしきつめる）
function uvMeters(geo, w, h, tile) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  return geo;
}
// キャンバスに描いた画像
function canvasTex(w, h, draw, { repeat = false, color = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 写真の絵の明るさのむらだけを使い、色はゲームの色（dark → light のグラデーション）にぬりかえる
// （Poly Haven の芝生は茶色っぽいので、こまかい葉の感じだけをもらう）
function gradientMap(tex, dark, light, contrast = 1.6) {
  const img = tex.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h), px = d.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
  const mean = sum / (px.length / 4), a = new THREE.Color(dark), b = new THREE.Color(light);
  for (let i = 0; i < px.length; i += 4) {
    const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    const t = Math.min(1, Math.max(0, 0.5 + ((l - mean) / 255) * contrast * 2));
    px[i] = (a.r + (b.r - a.r) * t) * 255; px[i + 1] = (a.g + (b.g - a.g) * t) * 255; px[i + 2] = (a.b + (b.b - a.b) * t) * 255;
  }
  g.putImageData(d, 0, 0);
  tex.image = cv;
  tex.needsUpdate = true;
}

// 観客席などのコンクリート（色をつけて使う）
let concrete = null;
export function concreteMaterial(color) {
  if (!concrete) {
    concrete = { map: texture('concrete_wall_003_diff.jpg', { color: true }), nor: texture('concrete_wall_003_nor_gl.jpg') };
    concrete.map.repeat.set(8, 1); concrete.nor.repeat.set(8, 1);
  }
  return new THREE.MeshStandardMaterial({ color, map: concrete.map, normalMap: concrete.nor, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.9 });
}

// models：{ 素材id: { gltf, info } | null }（js/assets.js の loadModels）。木のモデルがなければ今の形で描く
export function createWorld(scene, models = {}) {
  const DW = C.doublesWidth / 2, SL = C.serviceLine;
  const AW = C.doublesWidth + 8, AL = C.length + 2 * (C.backRoom + 2); // コートのまわりの面（エプロン）

  // ---------- 空：本物の空の写真をドームに ----------
  scene.background = new THREE.Color(0xb4bcca);
  scene.fog = new THREE.Fog(0xb4bcca, 70, 170);
  const skyTex = texture('sky.jpg', { color: true });
  skyTex.wrapS = THREE.RepeatWrapping; skyTex.wrapT = THREE.ClampToEdgeWrapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.rotation.y = 2.2; // 雲の多い向きを奥に
  sky.renderOrder = -1;
  scene.add(sky);

  // ---------- 光：やわらかい空の光＋あたたかい太陽（向き・強さ・影の範囲は js/light.js が決めた値にする） ----------
  const hemi = new THREE.HemisphereLight(0xd2e6fa, 0x5e8a50, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2df, 1.75);
  sun.position.set(-9, 22, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 20, bottom: -20, near: 1, far: 70 });
  scene.add(sun);

  // ---------- 地面（芝生）：Poly Haven の芝生（assets/tex/pbr/grass）の葉のむら・凹凸。色はいままでの明るい緑 ----------
  const grass = texture('pbr/grass/grass_diff.jpg', { color: true, onLoad: (t) => gradientMap(t, 0x4f9c45, 0x8fd06e) });
  const ground = new THREE.Mesh(uvMeters(new THREE.PlaneGeometry(220, 220), 220, 220, 2.5), new THREE.MeshStandardMaterial({
    map: grass, normalMap: texture('pbr/grass/grass_nor_gl.jpg'), normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: texture('pbr/grass/grass_rough.jpg'), roughness: 1.0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 地面に重ねた面（芝生 → 外まわり → コート → すり減り → ライン）の前後：高さの差（数mm）だけだと、遠くや低い角度から見たとき
  // 下の面がまだらに透けて見える（深さの精度が足りない）。描くときに少しずつ手前へずらして、必ず上の面が勝つようにする
  const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -4 * n });

  // ---------- コートの面：塗装（アクリル）のこまかい凹凸・つやのむら（assets/tex/pbr/court：1024px） ----------
  const nor = texture('pbr/court/court_nor_gl.jpg');
  const rough = texture('pbr/court/court_rough.jpg');
  const mott = texture('pbr/court/court_diff.jpg');   // 色のむら（光のかげりとして少しだけ）
  const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, roughnessMap: rough, normalMap: nor, normalScale: new THREE.Vector2(0.45, 0.45), aoMap: mott, aoMapIntensity: 0.55, ...layer(2) });
  // コートの外まわり：同じ塗装に、アスファルト（assets/tex/pbr/apron）の下地の凹凸を少し
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x3a9a68, roughness: 0.82, roughnessMap: texture('pbr/apron/apron_rough.jpg'),
    normalMap: texture('pbr/apron/apron_nor_gl.jpg'), normalScale: new THREE.Vector2(0.35, 0.35), aoMap: mott, aoMapIntensity: 0.5, ...layer(1) });
  const apron = new THREE.Mesh(uvMeters(new THREE.PlaneGeometry(AW, AL), AW, AL, 2.4), apronMat);
  apron.rotation.x = -Math.PI / 2; apron.position.y = 0.002; apron.receiveShadow = true;
  scene.add(apron);
  const surface = new THREE.Mesh(uvMeters(new THREE.PlaneGeometry(C.doublesWidth, C.length), C.doublesWidth, C.length, 2.4), paint(0x2f74c9));
  surface.rotation.x = -Math.PI / 2; surface.position.y = 0.004; surface.receiveShadow = true;
  scene.add(surface);

  // すり減り：選手がよく立つベースラインのまん中あたりと、サービスラインの前が少し白っぽい。ブレーキの黒い跡も少し
  const wear = canvasTex(256, 512, (g, w, h) => {
    const X = (x) => ((x + AW / 2) / AW) * w, Z = (z) => ((z + AL / 2) / AL) * h, S = w / AW;
    const blot = (x, z, rx, rz, col, a) => {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rx * S);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.save(); g.translate(X(x), Z(z)); g.scale(1, rz / rx); g.translate(-X(x), -Z(z));
      g.fillStyle = gr; g.beginPath(); g.arc(X(x), Z(z), rx * S, 0, Math.PI * 2); g.fill(); g.restore();
    };
    for (const s of [-1, 1]) {
      blot(0, s * (HALF_L + 0.9), 2.6, 1.6, '235,245,255', 0.16);
      blot(s * 0.8, s * (HALF_L + 0.6), 1.2, 0.8, '235,245,255', 0.1);
      blot(0, s * (SL - 0.6), 1.6, 1.2, '235,245,255', 0.07);
      for (let i = 0; i < 14; i++) { // シューズの黒い跡
        g.strokeStyle = `rgba(20,24,40,${0.05 + Math.random() * 0.06})`; g.lineWidth = 1 + Math.random() * 1.5;
        const x = (Math.random() - 0.5) * 6, z = s * (HALF_L + (Math.random() - 0.2) * 2.4);
        g.beginPath(); g.moveTo(X(x), Z(z)); g.quadraticCurveTo(X(x + (Math.random() - 0.5) * 0.8), Z(z + 0.3), X(x + (Math.random() - 0.5) * 1.2), Z(z + (Math.random() - 0.5) * 0.8)); g.stroke();
      }
    }
  });
  const wearMesh = new THREE.Mesh(new THREE.PlaneGeometry(AW, AL), new THREE.MeshStandardMaterial({ map: wear, transparent: true, depthWrite: false, roughness: 0.9, ...layer(3) }));
  wearMesh.rotation.x = -Math.PI / 2; wearMesh.position.y = 0.006; wearMesh.receiveShadow = true;
  scene.add(wearMesh);

  // ---------- ライン：白いペンキ（少し凹凸） ----------
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf6f7f2, roughness: 0.62, normalMap: nor, normalScale: new THREE.Vector2(0.25, 0.25), ...layer(4) });
  const line = (x1, z1, x2, z2, w = 0.05) => {
    const len = Math.hypot(x2 - x1, z2 - z1) + w;
    const gw = x1 === x2 ? w : len, gh = x1 === x2 ? len : w;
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

  // ---------- ネット：網目・白帯・まん中のストラップ・ポスト ----------
  const NW = DW + 0.914;
  const shape = new THREE.Shape();
  shape.moveTo(-NW, 0);
  for (let i = 0; i <= 40; i++) { const x = -NW + (2 * NW * i) / 40; shape.lineTo(x, netHeight(x) - 0.05); }
  shape.lineTo(NW, 0);
  const mesh = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(25,28,34,1)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 2); g.lineTo(w, 2); g.moveTo(2, 0); g.lineTo(2, h); g.stroke();
  }, { repeat: true });
  mesh.repeat.set(1 / 0.07, 1 / 0.07); // 7cm の網目（ShapeGeometry の UV はメートル）
  const net = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ map: mesh, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
  scene.add(net);
  const white = new THREE.MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.55, side: THREE.DoubleSide });
  // 白帯（6cm の帯を、ネットのたるみにそって）
  const band = [], bandIdx = [];
  for (let i = 0; i <= 40; i++) {
    const x = -NW + (2 * NW * i) / 40, y = netHeight(x);
    band.push(x, y + 0.012, 0, x, y - 0.052, 0);
    if (i) bandIdx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(band, 3)); bandGeo.setIndex(bandIdx); bandGeo.computeVertexNormals();
  for (const dz of [-0.012, 0.012]) { const b = new THREE.Mesh(bandGeo, white); b.position.z = dz; b.castShadow = true; scene.add(b); }
  const cordTop = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const x = -NW + (2 * NW * i) / 20; return new THREE.Vector3(x, netHeight(x) + 0.012, 0); })), 40, 0.013, 6), white);
  scene.add(cordTop);
  const strap = new THREE.Mesh(new THREE.PlaneGeometry(0.05, C.netCenter), white); // まん中のストラップ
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

  // ---------- コートを囲む低い壁（オリジナルの看板） ----------
  // 1区画に文字が収まるよう、はばを測って縮める（前は「テニスゲーム」「ひっさつショット」がはみ出して切れていた）
  const boards = canvasTex(2048, 256, (g, w, h) => {
    const items = [['テニスゲーム', '#ffd23f'], ['JUST!', '#ffffff'], ['ACE', '#7ee0ff'], ['ひっさつショット', '#ff9ab8'], ['NICE SHOT', '#ffffff']];
    const pw = w / items.length;
    items.forEach(([t, c], i) => {
      g.fillStyle = i % 2 ? '#183153' : '#1d3a63'; g.fillRect(i * pw, 0, pw, h);
      let size = 96;
      const font = () => `900 ${size}px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
      g.font = font();
      while (size > 20 && g.measureText(t).width > pw * 0.86) { size -= 2; g.font = font(); }
      g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, i * pw + pw / 2, h / 2 + 4);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(i * pw, 0, 4, h);
    });
  }, { repeat: true });
  const wallH = 1.0;
  const wall = (w, x, z, ry) => {
    // 看板1組（5区画）は約10m。壁の長さにちょうど何組か入るよう、1組の長さを合わせる（はしで区画が切れない）
    const sets = Math.max(1, Math.round(w / 10));
    const geo = uvMeters(new THREE.PlaneGeometry(w, wallH), w, 1, w / sets);
    geo.attributes.uv.array.forEach((v, i, arr) => { if (i % 2 === 1) arr[i] = arr[i] * (w / sets); });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: boards, roughness: 0.7 }));
    m.position.set(x, wallH / 2, z); m.rotation.y = ry;
    m.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 0.12), new THREE.MeshStandardMaterial({ color: 0x14243a, roughness: 0.8 }));
    back.position.set(x - Math.sin(ry) * 0.07, wallH / 2, z - Math.cos(ry) * 0.07); back.rotation.y = ry;
    scene.add(m, back);
  };
  wall(AW, 0, -AL / 2, 0);
  wall(AL, -AW / 2, 0, Math.PI / 2);
  wall(AL, AW / 2, 0, -Math.PI / 2);

  const world = { sun, hemi, sky };
  // ---------- 木（観客席の外） ----------
  if (models['tree.round'] || models['tree.tall']) { tripoTrees(scene, models); return world; }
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
    l.position.set(x, 2.4 + s * 0.5, z); l.scale.y = 1.15;
    l.castShadow = true;
    scene.add(t, l);
  }
  return world;
}

// Tripo の木：種類ごとに InstancedMesh（材質ごとに描画1回）。向きと大きさを少しずつばらつかせる
// 遠くにあるので影は落とさない（影の計算を減らす）
function tripoTrees(scene, models) {
  const DW = C.doublesWidth / 2;
  const zBack = -(HALF_L + C.backRoom + 2.6); // 奥の観客席（js/stadium.js と同じ）
  const spots = { 'tree.round': [], 'tree.tall': [], 'tree.shrub': [] };
  const kind = (i) => (models['tree.tall'] && (i % 3 === 1 || !models['tree.round']) ? 'tree.tall' : 'tree.round');
  // 横：観客席の外に2〜3列
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    spots[kind(i)].push([side * (DW + 10.5 + (i % 3) * 2.6 + Math.random()), -26 + i * 2.6]);
  }
  // 奥：スコアボードのうしろに1列
  for (let i = 0; i < 12; i++) {
    const x = -24 + i * (48 / 11) + (Math.random() - 0.5) * 1.5;
    spots[kind(i + 1)].push([x, zBack - 8 - (i % 2) * 2.4 - Math.random()]);
  }
  // 低い木：観客席と木のあいだ
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? 1 : -1;
    spots['tree.shrub'].push([side * (DW + 8.7 + Math.random() * 0.9), -21 + (i >> 1) * 3.6 + Math.random()]);
  }
  for (const [id, list] of Object.entries(spots)) {
    const m = models[id];
    if (!m || !list.length) continue;
    const mats = list.map(([x, z]) => place(x, 0, z, Math.random() * Math.PI * 2, 0.85 + Math.random() * 0.3));
    scene.add(...instanced(modelParts(m.gltf, { height: m.info.height }), mats, { receiveShadow: false }));
  }
}

export function createBall(scene) {
  const r = CONFIG.physics.ballRadius;
  // ボールの縫い目（白いカーブ）をキャンバスに描いて貼る
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#dfff3a'; g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath();
  for (let x = 0; x <= 128; x += 2) g.lineTo(x, 32 + 16 * Math.sin((x / 128) * Math.PI * 4));
  g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshPhysicalMaterial({
    map: tex, roughness: 0.85, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xf4ffb0), emissive: 0x2a3a00 })); // フェルトの毛羽立ち
  mesh.castShadow = true;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(r * 1.2, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(mesh, shadow);
  return { mesh, shadow };
}

// 地面のわっか（落下点の予告・バウンドの跡）
export function createRing(scene, color, radius = 0.35) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius * 0.7, radius, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  m.visible = false;
  scene.add(m);
  return m;
}
