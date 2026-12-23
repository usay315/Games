// 動き（act）の再生。始める・進める・打つ瞬間に合わせる。動きの中身は js/avatar/actions.js、くせは js/avatar/quirks.js にある
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { smoothstep } from '../util.js';
import { ACTIONS } from './actions.js';
import { mixPose, sample, sampleLag } from './pose-math.js';
import { READY } from './poses.js';
import { QUIRK } from './quirks.js';

const ANIM = CONFIG.anim;
// ラケットの芯の位置を sample() でつなぐときの、基準の値
const PATH_BASE = { v: [0, 0, 0] };

// p はキャラの情報、hand は利き手（右 1、左 -1）、sweetSpot はラケットの芯の目印。
// 跳ぶ動きでは onJump(高さ)、ボールを打ったときは onHit() を呼ぶ
export function createActionPlayer({ p, hand, root, sweetSpot, onJump, onHit }) {
  // いまの動き。なければ null
  let act = null;
  const aim = new THREE.Vector3();
  const point = new THREE.Vector3();

  const newAct = (name, def) => ({
    name,
    def,
    t: 0, // 始めてからの秒数
    hitAt: 0, // 打った時刻。0 ならまだ
    hitPending: false, // hit() を受けとったが、まだ振りに反映していない
    contactAt: null, // 当たる姿勢になる時刻。null なら、まだためている
    expectIn: null, // 先読みで届いた、当たるまでの秒数
    aim, // 当たる位置（ワールド座標）。aimOn が true のときだけ使う
    aimOn: false,
    reach: 0, // 腕をボールへ伸ばす強さ（0〜1）
    lastPose: null, // 直前のポーズ。途中から次の動きへつなぐときに使う
    swingKeys: null, // 前への振りのキー。swingFrom は振りはじめた時刻で、当たる瞬間が 0
    swingFrom: 0,
    swingT: 0,
    racketFrom: null, // 振りはじめたときのラケットの芯の位置（キャラから見た座標）
    looped: false, // くり返しの2周目からと、fade なしの hold では true。待つ姿勢と混ぜない
    calm: false, // くせを途中でやめて、元のポーズへ戻しているところ
  });

  // 動きを始める。すでに同じ振りを構えているときは、ためをやり直さない
  function start(name, o = {}) {
    if (name === 'split' && act && act.name !== 'split') return;
    if (act && act.name === name && act.def.pre && !act.hitAt) return;
    act = newAct(name, ACTIONS[name]?.(p, hand, o));
  }

  // ポーズを1つ、止めて見せる。null でやめる。fade が true なら、いまの姿勢から滑らかに移る
  function hold(pose, fade = false) {
    act = null;
    if (!pose) return;
    const keys = [
      [0, pose],
      [1e9, pose],
    ];
    act = newAct('hold', { keys });
    act.t = fade ? 0 : 1;
    act.looped = !fade;
  }

  // ---------- 待つ間のくせ ----------

  // くせを始める。台座の立ちポーズ（hold）の間なら、そのポーズから始めて、終わったら戻る
  function playQuirk(name) {
    if (!QUIRK[name]) return;
    const held = act?.name === 'hold' ? act : null;
    const base = held ? held.def.keys[0][1] : READY;
    const { keys, face } = QUIRK[name](base);
    const speed = CONFIG.quirk.speed || 1;
    const onBase = (pose) => (held ? { ...base, ...pose } : pose);
    act = newAct('quirk', {
      keys: keys.map(([t, pose]) => [t / speed, onBase(pose)]),
      face,
      after: held,
      noFade: true,
    });
  }
  // くせを途中でやめ、0.2秒で元のポーズへ戻す
  function calmQuirk() {
    if (act?.name !== 'quirk' || act.calm) return;
    const { after } = act.def;
    if (!act.lastPose) {
      act = after || null;
      return;
    }
    const keys = [
      [0, act.lastPose],
      [0.2, after ? after.def.keys[0][1] : null],
    ];
    act = { ...act, calm: true, t: 0, def: { keys, after, noFade: true } };
  }

  // ---------- 打つ瞬間に合わせる ----------

  // 先読み。あと seconds 秒で、target（ワールド座標）でボールに当たりそうなことを伝える
  function expect(seconds, target) {
    if (!act || !act.def.pre || act.hitAt) return;
    aimAt(target);
    if (act.contactAt == null) act.expectIn = seconds;
  }
  // ボールを打った瞬間に呼ぶ。「当たる姿勢」になるように振りぬく。target はボールの位置（ワールド座標）
  function hit(target) {
    if (!act || !act.def.pre || act.hitAt) return;
    act.hitAt = act.t || 1e-6;
    act.hitPending = true;
    aimAt(target);
    onHit();
  }
  function aimAt(target) {
    if (!target) return;
    act.aim.copy(target);
    act.aimOn = true;
  }

  // 打ったあと、「当たる姿勢」になるまでの残りの秒数。0 以下ならもうなった。振っていなければ null
  function contactIn() {
    if (!act || !act.def.pre || !act.hitAt) return null;
    if (act.contactAt == null || act.hitPending) return act.def.late ?? ANIM.swingLate;
    return act.contactAt - act.t;
  }
  // 打ってからの秒数。振っていなければ null
  const sinceHit = () => (act && act.hitAt ? act.t - act.hitAt : null);

  // ためから、前への振りを始める。contactAt は当たる姿勢になる時刻（act.t の時計）。
  // いまの姿勢とラケットの位置から始めるので、ためが終わっていなくても動きが飛ばない
  function startSwing(contactAt) {
    const from = act.t - contactAt;
    act.contactAt = contactAt;
    act.swingFrom = from;
    act.swingKeys = [[from, act.lastPose], ...act.def.post.filter(([t]) => t > from + 0.004)];
    act.racketFrom = root.worldToLocal(sweetSpot.getWorldPosition(new THREE.Vector3())).toArray();
    // サーブとスマッシュは、前へ振りはじめると同時に跳ぶ。跳び上がりの頂点の近くで当たる
    if (act.def.jump) onJump(act.def.jump);
  }

  // 先読み（expect）と打った知らせ（hit）を、振りに反映する。
  // 時計を進めたフレームで受けとる。そうしないと、ゲームの時間と1フレームずれる
  function applyTiming() {
    if (act.expectIn != null && act.contactAt == null && !act.hitAt && act.expectIn <= ANIM.swingFwd) {
      startSwing(act.t + act.expectIn);
    }
    act.expectIn = null;
    if (!act.hitPending) return;
    act.hitPending = false;
    const { late } = act.def;
    if (act.contactAt == null) {
      // 先読みできなかったときは、すぐに振る。サーブとスマッシュは late 秒かける
      startSwing(act.t + (late ?? ANIM.swingLate));
      if (late != null) return;
    }
    // 先読みとずれて当たったときは、約0.01秒後に当たる姿勢へ合わせる
    act.contactAt = act.t - Math.max(Math.min(act.t - act.contactAt, -0.008), -0.012);
  }

  // ---------- ポーズ ----------

  // いまの動きを dt 秒進めて、ポーズを返す。動きがなければ base（待つ・走る）を返す
  function advance(base, dt) {
    if (!act) return base;
    act.t += dt;
    act.reach = 0;
    return act.def.pre ? swingPose(base) : keyPose(base);
  }

  // 2段の振り。ためて待ち、ボールが届く swingFwd 秒前に前へ振りはじめ、当たる瞬間に「当たる姿勢」になる
  function swingPose(base) {
    applyTiming();
    const { pre, hold } = act.def;
    let next;
    let weight = 1;
    if (act.contactAt == null) {
      next = sampleLag(pre, act.t, base, ANIM.lag);
      weight = smoothstep(0, 0.07, act.t);
      if (act.t > pre[pre.length - 1][0] + hold) hit();
    } else {
      // 当たる瞬間を 0 とした時間（秒）
      let t = act.t - act.contactAt;
      // 振りはじめたのに当たらないときは、当たる直前の姿勢で少し待つ
      if (!act.hitAt) {
        if (t > ANIM.swingWait) hit();
        t = Math.min(t, -0.008);
      }
      act.swingT = t;
      const keys = act.swingKeys;
      if (t >= keys[keys.length - 1][0]) {
        act = null;
        return base;
      }
      next = sampleLag(keys, t, base, ANIM.lag);
      if (act.aimOn) {
        act.reach = ANIM.ik * smoothstep(ANIM.ikFrom, ANIM.ikFrom * 0.15, t) * (1 - smoothstep(0.02, ANIM.ikTo, t));
      }
    }
    return (act.lastPose = mixPose(base, next, weight));
  }

  // keys を最初から最後まで通す動き
  function keyPose(base) {
    const { keys, loop, noFade } = act.def;
    const end = keys[keys.length - 1][0];
    if (loop && act.t >= end) {
      act.t -= loop;
      act.looped = true;
    }
    if (!loop && act.t >= end) {
      // くせのあとは、台座の立ちポーズへ戻る
      act = act.def.after || null;
      if (!act) return base;
      act.t = Math.max(act.t, 1);
      return advance(base, 0);
    }
    const weight = act.looped || noFade ? 1 : smoothstep(0, 0.07, act.t);
    const out = mixPose(base, sample(keys, act.t, base), weight);
    // 途中でやめるときは、この姿勢から戻す
    if (act.name === 'quirk') act.lastPose = out;
    return out;
  }

  // ラケットの芯を持っていく位置（ワールド座標）を out に入れ、腕を伸ばす強さ（0〜1）を返す。
  // ため、当たる位置、振りぬきを、滑らかな曲線でつなぐ
  function racketTarget(out) {
    const { pre, racketKeys } = act.def;
    let weight;
    if (act.contactAt == null) {
      out.fromArray(pathPoint('tb'));
      weight = ANIM.path * smoothstep(0.03, pre[pre.length - 1][0] + 0.06, act.t);
    } else {
      const from = act.swingFrom;
      const rest = racketKeys.filter(([t]) => t > from + 0.004).map(([t, name]) => [t, { v: pathPoint(name) }]);
      out.fromArray(sample([[from, { v: act.racketFrom }], ...rest], act.swingT, PATH_BASE).v);
      weight = Math.max(ANIM.path * (1 - smoothstep(0.28, 0.48, act.swingT)), act.reach);
    }
    root.localToWorld(out);
    return weight;
  }
  // 通り道の点（キャラから見た座標）。当たる位置は、ボールの位置がわかっていればそちらにする
  function pathPoint(name) {
    if (name === 'c' && act.aimOn) return root.worldToLocal(point.copy(act.aim)).toArray();
    return act.def.racketPath[name].map((v) => v * (p.height || 1));
  }

  return {
    get act() {
      return act;
    },
    start,
    hold,
    playQuirk,
    calmQuirk,
    expect,
    hit,
    contactIn,
    sinceHit,
    advance,
    racketTarget,
  };
}
