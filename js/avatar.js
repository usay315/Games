// キャラの体と動き。体を組み立て、毎フレームのポーズを決めて、骨と表情に反映する
//
// 動きはすべて、「手づくりの骨」（js/avatar/skeleton.js）の回転として計算する。描く体は3通りある。
//   骨入りのモデル（GLB）   手づくりの骨は描かず、その動きを js/mixamo.js がモデルの骨へ写す
//   おばけ                  骨のないモデルを胸の骨につける。腕の代わりに、ラケットが念力で浮く
//   手づくりの体            モデルがないとき。球や筒の部品を組み合わせて描く
// ポーズは右ききで書く。左ききは、体ごと左右を反転して描く。
//
// js/avatar/ のファイル
//   体    skeleton（体つきと骨）、body・head・outfit（手づくりの体）、face-texture（その顔）、racket、ghost、
//         materials（材質と部品）、merge-parts（部品をまとめて軽くする）
//   動き  poses・kime-poses（ポーズのデータ）、actions（動きの中身）、action-player（動きの再生）、
//         locomotion（待つ・走る）、quirks（待つ間のくせ）、pose-math（混ぜる・つなぐ・腕を伸ばす）
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createMixamoBody } from './mixamo.js';
import { createFeet } from './feet.js';
import { createFace } from './face.js';
import { createShoes } from './shoes.js';
import { createMyParts } from './myparts.js';
import { clamp } from './util.js';
import { featureOn } from './url-params.js';
import { createActionPlayer } from './avatar/action-player.js';
import { addBody } from './avatar/body.js';
import { createGhost } from './avatar/ghost.js';
import { addHeadParts, createHead, createTailSway } from './avatar/head.js';
import { KIME } from './avatar/kime-poses.js';
import { createLocomotion } from './avatar/locomotion.js';
import { toonMaterials } from './avatar/materials.js';
import { bakeParts, mergeParts } from './avatar/merge-parts.js';
import { addOutfit } from './avatar/outfit.js';
import { mixPose, reachIK } from './avatar/pose-math.js';
import { GROUND, victoryPose } from './avatar/poses.js';
import { QUIRK_ON, createIdle } from './avatar/quirks.js';
import { createRacket, createRacketShake } from './avatar/racket.js';
import { BONE_NAMES, STYLE, createSkeleton } from './avatar/skeleton.js';

export { drawScreenFace } from './avatar/face-texture.js';
export { POSE_LIB, SHOW_POSE } from './avatar/poses.js';
export { QUIRK_NAMES } from './avatar/quirks.js';
export { setRacketModel } from './avatar/racket.js';
export { STYLE };

const ANIM = CONFIG.anim;
const FEET = ANIM.feet;
// 足を地面に止める機能（js/feet.js）を使うか。CONFIG の on か、URL の ?vs=1 で有効になる（js/url-params.js）
const FEET_ON = featureOn(FEET);
// 足を地面に止めてよい動き。飛びこみ・サーブ・決めポーズなどは、足が動きのとおりに動く
const FEET_ACTS = new Set(['fore', 'back', 'split', 'quirk']);
// 頭でボールを追わない動き
const FREE_HEAD_ACTS = new Set(['dive', 'sad', 'cheer', 'pose', 'dance', 'quirk']);
const LEGS = [
  ['rUL', 'rLL', 'rF'],
  ['lUL', 'lLL', 'lF'],
];
const FOOT_BONES = ['rF', 'lF'];
// 飛びこみで地面に合わせるときの、頭の半径（m）
const HEAD_RADIUS = 0.12 * STYLE.head;

// キャラを1人作る。p はキャラの情報（js/characters.js の項目に、読みこんだモデルと利き手 hand を足したもの）。
// opts は確認用のページや顔写真で使う。feet は足を地面に止めるか（省略すると FEET_ON）、face: false で顔のシールなし
export function createAvatar(p, opts = {}) {
  // 利き手。左ききは -1 で、体ごと左右を反転する。ラケットは左手になり、動きも左右が逆になる
  const hand = p.hand === 'L' ? -1 : 1;
  const isGhost = p.body === 'ghost';

  // ---------- 組み立て ----------

  const { outline } = toonMaterials();
  const root = new THREE.Group();
  // 向き（y）を最初に回す順番。傾き（x は前後、z は左右）は、体から見た方向にかかる
  root.rotation.order = 'YXZ';
  const rig = createSkeleton(root, p);
  const { bones, bindPos } = rig;
  const hipsY = bones.hips.position.y;
  if (!p.mixamo) addBody(root, p, rig);
  const headParts = createHead(p, bones, !p.mixamo && !isGhost);
  const tail = p.mixamo ? null : addHeadParts(p, headParts);
  if (!p.mixamo) addOutfit(p, bones, headParts);
  const racket = createRacket(p, bones.rH);
  // 手づくりの体は部品が多いので、体に取りこむか、まとめて、描画の回数を減らす
  if (!p.mixamo) {
    bakeParts(root, outline, new Set([racket.group, tail]));
    mergeParts(root, racket.group);
  }
  const ghost = isGhost ? createGhost(p, { root, chest: bones.chest, chestY: bindPos.chest.y, racket }) : null;

  // 骨入りのモデル。手づくりの骨の動きをモデルの骨へ写し、ラケットはモデルの右手に持たせる
  const model = p.mixamo
    ? createMixamoBody(p.mixamo, root, bones, {
        height: CONFIG.models.charHeight * (p.height || 1),
        blend: CONFIG.models.charBlend,
        grip: CONFIG.models.grip,
        look: p.modelId,
      })
    : null;
  if (model) model.holdRacket(racket.group);
  const feet = (opts.feet ?? FEET_ON) && model ? createFeet(model, root) : null; // 足を地面に止める
  const faceDecal = opts.face !== false && model ? createFace(p.mixamo, model) : null; // 表情のシール
  // マイせんしゅのパーツ。先に読みこんだ（js/game/my-player.js）パーツだけがつく
  if (model && p.myParts) createMyParts(model.holder, CONFIG.my.bodies[p.myBody])?.set(p.myParts);
  // 靴のはきかえ（js/shoes.js）。最初にギアの靴をはくときに作る。null なら、はきかえられないキャラ
  let shoes;

  // ---------- 動きの状態 ----------

  // ラケットの元の拡大率。モデルの手の骨につけると、骨の拡大率に合わせて変わる。ギアの size は、この値に掛ける
  const racketScale = racket.group.scale.x;
  const racketShake = createRacketShake(racket.group);
  // 体の大きさ（setSize で変える）
  let size = 1;
  // 跳んでからの秒数（0.6 で着地し、0.8 で元の形に戻る）と、高さ（m）
  let jumpT = 9;
  let jumpH = 0;
  const startJump = (height) => {
    jumpT = 0;
    jumpH = height;
  };
  // サーブを打つ前の立ち方の強さ（0〜1）
  let serveW = 0;
  const actions = createActionPlayer({
    p,
    hand,
    root,
    sweetSpot: racket.sweetSpot,
    onJump: startJump,
    onHit() {
      // 打った瞬間の表情
      if (faceDecal && !actions.act.def.face) setFace('effort', CONFIG.face.hitT);
    },
  });
  const isSwinging = () => !!actions.act?.def.pre;
  const canPlantFeet = () => !actions.act || FEET_ACTS.has(actions.act.name);
  const locomotion = createLocomotion({ root, hand, planted: !!feet, runU: model?.runU });
  const { loco } = locomotion;
  const idle = QUIRK_ON ? createIdle(p, actions) : null;
  // 必殺ショットの決めポーズ
  const kime = KIME[p.modelId] || { face: 'happy', pose: victoryPose(p)[1] };
  const swayTail = tail ? createTailSway({ tail, head: headParts.head, root, hand }) : null;

  // ---------- 頭と体の傾き ----------

  // 頭の向き。少し遅れてボールを追う。w は追う強さ（0〜1）。gaze は目から見たボールの位置
  const look = { yaw: 0, up: 0, w: 0 };
  const gaze = new THREE.Vector3();

  // 頭と目でボールを追う。左右は lookYaw、上下は lookUp まで。左右は頭が6割、首が4割を受け持つ
  function lookAtBall(pose, dt, ball) {
    root.updateMatrixWorld();
    gaze.copy(ball);
    root.worldToLocal(gaze);
    gaze.y -= 1.6; // 目の高さ（m）
    const k = 1 - Math.exp(-dt * ANIM.lookSpeed);
    const follow = FREE_HEAD_ACTS.has(actions.act?.name) ? 0 : 1;
    look.yaw += (clamp(Math.atan2(gaze.x, -gaze.z), -ANIM.lookYaw, ANIM.lookYaw) - look.yaw) * k;
    look.up += (clamp(Math.atan2(gaze.y, Math.hypot(gaze.x, gaze.z)), -ANIM.lookUp, ANIM.lookUp) - look.up) * k;
    look.w += (follow - look.w) * k;
    const { head, neck } = pose;
    pose.head = [head[0] + look.up * look.w, head[1] - look.yaw * 0.6 * look.w, head[2]];
    pose.neck = [neck[0], neck[1] - look.yaw * 0.4 * look.w, neck[2]];
  }

  // 踏みこむ向きと長さ
  const lungeV = new THREE.Vector3();
  // 遠いボールには体ごと踏みこんで前へかがみ、低いボールではひざを曲げる。腕を伸ばす強さに合わせる。踏みこむ長さ（m）を返す
  function lungeToBall(pose) {
    const { act } = actions;
    const reach = act?.reach || 0;
    if (reach <= 0) return 0;
    const dx = act.aim.x - root.position.x;
    const dz = act.aim.z - root.position.z;
    const distance = Math.hypot(dx, dz);
    const lunge = clamp(distance - ANIM.lungeReach * (p.height || 1), 0, ANIM.lungeMax) * reach;
    if (distance > 1e-3) lungeV.set((dx / distance) * lunge, 0, (dz / distance) * lunge);
    pose.spine = [pose.spine[0] - 0.5 * lunge, pose.spine[1], pose.spine[2]];
    pose.hipY -= clamp((0.9 - act.aim.y) * 0.2, 0, 0.12) * reach + 0.15 * lunge;
    return lunge;
  }

  // 体の傾き。vx・vz は前のフレームの速度、side・forward は体から見た左右と前後の加速をならした値、
  // roll は左右の傾き、pitch は前後の傾き、brake は急に止まるときに踏んばる強さ（0〜1）
  const lean = { vx: 0, vz: 0, side: 0, forward: 0, roll: 0, pitch: 0, brake: 0 };
  // 加速に合わせて体を傾ける。飛びこみの間は傾けない
  function updateLean(dt, vel, speed) {
    if (!(dt > 0)) return;
    const { act } = actions;
    const c = Math.cos(root.rotation.y);
    const s = Math.sin(root.rotation.y);
    const ax = (vel.x - lean.vx) / dt;
    const az = (vel.z - lean.vz) / dt;
    lean.vx = vel.x;
    lean.vz = vel.z;
    const follow = Math.min(1, dt * ANIM.bankSpeed);
    lean.side += (c * ax - s * az - lean.side) * Math.min(1, dt * 12);
    const roll = act?.name === 'dive' ? 0 : clamp(-lean.side * ANIM.bankK, -ANIM.bankMax, ANIM.bankMax);
    lean.roll += (roll - lean.roll) * follow;
    if (!feet) return;
    // 足を地面に止めるときは、前後にも倒す。走りだしは前へ、止まるときは後ろへ。急に止まるときは腰を下げて踏んばる
    lean.forward += (s * ax + c * az - lean.forward) * Math.min(1, dt * 12);
    const pitch = canPlantFeet() ? clamp(lean.forward * FEET.leanK, -FEET.leanMax, FEET.leanMax) : 0;
    lean.pitch += (pitch - lean.pitch) * follow;
    // 減速の強さ（m/s²）
    const slowing = speed > 0.5 ? -(vel.x * ax + vel.z * az) / speed : 0;
    const braking = slowing > FEET.brake;
    lean.brake += ((braking && !act ? 1 : 0) - lean.brake) * Math.min(1, dt / (braking ? 0.06 : 0.25));
  }

  // ---------- 飛びこみとジャンプ ----------

  const point = new THREE.Vector3();
  // 飛びこみ。pose.pv の分だけ、倒れてずれた腰を元の位置へ戻す。
  // 次に、体の一番低い所を地面に合わせ、pose.air だけ浮かせる
  function layOnGround({ pv, gnd, air }) {
    if (pv <= 0.001 && gnd <= 0.001) return;
    root.updateMatrixWorld(true);
    // 足もとの高さ。体を倒しても変わらないので、地面の高さとして使う
    const groundY = root.matrixWorld.elements[13];
    bones.hips.getWorldPosition(point);
    root.position.x += (root.position.x - point.x) * pv;
    root.position.z += (root.position.z - point.z) * pv;
    let lowest = Infinity;
    for (const [name, depth] of GROUND) {
      bones[name].getWorldPosition(point);
      lowest = Math.min(lowest, point.y - depth * size);
    }
    for (const name of FOOT_BONES) {
      bones[name].getWorldPosition(point);
      lowest = Math.min(lowest, point.y - bindPos.rF.y * size);
    }
    // 頭の中心は、骨の少し上にある
    bones.head.localToWorld(point.set(0, HEAD_RADIUS, 0));
    lowest = Math.min(lowest, point.y - HEAD_RADIUS * size);
    root.position.y += gnd * (groundY - lowest + air * size);
  }

  const inAir = () => jumpT < 0.6 && jumpH > 0;
  // 跳んでいる間は、ひざを曲げて足をたたむ
  function tuckLegs(pose) {
    const k = Math.sin(Math.PI * clamp(jumpT / 0.6, 0, 1)) * clamp(jumpH / 0.4, 0.5, 1);
    for (const [thigh, shin, foot] of LEGS) {
      pose[thigh] = [pose[thigh][0] + 0.45 * k, pose[thigh][1], pose[thigh][2]];
      pose[shin] = [pose[shin][0] - 0.9 * k, pose[shin][1], pose[shin][2]];
      pose[foot] = [pose[foot][0] + 0.35 * k, pose[foot][1], pose[foot][2]];
    }
  }
  // 跳んだ高さを足す。跳び上がりで縦に伸び、着地で沈む
  function applyJump(dt) {
    if (jumpT >= 0.8) return;
    jumpT += dt / (CONFIG.physics.timeK || 1);
    if (jumpT < 0.6) {
      root.position.y += size * jumpH * (jumpT < 0.1 ? jumpT / 0.1 : Math.max(0, 1 - ((jumpT - 0.1) / 0.5) ** 2));
      if (jumpT < 0.2) root.scale.set(0.96 * hand * size, 1.07 * size, 0.96 * size);
      return;
    }
    const k = 1 - (jumpT - 0.6) / 0.2;
    root.scale.set((1 + 0.06 * k) * hand * size, (1 - 0.1 * k) * size, (1 + 0.06 * k) * size);
    bones.hips.position.y -= 0.07 * k;
  }

  // ---------- 腕 ----------

  // IK で動かす腕の骨（肩・ひじ・手首）。骨入りのモデルなら、モデルの骨を使う
  const racketArm = model?.armChain || [bones.rUA, bones.rLA, bones.rH];
  const racketArmSaved = racketArm.map(() => new THREE.Quaternion());
  // ラケットの芯を持っていく位置と、このフレームで腕を伸ばした強さ。リプレイにも記録する
  const racketTo = new THREE.Vector3();
  let racketW = 0;
  // ラケットを持たない腕と、ラケットののどに手を添える強さ
  const offArm = model?.offChain || [bones.lUA, bones.lLA, bones.lH];
  const offHand = model?.offEff || bones.lH;
  const offArmSaved = offArm.map(() => new THREE.Quaternion());
  const throatPos = new THREE.Vector3();
  let offW = 0;

  // 腕を伸ばす。ball は、サーブを打つまで手で持つボールの位置
  function updateArms(dt, ball, kimeW) {
    const { act } = actions;
    // ラケットの芯を通り道（RACKET_PATH）に乗せ、当たる瞬間はボールの位置へ合わせる
    racketW = 0;
    if (act?.def.racketPath) {
      root.updateMatrixWorld(true);
      // 決めポーズの間は、腕をボールへ伸ばさない
      racketW = actions.racketTarget(racketTo) * (1 - kimeW);
      if (racketW > 0) reachIK(racketArm, racket.sweetSpot, racketTo, racketW, racketArmSaved);
    }
    // 待つ構えでは、ラケットを持たない手をのどに添える。横歩きと 'split' の間も添えたままにする
    const want = !act || act.name === 'split' ? ANIM.offHand * (1 - loco.run) * (1 - serveW) : 0;
    offW += (want - offW) * (dt > 0 ? Math.min(1, dt / 0.1) : 1);
    if (offW > 0.01) {
      root.updateMatrixWorld(true);
      reachIK(offArm, offHand, racket.throat.getWorldPosition(throatPos), offW, offArmSaved);
    }
    // サーブを打つまでは、ラケットを持たない手でボールを持つ
    if (serveW > 0.01 && !act) {
      root.updateMatrixWorld(true);
      reachIK(offArm, offHand, ball, serveW, offArmSaved);
    }
  }

  // ---------- 表情・まばたき・目線 ----------

  const cssOf = (hex) => `#${new THREE.Color(hex).getHexString()}`;
  // 顔の絵（js/avatar/face-texture.js）に渡す状態
  const face = {
    expr: 'normal',
    blink: false,
    gx: 0,
    gy: 0,
    eye: cssOf(p.eye),
    skinCss: cssOf(p.faceSkin ?? p.skin),
    eyeScale: STYLE.eye,
    eyeShape: p.eyeShape || 'normal',
    grin: p.grin,
    boldBrow: p.boldBrow,
    style: p.face,
  };
  let drawnFace = '';
  // setFace で変えた表情と、残りの秒数
  let faceOverride = null;
  let faceTimer = 0;
  // 次のまばたきまでと、目を閉じている残りの秒数。blinkForce は確認用の固定で、null なら自動
  let blinkT = 2;
  let blinkOn = 0;
  let blinkForce = null;

  function setFace(expr, seconds = 1) {
    faceOverride = expr;
    faceTimer = seconds;
  }

  // 動きに決まった表情。サーブとスマッシュは、打ってから変える
  function actionFace() {
    const { act } = actions;
    const waiting = (act?.name === 'serve' || act?.name === 'smash') && !act.hitAt;
    return waiting ? null : act?.def.face;
  }

  function updateFace(dt, rally, kimeW) {
    if (faceTimer > 0) faceTimer -= dt;
    else faceOverride = null;
    face.expr = actionFace() || faceOverride || (rally ? 'focus' : 'normal');
    if (kimeW > 0.4) face.expr = kime.face;
    blinkT -= dt;
    if (blinkT <= 0) {
      blinkOn = 0.12;
      blinkT = 2 + Math.random() * 3;
    }
    blinkOn -= dt;
    face.blink = blinkForce ?? blinkOn > 0;
    if (faceDecal) {
      // シールを切りかえる。色ちがい「ダーク」の光る目は、目を閉じている間は隠す
      faceDecal.set(face.expr, face.blink);
      for (const o of model.headBone?.children ?? []) if (o.userData.faceEye) o.visible = !faceDecal.eyesShut;
    }
    face.gx = Math.round(clamp(-gaze.x / 4, -1, 1) * 4) / 4;
    face.gy = Math.round(clamp(-gaze.y / 3, -1, 1) * 4) / 4;
    const key = `${face.expr}|${face.blink}|${face.gx}|${face.gy}`;
    if (key === drawnFace) return;
    drawnFace = key;
    headParts.face.draw(face);
  }

  // ---------- 骨入りのモデル ----------

  let lastYaw = 0;
  // 手づくりの骨の動きをモデルの骨へ写し、足を地面に止める。groundY は地面の高さ
  function updateModel(dt, vel, groundY, air, kimeW) {
    model.update(dt, {
      run: loco.run,
      back: loco.back,
      speed: loco.speed,
      step: loco.step,
      act: actions.act?.name,
      hipY: bones.hips.position.y - hipsY,
      ts: loco.timeScale,
      hipClip: feet ? loco.run : 0,
      // 決めポーズの間は、走る動きを弱めて、脚も手づくりの骨に合わせる
      kw: kimeW,
    });
    if (feet) {
      // キャラ選びで体を回している間（毎秒3ラジアンより速い）は、足を止めない
      const turn = root.rotation.y - lastYaw;
      const spinning = dt > 0 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / dt > 3;
      feet.update(dt, {
        vel,
        run: loco.run,
        on: canPlantFeet() && !spinning && kimeW < 0.5,
        air: inAir() || air > 0.01,
        ground: groundY,
        size,
        speed: loco.speed * size,
      });
    }
    lastYaw = root.rotation.y;
  }

  // ---------- リプレイの記録 ----------

  // 記録の並び。root の位置と回転、腰の高さ（7個）、骨の回転、腕を伸ばした先と強さ（4個）、
  // ラケットを持たない手を添えた強さ（1個）、足の位置
  const SNAP_BONES = 7;
  const SNAP_ARM = SNAP_BONES + BONE_NAMES.length * 3;
  const SNAP_OFF = SNAP_ARM + 4;
  const SNAP_FEET = SNAP_OFF + 1;

  // いまの姿勢を記録する。モデルの骨は記録しないので、腕を伸ばした先と強さを残す
  function snapshot() {
    const { position, rotation } = root;
    const a = new Float32Array(SNAP_FEET + (feet ? feet.SNAP : 0));
    a.set([position.x, position.y, position.z, rotation.x, rotation.y, rotation.z, bones.hips.position.y]);
    BONE_NAMES.forEach((name, i) => {
      const r = bones[name].rotation;
      a[SNAP_BONES + i * 3] = r.x;
      a[SNAP_BONES + i * 3 + 1] = r.y;
      a[SNAP_BONES + i * 3 + 2] = r.z;
    });
    if (racketW > 0) a.set([racketTo.x, racketTo.y, racketTo.z, racketW], SNAP_ARM);
    a[SNAP_OFF] = offW;
    if (feet) feet.snapshot(a, SNAP_FEET);
    return a;
  }

  // snapshot() で記録した姿勢にする
  function apply(a) {
    root.position.set(a[0], a[1], a[2]);
    root.rotation.set(a[3], a[4], a[5]);
    bones.hips.position.y = a[6];
    BONE_NAMES.forEach((name, i) => {
      const k = SNAP_BONES + i * 3;
      bones[name].rotation.set(a[k], a[k + 1], a[k + 2]);
    });
    if (model) {
      // リプレイでは、走る動きも手づくりの骨から写す
      model.update(0, { full: true, hipY: a[6] - hipsY });
      if (a[SNAP_ARM + 3] > 0) {
        root.updateMatrixWorld(true);
        point.fromArray(a, SNAP_ARM);
        reachIK(racketArm, racket.sweetSpot, point, a[SNAP_ARM + 3], racketArmSaved);
      }
      if (a[SNAP_OFF] > 0.01) {
        root.updateMatrixWorld(true);
        reachIK(offArm, offHand, racket.throat.getWorldPosition(throatPos), a[SNAP_OFF], offArmSaved);
      }
      if (feet && a.length >= SNAP_FEET + feet.SNAP) feet.apply(a, SNAP_FEET, size);
    }
    ghost?.psyUpdate(0, isSwinging());
  }

  // ---------- 毎フレーム ----------

  // info の中身は次のとおり。
  //   vel      移動の速度（m/s）
  //   ball     目で追う位置（ワールド座標）。ふつうはボール。serving の間は、手で持つ位置にもなる
  //   rally    ラリー中か
  //   time     時計（秒）
  //   serving  サーブを打つ前か
  //   idle     待つ間のくせをしてよいか
  //   kime     必殺ショットの決めポーズの割合（0〜1）
  function update(dt, info) {
    const kimeW = info.kime || 0;
    const speed = Math.hypot(info.vel.x, info.vel.z);
    // 地面の高さ。ジャンプと飛びこみの高さは、このあとで足す
    const groundY = root.position.y;
    racketShake.update(dt);
    idle?.update(dt, info);
    serveW += ((info.serving ? 1 : 0) - serveW) * (dt > 0 ? Math.min(1, dt / 0.15) : 1);
    ghost?.float(dt, speed);

    // ポーズを決めて、骨を回す
    const pose = actions.advance(locomotion.pose(dt, info, size, serveW), dt);
    const lunge = lungeToBall(pose);
    lookAtBall(pose, dt, info.ball);
    idle?.breathe(pose, dt, info);
    if (inAir()) tuckLegs(pose);
    // 決めポーズを重ねる。頭の向きや台座の揺れより後に行い、決めポーズを優先する
    if (kimeW > 0.001) Object.assign(pose, mixPose(pose, kime.pose, kimeW));
    for (const name of BONE_NAMES) bones[name].rotation.set(pose[name][0], pose[name][1], pose[name][2]);
    bones.hips.position.y = hipsY + pose.hipY;

    // 体ごとの傾きと位置
    updateLean(dt, info.vel, speed);
    root.rotation.z = -(actions.act?.def.side || 1) * 1.25 * pose.roll + lean.roll;
    if (feet) {
      root.rotation.x = lean.pitch;
      bones.hips.position.y -= FEET.brakeDip * lean.brake;
    }
    root.scale.set(hand * size, size, size);
    layOnGround(pose);
    if (lunge > 0) root.position.add(lungeV);
    applyJump(dt);

    if (model) updateModel(dt, info.vel, groundY, pose.air, kimeW);
    updateArms(dt, info.ball, kimeW);
    ghost?.psyUpdate(dt, isSwinging());
    updateFace(dt, info.rally, kimeW);
    swayTail?.(dt);
  }

  headParts.face.draw(face);
  return {
    root,
    bones,
    // 顔写真などで使う、モデルの頭の骨。手づくりの体では null
    headBone: model ? model.headBone : null,
    update,

    // 動きを始める。name は 'fore'、'back'、'serve'、'smash'、'dive'、'cheer'、'sad'、'split'（相手が打った瞬間の小さな跳ね）、
    // 'pose'（決めポーズ）、'dance'（止めるまでくり返す）。
    // o.lane は打つ方向（-1 左、0 中央、1 右）、o.volley はボレーの小さな振り、
    // o.side と o.dur は飛びこみの向き（1 が右）と、起き上がるまでの時間（秒）
    act: actions.start,
    // いまの動きの名前。なければ null
    actName: () => (actions.act ? actions.act.name : null),
    // 先読み（js/game/swing-timing.js が毎フレーム呼ぶ）、打った知らせ、当たるまでと打ってからの秒数
    expect: actions.expect,
    hit: actions.hit,
    contactIn: actions.contactIn,
    sinceHit: actions.sinceHit,
    // ポーズを1つ、止めて見せる
    holdPose: actions.hold,
    // くせを1つ始める。確認用のページで使う
    quirk: actions.playQuirk,
    // ジャンプ。h は高さ（m）で、0.6秒で着地する。うちゅうコートでは、jumpK で高く、timeK でゆっくりになる
    jump: (h = 0.5) => startJump(h * (CONFIG.physics.jumpK || 1)),
    // seconds 秒の間だけ表情を変える。動きのほうに表情が決まっているときは、そちらを使う
    setFace,
    // 動作確認用。true は目を閉じる、false は開く、null は自動
    forceBlink(on) {
      blinkForce = on;
    },

    // ラケットの芯の位置（ワールド座標）。打った瞬間、ボールの絵をここへ寄せる
    racketCenter: (out) => racket.sweetSpot.getWorldPosition(out),
    // ラケットののどと先の位置（ワールド座標）。光の帯に使う
    racketEnds(throat, tip) {
      racket.throat.getWorldPosition(throat);
      racket.tip.getWorldPosition(tip);
    },
    // ラケットを震わせる。angle は一番しなる角度（ラジアン）。おばけは念力で動かすので使わない
    flex(angle) {
      if (!isGhost && angle > 0) racketShake.start(angle);
    },
    // ギアの見た目をつける。gear は { racket, shoes }（それぞれ CONFIG.gear の1項目）か null。
    // ラケットは色と大きさが変わり、靴ははきかえる。返す Promise は、靴を読みこんではき終わると終わる
    setGear(gear) {
      for (const m of racket.tint) m.color.set(gear?.racket?.color ?? p.racket ?? 0xffffff);
      racket.group.scale.setScalar(racketScale * (gear?.racket?.size ?? 1));
      const pair = gear?.shoes?.deco ? gear.shoes : null;
      if (ghost) return ghost.setShoes(pair);
      if (shoes === undefined && pair) shoes = model ? createShoes(model.holder) : null;
      return shoes?.set(pair) || Promise.resolve();
    },
    // 体の大きさ（「きょだい」の色ちがいなど）。root ごと拡大するので、ラケットの芯や腕を伸ばす計算も合う
    setSize(k = 1) {
      size = k;
      root.scale.set(hand * k, k, k);
    },
    // 足を置いた位置を忘れる。キャラの位置を飛ばしたときに呼ぶ
    resetFeet() {
      feet?.reset();
    },

    // リプレイ用に、いまの姿勢を記録する・記録した姿勢にする
    snapshot,
    apply,
  };
}
