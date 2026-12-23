// 必殺ショットで決めたあとのリプレイ。記録は js/replay.js、カメラは js/game/camera.js の replayView
import { $ } from '../dom.js';
import { CONFIG } from '../config.js';
import { me, cpu } from './actors.js';
import { SP_SHOW_ON } from './feel.js';
import { setupServe } from './serve.js';
import { replayBuffer, trajectory, specials } from './scene-setup.js';
import { kindColor } from './shot-kinds.js';
import { G, ball } from './state.js';
import { showOver } from '../ui/result-screen.js';
import { startNextHap } from './happening.js';

const SP_SHOW = CONFIG.spShow;

// dir は直前のボールの進む向き（奥か手前か）、speed は再生の速さ、real は再生を始めてからの実際の秒数
export function startReplay() {
  G.phase = 'replay';
  // [何秒前から, 再生の速さ]。CONFIG.spShow が ON なら、その試合で最初に決めたときだけ長めに見せる。
  // OFF なら毎回同じ長さで、途中で飛ばすこともできない
  const [sec, speed] = SP_SHOW_ON ? SP_SHOW.replay[(G.ms?.specials || 1) <= 1 ? 'first' : 'next'] : [2.8, 0.4];
  G.rp = { frames: replayBuffer.last(sec), time: 0, dir: 0, speed, real: 0 };
  trajectory.clear();
  G.closeUp = null;
  // 「押すと飛ばす」の案内を出す
  $('replayTag').classList.toggle('skip', SP_SHOW_ON);
  $('replayTag').style.display = 'block';
}

// 毎フレーム呼び、記録した姿勢とボールをキャラに当てはめる。最後まで来たら終える
export function playReplay(dt) {
  const fr = G.rp.frames;
  G.rp.real += dt;
  G.rp.time += dt * G.rp.speed;
  const t = fr.length ? fr[0].t + G.rp.time : 0;
  const f = fr.find((x) => x.t >= t);
  if (!f) {
    endReplay();
    return;
  }
  me.char.apply(f.me);
  cpu.char.apply(f.cpu);
  ball.p.fromArray(f.b);
  ball.kind = f.bk;
  specials.apply(f.sx);
  // ボールの進む向きが変わったら、誰かが打ったとみなして軌道の線を引きなおす
  const i = fr.indexOf(f);
  const pv = fr[Math.max(0, i - 1)];
  const dir = Math.sign(f.b[2] - pv.b[2]);
  if (dir && dir !== G.rp.dir) {
    G.rp.dir = dir;
    trajectory.start(ball.p, kindColor(ball.kind));
  }
}

// リプレイを終えて、得点のあとに進むはずだった場面へ移る。画面を押して飛ばしたときも呼ばれる
export function endReplay() {
  $('replayTag').style.display = 'none';
  specials.endReplay();
  if (G.afterReplay === 'over') showOver();
  else if (G.afterReplay === 'hap') startNextHap();
  else setupServe();
}
