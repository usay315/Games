// 見た目づくり：コート、ネット、キャラクター、ボール
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, netHeight } from './ball.js';

const C = CONFIG.court;
const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });

export function createWorld(scene) {
  scene.background = new THREE.Color(0x9fd8ff);
  scene.fog = new THREE.Fog(0x9fd8ff, 45, 90);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6fae5f, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-8, 20, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 60 });
  scene.add(sun);

  // 地面と外側
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat(0x7cc96b));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(C.doublesWidth + 8, C.length + 12), mat(0x3fa36b));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.002;
  apron.receiveShadow = true;
  scene.add(apron);

  const surface = new THREE.Mesh(new THREE.PlaneGeometry(C.doublesWidth, C.length), mat(0x3b7fd9));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.004;
  surface.receiveShadow = true;
  scene.add(surface);

  // ライン
  const lineMat = mat(0xffffff, { roughness: 0.5 });
  const line = (x1, z1, x2, z2, w = 0.06) => {
    const len = Math.hypot(x2 - x1, z2 - z1) + w;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 === x2 ? w : len, x1 === x2 ? len : w), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, 0.008, (z1 + z2) / 2);
    m.receiveShadow = true;
    scene.add(m);
  };
  const DW = C.doublesWidth / 2, SL = C.serviceLine;
  line(-DW, HALF_L, DW, HALF_L, 0.1);
  line(-DW, -HALF_L, DW, -HALF_L, 0.1);
  for (const x of [-DW, DW, -HALF_W, HALF_W]) line(x, -HALF_L, x, HALF_L);
  line(-HALF_W, SL, HALF_W, SL);
  line(-HALF_W, -SL, HALF_W, -SL);
  line(0, -SL, 0, SL);
  line(0, HALF_L - 0.2, 0, HALF_L);
  line(0, -HALF_L, 0, -HALF_L + 0.2);

  // ネット
  const NW = DW + 0.914;
  const shape = new THREE.Shape();
  shape.moveTo(-NW, 0);
  for (let i = 0; i <= 20; i++) { const x = -NW + (2 * NW * i) / 20; shape.lineTo(x, netHeight(x)); }
  shape.lineTo(NW, 0);
  const net = new THREE.Mesh(new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({ color: 0x1d2a3a, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  scene.add(net);
  const tapePts = [];
  for (let i = 0; i <= 20; i++) { const x = -NW + (2 * NW * i) / 20; tapePts.push(new THREE.Vector3(x, netHeight(x), 0)); }
  const tape = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tapePts), 40, 0.035, 6), lineMat);
  tape.castShadow = true;
  scene.add(tape);
  for (const x of [-NW, NW]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, C.netPost + 0.05, 10), mat(0x2b3a4d));
    post.position.set(x, (C.netPost + 0.05) / 2, 0);
    post.castShadow = true;
    scene.add(post);
  }

  // まわりのフェンスと木（雰囲気づくり）
  const fenceMat = mat(0x6fb3e0);
  for (const [w, d, x, z] of [[C.doublesWidth + 8, 0.2, 0, -(C.length / 2 + 6)], [0.2, C.length + 12, -(C.doublesWidth / 2 + 4), 0], [0.2, C.length + 12, C.doublesWidth / 2 + 4, 0]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), fenceMat);
    f.position.set(x, 0.4, z);
    scene.add(f);
  }
  const trunk = mat(0x8a5a33), leaf = mat(0x3f9b4a);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (C.doublesWidth / 2 + 7 + (i % 3) * 2.2);
    const z = -18 + i * 2.8;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.4, 8), trunk);
    t.position.set(x, 0.7, z);
    const l = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (i % 3) * 0.3, 14, 10), leaf);
    l.position.set(x, 2.4, z);
    l.castShadow = true;
    scene.add(t, l);
  }
}

// まるっこいキャラクター。正面は -z 方向
export function createCharacter(color, accent) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 6, 14), mat(color));
  body.position.y = 0.92;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 22, 16), mat(0xffd9b8));
  head.position.y = 1.6;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(accent));
  cap.position.y = 1.64;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16, 1, false, 0, Math.PI), mat(accent));
  brim.position.set(0, 1.7, -0.28);
  brim.rotation.y = Math.PI / 2;
  const eyeMat = mat(0x222222, { roughness: 0.3 });
  for (const x of [-0.12, 0.12]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeMat);
    e.position.set(x, 1.6, -0.31);
    g.add(e);
  }
  const legs = [-0.14, 0.14].map((x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.55, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 8), mat(0x34495e));
    leg.position.y = -0.27;
    leg.castShadow = true;
    pivot.add(leg);
    g.add(pivot);
    return pivot;
  });

  // 腕とラケット（肩を中心に横に回してスイング）
  const arm = new THREE.Group();
  arm.position.set(0.3, 1.12, 0);
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.35, 4, 8), mat(0xffd9b8));
  upper.rotation.z = Math.PI / 2;
  upper.position.x = 0.22;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), mat(0x333333));
  handle.rotation.z = Math.PI / 2;
  handle.position.x = 0.55;
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 24), mat(accent));
  frame.position.x = 0.9;
  frame.rotation.y = Math.PI / 2;
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  strings.position.x = 0.9;
  strings.rotation.y = Math.PI / 2;
  arm.add(upper, handle, frame, strings);

  for (const m of [body, head, cap, brim, upper, frame]) m.castShadow = true;
  g.add(body, head, cap, brim, arm);
  return { group: g, arm, legs, body };
}

export function createBall(scene) {
  const r = CONFIG.physics.ballRadius;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(0xdfff3a, { roughness: 0.4, emissive: 0x334400 }));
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
