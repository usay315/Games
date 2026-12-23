// 必殺ショットのあとのリプレイ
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

export function startReplay() {
  G.phase = 'replay';
  // VS-4b：その 試合で はじめて 決めた ときは 少し 長く、2回めからは 短く（前は いつも 2.8秒ぶんを 0.4倍＝7秒）
  const [sec, speed] = SP_SHOW_ON ? SP_SHOW.replay[(G.ms?.specials || 1) <= 1 ? 'first' : 'next'] : [2.8, 0.4];
  G.rp = { frames: replayBuffer.last(sec), time: 0, dir: 0, speed, real: 0 };
  trajectory.clear();
  G.closeUp = null;
  $('replayTag').classList.toggle('skip', SP_SHOW_ON); // 「おすと とばす」
  $('replayTag').style.display = 'block';
}

export function playReplay(dt) {
  const fr = G.rp.frames;
  G.rp.real += dt;
  G.rp.time += dt * G.rp.speed; // ゆっくり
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
  specials.apply(f.sx); // ひっさつの見た目（大きさ・消える・にせもの）
  // 軌道：ボールの向き（前後）が変わった＝打った
  const i = fr.indexOf(f);
  const pv = fr[Math.max(0, i - 1)];
  const dir = Math.sign(f.b[2] - pv.b[2]);
  if (dir && dir !== G.rp.dir) {
    G.rp.dir = dir;
    trajectory.start(ball.p, kindColor(ball.kind));
  }
}

// リプレイの おわり（さいごまで 見た・おして とばした）
export function endReplay() {
  $('replayTag').style.display = 'none';
  specials.endReplay();
  if (G.afterReplay === 'over') showOver();
  else if (G.afterReplay === 'hap') startNextHap();
  else setupServe();
}
