// 待つ・走る・横歩き・後ろ歩きの姿勢を、移動の速度から作る
import { CONFIG } from '../config.js';
import { TAU, clamp, lerp, smoothstep } from '../util.js';
import { mixPose } from './pose-math.js';
import { READY, SERVE_WAIT } from './poses.js';

const ANIM = CONFIG.anim;
const FEET = ANIM.feet;
// 走るときのひざの角度（ラジアン）。phase は足の運びの位相
const runKnee = (phase) => -0.3 - 1.1 * (0.5 + 0.5 * Math.sin(phase));
const LEG_NAMES = ['rUL', 'rLL', 'rF', 'lUL', 'lLL', 'lF'];

// hand は利き手（右 1、左 -1）。planted は足を地面に止めるか（js/feet.js）。true のとき、歩く足は js/feet.js が置き、
// 走る脚はモデルの動きを使うので、ここでは脚を待つ構えのままにする。
// runU はモデルの走る動きの速さ（js/mixamo.js）で、モデルがなければ undefined
export function createLocomotion({ root, hand, planted, runU }) {
  // 移動の状態。js/mixamo.js が動きの切りかえに使う。run は走る動きの強さ、step は横歩きと後ろ歩きの強さ（0〜1）、
  // speed は速さ（m/s）、back は後ろ向きか、timeScale は走る動きの再生速度（undefined なら js/mixamo.js が決める）
  const loco = { run: 0, step: 0, speed: 0, back: false, timeScale: undefined };
  // 横歩き・後ろ歩き・走りの割合（0〜1）
  const gait = { side: 0, backpedal: 0, run: 0 };
  let runPhase = 0;
  let stepPhase = 0;
  // 足を地面に止めるときの、走る向きへの腰のひねりと、後ろ向きに走っているか
  let hipTwist = 0;
  let runBack = false;

  // info は update（js/avatar.js）に渡されたもの、size は体の大きさ、serveW はサーブを打つ前の立ち方の強さ（0〜1）
  function pose(dt, info, size, serveW) {
    const yaw = root.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // 大きい体ほど歩幅が広く、ゆっくりに見えるように、速さを size で割る
    const vx = info.vel.x / size;
    const vz = info.vel.z / size;
    // キャラから見た速度。lx は右、lz は後ろが正。左ききは骨の左右が逆なので反転する
    const lx = (c * vx - s * vz) * hand;
    const lz = s * vx + c * vz;
    const speed = Math.hypot(lx, lz);
    const amount = clamp(speed / 5.5, 0, 1); // 走る形の強さ
    const back = lz > 0.5 * speed && speed > 0.5; // 後ろに下がっている
    runPhase += dt * (5 + speed * 2.0);
    stepPhase += dt * TAU * (1.4 + speed * 0.5);
    updateGait(dt, lx, speed, back);
    const { side, backpedal } = gait;
    loco.speed = speed;
    loco.step = side + backpedal;

    // 進む向きへ下半身をひねる角度と、上半身をネットの向きへ戻す角度。戻す分は、背骨と胸に同じ角度ずつかける
    let hipTurn;
    let chestTurn;
    if (planted) {
      // 腰ごと進む向きへひねり、走る動きの足の向きをそろえる。
      // 上半身は chestMax までネットへ戻す。残りは体ごと走る向きを向く
      hipTurn = twistHips(dt, lx, lz, speed) * gait.run;
      chestTurn = clamp(hipTurn, -FEET.chestMax, FEET.chestMax) * 0.5;
      loco.run = gait.run;
      loco.back = runBack;
      // 足が地面についている間の速さを、移動の速さに合わせる。合わないと足がすべって見える
      loco.timeScale = runU > 0 ? Math.max(0.35, speed / runU) : undefined;
    } else {
      hipTurn = back ? 0 : clamp(Math.atan2(lx, -lz), -1.3, 1.3) * amount * (1 - side);
      chestTurn = hipTurn * 0.5;
      loco.run = amount * (1 - side - backpedal);
      loco.back = back;
    }

    const stand = serveW > 0.001 ? mixPose(READY, SERVE_WAIT, serveW) : READY;
    // 待つ間は、ひざで小さくリズムをとる。ひざを曲げた分だけ腰を下げ、足を地面から離さない
    const bounce =
      ANIM.readyBounce * Math.abs(Math.sin(info.time * ANIM.readyBounceSpeed)) * (1 - amount) * (1 - serveW);
    let out = upperBody(stand, amount, back, info.time, hipTurn, chestTurn);
    if (planted) {
      standingLegs(out, stand, bounce);
      // 動いている間は腰を少し下げる
      out.hipY = stand.hipY - 0.44 * bounce - FEET.moveDip * smoothstep(0.3, 2, speed) * (1 - loco.run);
    } else {
      runningLegs(out, stand, bounce, amount, back);
    }
    if (side > 0.001) out = mixPose(out, sidestep(stand, out, lx >= 0), side);
    if (backpedal > 0.001) out = mixPose(out, backstep(stand, out), backpedal);
    return out;
  }

  // 歩き方の割合。横歩きは、ネットを向いたまま足を交差させずに横へ動く。速いときは、下半身をひねって走る。
  // ゆっくり下がるときは、小またで後ろ歩きをする
  function updateGait(dt, lx, speed, back) {
    const lateral = speed > 0.3 ? Math.abs(lx) / speed : 0;
    const side =
      smoothstep(0.55, 0.8, lateral) *
      smoothstep(0.3, 0.9, speed) *
      (1 - smoothstep(ANIM.shuffleMax - 0.8, ANIM.shuffleMax, speed));
    const backpedal = back
      ? smoothstep(0.3, 0.9, speed) * (1 - smoothstep(ANIM.backpedalMax - 0.6, ANIM.backpedalMax, speed)) * (1 - side)
      : 0;
    if (!planted) {
      gait.side = side;
      gait.backpedal = backpedal;
      return;
    }
    // 滑らかに切りかえる。急に止まるときも、体のひねりが1フレームで戻らない
    const k = dt > 0 ? 1 - Math.exp(-dt / FEET.gaitT) : 1;
    gait.side += (side - gait.side) * k;
    gait.backpedal += (backpedal - gait.backpedal) * k;
    // runFrom〜runTo（m/s）の間で、モデルの走る動きへ切りかえる。それより遅いときは、js/feet.js が足を1歩ずつ置く
    const run = smoothstep(FEET.runFrom, FEET.runTo, speed) * (1 - gait.side - gait.backpedal);
    gait.run += (run - gait.run) * k;
  }

  // 走る向きへの腰のひねりを進めて返す。斜め後ろへは、腰を大きくひねって前向きに走る。
  // 真後ろに近いときだけ、後ろ向きに走る
  function twistHips(dt, lx, lz, speed) {
    const heading = Math.atan2(lx, -lz); // 進む向き（0 が前、+π/2 が右）
    if (speed > 0.8) runBack = Math.abs(heading) > (runBack ? FEET.backOff : FEET.backOn);
    let want = hipTwist;
    if (speed >= 0.3) {
      want = runBack
        ? clamp(heading - Math.sign(heading) * Math.PI, -1.3, 1.3)
        : clamp(heading, -FEET.twistMax, FEET.twistMax);
    }
    hipTwist += (want - hipTwist) * (1 - Math.exp(-dt * FEET.twistSpeed));
    return hipTwist;
  }

  // 脚を除いた形。待つ構え stand と走る形を、amount の割合で混ぜる。脚と腰の高さは、このあとで入れる
  function upperBody(stand, amount, back, time, hipTurn, chestTurn) {
    const swing = Math.sin(runPhase) * (back ? -1 : 1);
    return {
      hipY: 0,
      roll: 0,
      pv: 0,
      gnd: 0,
      air: 0,
      hips: [0, -hipTurn, 0],
      spine: [lerp(stand.spine[0], -0.3, amount), chestTurn, 0],
      chest: [lerp(stand.chest[0], -0.05, amount), chestTurn, Math.sin(time * 2.5) * 0.04 * (1 - amount)],
      neck: [lerp(stand.neck[0], 0.08, amount), 0, 0],
      head: [lerp(stand.head[0], 0.2, amount), 0, Math.sin(time * 2.5 + 0.6) * 0.04 * (1 - amount)],
      rUA: [
        lerp(stand.rUA[0], -0.7 * swing + 0.25, amount),
        lerp(stand.rUA[1], 0, amount),
        lerp(stand.rUA[2], 0.15, amount),
      ],
      rLA: [lerp(stand.rLA[0], 1.3, amount), 0, 0],
      rH: [lerp(stand.rH[0], 0.2, amount), 0, 0],
      lUA: [lerp(stand.lUA[0], 0.7 * swing + 0.25, amount), 0, lerp(stand.lUA[2], -0.15, amount)],
      lLA: [lerp(stand.lLA[0], 1.3, amount), 0, 0],
      lH: [0, 0, 0],
    };
  }

  function standingLegs(out, stand, bounce) {
    out.rUL = [stand.rUL[0] + bounce, 0, stand.rUL[2]];
    out.rLL = [stand.rLL[0] - 2 * bounce, 0, 0];
    out.rF = [stand.rF[0] + bounce, 0, stand.rF[2]];
    out.lUL = [stand.lUL[0] + bounce, 0, stand.lUL[2]];
    out.lLL = [stand.lLL[0] - 2 * bounce, 0, 0];
    out.lF = [stand.lF[0] + bounce, 0, stand.lF[2]];
  }

  // 待つ構えの脚と走る脚を、amount の割合で混ぜる
  function runningLegs(out, stand, bounce, amount, back) {
    const swing = Math.sin(runPhase) * (back ? -1 : 1);
    out.hipY = lerp(stand.hipY - 0.44 * bounce, -0.02 + 0.04 * Math.abs(Math.cos(runPhase)), amount);
    out.rUL = [lerp(stand.rUL[0] + bounce, 0.8 * swing + 0.2, amount), 0, lerp(stand.rUL[2], 0.03, amount)];
    out.rLL = [lerp(stand.rLL[0] - 2 * bounce, runKnee(runPhase + 2.2), amount), 0, 0];
    out.rF = [lerp(stand.rF[0] + bounce, 0.25, amount), 0, lerp(stand.rF[2], 0, amount)];
    out.lUL = [lerp(stand.lUL[0] + bounce, -0.8 * swing + 0.2, amount), 0, lerp(stand.lUL[2], -0.03, amount)];
    out.lLL = [lerp(stand.lLL[0] - 2 * bounce, runKnee(runPhase + 2.2 + Math.PI), amount), 0, 0];
    out.lF = [lerp(stand.lF[0] + bounce, 0.25, amount), 0, lerp(stand.lF[2], 0, amount)];
  }

  // 横歩きの形。両足を同時に開いて閉じる。足は半周ずつ交代で上げ、進む側の足から上げる
  function sidestep(stand, current, toRight) {
    const out = stepBody(stand, -0.2);
    if (planted) return keepLegs(out, current);
    const open = 0.5 - 0.5 * Math.cos(stepPhase); // 足の開き（0〜1）
    const lead = Math.max(0, Math.sin(stepPhase));
    const follow = Math.max(0, -Math.sin(stepPhase));
    const rUp = toRight ? lead : follow;
    const lUp = toRight ? follow : lead;
    out.rUL = [0.4 + 0.45 * rUp, 0, 0.1 + 0.32 * open];
    out.rLL = [-0.75 - 0.8 * rUp, 0, 0];
    out.rF = [0.35 + 0.25 * rUp, 0, 0];
    out.lUL = [0.4 + 0.45 * lUp, 0, -0.1 - 0.32 * open];
    out.lLL = [-0.75 - 0.8 * lUp, 0, 0];
    out.lF = [0.35 + 0.25 * lUp, 0, 0];
    return out;
  }

  // 後ろ歩きの形。上げた足を後ろへ小さく動かす
  function backstep(stand, current) {
    const out = stepBody(stand, -0.1);
    if (planted) return keepLegs(out, current);
    const wave = Math.sin(stepPhase);
    const rUp = Math.max(0, wave);
    const lUp = Math.max(0, -wave);
    out.rUL = [0.35 - 0.25 * wave, 0, 0.1];
    out.rLL = [-0.65 - 0.6 * rUp, 0, 0];
    out.rF = [0.3 + 0.25 * rUp, 0, 0];
    out.lUL = [0.35 + 0.25 * wave, 0, -0.1];
    out.lLL = [-0.65 - 0.6 * lUp, 0, 0];
    out.lF = [0.3 + 0.25 * lUp, 0, 0];
    return out;
  }

  // 横歩きと後ろ歩きの上半身。lean は背骨の傾きで、負なら前かがみ
  const stepBody = (stand, lean) => ({
    ...stand,
    hipY: planted ? -0.1 : -0.1 - 0.04 * Math.abs(Math.sin(stepPhase)),
    spine: [lean, 0, 0],
    chest: [-0.06, 0, 0],
    head: [0.1, 0, 0],
  });
  function keepLegs(out, current) {
    for (const name of LEG_NAMES) out[name] = current[name];
    return out;
  }

  return { loco, pose };
}
