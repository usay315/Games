// ボールを1コマ進め、ネット・バウンド・アウトを判定する
import { HALF_L, HALF_W, isIn, stepBall } from '../ball.js';
import { sfx } from '../sound.js';
import { CONFIG } from '../config.js';
import { me, cpu } from './actors.js';
import { bossLand } from './boss-battle.js';
import { HIT_FEEL_ON, SP_SHOW_ON, spImpact } from './feel.js';
import { stun } from './movement.js';
import { endPoint } from './points.js';
import { holdFeedBall, practiceLand, tutorialLand } from './practice-match.js';
import { world, landMarker, marks, fx, specials } from './scene-setup.js';
import { serveSide, holdBallInHand, fault, letServe } from './serve.js';
import { onReaim, specialOf } from './shot.js';
import { G, ball } from './state.js';

const SERVICE_LINE = CONFIG.court.serviceLine;

let markIdx = 0;
const events = [];
export function updateBall(dt) {
  if (G.phase === 'serve') {
    holdBallInHand();
    return;
  }
  if (G.phase === 'feed') {
    holdFeedBall();
    return;
  }
  events.length = 0;
  // 必殺ショットが途中で向きを変えたら、軌道の線と落下点を出し直す
  if (specials.step(dt)) onReaim();
  stepBall(ball, dt, events);
  if (G.phase === 'toss') return;
  for (const e of events) {
    if (e.type === 'cord') onCord(e);
    else if (e.type === 'net') onNet(e);
    else if (e.type === 'bounce') onBounce(e);
  }
}

// 白帯にかすって、向こう側へ落ちる
function onCord(e) {
  sfx.net(ball.p, true);
  if (HIT_FEEL_ON) world.net.hit(e.x, e.dir, 0, true);
  if (G.live) sfx.gasp(0.8); // 白帯にかすったときのどよめき
  if (G.serveFlight) G.cord = true;
}

function onNet(e) {
  sfx.net(ball.p);
  if (HIT_FEEL_ON) world.net.hit(e.x, e.dir, e.speed);
  if (!G.live) return;
  if (G.serveFlight) fault('ネット！');
  else endPoint(receiver(), 'ネット！', 'miss');
}

// 球を受ける側（'me' か 'cpu'）
const receiver = () => (G.hitter === 'me' ? 'cpu' : 'me');

function onBounce(e) {
  bounceFx(e);
  if (!G.live) return;
  if (G.bounces > 0) {
    // 返されずにもう1回はねたら、打った側の得点になる
    if (G.rally === 1) endPoint(G.hitter, G.hitter === 'me' ? 'サービスエース！' : 'エースを 取られた…', 'ace');
    else endPoint(G.hitter, winnerText());
    return;
  }
  const side = G.hitter === 'me' ? -1 : 1; // 受ける側のコート（-1 は CPU）
  const inside = G.serveFlight ? inServeBox(e.x, e.z, side) : isIn(e.x, e.z, side);
  // マト当て。はねた場所で点が決まる
  if (G.practice?.kind === 'target' && G.hitter === 'me') {
    practiceLand(e.x, e.z);
    return;
  }
  // はじめての練習では、入ったかどうかを js/tutorial.js に伝える
  if (G.practice?.kind === 'tut' && G.hitter === 'me') {
    tutorialLand(e.x, e.z, inside);
    return;
  }
  landMarker.visible = false;
  if (inside && !(G.serveFlight && G.cord)) {
    G.serveFlight = false;
    G.bounces = 1;
    bossLand(e.x, e.z);
  } else if (G.serveFlight) {
    if (inside) letServe();
    else fault('フォルト');
  } else {
    sfx.call('Out!');
    if (Math.max(Math.abs(e.x) - HALF_W, Math.abs(e.z) - HALF_L) < 0.3) sfx.ooh(); // 30cm 以内の惜しいアウト
    endPoint(receiver(), 'アウト！', 'miss');
  }
}

// 返されなかった球で決まったときに出す文
function winnerText() {
  if (G.special) return G.hitter === 'me' ? `${specialOf(me).name}！` : 'ひっさつ';
  return G.hitter === 'me' ? 'ナイスショット！' : '取れなかった…';
}

// はねたときの音、砂ぼこり、あと
function bounceFx(e) {
  if (Math.abs(ball.v.y) > 0.5 || e.vy > 0.8) {
    sfx.bounce(ball.p, e.vy, G.hap === 'big' ? CONFIG.happen.big.sound : 1); // でかボールは低い音にする
    fx.bounce(e.x, e.z, e.vy, ball.v);
  }
  // 必殺ショットの1回目のバウンド。型ごとの演出を出し、受ける側をよろけさせるものもある
  if (G.bounces === 0) {
    if (SP_SHOW_ON && specials.active() && G.live) spImpact(ball.p);
    const effect = specials.bounce(ball.p, ball.v);
    if (effect?.stun && G.live) stun(e.z > 0 ? me : cpu, effect.stun);
  }
  leaveMark(e.x, e.z);
}

// サーブがサービスボックスに入ったか。side は受ける側のコート（-1 は CPU）。ラインの上は入り
function inServeBox(x, z, side) {
  const { box } = serveSide();
  const margin = 0.03;
  return x >= box[0] - margin && x <= box[1] + margin && z * side >= 0 && z * side <= SERVICE_LINE + margin;
}

// バウンドのあとを付ける。life は消えるまでの秒数（薄くするのは js/game/render.js）
function leaveMark(x, z) {
  const m = marks[markIdx++ % marks.length];
  m.position.x = x;
  m.position.z = z;
  m.visible = true;
  m.userData.life = 1.2;
}
