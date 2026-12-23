// 骨と動きの入ったモデル（Tripo の自動の骨入れ＝Mixamo 形式の骨）を、ゲームのキャラとして動かす
// ・待つ・走るは、モデルについてきた動き（AnimationMixer。idle・run を走る速さでまぜる）
// ・テニスのスイング・飛びこみ・ガッツポーズなどは、いままでの手づくりの骨（avatar.js）のポーズを、
//   骨ごとの「向き」としてこのモデルの骨に写す（リターゲット）。上半身だけ・全身を、重みで切りかえる
// ・手づくりの骨は見えない「動きの元」として残る（リプレイの記録もそのまま）
import * as THREE from 'three';
import { bodyMaterial } from './look.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// 骨の名前は「mixamorig:Hips」「mixamorigHips」などがあるので、頭の部分は無視して比べる
const core = (n) => String(n).replace(/^mixamorig\d*[:_]?/i, '');

// Mixamo の骨 → 手づくりの骨（avatar.js の DEF）
const MAP = {
  Hips: 'hips',
  Spine: 'spine',
  Spine1: 'chest',
  Spine2: 'chest',
  Neck: 'neck',
  Head: 'head',
  RightArm: 'rUA',
  RightForeArm: 'rLA',
  RightHand: 'rH',
  LeftArm: 'lUA',
  LeftForeArm: 'lLA',
  LeftHand: 'lH',
  RightUpLeg: 'rUL',
  RightLeg: 'rLL',
  RightFoot: 'rF',
  LeftUpLeg: 'lUL',
  LeftLeg: 'lLL',
  LeftFoot: 'lF',
};
// どの重みで手づくりのポーズにするか：body＝いつも、arm＝腕、leg＝脚（ほか＝指など。モデルの動きのまま）
const GROUP = {
  Hips: 'body',
  Spine: 'body',
  Spine1: 'body',
  Spine2: 'body',
  Neck: 'body',
  Head: 'body',
  RightShoulder: 'arm',
  RightArm: 'arm',
  RightForeArm: 'arm',
  RightHand: 'arm',
  LeftShoulder: 'arm',
  LeftArm: 'arm',
  LeftForeArm: 'arm',
  LeftHand: 'arm',
  RightUpLeg: 'leg',
  RightLeg: 'leg',
  RightFoot: 'leg',
  LeftUpLeg: 'leg',
  LeftLeg: 'leg',
  LeftFoot: 'leg',
};
// 休みの姿勢をそろえる骨：手づくりの骨の休みは「腕も脚もまっすぐ下」。モデルは T ポーズなので、骨→子の向きを下に向ける
const CALIB = [
  ['RightArm', 'RightForeArm'],
  ['RightForeArm', 'RightHand'],
  ['LeftArm', 'LeftForeArm'],
  ['LeftForeArm', 'LeftHand'],
  ['RightUpLeg', 'RightLeg'],
  ['RightLeg', 'RightFoot'],
  ['LeftUpLeg', 'LeftLeg'],
  ['LeftLeg', 'LeftFoot'],
];
// 全身を手づくりのポーズにする動き（ほかの動き＝スイングは上半身だけ。止まっているときは全身）
const FULL = new Set(['dive', 'cheer', 'sad', 'pose', 'dance', 'split', 'serve', 'smash']);
const RUN_CYCLE = 1.58; // run の動きの、1秒あたりの周回数（左右1歩ずつで1周。モデルの動きを調べた値）

// モデルの絵（テクスチャ）をぜんぶ集める。画面に出ていないキャラの絵を GPU からおろすのに使う
// （dispose しても、また描くときに three.js が のせなおす。10人ぶん のせたままだと iPad のメモリをこえる）
export function modelTextures(gltf) {
  const out = new Set();
  gltf?.scene?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v?.isTexture) out.add(v);
  });
  for (const t of [gltf?.userData?.face?.tex, gltf?.userData?.face?.ntex]) if (t) out.add(t); // 顔の シールの 絵・向きの 絵（js/face.js）
  return out;
}

// model：{ gltf, info }（js/assets.js の loadModel）。root：キャラの根っこ。bones：手づくりの骨
export function createMixamoBody(model, root, bones, { height, blend = 0.2, grip = null, look = '' } = {}) {
  const { gltf, info } = model;
  const scene = cloneSkinned(gltf.scene);
  const holder = new THREE.Group();
  holder.name = 'mixamo';
  holder.rotation.y = Math.PI; // モデルの正面 +Z（glTF の決まり）→ ゲームのキャラの正面 -Z
  holder.scale.setScalar(height / (info.height || 1));
  holder.add(scene);
  root.add(holder);

  // 材質：光の計算が軽い Lambert（色と凹凸の絵だけ）。ジャケットの内がわも見えるので両面
  //   VS-5（?vs=1）：つやと ふちの 光の ある Phong（js/look.js。look：modelId）
  const mats = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (!mats.has(m)) {
      mats.set(m, bodyMaterial({ map: m.map || null, normalMap: m.normalMap || null, side: THREE.DoubleSide }, look));
    }
    o.material = mats.get(m);
    o.castShadow = true;
    o.frustumCulled = false; // 骨で動くので、元の形の箱で見えない判定をしない
  });

  // 骨
  const B = {};
  const order = [];
  scene.traverse((o) => {
    if (o.isBone) {
      B[core(o.name)] = o;
      order.push(o);
    }
  }); // 親が先に来る順
  const hips = B.Hips;
  if (!hips) throw new Error('Mixamo 形式の骨（Hips）がない');

  // キャラの根っこから見た向き・位置
  const rootQi = new THREE.Quaternion();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const rq = (o, out = new THREE.Quaternion()) => {
    o.matrixWorld.decompose(_p, out, _s);
    return out.premultiply(rootQi);
  };
  const rpos = (o) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  root.updateMatrixWorld(true);
  root.matrixWorld.decompose(_p, rootQi, _s);
  rootQi.invert();

  // 休みの姿勢をそろえる（腕・脚をまっすぐ下へ）
  const down = new THREE.Vector3(0, -1, 0);
  for (const [a, b] of CALIB) {
    if (!B[a] || !B[b]) continue;
    root.updateMatrixWorld(true);
    const dir = rpos(B[b]).sub(rpos(B[a])).normalize();
    const target = new THREE.Quaternion().setFromUnitVectors(dir, down).multiply(rq(B[a]));
    B[a].quaternion.copy(rq(B[a].parent).invert().multiply(target));
  }
  root.updateMatrixWorld(true);
  const rest = new Map();
  const restRQ = new Map();
  for (const b of order) {
    rest.set(b, b.quaternion.clone());
    restRQ.set(b, rq(b));
  }
  const baseQ = rq(hips.parent); // Hips の親（Armature）：動かない
  const hipsRest = hips.position.clone();
  // 脚の長さ：手づくりの骨（太もも・すね 0.41 m ずつ）とのちがい。腰を下げる量（hipY）を、この割合で写す（足が地面にうまったり、うかんだりしないように）
  const legLen =
    B.RightUpLeg && B.RightLeg && B.RightFoot
      ? rpos(B.RightUpLeg).distanceTo(rpos(B.RightLeg)) + rpos(B.RightLeg).distanceTo(rpos(B.RightFoot))
      : 0.82;
  const legK = THREE.MathUtils.clamp(legLen / 0.82, 0.6, 1.4);
  // 足を 地面に 止める（VS-2・js/feet.js）：立った ときの 足首・つま先の 高さ（根っこの 中）と、足首 → つま先 の 下がる 角度
  const ref = (() => {
    const f = B.LeftFoot;
    const t = B.LeftToeBase;
    if (!f) return { ankle: 0.09, toe: 0.03, footEl: -0.4 };
    const a = rpos(f);
    const b = t ? rpos(t) : a.clone().add(new THREE.Vector3(0, -0.06, -0.12));
    return { ankle: a.y, toe: b.y, footEl: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) };
  })();
  // 根っこの「上へ 1m」が、Hips の親の中ではどれだけか
  const upLocal = new THREE.Vector3(0, 1, 0).applyMatrix3(
    new THREE.Matrix3().setFromMatrix4(hips.parent.matrixWorld.clone().invert().multiply(root.matrixWorld)),
  );

  // ラケットの にぎり方（CONFIG.models.grip）：手の 形から、指の 向き f・人さし指の 側 a・手の甲の 向き u・手のひらの 向き n を 出す（手の骨の 中で）
  //   グリップは 手のひらを ななめに 横切って（f から a へ tilt 度）、まげた 指の 中に。ラケットの 向きを あまり かえない ように、その ぶん 手首を 小指の 側へ まげる
  const GR = (() => {
    const RH = B.RightHand;
    const ks = ['Index1', 'Middle1', 'Ring1', 'Pinky1'].map((n) => B[`RightHand${n}`]);
    if (!grip || !RH || ks.some((b) => !b)) return null;
    root.updateMatrixWorld(true);
    const toHand = (o) => RH.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const K = ks.reduce((v, b) => v.add(toHand(b)), new THREE.Vector3()).multiplyScalar(0.25); // 指の つけねの まん中
    const L = K.length();
    const f = K.clone().normalize();
    const a = toHand(ks[0]).sub(toHand(ks[3]));
    a.addScaledVector(f, -a.dot(f)).normalize();
    const u = new THREE.Vector3().crossVectors(f, a).normalize();
    const n = u.clone().negate();
    const tilt = THREE.MathUtils.degToRad(grip.tilt || 0);
    const w = grip.wrist ?? 1;
    const handRQi = restRQ.get(RH).clone().invert();
    // 指：つけねから 先へ、手のひらの 側に まげる（じくは 人さし指の 側 a。親の 骨が まがると 子の じくも いっしょに 回る）
    const curl = [];
    const bend = (name, angles, axis) =>
      angles.forEach((ang, i) => {
        const b = B[`RightHand${name}${i + 1}`];
        if (!b || !ang) return;
        const local = axis.clone().applyQuaternion(handRQi.clone().multiply(restRQ.get(b)).invert()); // 手の じく → その骨の じく
        curl.push([b, rest.get(b).clone().multiply(new THREE.Quaternion().setFromAxisAngle(local.normalize(), ang))]);
      });
    for (const nm of ['Index', 'Middle', 'Ring', 'Pinky']) bend(nm, grip.curl || [], a);
    bend('Thumb', grip.thumb || [], f); // おや指：グリップに かぶせる（指の 向きの じくで まげる）
    return {
      L,
      f,
      a,
      u,
      n,
      curl,
      fix: new THREE.Quaternion().setFromAxisAngle(u, -tilt * w), // 手首を 小指の 側へ
      adj: new THREE.Quaternion().setFromAxisAngle(u, tilt * (1 - w)), // ラケットの 向きの かわる ぶん
      tilt,
    };
  })();
  const handPre = new THREE.Quaternion(); // 手首を まげる 前の 右手の 向き（毎コマ ここから。動きの 中に 手の 骨が ないとき、まげ が たまらない ように）
  let handPreSet = false;

  // ラケット：手づくりの右手（休みの姿勢）と同じ向きのまま、モデルの右手の位置に移して、右手の骨につける
  //   GR が あれば、手のひらの 中で にぎる（手首の まげ fix の ぶんだけ ラケットを 逆に 回して、向きは adj しか かわらない）
  function holdRacket(racket) {
    const hand = B.RightHand;
    if (!hand) return;
    root.updateMatrixWorld(true);
    const d = hand.getWorldPosition(new THREE.Vector3()).sub(bones.rH.getWorldPosition(new THREE.Vector3()));
    racket.position.add(bones.rH.worldToLocal(bones.rH.getWorldPosition(new THREE.Vector3()).add(d)));
    hand.attach(racket);
    if (!GR) return;
    racket.quaternion.premultiply(GR.adj).premultiply(GR.fix.clone().invert());
    // にぎる 場所 C（指の つけねの 近く・手のひらの 側）。グリップの はし（ラケットの 原点）は そこから 小指の 側へ
    const C = GR.f
      .clone()
      .multiplyScalar(grip.along * GR.L)
      .addScaledVector(GR.n, grip.palm * GR.L);
    const head = new THREE.Vector3(0, -1, 0).applyQuaternion(racket.quaternion); // ラケットの 頭の 向き（手の 骨の 中で。ラケットの 頭は -Y）
    racket.position.copy(C).addScaledVector(head, -grip.butt * GR.L);
  }

  // 動き（待つ・走る）
  const mixer = new THREE.AnimationMixer(scene);
  const clip = (name) =>
    gltf.animations.find((c) => c.name.toLowerCase() === name) ||
    gltf.animations.find((c) => c.name.toLowerCase().includes(name));
  const idle = clip('idle') && mixer.clipAction(clip('idle')).play();
  const run = clip('run') && mixer.clipAction(clip('run')).play();
  if (run) run.setEffectiveWeight(0);
  // 走る 動きの 中で、地面に ついた 足が うしろへ 動く 速さ（再生 1倍・根っこの 中の m/s）。これと 走る 速さが 同じ に なる ように 再生の 速さを 決めると、足が すべらない
  //   （VS-2。モデルごと・背の 高さごとに 1回だけ はかって とっておく）
  const runU = (() => {
    if (!run || !B.LeftFoot || !B.RightFoot) return 0;
    const memo = (gltf.userData.runU ||= {});
    const key = height.toFixed(3);
    if (memo[key]) return memo[key];
    const keep = order.map((o) => [o.position.clone(), o.quaternion.clone(), o.scale.clone()]); // はかった あと、休みの 姿勢に もどす（ラケットを 持たせる 前なので）
    if (idle) idle.setEffectiveWeight(0);
    run.setEffectiveWeight(1);
    run.setEffectiveTimeScale(1);
    const dur = run.getClip().duration;
    const n = 96;
    const feet = [[], []];
    for (let i = 0; i < n; i++) {
      run.time = (dur * i) / n;
      mixer.update(0);
      hips.position.x = hipsRest.x;
      hips.position.z = hipsRest.z;
      root.updateMatrixWorld(true);
      feet[0].push(rpos(B.LeftFoot));
      feet[1].push(rpos(B.RightFoot));
    }
    let sum = 0;
    let cnt = 0;
    for (const f of feet) {
      const lo = Math.min(...f.map((p) => p.y));
      for (let i = 0; i < n; i++) {
        const a = f[i];
        const b = f[(i + 1) % n];
        if (a.y - lo < 0.03 && b.y - lo < 0.03) {
          sum += ((b.z - a.z) * n) / dur;
          cnt++;
        }
      }
    }
    run.setEffectiveWeight(0);
    run.time = 0;
    if (idle) idle.setEffectiveWeight(1);
    order.forEach((o, i) => {
      o.position.copy(keep[i][0]);
      o.quaternion.copy(keep[i][1]);
      o.scale.copy(keep[i][2]);
    });
    root.updateMatrixWorld(true);
    return (memo[key] = cnt ? Math.max(0.5, sum / cnt) : 3.5);
  })();

  // 手づくりの骨の、根っこから見た向き（休み＝回転なし）
  const PQ = {};
  for (const n of Object.keys(bones)) PQ[n] = new THREE.Quaternion();
  const procNames = Object.keys(bones); // avatar.js の DEF の順（親が先）
  const RQ = new Map(order.map((b) => [b, new THREE.Quaternion()]));
  const want = new THREE.Quaternion();
  const parentInv = new THREE.Quaternion();
  const dClip = new THREE.Quaternion();
  const _ri = new THREE.Quaternion();
  let runW = 0;
  let actW = 0;
  let fullW = 0;
  let stepW = 0;

  // pose：{ run（0〜1：走る速さ）, back（うしろに下がる）, speed（m/s）, step（0〜1：横歩き・うしろ歩き）, act（動きの名前）, hipY（腰の上下 m）, full（リプレイ：ぜんぶ手づくり） }
  function update(dt, pose) {
    if (GR && handPreSet) B.RightHand.quaternion.copy(handPre);
    const k = dt > 0 ? Math.min(1, dt / blend) : 1;
    const ka = dt > 0 ? Math.min(1, dt / 0.1) : 1;
    runW += ((pose.run || 0) - runW) * k;
    actW += ((pose.act ? 1 : 0) - actW) * ka;
    fullW += ((pose.act && FULL.has(pose.act) ? 1 : 0) - fullW) * ka;
    stepW += ((pose.step || 0) - stepW) * k;
    // 止まっている・横歩き・うしろ歩きの脚は手づくり（待つ構え：ひざを曲げる）。走るときだけ、モデルの走る動き
    const kw = pose.kw || 0; // 決めポーズ（VS-7）の 重さ：その ぶん 走る 動きを へらして 手づくりの 骨へ
    let wArm = Math.max(actW, 1 - runW, kw);
    let wLeg = Math.max(fullW, 1 - runW, stepW, kw);
    if (pose.full) {
      wArm = wLeg = 1;
    } else {
      if (idle) idle.setEffectiveWeight(1 - runW);
      if (run) {
        run.setEffectiveWeight(runW);
        const ts = pose.ts ?? Math.max(0.5, (5 + 2 * (pose.speed || 0)) / (2 * Math.PI * RUN_CYCLE)); // 手づくりの走りと同じ歩数（ts：足を 止める とき。走る 速さ ÷ runU）
        run.setEffectiveTimeScale(pose.back ? -ts : ts);
      }
      mixer.update(dt);
    }
    // 腰の位置：前後左右はいつも休みの場所（動きの中のずれを消す）。上下は、動きの値と手づくりの値を脚の重みでまぜる
    const clipY = pose.full ? hipsRest.y : hips.position.y;
    hips.position.copy(hipsRest).addScaledVector(upLocal, (pose.hipY || 0) * legK);
    hips.position.y = clipY + (hips.position.y - clipY) * wLeg;

    // 手づくりの骨の向き（根っこから見た向き）
    for (const n of procNames) {
      const b = bones[n];
      if (b.parent === root) PQ[n].copy(b.quaternion);
      else PQ[n].multiplyQuaternions(PQ[b.parent.name], b.quaternion);
    }
    // モデルの骨へ（親から順に）
    for (const b of order) {
      const name = core(b.name);
      const g = GROUP[name];
      const pq = RQ.get(b.parent) || baseQ;
      const w = g === 'body' ? 1 : g === 'arm' ? wArm : g === 'leg' ? wLeg : 0;
      if (w > 0) {
        const pn = MAP[name];
        if (pn) want.multiplyQuaternions(PQ[pn], restRQ.get(b)).premultiply(parentInv.copy(pq).invert());
        else want.copy(rest.get(b)); // 肩：休みの向きへ
        if (b === hips && pose.hipClip > 0.001 && !pose.full) {
          // VS-2：走る 動きの 腰の 向き（前かがみ・ゆれ）を 残す。手づくりの 腰の 向き（走る 向きへの ひねり）は その 外から かける
          //   （まっすぐ 立った 腰に すると、脚の まわる 円ごと うしろへ 回って、ついた 足が 早く はなれ、前の 足が 地面に うまる）
          _ri.copy(rest.get(b)).invert();
          dClip.multiplyQuaternions(b.quaternion, _ri); // 走る 動きの 腰の 回り（親の 中で）
          want.multiply(_ri).multiply(_q.identity().slerp(dClip, pose.hipClip)).multiply(rest.get(b));
        }
        if (w >= 1) b.quaternion.copy(want);
        else b.quaternion.slerp(want, w);
      }
      if (GR && b === B.RightHand) {
        handPre.copy(b.quaternion);
        handPreSet = true;
        b.quaternion.multiply(GR.fix);
      } // ラケットを にぎる 手首
      RQ.get(b).multiplyQuaternions(pq, b.quaternion);
    }
    if (GR) for (const [b, q] of GR.curl) b.quaternion.copy(q); // 右手の 指で グリップを にぎる（モデルの 動きの 指は つかわない）
  }

  // 腕をボールへのばすとき（js/avatar.js の IK）に回す骨：肩・ひじ・手首
  const armChain = [B.RightArm, B.RightForeArm, B.RightHand].every(Boolean)
    ? [B.RightArm, B.RightForeArm, B.RightHand]
    : null;
  // ラケットを持たない手（待つ構えで、ラケットののどにそえる）。手のひらの目じるしは、中指のつけね（なければ手首）
  const offChain = [B.LeftArm, B.LeftForeArm, B.LeftHand].every(Boolean)
    ? [B.LeftArm, B.LeftForeArm, B.LeftHand]
    : null;
  const offEff = B.LeftHandMiddle1 || B.LeftHandIndex1 || B.LeftHand || null;
  return {
    holder,
    mixer,
    bones: B,
    hips,
    upLocal,
    ref,
    runU,
    headBone: B.Head || null,
    holdRacket,
    update,
    armChain,
    offChain,
    offEff,
    legK,
  };
}
