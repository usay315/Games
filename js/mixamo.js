// 骨と動きの入ったモデル（Mixamo 形式の骨）を、ゲームのキャラとして動かす
//
// 待つ・走るは、モデルに入っている動き（idle・run）を、走る速さに合わせて混ぜる。
// スイング・飛びこみ・ガッツポーズなどは、js/avatar.js が計算で動かす見えない骨（以下「手づくりの骨」）の向きを、
// モデルの骨に写す。全身に写すか、上半身だけに写すかは、動きごとの重みで切りかえる。
// リプレイも、記録した手づくりの骨の姿勢を同じ方法で写す。
import * as THREE from 'three';
import { bodyMaterial } from './look.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// 骨の名前の先頭にある「mixamorig」や「mixamorig:」を取りのぞく。モデルによってつき方が違うため
const core = (n) => String(n).replace(/^mixamorig\d*[:_]?/i, '');

// Mixamo の骨に対応する、手づくりの骨（js/avatar/skeleton.js の DEF）の名前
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
// 骨ごとに、どの重みで手づくりのポーズに切りかえるか。body はいつも手づくり、arm は腕の重み、leg は脚の重みを使う。
// ここにない骨（指など）は、モデルの動きのままにする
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
// 基準の姿勢をそろえる骨と、その先の骨。手づくりの骨は、腕も脚もまっすぐ下げた姿勢が基準になっている。
// モデルは T ポーズなので、2つの骨を結ぶ向きを真下へ回してそろえる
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
// 全身を手づくりのポーズにする動き。ここにない動き（スイングなど）は、走っている間は上半身だけに写す
const FULL = new Set(['dive', 'cheer', 'sad', 'pose', 'dance', 'split', 'serve', 'smash']);
// run の動きを等倍で再生したときの、1秒あたりの周期の数（左右1歩ずつで1周期）。モデルの動きから測った値
const RUN_CYCLE = 1.58;

// モデルのテクスチャをすべて集める。画面に出ていないキャラの分を、GPU から解放するのに使う。
// dispose しても、また描くときに three.js が転送しなおす。全員分を載せたままにすると、iPad ではメモリが足りなくなる
export function modelTextures(gltf) {
  const out = new Set();
  gltf?.scene?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v?.isTexture) out.add(v);
  });
  // 表情の絵と法線マップ（js/face.js）
  for (const t of [gltf?.userData?.face?.tex, gltf?.userData?.face?.ntex]) if (t) out.add(t);
  return out;
}

// model は { gltf, info }（js/assets.js の loadModel の返り値）、root はキャラ全体の Group、bones は手づくりの骨。
// height は身長（m）、blend は動きを切りかえる時間（秒）、grip は CONFIG.models.grip、
// look は modelId（js/look.js がキャラごとのつやの強さを選ぶのに使う）
export function createMixamoBody(model, root, bones, { height, blend = 0.2, grip = null, look = '' } = {}) {
  const { gltf, info } = model;
  const scene = cloneSkinned(gltf.scene);
  const holder = new THREE.Group();
  holder.name = 'mixamo';
  // モデルの正面は +Z、ゲームのキャラの正面は -Z
  holder.rotation.y = Math.PI;
  holder.scale.setScalar(height / (info.height || 1));
  holder.add(scene);
  root.add(holder);

  // 材質を js/look.js のものに差しかえる。ジャケットの内側なども見えるので、両面を描く
  const mats = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (!mats.has(m)) {
      mats.set(m, bodyMaterial({ map: m.map || null, normalMap: m.normalMap || null, side: THREE.DoubleSide }, look));
    }
    o.material = mats.get(m);
    o.castShadow = true;
    // 骨で動くと形が変わるので、もとの形の範囲では、画面の外にあるかどうかを判定できない
    o.frustumCulled = false;
  });

  // B は骨を名前で引く表、order は親が先に来る順の配列
  const B = {};
  const order = [];
  scene.traverse((o) => {
    if (o.isBone) {
      B[core(o.name)] = o;
      order.push(o);
    }
  });
  const hips = B.Hips;
  if (!hips) throw new Error('Mixamo 形式の骨（Hips）がない');

  // root から見た向き（rq）と位置（rpos）を求める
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

  // 腕と脚をまっすぐ下げて、手づくりの骨と基準の姿勢をそろえる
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
  // Hips の親（Armature）の向き。この骨は動かない
  const baseQ = rq(hips.parent);
  const hipsRest = hips.position.clone();
  // 脚の長さが、手づくりの骨（太ももとすねで 0.82 m）の何倍か。腰を上下させる量（hipY）に掛けて、
  // 足が地面に埋まったり浮いたりするのを防ぐ
  const legLen =
    B.RightUpLeg && B.RightLeg && B.RightFoot
      ? rpos(B.RightUpLeg).distanceTo(rpos(B.RightLeg)) + rpos(B.RightLeg).distanceTo(rpos(B.RightFoot))
      : 0.82;
  const legK = THREE.MathUtils.clamp(legLen / 0.82, 0.6, 1.4);
  // 立ったときの足首とつま先の高さ（root から見た値）と、足首からつま先への傾き（ラジアン）。js/feet.js で使う
  const ref = (() => {
    const f = B.LeftFoot;
    const t = B.LeftToeBase;
    if (!f) return { ankle: 0.09, toe: 0.03, footEl: -0.4 };
    const a = rpos(f);
    const b = t ? rpos(t) : a.clone().add(new THREE.Vector3(0, -0.06, -0.12));
    return { ankle: a.y, toe: b.y, footEl: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) };
  })();
  // root の上方向への 1 m を、Hips の親の座標で表したベクトル
  const upLocal = new THREE.Vector3(0, 1, 0).applyMatrix3(
    new THREE.Matrix3().setFromMatrix4(hips.parent.matrixWorld.clone().invert().multiply(root.matrixWorld)),
  );

  // ラケットの握り方（CONFIG.models.grip）。
  // 右手の骨の座標で、指の向き f、人さし指の側 a、手の甲の向き u、手のひらの向き n を求める。
  // グリップは f から a へ tilt 度傾け、手のひらを斜めに横切らせて、曲げた指の中に入れる。
  // 傾けた分だけラケットの向きが変わるので、そのうち wrist の割合は、手首を小指の側へ曲げて打ち消す
  const GR = (() => {
    const RH = B.RightHand;
    const ks = ['Index1', 'Middle1', 'Ring1', 'Pinky1'].map((n) => B[`RightHand${n}`]);
    if (!grip || !RH || ks.some((b) => !b)) return null;
    root.updateMatrixWorld(true);
    const toHand = (o) => RH.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const K = ks.reduce((v, b) => v.add(toHand(b)), new THREE.Vector3()).multiplyScalar(0.25); // 指のつけねの中央
    // 手首から指のつけねまでの長さ
    const L = K.length();
    const f = K.clone().normalize();
    const a = toHand(ks[0]).sub(toHand(ks[3]));
    a.addScaledVector(f, -a.dot(f)).normalize();
    const u = new THREE.Vector3().crossVectors(f, a).normalize();
    const n = u.clone().negate();
    const tilt = THREE.MathUtils.degToRad(grip.tilt || 0);
    const w = grip.wrist ?? 1;
    const handRQi = restRQ.get(RH).clone().invert();
    // 指を手のひらの側へ曲げた向き。軸は人さし指の側 a で、親の骨を曲げると子の骨の軸も一緒に回る
    const curl = [];
    const bend = (name, angles, axis) =>
      angles.forEach((ang, i) => {
        const b = B[`RightHand${name}${i + 1}`];
        if (!b || !ang) return;
        const local = axis.clone().applyQuaternion(handRQi.clone().multiply(restRQ.get(b)).invert()); // 手の骨の軸を、指の骨の軸に直す
        curl.push([b, rest.get(b).clone().multiply(new THREE.Quaternion().setFromAxisAngle(local.normalize(), ang))]);
      });
    for (const nm of ['Index', 'Middle', 'Ring', 'Pinky']) bend(nm, grip.curl || [], a);
    // 親指は、指の向き f を軸に曲げて、グリップにかぶせる
    bend('Thumb', grip.thumb || [], f);
    return {
      L,
      f,
      a,
      u,
      n,
      curl,
      fix: new THREE.Quaternion().setFromAxisAngle(u, -tilt * w), // 手首を小指の側へ曲げる回転
      adj: new THREE.Quaternion().setFromAxisAngle(u, tilt * (1 - w)), // 打ち消さずに残る、ラケットの傾き
      tilt,
    };
  })();
  // 手首を曲げる前の右手の向き。毎フレーム、ここにもどしてから計算する。
  // モデルの動きに手の骨がないと向きが上書きされず、前のフレームに足した曲げが積み重なるため
  const handPre = new THREE.Quaternion();
  let handPreSet = false;

  // ラケットを右手の骨に付ける。手づくりの右手に持たせたときの向きのまま、位置だけをモデルの右手に合わせる。
  // GR があれば、手のひらの中で握る位置へ動かす。手首を曲げる分（fix）は先に逆へ回しておくので、傾くのは adj の分だけ
  function holdRacket(racket) {
    const hand = B.RightHand;
    if (!hand) return;
    root.updateMatrixWorld(true);
    const d = hand.getWorldPosition(new THREE.Vector3()).sub(bones.rH.getWorldPosition(new THREE.Vector3()));
    racket.position.add(bones.rH.worldToLocal(bones.rH.getWorldPosition(new THREE.Vector3()).add(d)));
    hand.attach(racket);
    if (!GR) return;
    racket.quaternion.premultiply(GR.adj).premultiply(GR.fix.clone().invert());
    // C は握る位置で、指のつけねの近くの、手のひらの側にある。
    // ラケットの原点（グリップの端）は、そこからラケットの頭と反対の向きへ離す
    const C = GR.f
      .clone()
      .multiplyScalar(grip.along * GR.L)
      .addScaledVector(GR.n, grip.palm * GR.L);
    // ラケットの頭の向き（手の骨の座標）。ラケットの座標では -Y
    const head = new THREE.Vector3(0, -1, 0).applyQuaternion(racket.quaternion);
    racket.position.copy(C).addScaledVector(head, -grip.butt * GR.L);
  }

  // モデルに入っている動き
  const mixer = new THREE.AnimationMixer(scene);
  const clip = (name) =>
    gltf.animations.find((c) => c.name.toLowerCase() === name) ||
    gltf.animations.find((c) => c.name.toLowerCase().includes(name));
  const idle = clip('idle') && mixer.clipAction(clip('idle')).play();
  const run = clip('run') && mixer.clipAction(clip('run')).play();
  if (run) run.setEffectiveWeight(0);
  // 走る動きを等倍で再生したとき、地面に着いた足が後ろへ動く速さ（m/s）。
  // 再生の速さを「走る速さ ÷ この値」にすると、足がすべらない。モデルと身長の組ごとに一度だけ測り、gltf.userData.runU に残す
  const runU = (() => {
    if (!run || !B.LeftFoot || !B.RightFoot) return 0;
    const memo = (gltf.userData.runU ||= {});
    const key = height.toFixed(3);
    if (memo[key]) return memo[key];
    // 測りおわったら、この姿勢にもどす。このあとラケットを持たせるときに、基準の姿勢でないとずれるため
    const keep = order.map((o) => [o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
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

  // root から見た、手づくりの骨の向き。基準の姿勢では回転なし
  const PQ = {};
  for (const n of Object.keys(bones)) PQ[n] = new THREE.Quaternion();
  const procNames = Object.keys(bones); // skeleton.js の DEF の順。親が先
  const RQ = new Map(order.map((b) => [b, new THREE.Quaternion()]));
  const want = new THREE.Quaternion();
  const parentInv = new THREE.Quaternion();
  const dClip = new THREE.Quaternion();
  const _ri = new THREE.Quaternion();
  let runW = 0;
  let actW = 0;
  let fullW = 0;
  let stepW = 0;

  // 毎フレーム呼ぶ。pose の中身は次のとおり
  //   run      走る動きの重み（0〜1）
  //   step     横歩き・後ろ歩きの重み（0〜1）
  //   back     true なら、走る動きを逆に再生する
  //   speed    走る速さ（m/s）
  //   ts       走る動きを再生する速さ。ないときは speed から決める
  //   act      再生中の動きの名前
  //   hipY     腰を上下させる量（m）
  //   hipClip  走る動きの腰の向きを残す割合（0〜1）
  //   kw       必殺ショットの前の決めポーズの重み（0〜1）
  //   full     true なら、全身を手づくりの骨に合わせる（リプレイ用）
  function update(dt, pose) {
    if (GR && handPreSet) B.RightHand.quaternion.copy(handPre);
    const k = dt > 0 ? Math.min(1, dt / blend) : 1;
    const ka = dt > 0 ? Math.min(1, dt / 0.1) : 1;
    runW += ((pose.run || 0) - runW) * k;
    actW += ((pose.act ? 1 : 0) - actW) * ka;
    fullW += ((pose.act && FULL.has(pose.act) ? 1 : 0) - fullW) * ka;
    stepW += ((pose.step || 0) - stepW) * k;
    // 止まっているとき・横歩き・後ろ歩きの脚は手づくりの骨に合わせ、走るときだけモデルの動きを使う
    const kw = pose.kw || 0;
    let wArm = Math.max(actW, 1 - runW, kw);
    let wLeg = Math.max(fullW, 1 - runW, stepW, kw);
    if (pose.full) {
      wArm = wLeg = 1;
    } else {
      if (idle) idle.setEffectiveWeight(1 - runW);
      if (run) {
        run.setEffectiveWeight(runW);
        // ts がないときは、手づくりの骨の走り方と歩数をそろえる
        const ts = pose.ts ?? Math.max(0.5, (5 + 2 * (pose.speed || 0)) / (2 * Math.PI * RUN_CYCLE));
        run.setEffectiveTimeScale(pose.back ? -ts : ts);
      }
      mixer.update(dt);
    }
    // 腰の前後左右はいつも基準の位置にして、動きの中のずれを消す。上下は、モデルの動きと手づくりの値を脚の重みで混ぜる
    const clipY = pose.full ? hipsRest.y : hips.position.y;
    hips.position.copy(hipsRest).addScaledVector(upLocal, (pose.hipY || 0) * legK);
    hips.position.y = clipY + (hips.position.y - clipY) * wLeg;

    // root から見た、手づくりの骨の向きを求める
    for (const n of procNames) {
      const b = bones[n];
      if (b.parent === root) PQ[n].copy(b.quaternion);
      else PQ[n].multiplyQuaternions(PQ[b.parent.name], b.quaternion);
    }
    // モデルの骨へ、親から順に写す
    for (const b of order) {
      const name = core(b.name);
      const g = GROUP[name];
      const pq = RQ.get(b.parent) || baseQ;
      const w = g === 'body' ? 1 : g === 'arm' ? wArm : g === 'leg' ? wLeg : 0;
      if (w > 0) {
        const pn = MAP[name];
        if (pn) want.multiplyQuaternions(PQ[pn], restRQ.get(b)).premultiply(parentInv.copy(pq).invert());
        else want.copy(rest.get(b)); // 肩は対応する骨がないので、基準の向き
        if (b === hips && pose.hipClip > 0.001 && !pose.full) {
          // 走る動きの腰の向き（前かがみや揺れ）を残し、手づくりの腰の向き（走る向きへのひねり）を、その外側から掛ける。
          // 腰をまっすぐ立てると、脚の回る円ごと後ろへ傾き、着いた足が早く離れて、前の足が地面に埋まる
          _ri.copy(rest.get(b)).invert();
          dClip.multiplyQuaternions(b.quaternion, _ri); // 走る動きでの腰の回転
          want.multiply(_ri).multiply(_q.identity().slerp(dClip, pose.hipClip)).multiply(rest.get(b));
        }
        if (w >= 1) b.quaternion.copy(want);
        else b.quaternion.slerp(want, w);
      }
      // 右手は、ラケットを握るために手首を曲げる
      if (GR && b === B.RightHand) {
        handPre.copy(b.quaternion);
        handPreSet = true;
        b.quaternion.multiply(GR.fix);
      }
      RQ.get(b).multiplyQuaternions(pq, b.quaternion);
    }
    // 右手の指は、モデルの動きを使わず、グリップを握った形にする
    if (GR) for (const [b, q] of GR.curl) b.quaternion.copy(q);
  }

  // 腕をボールへ伸ばす IK（js/avatar.js）で回す骨。肩・ひじ・手首の順
  const armChain = [B.RightArm, B.RightForeArm, B.RightHand].every(Boolean)
    ? [B.RightArm, B.RightForeArm, B.RightHand]
    : null;
  // ラケットを持たない手。待つ構えで、ラケットののどに添える。
  // offEff は手のひらの位置の目印で、中指か人さし指のつけねを使い、なければ手首にする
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
  };
}
