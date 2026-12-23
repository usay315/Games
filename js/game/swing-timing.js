// スイングの見た目を、当たる瞬間に合わせる
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createBallState, copyBall, stepBall } from '../ball.js';
import { me, cpu } from './actors.js';
import { G, ball } from './state.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;

// 打つかどうか・ジャストの判定は今までどおり（tryPlayerHit・tryCpuHit）。ここは「あと何秒で・どこで当たりそうか」を
// キャラに知らせるだけ（js/avatar.js の expect。腕をそこへのばし、当たる瞬間に振りが「当たる姿勢」になる）
// ボールを 1/120秒ずつ進めて、打つ条件（届く距離・高さ・バウンド）になる時を探す
const predBall = createBallState();
const predEv = [];
export function foreseeHit(a, horizon = 0.25) {
  const isMe = a === me;
  copyBall(predBall, ball);
  let bounces = G.bounces;
  for (let i = 1, n = Math.round(horizon * 120); i <= n; i++) {
    predEv.length = 0;
    stepBall(predBall, 1 / 120, predEv);
    for (const e of predEv) if (e.type === 'bounce') bounces++;
    if (predBall.netHit || bounces > 1) return null;
    const t = i / 120;
    const d = Math.hypot(predBall.p.x - (a.pos.x + a.vel.x * t), predBall.p.z - (a.pos.z + a.vel.z * t));
    const ok = isMe
      ? predBall.p.z > 0.2 &&
        predBall.p.y < SHOT.reachHigh &&
        d < PLAYER.reach * me.mod.reach * CONFIG.physics.reachK &&
        !(G.serveFlight && bounces === 0)
      : predBall.p.z < 0 &&
        predBall.p.y <= SHOT.reachHigh - 0.4 &&
        d <= CPU.sweet * cpu.mod.reach * CONFIG.physics.reachK &&
        (bounces === 1 || (bounces === 0 && cpu.pos.z > -7 && predBall.p.z < -0.5));
    if (ok) return { t, p: predBall.p };
  }
  return null;
}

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

// 打った瞬間のボールの絵：ラケットの芯から飛び出すように見せる（計算のボールはそのまま。見た目だけ、snapTime 秒で本当の位置へ）
// 振りが当たる姿勢に追いつく前（サーブ・押したときもう届いていた球）は、打った場所で待たせる
const snap = { a: null, p0: new THREE.Vector3(), anchor: new THREE.Vector3(), t: 0, t0: -1, u0: 0 };
const drawBall = new THREE.Vector3();
export function snapBall(a) {
  snap.a = a;
  snap.p0.copy(ball.p);
  snap.t = 0;
  snap.t0 = -1;
  snap.u0 = 0;
}

export function ballDrawPos(gdt) {
  drawBall.copy(ball.p);
  const a = snap.a;
  if (!a || G.phase === 'replay' || G.phase === 'serve') {
    snap.a = null;
    return drawBall;
  }
  if (snap.t0 < 0) {
    const until = a.char.contactIn();
    if (until != null && until > 0.001 && snap.t < 0.2) {
      // 当たるまで待つあいだ（サーブ・スマッシュは数コマ）：ボールの絵を、ラケットの芯のほうへ少しずつ寄せる
      // （サーブのトスは子どもの手が届く高さより上なので、当たる瞬間にパッと飛ばないように）
      snap.u0 = Math.max(snap.u0, until);
      snap.t += gdt;
      const k = 1 - until / snap.u0;
      return a.char
        .racketCenter(drawBall)
        .sub(snap.p0)
        .clampLength(0, CONFIG.anim.snapMax)
        .multiplyScalar(k)
        .add(snap.p0);
    }
    a.char.racketCenter(snap.anchor).sub(snap.p0).clampLength(0, CONFIG.anim.snapMax).add(snap.p0);
    snap.t0 = snap.t;
  }
  const u = (snap.t - snap.t0) / CONFIG.anim.snapTime;
  snap.t += gdt;
  if (u >= 1) {
    snap.a = null;
    return drawBall;
  }
  return drawBall.lerpVectors(snap.anchor, ball.p, u * u * (3 - 2 * u));
}
