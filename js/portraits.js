// キャラの顔写真と全身写真を作る。キャラ選び、VS の画面、点数板のアイコンに使う
import * as THREE from 'three';
import { createAvatar, CHARACTERS, STYLE, SHOW_POSE } from './avatar.js';
import { CONFIG } from './config.js';
import { modelTextures } from './mixamo.js';

// キャラのキーごとに { face, body }（どちらも画像の data URL）を返す。only にキーの配列を渡すと、そのキャラだけを作る。
// body は全身写真のポーズ。'show' はラケットを体の横で立てて顔にかからないようにする。'pose' は決めポーズ、
// オブジェクトならそのポーズ
export function makePortraits({ body = 'show', only = null } = {}) {
  const out = {};
  let r;
  try {
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    // 写真が作れなくてもゲームは遊べる
    return out;
  }
  r.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(1.5, 3, -4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const zero = new THREE.Vector3();
  const head = new THREE.Vector3();
  const front = new THREE.Vector3(0, 1.3, -3);
  for (const [key, c] of Object.entries(CHARACTERS)) {
    if (only && !only.includes(key)) continue;
    // 右利きで撮り、左利きは画面で左右反転して見せる。顔のシール（js/face.js）は貼らず、モデルの絵の顔で撮る
    const a = createAvatar({ ...c, hand: 'R' }, { face: false });
    scene.add(a.root);
    // ラケットを立てたポーズに落ち着かせてから、頭の高さを測る。構えのままだとかがんで頭が下がり、写真で顔の下が切れる
    a.holdPose(SHOW_POSE);
    for (let i = 0; i < 40; i++) a.update(1 / 60, { vel: zero, ball: front, rally: false, time: i / 60 });
    a.root.updateMatrixWorld(true);
    (a.headBone || a.bones.head).getWorldPosition(head);
    // 骨の入ったモデルは頭が小さめなので、手づくりの体とは別の高さにする。
    // faceDY は、頭の骨から顔の中心までの高さ（m）。モデルごとに違う
    const loaded = !!(c.mixamo || c.ghostModel);
    const hy = head.y + (loaded ? (c.faceDY ?? CONFIG.models.faceDY[key] ?? 0.17) : 0.15 * STYLE.head);
    // 顔写真。頭の大きいキャラは離れて撮る
    const far = c.faceFar ?? CONFIG.models.faceFar?.[key] ?? 1;
    // マイせんしゅ（c.custom）は、手づくりの体でも近くから撮って、ほかのキャラと顔の大きさをそろえる
    cam.position.set(
      loaded ? 0.1 * far : 0.18,
      hy + 0.04,
      loaded ? -1.05 * far : c.custom ? -0.75 * STYLE.head - 0.15 : -1.05 * STYLE.head - 0.35,
    );
    a.update(0.016, { vel: zero, ball: cam.position, rally: false, time: 0 });
    a.root.updateMatrixWorld(true);
    r.setSize(128, 128);
    cam.aspect = 1;
    cam.updateProjectionMatrix();
    cam.lookAt(0, hy - 0.02, 0);
    r.render(scene, cam);
    const face = r.domElement.toDataURL();
    // 全身写真
    r.setSize(270, 360);
    cam.aspect = 0.75;
    cam.updateProjectionMatrix();
    cam.position.set(0.7, 1.05, -4.4);
    cam.lookAt(0, 0.88, 0);
    if (body === 'pose') a.act('pose');
    else if (body === 'show' || typeof body === 'object') a.holdPose(body === 'show' ? SHOW_POSE : body);
    a.setFace('happy', 9);
    // ポーズが決まるまで進める
    for (let i = 0; i < 50; i++) a.update(1 / 60, { vel: zero, ball: cam.position, rally: false, time: i / 60 });
    a.root.updateMatrixWorld(true);
    r.render(scene, cam);
    out[key] = { face, body: r.domElement.toDataURL() };
    scene.remove(a.root);
    // 撮りおわったキャラのテクスチャを GPU から下ろす。全員分を載せたままだとメモリが足りなくなる。次に描くときは three.js が載せなおす
    if (c.mixamo || c.ghostModel) for (const t of modelTextures((c.mixamo || c.ghostModel).gltf)) t.dispose();
  }
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
