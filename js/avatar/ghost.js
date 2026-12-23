// おばけ（フワリ）の体・靴・念力の光。数字は CONFIG.models.ghost。
// 体は骨のないモデルで、胸の骨につける。腕の代わりに、ラケットが念力で浮いて動く
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { bodyMaterial } from '../look.js';
import { floatShoes } from '../shoes.js';
import { TAU } from '../util.js';
import { toon } from './materials.js';

const GHOST = CONFIG.models.ghost;
const PSY = GHOST.psy;
const WHITE = new THREE.Color(0xffffff);

// chestY は組み立てたときの胸の骨の高さ（m）、racket は createRacket（js/avatar/racket.js）が返すもの
export function createGhost(p, { root, chest, chestY, racket }) {
  const { body, mats, eyeY } = createBody(p);
  // 胸の骨から見た、すその高さ
  const bodyY = GHOST.float - chestY;
  chest.add(body);
  body.position.set(0, bodyY, GHOST.dz || 0);
  const shoes = createFloatingShoes(chest, bodyY);
  const psy = createPsy({ root, body, eyeY, bodyMats: mats, racket });
  let t = 0;
  return {
    setShoes: shoes.set,
    psyUpdate: psy.update,
    // 体と靴をゆっくり上下させる。speed は移動の速さ（m/s）
    float(dt, speed) {
      t += dt;
      body.position.y = bodyY + Math.sin(t * TAU * GHOST.bobHz) * GHOST.bob;
      shoes.update(dt, speed);
    },
  };
}

// ---------- 体 ----------

// すそを原点に置いた体。mats は念力で光らせる材質、eyeY は目の高さ（body の中の座標）
function createBody(p) {
  const body = new THREE.Group();
  if (!p.ghostModel) {
    const mesh = clothMesh(p);
    body.add(mesh);
    return { body, mats: [mesh.material], eyeY: 0.55 * GHOST.height };
  }
  const { gltf, info } = p.ghostModel;
  const height = info.height || 1;
  const scene = gltf.scene.clone(true);
  const mats = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const source = o.material;
    if (!mats.has(source)) {
      mats.set(source, bodyMaterial({ map: source.map || null, normalMap: source.normalMap || null }, p.modelId));
    }
    o.material = mats.get(source);
    o.castShadow = true;
  });
  // モデルの正面 +Z を、キャラの正面 -Z に合わせる
  body.rotation.y = Math.PI;
  body.scale.setScalar(GHOST.height / height);
  body.add(scene);
  return { body, mats: [...mats.values()], eyeY: 0.55 * height };
}

// モデルを読めなかったときの、布をかぶった形
function clothMesh(p) {
  const outline = [
    [0.001, 1],
    [0.2, 0.97],
    [0.33, 0.86],
    [0.38, 0.7],
    [0.4, 0.45],
    [0.46, 0.15],
    [0.5, 0.02],
    [0.44, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r * GHOST.height * 0.75, y * GHOST.height));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(outline, 28), toon(p.shirt, { side: THREE.DoubleSide }));
  mesh.castShadow = true;
  return mesh;
}

// ---------- 靴 ----------

// 足がないので、靴はすその下に2つ浮かべる。胸の骨につけて、体と一緒に動かす
function createFloatingShoes(chest, bodyY) {
  const SHOE = GHOST.shoe;
  // 最後に頼まれた靴の id と、その読みこみ。読みこみ中に別の靴へ変わったら、古い方は捨てる
  let wantId = null;
  let loading = null;
  let pair = null; // 左右の靴。読みこみ中は null
  let t = 0;
  let step = 0;

  // gear は CONFIG.gear の靴か null。返す Promise は、靴を読みこんでつけ終わると終わる
  function set(gear) {
    const id = gear?.model ? gear.name : null;
    if (id === wantId) return loading || Promise.resolve();
    wantId = id;
    pair?.removeFromParent();
    pair = null;
    loading = null;
    if (!id) return Promise.resolve();
    loading = floatShoes(gear, SHOE.len, SHOE.x).then((shoes) => {
      if (wantId !== id || !shoes) return;
      loading = null;
      pair = shoes;
      pair.rotation.y = Math.PI; // つま先の +z を正面 -z に
      pair.position.set(0, bodyY - SHOE.y - SHOE.len * 0.75, GHOST.dz || 0);
      chest.add(pair);
    });
    return loading;
  }

  // 体と少しずれて上下し、走ると交互に上がって、つま先が上を向く
  function update(dt, speed) {
    if (!pair) return;
    t += dt;
    step += dt * Math.min(speed, 6) * 2.2;
    const run = Math.min(1, speed / 2);
    pair.children.forEach((shoe, i) => {
      const lift = run * Math.max(0, Math.sin(step + i * Math.PI)) * SHOE.step;
      shoe.position.y = Math.sin(t * TAU * SHOE.hz + i * 1.4) * SHOE.bob + lift;
      shoe.rotation.x = -lift * 4;
    });
  }

  return { set, update };
}

// ---------- 念力の光 ----------

// ラケットの頭のまわりを回る粒の数
const ORBIT = 4;

// ラケットとグリップが光り、体からグリップへ光の粒が流れ、ラケットの頭のまわりを粒が回る。
// 振るときは強く光り、体も少し光る。eyeY は body の中での目の高さ
function createPsy({ root, body, eyeY, bodyMats, racket }) {
  const color = new THREE.Color(PSY.color);
  const texture = glowTexture();
  // 光らせるフレームの材質。キャラごとに別の材質なので、ほかのキャラには影響しない
  const racketMats = [];
  racket.group.traverse((o) => {
    if (o.isMesh && o.material.emissive) racketMats.push(o.material);
  });
  const aura = addGlow(racket.group, texture, color, PSY.glow, racket.head.cy);
  const grip = addGlow(racket.group, texture, color, 0.26, 0);
  const dots = createDots(texture, PSY.dots + ORBIT);
  root.add(dots.points);
  const dotColor = color.clone().lerp(WHITE, 0.35);
  let power = PSY.idle; // 光の強さ（0〜1）
  let t = 0;
  // 計算のたびに使い回す変数
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const v = new THREE.Vector3();

  // 光と粒を dt 秒進める。swinging は、振っている間 true
  function update(dt, swinging) {
    t += dt;
    power += ((swinging ? 1 : PSY.idle) - power) * (dt > 0 ? Math.min(1, dt * 8) : 0);
    const pulse = 0.85 + 0.15 * Math.sin(t * 5.3);
    aura.material.opacity = (0.5 + 0.5 * power) * pulse;
    aura.scale.setScalar((PSY.glow / CONFIG.anim.racketScale) * (0.9 + 0.35 * power));
    grip.material.opacity = 0.6 + 0.4 * power;
    glow(racketMats, (PSY.racket + (1 - PSY.racket) * power) * 0.6 * pulse);
    glow(bodyMats, ((PSY.body * Math.max(0, power - PSY.idle)) / (1 - PSY.idle)) * pulse);
    // 待つときはラケットをゆっくり揺らす。振るときは、打つ位置がずれないように止める
    const sway = 1 - power;
    racket.group.position.set(0, 0.03 * sway * Math.sin(t * 2.1), 0.02 * sway * Math.sin(t * 1.6));
    racket.group.rotation.z = 0.1 * sway * Math.sin(t * 1.3);
    // 粒の位置は root の中の座標で計算する
    root.updateMatrixWorld(true);
    placeStream();
    placeOrbit();
    dots.flush();
  }

  function glow(mats, intensity) {
    for (const m of mats) {
      if (!m.emissive) continue;
      m.emissive.copy(color);
      m.emissiveIntensity = intensity;
    }
  }

  // 体からグリップへ流れる粒
  function placeStream() {
    body.localToWorld(from.set(0, eyeY, 0)); // 目の高さ。体の中心
    root.worldToLocal(from);
    racket.group.getWorldPosition(to); // グリップ（見えない手）
    root.worldToLocal(to);
    // 粒は体の中からではなく、体の端から出す
    v.subVectors(to, from);
    v.y = 0;
    const out = Math.min(PSY.from * GHOST.height, v.length() * 0.7);
    if (v.lengthSq() > 1e-6) from.addScaledVector(v.normalize(), out);
    for (let i = 0; i < PSY.dots; i++) {
      const u = (t * PSY.speed + i / PSY.dots) % 1;
      const rise = Math.sin(Math.PI * u);
      v.lerpVectors(from, to, u);
      v.y += 0.1 * rise + 0.025 * Math.sin(u * 11 + t * 7);
      dots.set(i, v, dotColor, rise * (0.55 + 0.45 * power), PSY.dot * (1 + 0.6 * power));
    }
  }

  // ラケットの頭のまわりを回る粒
  function placeOrbit() {
    const { cy, b } = racket.head;
    const r = b * 1.35;
    for (let i = 0; i < ORBIT; i++) {
      const angle = t * (3 + 3 * power) + (i * Math.PI) / 2;
      racket.group.localToWorld(v.set(Math.cos(angle) * r * 0.85, cy + Math.sin(angle) * r, 0));
      root.worldToLocal(v);
      dots.set(PSY.dots + i, v, dotColor, 0.6 + 0.4 * power, PSY.dot * (0.8 + 0.4 * power));
    }
  }

  return { update };
}

// ラケットにつける光。y はグリップからの位置。ラケットの拡大率で割って、size を m のままにする
function addGlow(racket, map, color, size, y) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.scale.setScalar(size / CONFIG.anim.racketScale);
  sprite.position.set(0, y, 0);
  racket.add(sprite);
  return sprite;
}

// 1つずつ大きさを変えられる count 個の粒。set で並べ、flush で GPU に送る
function createDots(map, count) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1));
  const mat = new THREE.PointsMaterial({
    map,
    size: 1,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('uniform float size;', 'uniform float size;\nattribute float aSize;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
  };
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const { position, color, aSize } = geo.attributes;
  return {
    points,
    // brightness は color に掛ける明るさ、size は大きさ（m）
    set(i, pos, c, brightness, size) {
      position.setXYZ(i, pos.x, pos.y, pos.z);
      color.setXYZ(i, c.r * brightness, c.g * brightness, c.b * brightness);
      aSize.setX(i, size);
    },
    flush() {
      position.needsUpdate = color.needsUpdate = aSize.needsUpdate = true;
    },
  };
}

// 光と粒に使う、ふちがぼけた丸の絵。全員で1枚を使い回す
let glowMap = null;
function glowTexture() {
  if (glowMap) return glowMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.25)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  glowMap = new THREE.CanvasTexture(canvas);
  return glowMap;
}
