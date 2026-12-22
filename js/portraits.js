// キャラの顔写真・全身写真をつくる（キャラ選び・VS画面・点数板のアイコン用）
import * as THREE from 'three';
import { createAvatar, CHARACTERS, SHOW_POSE } from './avatar.js';
import { CONFIG } from './config.js';
import { modelTextures } from './mixamo.js';

// body：全身の絵（VS 画面）のポーズ。'show'＝ラケットを横で立てて見せる（顔にかからない）・'pose'＝決めポーズ・'ready'＝構え・{…}＝そのポーズ
export function makePortraits(style, { body = 'show', only = null } = {}) {
  const out = {};
  let r;
  try {
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch (e) {
    return out; // 写真が作れなくてもゲームは遊べる
  }
  r.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(1.5, 3, -4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const zero = new THREE.Vector3(), head = new THREE.Vector3(), front = new THREE.Vector3(0, 1.3, -3);
  for (const [key, c] of Object.entries(CHARACTERS)) {
    if (only && !only.includes(key)) continue;
    const a = createAvatar({ ...c, hand: 'R' }, style, { face: false }); // 右ききで撮る（左ききは画面で左右反転して見せる）。顔の シールは なし（もとの 絵の 顔）
    scene.add(a.root);
    // 先に立ちポーズ（ラケットを横で立てる）に落ち着かせてから、頭の高さを測る
    // （そのままだと、待つ構えで かがんで、頭が下がる → 顔の下が切れていた）
    a.holdPose(SHOW_POSE);
    for (let i = 0; i < 40; i++) a.update(1 / 60, { vel: zero, ball: front, rally: false, time: i / 60 });
    a.root.updateMatrixWorld(true);
    (a.headBone || a.bones.head).getWorldPosition(head);
    // 骨つきモデル（Tripo など）は頭が小さめ・顔の中心が首の骨から少し上
    const rig = (c.model && c.model.rig) || ((c.mixamo || c.ghostModel) && { faceDY: c.faceDY ?? CONFIG.models.faceDY[key] ?? 0.17 });
    const hy = rig ? head.y + (rig.faceDY ?? 0.17) : head.y + 0.15 * style.head; // faceDY：首の骨から顔の中心までの高さ（モデルごと）
    // 顔（こちらを見る）
    const far = c.faceFar ?? CONFIG.models.faceFar?.[key] ?? 1; // 頭の大きいキャラ（レックスなど）は、はなれて撮る
    // マイせんしゅ（c.custom）は 手づくりの 体でも 近くから（ほかの キャラの 顔の 写真と 大きさを そろえる）
    cam.position.set(rig ? 0.1 * far : 0.18, hy + 0.04, rig ? -1.05 * far : c.custom ? -0.75 * style.head - 0.15 : -1.05 * style.head - 0.35);
    a.update(0.016, { vel: zero, ball: cam.position, rally: false, time: 0 });
    a.root.updateMatrixWorld(true);
    r.setSize(128, 128);
    cam.aspect = 1; cam.updateProjectionMatrix();
    cam.lookAt(0, hy - 0.02, 0);
    r.render(scene, cam);
    const face = r.domElement.toDataURL();
    // 全身
    r.setSize(270, 360);
    cam.aspect = 0.75; cam.updateProjectionMatrix();
    cam.position.set(0.7, 1.05, -4.4);
    cam.lookAt(0, 0.88, 0);
    if (body === 'pose') a.act('pose');
    else if (body === 'show' || typeof body === 'object') a.holdPose(body === 'show' ? SHOW_POSE : body);
    a.setFace('happy', 9);
    for (let i = 0; i < 50; i++) a.update(1 / 60, { vel: zero, ball: cam.position, rally: false, time: i / 60 }); // ポーズまで すすめる（0.8秒）
    a.root.updateMatrixWorld(true);
    r.render(scene, cam);
    out[key] = { face, body: r.domElement.toDataURL() };
    scene.remove(a.root);
    // 撮りおわったキャラの絵は GPU からおろす（10人ぶん のせたままにしない。ゲームの画面では、出すときに のせなおす）
    if (c.mixamo || c.ghostModel) for (const t of modelTextures((c.mixamo || c.ghostModel).gltf)) t.dispose();
  }
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
