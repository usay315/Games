// 「練習」のメニューの背景で、ロボマルが球を出し続ける。
// メニューでは試合の時計が止まっているので、ここで stepBall を呼んでボールを進める
import { CONFIG } from '../config.js';
import { HALF_L, stepBall, solveShot, timeK } from '../ball.js';
import { sfx } from '../sound.js';
import { rand } from '../util.js';
import { cpu, setChar } from './actors.js';
import { STEP } from './loop.js';
import { isForehand } from './movement.js';
import { holdFeedBall } from './practice-match.js';
import { fx } from './scene-setup.js';
import { launchBall } from './shot.js';
import { G, ball } from './state.js';
import { tour } from '../ui/menu-tour.js';
import { screens } from '../ui/screen-flow.js';

// t は次の球を出すまでの秒数、bounces ははねた回数、after は2回はねてからの秒数
export const feed = { t: 0.6, live: false, bounces: 0, after: 0 };
const feedEvents = [];
export function updateFeed(dt) {
  const shown =
    G.phase === 'title' &&
    (screens.current === 'practice' || (screens.current === 'menu' && tour.place === 'menuPractice'));
  if (!shown) {
    if (feed.live) hideBall();
    feed.live = false;
    feed.t = 0.6;
    return;
  }
  if (cpu.key !== 'robo') setChar(cpu, 'robo');
  if (!feed.live && (feed.t -= dt) <= 0) launchFeed();
  if (!feed.live) return;
  for (let n = Math.max(1, Math.round(dt / STEP)); n > 0; n--) {
    feedEvents.length = 0;
    stepBall(ball, STEP, feedEvents);
    for (const e of feedEvents) {
      if (e.type === 'bounce') {
        feed.bounces++;
        if (e.vy > 1) fx.bounce(e.x, e.z, e.vy, ball.v);
      }
    }
  }
  if ((feed.bounces >= 2 && (feed.after += dt) > 0.5) || ball.p.z > HALF_L + 6) {
    hideBall();
    feed.live = false;
    feed.t = CONFIG.showcase.feed.every;
  }
}

// ロボマルが1球出す
function launchFeed() {
  const { x, z, time } = CONFIG.practice.feed;
  holdFeedBall();
  launchBall(solveShot(ball.p, rand(-x, x), rand(...z), rand(...time) * timeK(), 'spin', 0), 'spin');
  ball.netHit = false;
  cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  if (screens.current === 'practice') sfx.hit(0.3, { pos: ball.p, kind: 'spin' });
  feed.live = true;
  feed.bounces = 0;
  feed.after = 0;
}

// ボールを、コートの下の見えない所に置く
function hideBall() {
  ball.p.set(0, -10, 0);
  ball.v.set(0, 0, 0);
  ball.w.set(0, 0, 0);
}
