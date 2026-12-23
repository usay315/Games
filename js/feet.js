// 足を地面に止める。骨入りのモデル（js/mixamo.js）の脚だけを動かし、歩くときや走るときに足がすべるのを防ぐ
//
// ゆっくり動くときは、1歩ずつ置く場所を決めて、そこへ脚を伸ばす。置いた足は動かさず、置きたい場所から離れたら、
// もう片方の足が着いているときに踏み出す。
// 走るときは、モデルの走る動きで足が地面に着いたら、その場所に止める。かかとが上がったらつま先を止めて蹴り出し、
// つま先も上がったら走る動きへもどす。速く動いている足は、地面をこすらないように少し浮かせる。
//
// 脚は、太ももとすねの2本の骨を IK で動かす。脚が届かないときは腰を下げる。
// 調整する数字は CONFIG.anim.feet にある。使うかどうかは js/avatar.js が決める。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, smoothstep } from './util.js';

// 計算で使い回す変数。毎フレーム作らないように、ここに置く。
// H・K・A は股関節・ひざ・足首の位置、TOE はつま先の位置、FW は体の前の向き。
// QA と SC は、animQ が読んだ足の向きと拡大率を、続く計算へ渡すのにも使う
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

// 骨を、根もとを中心にワールド座標で q だけ回す。
// 左ききのキャラは体ごと左右反転しているが、親から見た行列に直してから分解するので、ふつうの回転として扱える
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
// 骨の向きを、ワールド行列 M の向きに合わせる。位置は変えない
function setWorldRot(b, M) {
  _m.copy(M);
  const e = b.matrixWorld.elements;
  _m.setPosition(e[12], e[13], e[14]);
  _pi.copy(b.parent.matrixWorld).invert().multiply(_m).decompose(_p, b.quaternion, _s);
  b.updateMatrixWorld(true);
}

// mix は createMixamoBody の返り値（bones・hips・upLocal・ref を使う）、root はキャラ全体の Group。
// 脚の骨がないモデルでは null を返す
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
  // 足ごとの状態
  //   planted・P・yaw   置いているか、置いた場所、置いたときの向き
  //   sw                動かしている途中の状態（置いているときは null）。kind は次の3つ
  //                     'step' は1歩踏み出す、'toe' はつま先を止める、'rel' は走る動きへもどる
  //   settle            立ち止まったまま、置き場所がずれている秒数
  //   anim・animT・M    動きのままの足首とつま先の位置、足の行列
  //   prev・prevT・has  1つ前のフレームの anim と animT、それが入っているか
  //   pt・pf0           置いてからの秒数、置いた瞬間の flat
  //   T・flat           足首の行き先、足を地面に平らにする割合（0〜1）
  //   toeW              前のフレームで、つま先が実際にあった位置。蹴り出すときに、ここで止める
  //   Q・qOk            置いたときの平らな足の向き（ワールド座標）、それが入っているか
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
      toeW: new THREE.Vector3(),
      Q: new THREE.Quaternion(),
      qOk: false,
    });
  }
  // 立ったときの足首とつま先の高さ、足首からつま先への傾き（js/mixamo.js で測る）
  const ref = mix.ref;
  // W は足を止める強さ（0〜1）、drop は腰を下げた量（m）、runMode は走る動きに合わせて止めているとき true
  let W = 0;
  let drop = 0;
  let runMode = false;
  let ground = 0;
  const last = new THREE.Vector3();
  const rp = new THREE.Vector3();
  const wish = new THREE.Vector3();
  let lastOk = false;

  // 足の向き（ラジアン）。足首からつま先への水平の向きで表す
  const yawOf = (l) => {
    if (!l.toe) return 0;
    l.toe.getWorldPosition(TOE);
    l.foot.getWorldPosition(A);
    return Math.atan2(TOE.x - A.x, TOE.z - A.z);
  };
  // 角度を -π〜π にそろえる
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // 置いた足を忘れる。キャラの位置を一度に動かしたときに呼ぶ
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

  // 2本の骨の IK で、足首を T へ動かす。ひざは今曲がっている側へ曲げ、脚がまっすぐなら体の前へ曲げる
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

  // yaw を向いて地面に平らになる足の向き（ワールド座標）を、out に入れる。先に animQ を呼んで QA を入れておくこと
  function flatQ(l, yaw, out) {
    U1.subVectors(l.animT, l.anim);
    const len = U1.length();
    if (!l.toe || len < 1e-5) return out.copy(QA);
    U1.divideScalar(len);
    const c = Math.cos(ref.footEl);
    U2.set(Math.sin(yaw) * c, Math.sin(ref.footEl), Math.cos(yaw) * c);
    return out.setFromUnitVectors(U1, U2).multiply(QA);
  }
  // 動きのままの足の向きを QA に入れる。左ききのキャラは反転しているので、SC.x が負になる
  const animQ = (l) => {
    l.M.decompose(_p, QA, SC);
    return QA;
  };
  // 置いたときの足の向きを覚える
  const plantQ = (l) => {
    animQ(l);
    flatQ(l, l.yaw, l.Q);
    l.qOk = true;
  };
  // 足を置く。向きは、CONFIG.anim.feet.roll 秒かけて平らにする
  function plantAt(l, x, y, z) {
    l.planted = true;
    l.sw = null;
    l.P.set(x, y, z);
    l.yaw = yawOf(l);
    plantQ(l);
    l.pt = 0;
    l.pf0 = l.flat;
  }
  // 足を平らにするときの、もとになる向き。ふだんは置いたときの向きを使い、1歩の途中では今の動きの向きへ移していく
  function baseQ(l, out) {
    if (!l.qOk) return flatQ(l, Math.atan2(l.animT.x - l.anim.x, l.animT.z - l.anim.z), out);
    if (l.sw?.kind === 'step') {
      flatQ(l, Math.atan2(l.animT.x - l.anim.x, l.animT.z - l.anim.z), QF);
      return out.copy(l.Q).slerp(QF, l.sw.kx || 0);
    }
    return out.copy(l.Q);
  }
  // 足の向きを決める。動きのままの向きと平らな向きを flat の割合で混ぜ、最後につま先が地面に埋まらないように直す。
  // 角度ではなく四元数で混ぜるので、1フレームで急に回ることがない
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
    const low = g + ref.toe * size - TOE.y; // つま先が地面に埋まる深さ
    if (low > 0.002) {
      // 足首を中心に上へ回し、つま先を地面の高さに合わせる。水平の向きは変えない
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

  // 毎フレーム、もとの動きを体に当てたあとに呼ぶ。ctx の中身は次のとおり
  //   vel・speed   速度（ワールド座標）と速さ（m/s）
  //   run          走る動きの重み（0〜1）
  //   on・air      足を止めてよいか、跳んでいるか
  //   ground       地面の高さ（m）
  //   size         体の大きさ（ふつうは 1）
  function update(dt, ctx) {
    const size = ctx.size || 1;
    const g = (ground = ctx.ground || 0);
    W += ((ctx.on && !ctx.air ? 1 : 0) - W) * (dt > 0 ? Math.min(1, dt / F.blend) : 1);
    root.updateMatrixWorld(true);
    // 位置が一度に動いたとき（得点のあとに立ち位置へもどる、リプレイなど）は、置いた足を忘れる
    root.getWorldPosition(rp);
    if (lastOk && rp.distanceTo(last) > 1.0 * size) reset();
    last.copy(rp);
    lastOk = true;
    if (W < 0.002 || !(dt > 0)) {
      if (W < 0.002) reset();
      return;
    }
    // 体の前の向き。脚がまっすぐなときに、ひざを曲げる側を決めるのに使う
    FW.set(0, 0, -1).transformDirection(root.matrixWorld);
    FW.y = 0;
    FW.normalize();
    runMode = runMode ? ctx.run > F.runOn - 0.1 : ctx.run > F.runOn;
    const ankle = ref.ankle * size;
    const speed = ctx.speed || 0;
    wish.copy(ctx.vel);
    wish.y = 0;

    // 動きのままの足首とつま先の位置、足の向きを読む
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
    // 足ごとに、置くか上げるかを決める
    const order = legs.map((l, i) => i);
    if (!runMode) {
      // 置きたい場所から遠い足を先に調べて、先に踏み出させる
      const err = legs.map((l) =>
        l.planted ? Math.hypot(l.anim.x + wish.x * F.lead - l.P.x, l.anim.z + wish.z * F.lead - l.P.z) : -1,
      );
      order.sort((a, b) => err[b] - err[a]);
    }
    for (const i of order) {
      const l = legs[i];
      const o = legs[1 - i];
      const hA = l.anim.y - g - ankle; // 足首の高さ。立つと 0
      if (!l.planted && !l.sw) plantAt(l, l.anim.x, g + ankle, l.anim.z);
      let vA = 0;
      let vT = 0;
      if (runMode) {
        vA = Math.hypot(l.anim.x - l.prev.x, l.anim.z - l.prev.z) / dt;
        vT = Math.hypot(l.animT.x - l.prevT.x, l.animT.z - l.prevT.z) / dt;
        const hT = l.animT.y - g - toeH; // つま先の高さ。立つと 0
        // 1歩の途中で走り出したら、走る動きへもどす
        if (l.sw && l.sw.kind === 'step') l.sw = { kind: 'rel', t: 0, T: F.release, from: l.T.clone(), f0: l.flat };
        const drift = Math.hypot(l.anim.x - l.P.x, l.anim.z - l.P.z) > F.drift * size;
        if (l.planted) {
          if (l.toe && hA > F.pivot * size && !drift) {
            // かかとが上がったので、つま先を止めて蹴り出す
            l.planted = false;
            l.sw = { kind: 'toe', t: 0, P: l.toeW.clone().setY(Math.max(l.toeW.y, g + toeH)), f0: l.flat, f1: 0 };
          } else if (hA > F.up * size || drift) {
            l.planted = false;
            l.sw = { kind: 'rel', t: 0, T: F.release, from: l.P.clone(), f0: l.flat };
          }
        } else if (l.sw?.kind === 'toe') {
          if (hT > F.up * size || Math.hypot(l.animT.x - l.sw.P.x, l.animT.z - l.sw.P.z) > F.drift * size) {
            l.sw = { kind: 'rel', t: 0, T: F.release, from: l.T.clone(), f0: l.flat };
          } else if (l.sw.strike && hA < F.down * size) plantAt(l, l.T.x, g + ankle, l.T.z); // つま先に続いて、かかとも着いた
        } else if (l.sw && l.sw.t > 0.04) {
          if (hA < F.down * size && vA < F.still * size) plantAt(l, l.anim.x, g + ankle, l.anim.z);
          else if (l.toe && hT < F.down * size && vT < F.still * size)
          // つま先から着いた（後ろ向きに走るときや、止まるとき）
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
        // 走る動きからもどる途中なら、1歩踏み出して置く。遠いほど時間をかけ、足を高く上げる
        const d = Math.hypot(l.anim.x + wish.x * F.lead - l.T.x, l.anim.z + wish.z * F.lead - l.T.z) / size;
        let T = clamp(F.swingMin + d * F.catchK, F.swingMin, F.swing);
        // もう片方の足も1歩の途中なら、それより後に着くようにする。両足がそろって着地するのを防ぐ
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
        // もう片方の足が着いているか、もうすぐ着く
        const free = o.planted || (o.sw && o.sw.t > o.sw.T * 0.55);
        l.settle = speed < 0.3 && err > F.settle * size ? l.settle + dt : 0;
        if (free && (err > (F.step + F.stepK * speed) * size || turn > F.turn || l.settle > F.settleT)) {
          const T = Math.max(F.swingMin, F.swing - F.swingK * speed);
          l.planted = false;
          l.settle = 0;
          l.sw = { kind: 'step', t: 0, T, from: l.P.clone(), h: Math.min(F.liftMax, F.lift + F.liftK * speed) * size };
        }
      }
      // 足首の行き先を決める
      if (l.planted) l.T.set(l.P.x, Math.max(l.P.y, l.anim.y), l.P.z);
      else if (l.sw) {
        const s = l.sw;
        s.t += dt;
        const u = Math.min(1, s.t / s.T);
        const k = smoothstep(0, 1, s.t / s.T);
        if (s.kind === 'step') {
          // 着く場所。着くまでに体が進む分と、さらに lead 秒分だけ先にする。足が着いている間に、体がその上を通りすぎる
          const rem = Math.max(0, s.T - s.t) + F.lead;
          // 着く場所を決めなおすのは、1歩の aim の割合まで。そのあとは速さが変わっても動かさない
          if (!s.e || s.t < s.T * F.aim) s.e = [l.anim.x + wish.x * rem, l.anim.z + wish.z * rem];
          const [ex, ez] = s.e;
          // 1歩の初めと終わりの liftLead の割合は、足を上げ下げするだけで横へは動かさない。
          // 高さはすぐに上がり、最後はまっすぐ下りる
          const kx = (s.kx = smoothstep(0, 1, (u - F.liftLead) / (1 - 2 * F.liftLead)));
          // 足首の高さの基準。もとの動きのほうが高ければ、そちらに合わせる
          const base = Math.max(g + ankle, l.anim.y);
          // 浮いた所から踏み出したときの、残りの高さ。着くまでに 0 にする
          const y0 = Math.max(0, s.from.y - base) * (1 - k);
          const arc = s.h * Math.pow(Math.sin(Math.PI * u), 0.6);
          l.T.set(s.from.x + (ex - s.from.x) * kx, base + y0 + arc, s.from.z + (ez - s.from.z) * kx);
          // つま先も同じ弧で上げる。足の形によっては途中で足先が下を向くので、地面をこする分だけ足全体を上げる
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
          // 蹴り出し。つま先を s.P に止め、かかとはもとの動きに合わせて上げる
          l.flat = s.f0 + (s.f1 - s.f0) * smoothstep(0, 1, s.t / F.roll);
          TOE.subVectors(l.animT, l.anim); // 足首からつま先へ
          animQ(l);
          _q.copy(QA).slerp(l.Q, l.flat); // footRot で決まるのと同じ向き
          TOE.applyQuaternion(_q2.copy(QA).invert().premultiply(_q));
          l.T.subVectors(s.P, TOE);
        } else {
          // 足の位置と向きを、走る動きへもどす
          l.flat = (s.f0 || 0) * (1 - k);
          l.T.set(
            s.from.x + (l.anim.x - s.from.x) * k,
            Math.max(l.anim.y, g + ankle),
            s.from.z + (l.anim.z - s.from.z) * k,
          );
          // もどし終わっても状態は変えない。走る動きで次に足が着いたら、また止める
          s.t = Math.min(s.t, s.T);
        }
      } else l.T.copy(l.anim);
      if (runMode && !l.planted && l.sw?.kind !== 'toe') {
        // 速く動いている足は、足首とつま先が地面から clear m 浮くまで上げる。遅くなるにつれて、地面へもどす
        const c = F.clear * size * smoothstep(0, 1, (Math.max(vA, vT) - F.still * size) / (F.clearV * size));
        const lift = Math.max(0, g + ankle + c - l.T.y, g + toeH + c - (l.T.y + l.animT.y - l.anim.y));
        l.T.y += lift;
      }
      l.T.y = Math.max(l.T.y, g + ankle * 0.98); // 地面に埋まらないようにする
      if (l.planted) {
        l.pt += dt;
        l.flat = l.pf0 + (1 - l.pf0) * smoothstep(0, 1, l.pt / F.roll);
      } else if (l.sw?.kind === 'step') {
        // 空中ではもとの動きの向きにして、着くときに平らにする
        const u = Math.min(1, l.sw.t / l.sw.T);
        l.flat = (1 - Math.sin(Math.PI * u)) * (u < 0.5 ? (l.sw.f0 ?? 1) : 1);
      } else if (!l.sw) l.flat = 0;
      l.prev.copy(l.anim);
      l.prevT.copy(l.animT);
    }
    solve(W, size, g, dt, null);
  }

  // 脚を行き先へ動かす。w は足を止める強さ。脚が届かないときは腰を下げる。
  // fixed を渡すと、腰をその量（m）だけ下げる（リプレイ用）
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

  // リプレイ用に、脚の状態を21個の数で書き出す。
  // 足ごとに9個（行き先・平らさ・yaw・足のワールドの向き）と、止める強さ・腰を下げた量・地面の高さ。
  // リプレイの脚は手づくりの骨の動きで再生するので、走っているときの足の向きは、記録した値で上書きする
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
  // snapshot で書き出した状態を、今の姿勢に当てる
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
      plantQ(l); // 今の姿勢の向きをもとに平らにする
    });
    solve(w, size, g, 0, a[k + LEG * 2 + 1]);
    legs.forEach((l, i) => {
      // 足を、記録したワールドの向きにする。拡大率と左右の反転は変えない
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
