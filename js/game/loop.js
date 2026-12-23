// メインループ。試合は1/120秒の固定の刻みで進め、描画は画面の更新ごとに1回行う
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
let acc = 0; // まだ進めていない試合の時間
let last = 0; // 前の描画の時刻（ミリ秒）

// 試合を1刻み進める。場面（G.phase）ごとの待ち時間もここで減らし、0 になったら次の場面へ移る
export function tick(dt) {
  if (['title', 'over', 'vs', 'replay'].includes(G.phase)) return;
  G.clock += dt;
  const myServe = currentServer(G.match) === 'me';
  if (BENCH) benchBot(dt);
  updatePlayer(dt);
  updateCpu(dt);
  tryPlayerHit(dt);
  updateBall(dt);
  tryCpuHit();
  if (G.practice?.kind === 'tut') tutorial.update(dt);
  // はじめての練習では、説明のあいだ G.timer が Infinity になり、球を出さずに待つ
  if (G.phase === 'feed') {
    if ((G.timer -= dt) <= 0) practiceFeed();
  } else if (G.phase === 'serve' && !myServe && (G.timer -= dt) <= 0) toss();
  else if (G.phase === 'toss') {
    G.tossT += dt;
    if (!myServe && G.tossT >= G.cpuServeAt) cpuServe();
    // トスを打たずに落とした。フォルトにはせず、もう一度トスからやりなおす
    else if (myServe && ball.v.y < 0 && ball.p.y < SERVE.tossHand - 0.3) {
      G.phase = 'serve';
      showTip('もう一度 トス', 'miss');
      sfx.hush(false);
    }
  } else if (G.phase === 'point' && (G.timer -= dt) <= 0) goNext();
}

// ポイントのあとの待ち時間が終わったので、G.next の場面へ移る
function goNext() {
  if (G.next === 'over') {
    if (SIM) G.phase = 'over';
    else showOver();
  } else if (G.next === 'replay') startReplay();
  else if (G.next === 'feed') setupFeed();
  else if (G.next === 'tut') tutorial.begin();
  else if (G.next === 'hap') startNextHap();
  else setupServe();
}

function frame(now) {
  // タブを隠して戻ったときなどに、一度に進めすぎないよう 0.1 秒で切る
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (G.slowTimer > 0) G.slowTimer -= dt;
  else if (G.slowNext) {
    [G.timeScale, G.slowTimer] = G.slowNext;
    G.slowNext = null;
  } else G.timeScale = 1;
  // 「やめる？」の確認を出しているあいだは止める
  const gdt = G.paused ? 0 : dt * G.timeScale;
  acc += gdt;
  while (acc >= STEP) {
    acc -= STEP;
    tick(STEP);
  }
  render(dt, gdt);
  requestAnimationFrame(frame);
}

export function startLoop() {
  // 早送り（?sim=1）では描画せず、道具が window.__game.advance で時計を進める
  if (SIM) return;
  last = performance.now();
  requestAnimationFrame(frame);
}
