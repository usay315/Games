// 打つタイミングを伝える輪と音、チャンスの表示、レーンの光。1フレームに1回、updateSigns で更新する
import { createBallState, copyBall, stepBall, timeK, tossApex } from '../ball.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { $, TOUCH } from '../dom.js';
import { CONFIG } from '../config.js';
import { me } from './actors.js';
import { SP_SHOW_ON, chargeFx } from './feel.js';
import { inPlayerZone } from './hit-range.js';
import { judge, justWindowNow, computeChance } from './player-shot.js';
import { signs } from './scene-setup.js';
import { G, ball } from './state.js';
import { firstHint } from '../ui/hints.js';
import { comboTimer, placeOver } from '../ui/hud.js';

const PLAYER = CONFIG.player;
const SERVE = CONFIG.serve;
const SIGNS = CONFIG.signs;

// いまの立ち位置で待ったとき、ジャストの距離に球が来るまでの秒数。来なければ null
const simB = createBallState();
const simEv = [];
function timeToJust() {
  if (!(G.live && G.hitter === 'cpu' && !ball.netHit)) return null;
  copyBall(simB, ball);
  simB.netHit = false;
  let bounces = 0;
  let best = null;
  let bestD = Infinity;
  const dt = 1 / 60;
  for (let t = 0, end = 2.2 * timeK(); t < end; t += dt) {
    simEv.length = 0;
    stepBall(simB, dt, simEv);
    if (simB.netHit) break;
    for (const e of simEv) if (e.type === 'bounce') bounces++;
    if (bounces >= 2) break;
    if (!inPlayerZone(simB.p) || (G.serveFlight && bounces === 0)) continue;
    const d = Math.hypot(simB.p.x - me.pos.x, simB.p.z - me.pos.z);
    // ちょうどの距離まで来た。体に近すぎる球（near）は、ジャストにならないので null
    if (d <= PLAYER.sweetSpot) return judge(simB.p, simB.v, d) === 'near' ? null : t;
    if (d < bestD) {
      bestD = d;
      best = t;
    } else if (best !== null && d > bestD + 0.05) break; // 遠ざかりはじめた
  }
  // ちょうどの距離まで来なくても、いちばん近づいたときに届くなら、その時刻をジャストにする
  return bestD <= PLAYER.sweetSpot + PLAYER.justTol + 0.15 ? best : null;
}

// ジャストの時刻 G.justAt を予測する。球が近づいているあいだだけ更新し、直前で固定する
export function updateJust() {
  if (!(G.live && G.hitter === 'cpu') || G.justLock) return;
  const tj = timeToJust();
  G.justAt = tj === null ? null : G.clock + tj;
  // フレームが落ちても予測が消えないように、0.08 秒前で固定する
  if (tj !== null && tj <= 0.08) G.justLock = true;
}

// ジャストの前に「ピッ」を2回、ジャストの瞬間に「ポン」を鳴らす。t はジャストまでの秒数、G.beep はどこまで鳴らしたか（0〜3）
function beepFor(t) {
  const [b1, b2] = SIGNS.beeps;
  if (G.beep === 0 && t <= b1) {
    sfx.tick();
    G.beep = t <= b2 ? 2 : 1;
  } else if (G.beep === 1 && t <= b2) {
    sfx.tick();
    G.beep = 2;
  } else if (G.beep === 2 && t <= 0.02) {
    sfx.pon();
    G.beep = 3;
  }
}

export function updateSigns(dt) {
  const coming = G.live && G.hitter === 'cpu'; // CPU の球が来ているか
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110); // 点滅（0〜1）
  const isJust = updateRings(dt, coming, pulse);

  // 「いま！」の文字はコーチ ON のときだけ出す。輪と音はいつも出す
  const nowOn = isJust && G.coach;
  $('now').style.display = nowOn ? 'block' : 'none';
  if (nowOn) placeOver($('now'), me.pos.x, 2.5, me.pos.z);
  $('combo').style.display = comboTimer > 0 ? 'block' : 'none';
  if (comboTimer > 0) placeOver($('combo'), me.pos.x, 3.1, me.pos.z);

  // チャンスは、一度出たら自分が打つまで消さない。条件の境目で点滅しないようにするため
  if (!(coming && G.chance)) G.chance = computeChance();
  const { chance } = G;
  if (chance) G.chanceSeen = true;
  const key = chance ? chance.type + chance.lane + (chance.power ? 'p' : '') : '';
  if (key !== G.chanceWas) {
    showChance(chance);
    teachChance(chance);
    G.chanceWas = key;
  }
  $('btnLob').classList.toggle('glow', chance?.type === 'lob');
  $('btnDrop').classList.toggle('glow', chance?.type === 'drop');
  if (SP_SHOW_ON) chargeFx(dt, chance, coming);

  // 空いたレーンを金色に点滅させる
  const openLane = chance?.type === 'lane' ? chance.lane : null;
  for (const lane of signs.lanes) {
    lane.flash = Math.max(0, lane.flash - dt * 2.5);
    const isOpen = openLane === lane.side;
    lane.mesh.material.color.set(isOpen ? 0xffb300 : 0xffffff);
    lane.mesh.material.opacity = isOpen ? 0.45 + 0.25 * pulse : 0.07 + lane.flash * 0.35;
  }
  signs.boxHi.visible = G.phase === 'serve' || G.phase === 'toss' || G.serveFlight;
}

// ジャストを教える輪と音を更新し、いまがジャストかを返す。
// 体のまわりの白い輪に、黄色い輪が縮んで重なる。ジャストのあいだは両方とも金色にする
function updateRings(dt, coming, pulse) {
  const { target, approach, burst } = signs;
  updateJust();
  const myToss = G.phase === 'toss' && currentServer(G.match) === 'me';
  // ジャストまでの秒数。自分のサーブでは、トスの最高点までの秒数
  let timeLeft = null;
  if (myToss) timeLeft = G.tossAt + tossApex() - G.clock;
  else if (coming && G.justAt !== null) timeLeft = G.justAt - G.clock;
  const justWindow = myToss ? SERVE.apexWindow : justWindowNow();
  const isJust = timeLeft !== null && Math.abs(timeLeft) <= justWindow;

  target.visible = G.phase === 'rally' || G.phase === 'point' || myToss;
  target.position.set(me.pos.x, 0.021, me.pos.z);
  target.material.color.set(isJust ? 0xffb300 : 0xffffff);
  target.material.opacity = isJust ? 1 : 0.55;
  target.scale.setScalar(isJust ? 1.1 + 0.12 * pulse : 1);
  approach.visible = timeLeft !== null && timeLeft > -justWindow && timeLeft < SIGNS.showTime;
  if (approach.visible) {
    approach.position.set(me.pos.x, 0.023, me.pos.z);
    approach.scale.setScalar(PLAYER.sweetSpot + Math.max(0, timeLeft) * SIGNS.ringSpeed);
    approach.material.color.set(isJust ? 0xffb300 : 0xffe14d);
    beepFor(timeLeft);
  }
  // ジャストで打てたら、金色の輪が広がる
  burst.visible = G.burstT < 0.5;
  if (burst.visible) {
    G.burstT += dt;
    burst.position.set(me.pos.x, 0.025, me.pos.z);
    burst.scale.setScalar(PLAYER.sweetSpot + G.burstT * 7);
    burst.material.opacity = Math.max(0, 1 - G.burstT * 2);
  }
  return isJust;
}

// チャンスの文字を書きかえる。コーチ OFF のときは、必殺ショットのチャンスだけを出す
function showChance(chance) {
  if (!chance || !(G.coach || canUseSpecial(chance))) {
    $('chance').className = '';
    return;
  }
  $('chance').textContent = chanceText(chance);
  if (canUseSpecial(chance)) {
    $('chance').className = 'show power';
    sfx.charge();
  } else {
    $('chance').className = chance.type === 'pinch' || chance.why === 'defense' ? 'show pinch' : 'show';
    sfx.chance();
  }
}

// 光ったレーンへジャストで打つと、必殺ショットになるチャンスか
const canUseSpecial = (chance) => chance.type === 'lane' && chance.power;

function chanceText(chance) {
  const { type, why } = chance;
  if (canUseSpecial(chance)) return 'ひっさつチャンス！';
  if (type === 'pinch') return 'ピンチ！ 深く クロス';
  const LOB = TOUCH ? '' : '（Q）';
  const DROP = TOUCH ? '' : '（E）';
  if (type === 'lob') return why === 'defense' ? `ピンチ！ ロブ${LOB}` : `ロブ チャンス！${LOB}`;
  if (type === 'drop') return `ドロップ チャンス！${DROP}`;
  if (why === 'attack') return 'チャンス！ せめよう';
  if (why === 'pass') return 'パッシング チャンス！';
  return 'チャンス！';
}

// 必殺ショットのチャンスと、ロブ・ドロップのチャンスが初めて出たときは、打ち方を教える
function teachChance(chance) {
  if (!chance) return;
  if (canUseSpecial(chance)) {
    firstHint('power', '金色の レーンへ ジャストで 打つ{ロボ}！', { voice: 'chance' });
  } else if (chance.type === 'lob' || chance.type === 'drop') {
    const key = chance.type === 'lob' ? 'Q で ロブ' : 'E で ドロップ';
    firstHint('lobdrop', TOUCH ? '光った ボタンを おして みて{ロボね}！' : `${key}を 打って みて{ロボね}！`);
  }
}
