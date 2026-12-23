// 足を 地面に 止める（VS-2・docs/quality-up.md）：骨入りの モデル（Mixamo 形式。js/mixamo.js）の 脚だけを 動かす
// ・ゆっくり 動く とき（待つ・横歩き・うしろ歩き・小さく 動く・止まる）：足を 1歩ずつ 置く 場所を 決めて、そこへ 脚を のばす
//   （置いた 足は 動かさない。置きたい 場所から はなれたら、もう 片方の 足が ついて いる ときに ふみだす）
// ・走る とき：モデルの 走る 動きで 足が 地面に ついた 所に、足を 止める。かかとが 上がったら つま先を 止めて けりだし、
//   つま先も 上がったら もとの 動きへ もどす。速く 動いて いる 足は 地面から 少し うかせる（地面を こすらない）
// ・足は 地面より 下に しない（つま先も）。脚が のびきって とどかない ときは、腰を 少し 下げる
// ・脚は 2つの 骨（もも・すね）の IK。ひざの 向きは 動きの ままの ひざの 向き。足の 向きは 動きの まま（ついて いる 間は 地面に 平ら）
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, smoothstep } from './util.js';

const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _pi = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const H = new THREE.Vector3();
const K = new THREE.Vector3();
const A = new THREE.Vector3();
const D = new THREE.Vector3();
const N = new THREE.Vector3();
const PV = new THREE.Vector3();
const KN = new THREE.Vector3();
const TC = new THREE.Vector3();
const U1 = new THREE.Vector3();
const U2 = new THREE.Vector3();
const FW = new THREE.Vector3();
const TOE = new THREE.Vector3();
const QA = new THREE.Quaternion();
const QB = new THREE.Quaternion();
const QF = new THREE.Quaternion();
const SC = new THREE.Vector3();
const _m2 = new THREE.Matrix4();

// 骨を ワールドの 向きで q だけ 回す（骨の 根もとを 中心に）。左ききの 鏡うつしの 体でも、親との ちがい（ローカル）は ふつうの 回転に なる
function rotWorld(b, q) {
  _m.copy(b.matrixWorld);
  const e = _m.elements;
  const x = e[12];
  const y = e[13];
  const z = e[14];
  _m.setPosition(0, 0, 0).premultiply(_r.makeRotationFromQuaternion(q)).setPosition(x, y, z);
  _pi.copy(b.parent.matrixWorld).invert().multiply(_m).decompose(_p, b.quaternion, _s);
  b.updateMatrixWorld(true);
}
// 骨の ワールドの 向きを M（前に とって おいた 行列）に もどす
function setWorldRot(b, M) {
  _m.copy(M);
  const e = b.matrixWorld.elements;
  _m.setPosition(e[12], e[13], e[14]);
  _pi.copy(b.parent.matrixWorld).invert().multiply(_m).decompose(_p, b.quaternion, _s);
  b.updateMatrixWorld(true);
}

// mix：js/mixamo.js の createMixamoBody の もどり値（bones・hips・upLocal・ref）。root：キャラの 根っこ
export function createFeet(mix, root) {
  const B = mix.bones;
  const F = CONFIG.anim.feet;
  const legs = ['Left', 'Right'].map((s) => ({
    up: B[`${s}UpLeg`],
    knee: B[`${s}Leg`],
    foot: B[`${s}Foot`],
    toe: B[`${s}ToeBase`] || null,
  }));
  if (legs.some((l) => !l.up || !l.knee || !l.foot)) return null;
  for (const l of legs) {
    Object.assign(l, {
      planted: false,
      P: new THREE.Vector3(),
      yaw: 0,
      sw: null,
      settle: 0,
      anim: new THREE.Vector3(),
      animT: new THREE.Vector3(),
      prev: new THREE.Vector3(),
      prevT: new THREE.Vector3(),
      has: false,
      pt: 0,
      pf0: 1,
      T: new THREE.Vector3(),
      flat: 0,
      M: new THREE.Matrix4(),
      toeW: new THREE.Vector3(), // さいごに 置いた つま先（けりだしの 支え）
      Q: new THREE.Quaternion(),
      qOk: false, // 置いた ときの 足の 向き（ワールド。平らに した 向き）
    });
  }
  const ref = mix.ref; // 立った ときの 足首・つま先の 高さ（根っこの 中の 長さ）・足首 → つま先の 下がり方
  let W = 0;
  let drop = 0;
  let runMode = false;
  let ground = 0;
  const last = new THREE.Vector3();
  const rp = new THREE.Vector3();
  const wish = new THREE.Vector3();
  let lastOk = false;

  const yawOf = (l) => {
    // 足の 向き（足首 → つま先 の 横の 向き）
    if (!l.toe) return 0;
    l.toe.getWorldPosition(TOE);
    l.foot.getWorldPosition(A);
    return Math.atan2(TOE.x - A.x, TOE.z - A.z);
  };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function reset() {
    for (const l of legs) {
      l.planted = false;
      l.sw = null;
      l.has = false;
      l.settle = 0;
    }
    lastOk = false;
    drop = 0;
  }

  // 2つの 骨の IK：足首を T へ。ひざは いまの ひざの 側へ まげる（まっすぐの ときは 体の 前へ）
  function twoBone(l, T) {
    l.up.getWorldPosition(H);
    l.knee.getWorldPosition(K);
    l.foot.getWorldPosition(A);
    const l1 = H.distanceTo(K);
    const l2 = K.distanceTo(A);
    D.subVectors(T, H);
    const d = D.length();
    if (d < 1e-5 || l1 < 1e-5 || l2 < 1e-5) return;
    const dc = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
    N.copy(D).divideScalar(d);
    PV.subVectors(K, H);
    PV.addScaledVector(N, -PV.dot(N));
    if (PV.lengthSq() < 1e-8) PV.copy(FW).addScaledVector(N, -FW.dot(N));
    PV.normalize();
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    KN.copy(H).addScaledVector(N, a).addScaledVector(PV, h);
    U1.subVectors(K, H).normalize();
    U2.subVectors(KN, H).normalize();
    rotWorld(l.up, _q.setFromUnitVectors(U1, U2));
    l.knee.getWorldPosition(K);
    l.foot.getWorldPosition(A);
    TC.copy(H).addScaledVector(N, dc);
    U1.subVectors(A, K).normalize();
    U2.subVectors(TC, K).normalize();
    rotWorld(l.knee, _q.setFromUnitVectors(U1, U2));
  }

  // 動きの ままの 足を 平らに した 向き（ワールドの 回転。向きは yaw）→ out。QA：動きの ままの 向き（footRot の 前に 読む）
  function flatQ(l, yaw, out) {
    U1.subVectors(l.animT, l.anim);
    const len = U1.length();
    if (!l.toe || len < 1e-5) return out.copy(QA);
    U1.divideScalar(len);
    const c = Math.cos(ref.footEl);
    U2.set(Math.sin(yaw) * c, Math.sin(ref.footEl), Math.cos(yaw) * c);
    return out.setFromUnitVectors(U1, U2).multiply(QA);
  }
  const animQ = (l) => {
    l.M.decompose(_p, QA, SC);
    return QA;
  }; // 動きの ままの 足の 向き（左ききの 鏡の 体は SC.x が マイナス）
  const plantQ = (l) => {
    animQ(l);
    flatQ(l, l.yaw, l.Q);
    l.qOk = true;
  }; // 置いた ときの 向きを おぼえる
  // 置く（足の 向きは roll 秒で 平らに）
  function plantAt(l, x, y, z) {
    l.planted = true;
    l.sw = null;
    l.P.set(x, y, z);
    l.yaw = yawOf(l);
    plantQ(l);
    l.pt = 0;
    l.pf0 = l.flat;
  }
  // 足の 向きの もと（平らな ときの 向き）：置いて いる・けりだし・はなす とき＝おぼえた 向き、1歩の とちゅう＝おぼえた 向き → いまの 向き
  function baseQ(l, out) {
    if (!l.qOk) return flatQ(l, Math.atan2(l.animT.x - l.anim.x, l.animT.z - l.anim.z), out);
    if (l.sw?.kind === 'step') {
      flatQ(l, Math.atan2(l.animT.x - l.anim.x, l.animT.z - l.anim.z), QF);
      return out.copy(l.Q).slerp(QF, l.sw.kx || 0);
    }
    return out.copy(l.Q);
  }
  // 足の 向き：動きの ままの 向き と 平らな 向き を flat で まぜる（四元数で。1コマで くるっと 回らない）。つま先を 地面より 下に しない
  function footRot(l, g, size) {
    animQ(l);
    if (l.flat > 0.001) {
      baseQ(l, QB);
      _q.copy(QA).slerp(QB, l.flat);
      setWorldRot(l.foot, _m2.compose(_p, _q, SC));
    } else setWorldRot(l.foot, l.M);
    if (!l.toe) return;
    l.foot.getWorldPosition(A);
    l.toe.getWorldPosition(TOE);
    const low = g + ref.toe * size - TOE.y; // つま先が 地面に うまる ぶん
    if (low > 0.002) {
      // つま先を ちょうど 地面の 高さへ（横の 向きは そのまま、足首を 中心に 上へ 回す）
      l.foot.getWorldPosition(A);
      U1.subVectors(TOE, A);
      const len = U1.length();
      const yy = clamp((g + ref.toe * size - A.y) / Math.max(len, 1e-5), -1, 1);
      const hz = Math.hypot(U1.x, U1.z);
      if (len > 1e-5 && hz > 1e-5) {
        const k = Math.sqrt(1 - yy * yy) / hz;
        U2.set(U1.x * k, yy, U1.z * k);
        rotWorld(l.foot, _q.setFromUnitVectors(U1.divideScalar(len), U2));
      }
    }
  }

  // ctx：{ vel（ワールド m/s）, run（走る 動きの 重さ 0〜1）, on（止めて よいか）, air（とんで いる）, ground（地面の 高さ）, size（体の 大きさ）, speed（m/s） }
  function update(dt, ctx) {
    const size = ctx.size || 1;
    const g = (ground = ctx.ground || 0);
    W += ((ctx.on && !ctx.air ? 1 : 0) - W) * (dt > 0 ? Math.min(1, dt / F.blend) : 1);
    root.updateMatrixWorld(true);
    // 場所が とんだ（得点の あとに 立ち位置へ・リプレイ など）→ 置いた 足を わすれる
    root.getWorldPosition(rp);
    if (lastOk && rp.distanceTo(last) > 1.0 * size) reset();
    last.copy(rp);
    lastOk = true;
    if (W < 0.002 || !(dt > 0)) {
      if (W < 0.002) reset();
      return;
    }
    FW.set(0, 0, -1).transformDirection(root.matrixWorld);
    FW.y = 0;
    FW.normalize(); // 体の 前（ひざを まげる 向き）
    runMode = runMode ? ctx.run > F.runOn - 0.1 : ctx.run > F.runOn;
    const ankle = ref.ankle * size;
    const speed = ctx.speed || 0;
    wish.copy(ctx.vel);
    wish.y = 0;

    // 動きの ままの 足首・つま先（と 向き）を 読む
    for (const l of legs) {
      l.foot.getWorldPosition(l.anim);
      if (l.toe) l.toe.getWorldPosition(l.animT);
      else l.animT.copy(l.anim);
      l.M.copy(l.foot.matrixWorld);
      if (!l.has) {
        l.prev.copy(l.anim);
        l.prevT.copy(l.animT);
        l.toeW.copy(l.animT);
        l.has = true;
      }
    }
    const toeH = ref.toe * size;
    // 足を 置く・上げる
    const order = legs.map((l, i) => i);
    if (!runMode) {
      // ふみだす 順：置きたい 場所から 遠い 足から
      const err = legs.map((l) =>
        l.planted ? Math.hypot(l.anim.x + wish.x * F.lead - l.P.x, l.anim.z + wish.z * F.lead - l.P.z) : -1,
      );
      order.sort((a, b) => err[b] - err[a]);
    }
    for (const i of order) {
      const l = legs[i];
      const o = legs[1 - i];
      const hA = l.anim.y - g - ankle; // 動きの 中の 足首の 高さ（立った とき ＝ 0）
      if (!l.planted && !l.sw) plantAt(l, l.anim.x, g + ankle, l.anim.z);
      let vA = 0;
      let vT = 0;
      if (runMode) {
        vA = Math.hypot(l.anim.x - l.prev.x, l.anim.z - l.prev.z) / dt;
        vT = Math.hypot(l.animT.x - l.prevT.x, l.animT.z - l.prevT.z) / dt;
        const hT = l.animT.y - g - toeH; // 動きの 中の つま先の 高さ（立った とき ＝ 0）
        if (l.sw && l.sw.kind === 'step') l.sw = { kind: 'rel', t: 0, T: F.release, from: l.T.clone(), f0: l.flat }; // 1歩の とちゅう → 走る 動きへ
        const drift = Math.hypot(l.anim.x - l.P.x, l.anim.z - l.P.z) > F.drift * size;
        if (l.planted) {
          if (l.toe && hA > F.pivot * size && !drift) {
            // かかとが 上がる → つま先を 止めて けりだす
            l.planted = false;
            l.sw = { kind: 'toe', t: 0, P: l.toeW.clone().setY(Math.max(l.toeW.y, g + toeH)), f0: l.flat, f1: 0 };
          } else if (hA > F.up * size || drift) {
            l.planted = false;
            l.sw = { kind: 'rel', t: 0, T: F.release, from: l.P.clone(), f0: l.flat };
          }
        } else if (l.sw?.kind === 'toe') {
          if (hT > F.up * size || Math.hypot(l.animT.x - l.sw.P.x, l.animT.z - l.sw.P.z) > F.drift * size) {
            l.sw = { kind: 'rel', t: 0, T: F.release, from: l.T.clone(), f0: l.flat };
          } else if (l.sw.strike && hA < F.down * size) plantAt(l, l.T.x, g + ankle, l.T.z); // つま先から ついて、かかとも ついた
        } else if (l.sw && l.sw.t > 0.04) {
          if (hA < F.down * size && vA < F.still * size) plantAt(l, l.anim.x, g + ankle, l.anim.z);
          else if (l.toe && hT < F.down * size && vT < F.still * size)
          // つま先から つく（うしろへ 走る・止まる とき）
          {
            l.sw = {
              kind: 'toe',
              t: 0,
              P: l.toeW.clone().setY(Math.max(l.toeW.y, g + toeH)),
              f0: l.flat,
              f1: l.flat,
              strike: true,
            };
          }
        }
      } else if (l.sw?.kind === 'rel' || l.sw?.kind === 'toe') {
        // 走る 動きから もどる とちゅう → 1歩で 置く（遠い ほど ゆっくり・高く。いまの 高さから）
        const d = Math.hypot(l.anim.x + wish.x * F.lead - l.T.x, l.anim.z + wish.z * F.lead - l.T.z) / size;
        let T = clamp(F.swingMin + d * F.catchK, F.swingMin, F.swing);
        // もう 片方も 1歩の とちゅう なら、あとから 着く（両足で とんで 着地 しない）
        if (o.sw?.kind === 'step') T = Math.max(T, o.sw.T - o.sw.t + F.swingMin);
        l.sw = {
          kind: 'step',
          t: 0,
          T,
          from: l.T.clone(),
          h: Math.min(F.liftMax, F.lift + d * F.catchLift) * size,
          f0: l.flat,
        };
      } else if (l.planted) {
        const ex = l.anim.x + wish.x * F.lead - l.P.x;
        const ez = l.anim.z + wish.z * F.lead - l.P.z;
        const err = Math.hypot(ex, ez);
        const turn = Math.abs(wrap(yawOf(l) - l.yaw));
        const free = o.planted || (o.sw && o.sw.t > o.sw.T * 0.55); // もう 片方が ついて いる（か、もうすぐ つく）
        l.settle = speed < 0.3 && err > F.settle * size ? l.settle + dt : 0;
        if (free && (err > (F.step + F.stepK * speed) * size || turn > F.turn || l.settle > F.settleT)) {
          const T = Math.max(F.swingMin, F.swing - F.swingK * speed);
          l.planted = false;
          l.settle = 0;
          l.sw = { kind: 'step', t: 0, T, from: l.P.clone(), h: Math.min(F.liftMax, F.lift + F.liftK * speed) * size };
        }
      }
      // 足首の 行き先
      if (l.planted) l.T.set(l.P.x, Math.max(l.P.y, l.anim.y), l.P.z);
      else if (l.sw) {
        const s = l.sw;
        s.t += dt;
        const u = Math.min(1, s.t / s.T);
        const k = smoothstep(0, 1, s.t / s.T);
        if (s.kind === 'step') {
          // 着く 場所：置きたい 場所 ＋ 着く までに 進む ぶん（足が ついて いる 間に、まん中を 通りすぎる ように）
          const rem = Math.max(0, s.T - s.t) + F.lead;
          if (!s.e || s.t < s.T * F.aim) s.e = [l.anim.x + wish.x * rem, l.anim.z + wish.z * rem]; // 着く 場所は 1歩の aim まで 決めなおし、あとは 動かさない（速さが かわる ときも 着く 足が 止まる）
          const [ex, ez] = s.e;
          // 上げて → 運んで → 下ろす：横へは 1歩の はじめと 終わりの liftLead ぶん 動かさない。高さは はやく 上がって、さいごに まっすぐ 下りる
          const kx = (s.kx = smoothstep(0, 1, (u - F.liftLead) / (1 - 2 * F.liftLead)));
          const base = Math.max(g + ankle, l.anim.y); // 足首の 高さの もと（立った ときの 動きの 高さ。置いた 足と 同じ）
          const y0 = Math.max(0, s.from.y - base) * (1 - k); // 上げた 足から はじめる ときの 高さ（だんだん 地面へ）
          const arc = s.h * Math.pow(Math.sin(Math.PI * u), 0.6);
          l.T.set(s.from.x + (ex - s.from.x) * kx, base + y0 + arc, s.from.z + (ez - s.from.z) * kx);
          // つま先も 同じ 弧で 上げる（足の 形が ちがう キャラ：とちゅうで 足先が 下を 向いても 地面を こすらない）
          if (l.toe) {
            l.flat = (1 - Math.sin(Math.PI * u)) * (u < 0.5 ? (s.f0 ?? 1) : 1);
            animQ(l);
            baseQ(l, QB);
            _q.copy(QA).slerp(QB, l.flat);
            TOE.subVectors(l.animT, l.anim).applyQuaternion(_q2.copy(QA).invert().premultiply(_q));
            const need = g + toeH + arc * 0.8 - (l.T.y + TOE.y);
            if (need > 0) l.T.y += need;
          }
          if (s.t >= s.T) {
            l.flat = 1;
            plantAt(l, ex, g + ankle, ez);
            l.T.copy(l.P);
          }
        } else if (s.kind === 'toe') {
          // けりだし：つま先を s.P に 止めて、かかとは 動きの ままに 上げる（足の 向きは 平ら → 動きの 向き）
          l.flat = s.f0 + (s.f1 - s.f0) * smoothstep(0, 1, s.t / F.roll);
          TOE.subVectors(l.animT, l.anim); // 動きの 中の 足首 → つま先
          animQ(l);
          _q.copy(QA).slerp(l.Q, l.flat); // footRot と 同じ 向き
          TOE.applyQuaternion(_q2.copy(QA).invert().premultiply(_q));
          l.T.subVectors(s.P, TOE);
        } else {
          // 走る 動きへ もどる（足の 向きも だんだん 動きの 向きへ）
          l.flat = (s.f0 || 0) * (1 - k);
          l.T.set(
            s.from.x + (l.anim.x - s.from.x) * k,
            Math.max(l.anim.y, g + ankle),
            s.from.z + (l.anim.z - s.from.z) * k,
          );
          s.t = Math.min(s.t, s.T); // 着く まで 動きの まま（走る 動きで ついたら また 止める）
        }
      } else l.T.copy(l.anim);
      if (runMode && !l.planted && l.sw?.kind !== 'toe') {
        // 速く 動いて いる 足は 地面から うかせる（足首も つま先も clear m まで。おそく なると 地面へ → そこで 止める）
        const c = F.clear * size * smoothstep(0, 1, (Math.max(vA, vT) - F.still * size) / (F.clearV * size));
        const lift = Math.max(0, g + ankle + c - l.T.y, g + toeH + c - (l.T.y + l.animT.y - l.anim.y));
        l.T.y += lift;
      }
      l.T.y = Math.max(l.T.y, g + ankle * 0.98); // 地面より 下に しない
      if (l.planted) {
        l.pt += dt;
        l.flat = l.pf0 + (1 - l.pf0) * smoothstep(0, 1, l.pt / F.roll);
      } else if (l.sw?.kind === 'step') {
        const u = Math.min(1, l.sw.t / l.sw.T);
        l.flat = (1 - Math.sin(Math.PI * u)) * (u < 0.5 ? (l.sw.f0 ?? 1) : 1);
      } // 上げる 前の 向きから → 空中は 動きの 向き → 平らに 着く
      else if (!l.sw) l.flat = 0;
      l.prev.copy(l.anim);
      l.prevT.copy(l.animT);
    }
    solve(W, size, g, dt, null);
  }

  // 脚を 行き先へ（W：止める 強さ）。とどかない ときは 腰を 下げる
  function solve(w, size, g, dt, fixed) {
    let need = 0;
    for (const l of legs) {
      l.T.lerpVectors(l.anim, l.T, w);
      l.up.getWorldPosition(H);
      l.knee.getWorldPosition(K);
      const L = (H.distanceTo(K) + K.distanceTo(l.anim)) * F.reach;
      D.subVectors(l.T, H);
      const dxz = Math.hypot(D.x, D.z);
      if (D.length() > L) need = Math.max(need, dxz < L ? -Math.sqrt(L * L - dxz * dxz) - D.y : -D.y);
    }
    need = Math.min(need, F.dropMax * size);
    drop = fixed ?? drop + (need - drop) * Math.min(1, dt / (need > drop ? 0.05 : 0.2));
    if (drop > 1e-4) {
      mix.hips.position.addScaledVector(mix.upLocal, -drop / size);
      mix.hips.updateMatrixWorld(true);
    }
    for (const l of legs) {
      twoBone(l, l.T);
      footRot(l, g, size);
      if (l.toe) l.toe.getWorldPosition(l.toeW);
    }
  }

  // リプレイ用：足ごとに 行き先・平らさ・向き・足の ワールドの 向き（四元数）、強さ・腰を 下げた 量・地面の 高さ（21この 数）
  // （リプレイの 脚は 手づくりの 骨の 動きなので、走る 動きの 足の 向きは 記録した 向きに もどす）
  const LEG = 9;
  const SNAP = LEG * 2 + 3;
  function snapshot(out, k) {
    legs.forEach((l, i) => {
      const j = k + i * LEG;
      out[j] = l.T.x;
      out[j + 1] = l.T.y;
      out[j + 2] = l.T.z;
      out[j + 3] = l.flat;
      out[j + 4] = l.yaw;
      l.foot.getWorldQuaternion(_q);
      out[j + 5] = _q.x;
      out[j + 6] = _q.y;
      out[j + 7] = _q.z;
      out[j + 8] = _q.w;
    });
    out[k + LEG * 2] = W;
    out[k + LEG * 2 + 1] = drop;
    out[k + LEG * 2 + 2] = ground;
  }
  function apply(a, k, size) {
    const w = a[k + LEG * 2];
    const g = a[k + LEG * 2 + 2];
    if (!(w > 0.002)) return;
    root.updateMatrixWorld(true);
    FW.set(0, 0, -1).transformDirection(root.matrixWorld);
    FW.y = 0;
    FW.normalize();
    legs.forEach((l, i) => {
      const j = k + i * LEG;
      l.foot.getWorldPosition(l.anim);
      if (l.toe) l.toe.getWorldPosition(l.animT);
      else l.animT.copy(l.anim);
      l.M.copy(l.foot.matrixWorld);
      l.T.set(a[j], a[j + 1], a[j + 2]);
      l.flat = a[j + 3];
      l.yaw = a[j + 4];
      l.planted = true;
      l.sw = null;
      plantQ(l); // リプレイは その コマの 向きで 平らに
    });
    solve(w, size, g, 0, a[k + LEG * 2 + 1]);
    legs.forEach((l, i) => {
      // 足の 向きは 記録した ワールドの 向きへ（大きさ・鏡うつしは いまの まま）
      const j = k + i * LEG;
      l.foot.matrixWorld.decompose(_p, _q, SC);
      _q.set(a[j + 5], a[j + 6], a[j + 7], a[j + 8]);
      if (_q.lengthSq() > 0.5) setWorldRot(l.foot, _m2.compose(_p, _q.normalize(), SC));
    });
  }
  return {
    update,
    reset,
    snapshot,
    apply,
    SNAP,
    get weight() {
      return W;
    },
    legs,
  };
}
