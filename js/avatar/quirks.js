// 待つ間のくせ（CONFIG.quirk）と、台座の立ちポーズでの息・揺れ・よそ見
import { CONFIG } from '../config.js';
import { featureOn } from '../url-params.js';
import { TAU } from '../util.js';
import { mixPose } from './pose-math.js';
import { FORE } from './poses.js';

const IDLE = CONFIG.quirk;
export const QUIRK_ON = featureOn(IDLE);

// ---------- くせの動き ----------
// それぞれ、元のポーズ base（台座の立ちポーズか待つ構え）を受けとり、{ keys, face } を返す。
// keys は [秒, ポーズ] の並び。ポーズには動かす骨だけを書き、null は base に戻ることを表す。face は表情

// 太ももの角度 thigh、すねの角度 shin、脚の開き open から、足が地面につく腰の上下（m）を出す
const hipHeight = (thigh, shin, open) => 0.41 * (Math.cos(thigh) + Math.cos(thigh + shin)) * Math.cos(open) - 0.82;
// 足の位置を変えずに、太ももの角度を thigh にした脚の形。前後の位置が base と同じになるよう、すねの角度を決める。
// toe はつま先立ちの角度（ラジアン）
const bentLegs = (base, thigh, toe = 0) => {
  const openR = base.rUL[2];
  const openL = base.lUL[2];
  // 元のポーズでの足の前後の位置
  const forward = Math.sin(base.rUL[0]) + Math.sin(base.rUL[0] + base.rLL[0]);
  const shin = Math.asin(Math.max(-1, Math.min(1, forward - Math.sin(thigh)))) - thigh;
  return {
    hipY: hipHeight(thigh, shin, Math.abs(openR)) + toe * 0.12,
    rUL: [thigh, 0, openR],
    rLL: [shin, 0, 0],
    rF: [-(thigh + shin) - toe, 0, base.rF[2]],
    lUL: [thigh, 0, openL],
    lLL: [shin, 0, 0],
    lF: [-(thigh + shin) - toe, 0, base.lF[2]],
  };
};
// ラケットを持つ手を下げた形。もう片方の手を顔へ近づけるくせで、ラケットが顔にかからないようにする
const RACKET_DOWN = { rUA: [0.25, 0, 0.3], rLA: [0.5, 0, 0], rH: [0.3, 0, 0] };
export const QUIRK = {
  // ラケットを前で2回転。最後の角度に2回転ぶんを足し、逆に回って戻らないようにする
  spin: (base) => {
    const arm = { rUA: [0.55, 0, 0.3], rLA: [1.45, 0, 0] };
    const turned = (n) => ({ ...arm, rH: [0.1, n * TAU, 0] });
    return {
      keys: [
        [0, null],
        [0.28, turned(0)],
        [0.6, turned(0.5)],
        [0.9, turned(1)],
        [1.2, turned(1.5)],
        [1.5, turned(2)],
        [1.9, { rH: [base.rH[0], base.rH[1] + 2 * TAU, base.rH[2]] }],
      ],
    };
  },
  // その場で、つま先で3回跳ねる
  hop: (base) => {
    const down = { ...bentLegs(base, 0.6), spine: [-0.15, 0, 0] };
    const up = {
      ...bentLegs(base, Math.min(0.3, base.rUL[0]), 0.12),
      spine: [-0.05, 0, 0],
      lUA: [0.5, 0, -0.35],
      rUA: [0.4, 0, 0.35],
    };
    return {
      keys: [
        [0, null],
        [0.16, down],
        [0.3, up],
        [0.44, down],
        [0.58, up],
        [0.72, down],
        [0.86, up],
        [1.0, down],
        [1.25, null],
      ],
      face: 'happy',
    };
  },
  // ラケットを持たない腕の力こぶを2回見せる。顔も力こぶの方を向く
  flex: () => {
    const bulge = (k) => ({
      lUA: [0.1, 0, -1.45],
      lLA: [0.2, 0, -1.6 - 0.35 * k],
      lH: [0, 0, -0.3],
      chest: [0.05, 0.12, 0],
      head: [0.05, 0.55, 0.1],
      spine: [0.05, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.35, bulge(0)],
        [0.6, bulge(1)],
        [0.85, bulge(0.2)],
        [1.1, bulge(1)],
        [1.6, bulge(0.6)],
        [2.0, null],
      ],
      face: 'happy',
    };
  },
  // 両腕を上へ伸ばし、体を左右に曲げる
  stretch: () => {
    const bend = (s) => ({
      rUA: [2.85, 0, 0.18],
      rLA: [0.25, 0, 0],
      lUA: [2.85, 0, -0.18],
      lLA: [0.25, 0, 0],
      spine: [0.12, 0, s * 0.12],
      chest: [0.08, 0, s * 0.16],
      head: [0.2, 0, s * 0.1],
    });
    return {
      keys: [
        [0, null],
        [0.45, bend(0)],
        [0.85, bend(1)],
        [1.3, bend(-1)],
        [1.65, bend(0)],
        [2.1, null],
      ],
    };
  },
  // あくび。ラケットの手を上へ伸ばし、もう片方の手を口へ
  yawn: () => {
    const reach = {
      rUA: [2.4, 0, 0.45],
      rLA: [0.5, 0, 0],
      lUA: [1.25, 0, 0.1],
      lLA: [2.35, 0, 0],
      lH: [0.3, 0, 0],
      spine: [0.15, 0, 0],
      neck: [0.15, 0, 0],
      head: [0.3, 0, 0.08],
    };
    return {
      keys: [
        [0, null],
        [0.5, reach],
        [1.3, { ...reach, head: [0.36, 0, 0.12] }],
        [1.8, null],
      ],
      face: 'surprised',
    };
  },
  // ラケットで靴の先を2回たたく
  tap: (base) => {
    const knock = (k) => ({
      ...bentLegs(base, 0.75),
      spine: [-0.55, 0, 0],
      chest: [-0.15, 0, 0],
      neck: [-0.1, 0, 0],
      head: [-0.35, 0, 0],
      rUA: [0.45 - 0.12 * k, 0, 0.12],
      rLA: [0.25, 0, 0],
      rH: [-0.6 - 0.35 * k, 0, 0],
      lUA: [0.3, 0, -0.25],
      lLA: [0.9, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.35, knock(0)],
        [0.5, knock(1)],
        [0.65, knock(0)],
        [0.8, knock(1)],
        [0.95, knock(0)],
        [1.4, null],
      ],
    };
  },
  // 小さめのフォアの素振り
  swing: (base) => {
    const soft = (p) => mixPose(base, p, 0.75);
    return {
      keys: [
        [0, null],
        [0.35, soft(FORE.tb)],
        [0.62, soft(FORE.c)],
        [0.78, soft(FORE.ft)],
        [1.15, soft(FORE.ft)],
        [1.6, null],
      ],
    };
  },
  // ガットを直す。ラケットを前で横にし、もう片方の手で触る
  strings: () => {
    const pluck = (k) => ({
      rUA: [0.85, 0, 0.12],
      rLA: [1.0, 0, 0],
      rH: [0.35, 1.5, 0],
      lUA: [0.95, 0, 0.12 + 0.05 * k],
      lLA: [1.2, 0, 0],
      lH: [0.2 * k, 0, 0.15 * k],
      spine: [-0.12, 0, 0],
      head: [-0.35, 0, 0],
    });
    return {
      keys: [
        [0, null],
        [0.4, pluck(0)],
        [0.6, pluck(1)],
        [0.8, pluck(0)],
        [1.0, pluck(1)],
        [1.2, pluck(0)],
        [1.4, pluck(1)],
        [1.85, null],
      ],
    };
  },
  // 手品師のおじぎ。ラケットの手を胸へ、もう片方の手を横へ開く
  bow: () => {
    const bowed = {
      spine: [-0.55, 0, 0],
      chest: [-0.12, 0, 0],
      neck: [-0.1, 0, 0],
      head: [-0.25, 0, 0],
      rUA: [0.55, 0, 0.2],
      rLA: [2.0, 0, 0],
      rH: [0.2, 0, 0],
      lUA: [0.35, 0, -1.25],
      lLA: [0.25, 0, 0],
      lH: [0, 0, -0.4],
    };
    return {
      keys: [
        [0, null],
        [0.3, { ...bowed, spine: [-0.05, 0, 0], head: [0.15, 0, 0] }],
        [0.7, bowed],
        [1.05, bowed],
        [1.55, null],
      ],
      face: 'happy',
    };
  },
  // あごに手をあてて、首をかしげる
  think: () => {
    const tilt = (z) => ({
      lUA: [1.0, 0, 0.05],
      lLA: [2.4, 0, 0],
      lH: [0.2, 0, 0],
      ...RACKET_DOWN,
      head: [0.05, 0.2, z],
      neck: [0, 0.1, 0],
    });
    return {
      keys: [
        [0, null],
        [0.5, tilt(0.12)],
        [1.1, tilt(0.2)],
        [1.6, tilt(-0.05)],
        [2.2, null],
      ],
    };
  },
  // 手をおでこにかざして、左、右の順に見る
  look: () => {
    const turn = (y) => ({
      lUA: [2.1, 0, -0.55],
      lLA: [2.0, 0, 0],
      lH: [0.3, 0, 0],
      ...RACKET_DOWN,
      head: [0.05, y, 0],
      neck: [0, y * 0.5, 0],
      chest: [0, y * 0.35, 0],
    });
    return {
      keys: [
        [0, null],
        [0.4, turn(0)],
        [0.85, turn(0.65)],
        [1.2, turn(0.65)],
        [1.75, turn(-0.65)],
        [2.1, turn(-0.65)],
        [2.6, null],
      ],
    };
  },
  // ロボの首。同じポーズのキーを2つ並べて、動いては止まる形にする
  beep: () => {
    const tilt = (z, y = 0) => ({
      head: [0.05, y, z],
      neck: [0, 0, z * 0.4],
      rUA: [0.55, 0, 0.3 + Math.abs(z) * 0.4],
      lUA: [0.55, 0, -0.3 - Math.abs(z) * 0.4],
    });
    return {
      keys: [
        [0, null],
        [0.12, tilt(0.35)],
        [0.45, tilt(0.35)],
        [0.55, tilt(-0.35)],
        [0.9, tilt(-0.35)],
        [1.0, tilt(0, 0.45)],
        [1.3, tilt(0, 0.45)],
        [1.55, null],
      ],
    };
  },
};
export const QUIRK_NAMES = Object.keys(QUIRK);

// ---------- いつするか ----------

// キャラのくせの名前。先頭のものが出やすい。マイせんしゅは、タイプごとに決まる
function quirkNames(p) {
  const key = String(p.modelId || '')
    .split('.')
    .pop();
  if (key.startsWith('my_')) return IDLE.my[p.type] || IDLE.my.other;
  return IDLE.chars[key] || IDLE.my.other;
}

// 止まっている間、ときどきくせを始め、台座の上では体を小さく揺らす。actions は動きの再生（js/avatar/action-player.js）
export function createIdle(p, actions) {
  const names = quirkNames(p);
  // 止まっている時間と、くせを始めるまでの時間（秒）
  let stillT = 0;
  let waitT = IDLE.after;
  // 息・揺れ・よそ見。weight は強さ（0〜1）、lookTo は見る向き、lookYaw は遅れて追いつくいまの向き
  const life = { t: 0, weight: 0, lookT: 1, lookTo: 0, lookYaw: 0 };

  // くせを始めるか、やめるかを決める。info は update に渡されたもの
  function update(dt, info) {
    const speed = Math.hypot(info.vel.x, info.vel.z);
    const name = actions.act?.name;
    if (info.idle && (!name || name === 'hold') && speed < 0.15) {
      stillT += dt;
      if (stillT >= waitT) {
        actions.playQuirk(names.length > 1 && Math.random() > 0.62 ? names[1] : names[0]);
        stillT = 0;
        waitT = IDLE.gap[0] + Math.random() * (IDLE.gap[1] - IDLE.gap[0]);
      }
    } else if (name !== 'quirk') {
      stillT = 0;
      waitT = IDLE.after;
    }
    if (actions.act?.name === 'quirk' && (!info.idle || speed > 0.4)) actions.calmQuirk();
  }

  // 台座の立ちポーズに、息・左右の体重移動・よそ見を足す。何もしないと人形のように見える
  function breathe(pose, dt, info) {
    const want = info.idle && actions.act?.name === 'hold' ? 1 : 0;
    life.weight += (want - life.weight) * (dt > 0 ? Math.min(1, dt / 0.4) : 1);
    const w = life.weight;
    if (w <= 0.001) return;
    const LIFE = IDLE.life;
    life.t += dt;
    if ((life.lookT -= dt) <= 0) {
      life.lookTo = (Math.random() * 2 - 1) * LIFE.look;
      life.lookT = LIFE.lookGap[0] + Math.random() * (LIFE.lookGap[1] - LIFE.lookGap[0]);
    }
    life.lookYaw += (life.lookTo - life.lookYaw) * (1 - Math.exp(-dt * 2.5));
    const breath = Math.sin(life.t * TAU * LIFE.breathHz) * LIFE.breath * w;
    const sway = Math.sin(life.t * TAU * LIFE.swayHz) * LIFE.sway * w;
    const { spine, chest, neck, head, lUA, rUA } = pose;
    pose.spine = [spine[0] + breath * 0.4, spine[1], spine[2] + sway];
    pose.chest = [chest[0] + breath, chest[1], chest[2] - sway * 0.5];
    pose.head = [head[0] - breath * 0.5, head[1] + life.lookYaw * w, head[2] - sway * 0.4];
    pose.neck = [neck[0], neck[1] + life.lookYaw * 0.4 * w, neck[2]];
    pose.lUA = [lUA[0], lUA[1], lUA[2] - breath * 0.3];
    pose.rUA = [rUA[0], rUA[1], rUA[2] + breath * 0.3];
  }

  return { update, breathe };
}
