// 振りの見た目を、球に当たる瞬間に合わせる。
// 打つかどうかとジャストの判定は js/game/player-shot.js と js/game/cpu-shot.js が行い、ここの処理は判定に影響しない
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createBallState, copyBall, stepBall } from '../ball.js';
import { me, cpu } from './actors.js';
import { CPU_REACH_HIGH, cpuCanVolley, cpuSweet, inPlayerZone, playerReach } from './hit-range.js';
import { G, ball } from './state.js';

const aheadBall = createBallState();
const aheadEvents = [];
// ボールの写しを 1/120 秒ずつ進めて、horizon 秒以内に a が打てる位置へ来る時刻 t と場所 p を返す。来なければ null。
// 打てる条件は、実際に打つ判定と同じ js/game/hit-range.js のもの（飛びこみは除く）。
// p は使い回しなので、あとまで残すときは写しておく
export function foreseeHit(a, horizon = 0.25) {
  const isMe = a === me;
  const reach = isMe ? playerReach() : cpuSweet();
  copyBall(aheadBall, ball);
  const { p } = aheadBall;
  let bounces = G.bounces;
  for (let i = 1, n = Math.round(horizon * 120); i <= n; i++) {
    aheadEvents.length = 0;
    stepBall(aheadBall, 1 / 120, aheadEvents);
    for (const e of aheadEvents) if (e.type === 'bounce') bounces++;
    if (aheadBall.netHit || bounces > 1) return null;
    const t = i / 120;
    const d = Math.hypot(p.x - (a.pos.x + a.vel.x * t), p.z - (a.pos.z + a.vel.z * t));
    const ok = isMe
      ? inPlayerZone(p) && d < reach && !(G.serveFlight && bounces === 0)
      : p.z < 0 && p.y <= CPU_REACH_HIGH && d <= reach && (bounces === 1 || cpuCanVolley(p, bounces));
    if (ok) return { t, p };
  }
  return null;
}

// 構えている人に、何秒後にどこで当たりそうかを知らせる。
// キャラは腕を球のほうへ伸ばし、当たる瞬間に振りを合わせる（js/avatar.js の expect）
export function foresee() {
  if (!G.live || G.phase !== 'rally') return;
  if (me.pending && G.hitter === 'cpu') {
    const f = foreseeHit(me);
    if (f) me.char.expect(f.t, f.p);
  }
  if (cpu.swung && G.hitter === 'me' && cpu.recover <= 0) {
    const f = foreseeHit(cpu);
    if (f) cpu.char.expect(f.t, f.p);
  }
}

// 打った瞬間のボールを、ラケットの中心から飛び出すように描く。
// 計算上のボールは動かさず、描く位置だけをラケットの側へ寄せ、CONFIG.anim.snapTime 秒で本当の位置に戻す
// hitPos は打った位置、anchor は描きはじめる位置、t は打ってからの秒数。
// releasedAt は振りが追いついて本当の位置へ戻しはじめた t（-1 なら、まだ振りを待っている）、maxWait は待つ残り秒数の最大
const snap = {
  who: null,
  hitPos: new THREE.Vector3(),
  anchor: new THREE.Vector3(),
  t: 0,
  releasedAt: -1,
  maxWait: 0,
};
const drawBall = new THREE.Vector3();
// a が打った直後に呼ぶ
export function snapBall(a) {
  snap.who = a;
  snap.hitPos.copy(ball.p);
  snap.t = 0;
  snap.releasedAt = -1;
  snap.maxWait = 0;
}

// このフレームでボールを描く位置を返す
export function ballDrawPos(gdt) {
  drawBall.copy(ball.p);
  const a = snap.who;
  if (!a || G.phase === 'replay' || G.phase === 'serve') {
    snap.who = null;
    return drawBall;
  }
  if (snap.releasedAt < 0) {
    const until = a.char.contactIn();
    if (until != null && until > 0.001 && snap.t < 0.2) {
      // 振りが当たる姿勢に追いつくまでは、打った位置からラケットの側へ少しずつ寄せて待たせる。
      // サーブのトスは手が届く高さより上にあるので、寄せないと当たる瞬間に球が飛んで見える
      snap.maxWait = Math.max(snap.maxWait, until);
      snap.t += gdt;
      const k = 1 - until / snap.maxWait;
      return a.char
        .racketCenter(drawBall)
        .sub(snap.hitPos)
        .clampLength(0, CONFIG.anim.snapMax)
        .multiplyScalar(k)
        .add(snap.hitPos);
    }
    a.char.racketCenter(snap.anchor).sub(snap.hitPos).clampLength(0, CONFIG.anim.snapMax).add(snap.hitPos);
    snap.releasedAt = snap.t;
  }
  const u = (snap.t - snap.releasedAt) / CONFIG.anim.snapTime;
  snap.t += gdt;
  if (u >= 1) {
    snap.who = null;
    return drawBall;
  }
  return drawBall.lerpVectors(snap.anchor, ball.p, u * u * (3 - 2 * u));
}
