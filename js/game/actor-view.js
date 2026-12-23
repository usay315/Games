// キャラの見た目を、試合の状態に合わせて毎フレーム更新する
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { me } from './actors.js';
import { demo } from './demo-match.js';
import { kimeWeight } from './feel.js';
import { specials, entrance } from './scene-setup.js';
import { G, ball } from './state.js';
import { preview } from '../ui/preview.js';

// 位置と向き、体の動き、足音、ギアの粒を更新する。a は me か cpu
export function syncActor(a, dt) {
  a.char.root.position.copy(a.pos);
  a.char.root.rotation.y = a.yaw + (a.spinY || 0);
  const serving =
    (G.phase === 'serve' && !!G.match && currentServer(G.match) === (a === me ? 'me' : 'cpu')) || demo.serving(a);
  // 待つ間のしぐさをしてよいか。台座に立っているとき（登場の演出のあと）と、サーブを受けるとき。
  // サーブを打つ人はボールを持っているのでしない
  const idle =
    (preview.on && a === me && !entrance.busy) ||
    (G.phase === 'serve' && !!G.match && !serving && !G.closeUp && !demo.on);
  a.char.update(dt, {
    vel: a.vel,
    ball: a.lookAt || ball.p,
    rally: G.phase === 'rally' || demo.on,
    time: performance.now() / 1000,
    serving,
    idle,
    kime: kimeWeight(a),
  });
  // ボスや色ちがいの、体のまわりの光
  a.char.vfx?.update(dt, performance.now() / 1000);
  // 足音。走った距離が一定に達するたびに鳴らす。おばけは鳴らさない
  const spd = a.vel.length();
  a.stepT = (a.stepT ?? 1) - dt * spd * 0.55;
  if (spd > 1.8 && a.stepT <= 0) {
    a.stepT = 1;
    if (a.info.body !== 'ghost') sfx.step(a === me ? 1 : 0.35, a.pos);
  }
  // 粒の出るくつ。一定の距離を走るたびに、左右の足から交互に出す
  const st = a.gSd?.step;
  const SF = CONFIG.gear.stepFx;
  if (st && spd > SF.min && G.phase !== 'replay') {
    a.fxD = (a.fxD ?? 0) + spd * dt;
    if (a.fxD >= SF.every) {
      a.fxD = 0;
      a.fxS = -(a.fxS || 1);
      specials.foot(footAt(a, a.fxS), st, a.vel, a === me ? SF.n : SF.nCpu);
    }
  }
  // 急に止まったり向きを変えたりしたときの、くつがこすれる音
  const acc = a.lastVel ? a.lastVel.distanceTo(a.vel) / Math.max(dt, 1e-3) : 0;
  a.lastVel = (a.lastVel || new THREE.Vector3()).copy(a.vel);
  a.squeakT = (a.squeakT ?? 0) - dt;
  if (a === me && acc > 22 && spd > 1.2 && a.squeakT <= 0 && a.info.body !== 'ghost') {
    a.squeakT = 0.6;
    sfx.squeak(a.pos);
  }
}

// 足元の粒を出す位置。side は進む向きに対して右が 1、左が -1、中央が 0。体より少し後ろにずらす。
// おばけは、浮いているくつの高さに合わせる
const footV = new THREE.Vector3();
function footAt(a, side = 0) {
  const r = a.char.root.position;
  const v = a.vel;
  const L = Math.hypot(v.x, v.z);
  const nx = L > 0.1 ? v.x / L : 0;
  const nz = L > 0.1 ? v.z / L : 0;
  return footV.set(
    r.x - nz * side * 0.1 - nx * 0.08,
    r.y + (a.info.body === 'ghost' ? 0.16 : 0.05) * (a.size || 1),
    r.z + nx * side * 0.1 - nz * 0.08,
  );
}

// 足元に粒を n 個まとめて出す。飛びこんだときや、ギアを試着したときに使う
export function footBurst(a, n) {
  const st = a.gSd?.step;
  if (st && a.char) specials.foot(footAt(a, 0), st, a.vel.lengthSq() > 0.01 ? a.vel : null, n);
}
