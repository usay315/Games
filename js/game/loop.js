// メインループ。1/120 秒きざみで試合を進める
import { BENCH } from '../perf.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { SIM } from '../url-params.js';
import { CONFIG } from '../config.js';
import { updateBall } from './ball-update.js';
import { benchBot } from './bench.js';
import { render } from './render.js';
import { tryCpuHit } from './cpu-shot.js';
import { startNextHap } from './happening.js';
import { updatePlayer, updateCpu } from './movement.js';
import { tryPlayerHit } from './player-shot.js';
import { setupFeed, practiceFeed } from './practice-match.js';
import { startReplay } from './replay-view.js';
import { setupServe, toss, cpuServe } from './serve.js';
import { G, ball } from './state.js';
import { showTip } from '../ui/hud.js';
import { tutorial } from '../ui/navigator.js';
import { showOver } from '../ui/result-screen.js';

const SERVE = CONFIG.serve;

export const STEP = 1 / 120;
let acc = 0;
let last = 0;
export function tick(dt) {
  if (['title', 'over', 'vs', 'replay'].includes(G.phase)) return;
  G.clock += dt;
  const srvMe = currentServer(G.match) === 'me';
  if (BENCH) benchBot(dt);
  updatePlayer(dt);
  updateCpu(dt);
  tryPlayerHit(dt);
  updateBall(dt);
  tryCpuHit();
  if (G.practice?.kind === 'tut') tutorial.update(dt); // はじめての れんしゅう：光る まる・できた・時間で つぎへ
  if (G.phase === 'feed') {
    if ((G.timer -= dt) <= 0) practiceFeed();
  } // れんしゅう：ロボマルの 球出し（G.timer が Infinity：もって まつ）
  else if (G.phase === 'serve' && !srvMe && (G.timer -= dt) <= 0) toss();
  else if (G.phase === 'toss') {
    G.tossT += dt;
    if (!srvMe && G.tossT >= G.cpuServeAt) cpuServe();
    else if (srvMe && ball.v.y < 0 && ball.p.y < SERVE.tossHand - 0.3) {
      G.phase = 'serve';
      showTip('もう一度 トス', 'miss');
      sfx.hush(false);
    }
  } else if (G.phase === 'point' && (G.timer -= dt) <= 0) {
    if (G.next === 'over') {
      if (SIM) G.phase = 'over';
      else showOver();
    } else if (G.next === 'replay') startReplay();
    else if (G.next === 'feed') setupFeed();
    else if (G.next === 'tut') tutorial.begin();
    else if (G.next === 'hap') startNextHap();
    else setupServe();
  }
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (G.slowTimer > 0) G.slowTimer -= dt;
  else if (G.slowNext) {
    [G.timeScale, G.slowTimer] = G.slowNext;
    G.slowNext = null;
  } else G.timeScale = 1;
  const gdt = G.paused ? 0 : dt * G.timeScale; // 「やめる？」を確かめているあいだは止める
  acc += gdt;
  while (acc >= STEP) {
    acc -= STEP;
    tick(STEP);
  }
  render(dt, gdt);
  requestAnimationFrame(frame);
}

export function startLoop() {
  if (SIM) return; // バランス監査では描画しない。道具が window.__game.advance で時計を進める
  last = performance.now();
  requestAnimationFrame(frame);
}
