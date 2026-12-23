// ジャストのタイミングを教える輪と音
import { createBallState, copyBall, stepBall, timeK, tossApex } from '../ball.js';
import { sfx } from '../sound.js';
import { currentServer } from '../match.js';
import { $, TOUCH } from '../dom.js';
import { CONFIG } from '../config.js';
import { me } from './actors.js';
import { SP_SHOW_ON, chargeFx } from './feel.js';
import { judge, justWindowNow, computeChance } from './player-shot.js';
import { signs } from './scene-setup.js';
import { G, ball } from './state.js';
import { firstHint } from '../ui/hints.js';
import { comboTimer, placeOver } from '../ui/hud.js';

const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const SERVE = CONFIG.serve;
const SIGNS = CONFIG.signs;

// 今の立ち位置のまま待ったら、あと何秒でジャストの距離に来るか（来ないなら null）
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
    if (simB.p.z <= 0.2 || simB.p.y >= SHOT.reachHigh || (G.serveFlight && bounces === 0)) continue;
    const d = Math.hypot(simB.p.x - me.pos.x, simB.p.z - me.pos.z);
    if (d <= PLAYER.sweetSpot) return judge(simB.p, simB.v, d) === 'near' ? null : t; // ちょうどの距離まで来た
    if (d < bestD) {
      bestD = d;
      best = t;
    } else if (best !== null && d > bestD + 0.05) break; // 遠ざかりはじめた
  }
  // ちょうどの距離までは来なくても、いちばん近づくところが届くならそこを「ポン」にする
  return bestD <= PLAYER.sweetSpot + PLAYER.justTol + 0.15 ? best : null;
}

// 「ポン」の時刻を予測（近づいている間だけ更新し、ポンの直前で固定）。描画ごと（updateSigns）に よぶ
export function updateJust() {
  if (!(G.live && G.hitter === 'cpu') || G.justLock) return;
  const tj = timeToJust();
  G.justAt = tj === null ? null : G.clock + tj;
  if (tj !== null && tj <= 0.08) G.justLock = true; // コマ落ちしても予測が消えないよう少し前で固定
}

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
  const s = signs;
  const rallyView = G.phase === 'rally' || G.phase === 'point';
  const coming = G.live && G.hitter === 'cpu';
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);

  updateJust();
  const srvToss = G.phase === 'toss' && currentServer(G.match) === 'me';
  let ringT = null;
  if (srvToss) ringT = G.tossAt + tossApex() - G.clock;
  else if (coming && G.justAt !== null) ringT = G.justAt - G.clock;
  const win = srvToss ? SERVE.apexWindow : justWindowNow();
  const isJust = ringT !== null && Math.abs(ringT) <= win;

  // 白い的の輪に、黄色い輪が縮んで重なる。ポンの瞬間は両方とも金色に光る
  s.target.visible = rallyView || srvToss;
  s.target.position.set(me.pos.x, 0.021, me.pos.z);
  s.target.material.color.set(isJust ? 0xffb300 : 0xffffff);
  s.target.material.opacity = isJust ? 1 : 0.55;
  s.target.scale.setScalar(isJust ? 1.1 + 0.12 * pulse : 1);
  s.approach.visible = ringT !== null && ringT > -win && ringT < SIGNS.showTime;
  if (s.approach.visible) {
    s.approach.position.set(me.pos.x, 0.023, me.pos.z);
    s.approach.scale.setScalar(PLAYER.sweetSpot + Math.max(0, ringT) * SIGNS.ringSpeed);
    s.approach.material.color.set(isJust ? 0xffb300 : 0xffe14d);
    beepFor(ringT);
  }
  // ジャストで打てたら、金色の輪がパッと広がる
  if (G.burstT < 0.5) {
    G.burstT += dt;
    s.burst.visible = true;
    s.burst.position.set(me.pos.x, 0.025, me.pos.z);
    s.burst.scale.setScalar(PLAYER.sweetSpot + G.burstT * 7);
    s.burst.material.opacity = Math.max(0, 1 - G.burstT * 2);
  } else s.burst.visible = false;

  // いま！・ジャスト表示
  const nowOn = isJust && G.coach; // 「いま！」は コーチ ON のときだけ（輪と音は いつも）
  $('now').style.display = nowOn ? 'block' : 'none';
  if (nowOn) placeOver($('now'), me.pos.x, 2.5, me.pos.z);
  $('combo').style.display = comboTimer > 0 ? 'block' : 'none';
  if (comboTimer > 0) placeOver($('combo'), me.pos.x, 3.1, me.pos.z);

  // チャンス：一度出たら、自分が打つまで消さない（点いたり消えたりしないように）
  if (!(coming && G.chance)) G.chance = computeChance();
  const ch = G.chance;
  if (ch) G.chanceSeen = true;
  const chKey = ch ? ch.type + ch.lane + (ch.power ? 'p' : '') : '';
  if (chKey !== G.chanceWas) {
    // みじかい バッジ（長い説明は「あそびかた」）。コーチ OFF のときは ひっさつチャンス だけ
    const power = ch && ch.type === 'lane' && ch.power;
    if (ch && (G.coach || power)) {
      const LOB = TOUCH ? '' : '（Q）';
      const DROP = TOUCH ? '' : '（E）';
      $('chance').textContent = power
        ? 'ひっさつチャンス！'
        : ch.type === 'pinch'
          ? 'ピンチ！ 深く クロス'
          : ch.type === 'lob'
            ? ch.why === 'defense'
              ? `ピンチ！ ロブ${LOB}`
              : `ロブ チャンス！${LOB}`
            : ch.type === 'drop'
              ? `ドロップ チャンス！${DROP}`
              : ch.why === 'attack'
                ? 'チャンス！ せめよう'
                : ch.why === 'pass'
                  ? 'パッシング チャンス！'
                  : 'チャンス！';
      $('chance').className = power
        ? 'show power'
        : ch.type === 'pinch' || ch.why === 'defense'
          ? 'show pinch'
          : 'show';
      if (power) sfx.charge();
      else sfx.chance(); // ひっさつチャンスは、力がたまる音
    } else $('chance').className = '';
    // はじめての ひとこと：はじめて ひっさつチャンス・はじめて ロブ／ドロップの ボタンが 光った
    if (ch && ch.type === 'lane' && ch.power) {
      firstHint('power', '金色の レーンへ ジャストで 打つ{ロボ}！', { voice: 'chance' });
    } else if (ch && (ch.type === 'lob' || ch.type === 'drop')) {
      firstHint(
        'lobdrop',
        TOUCH
          ? '光った ボタンを おしてみて{ロボね}！'
          : `${ch.type === 'lob' ? 'Q で ロブ' : 'E で ドロップ'}を 打ってみて{ロボね}！`,
      );
    }
    G.chanceWas = chKey;
  }
  $('btnLob').classList.toggle('glow', ch?.type === 'lob');
  $('btnDrop').classList.toggle('glow', ch?.type === 'drop');
  if (SP_SHOW_ON) chargeFx(dt, ch, coming); // VS-4b ① ためる
  const open = ch && ch.type === 'lane' ? ch.lane : null;
  for (const L of s.lanes) {
    L.flash = Math.max(0, L.flash - dt * 2.5);
    const isOpen = open === L.l;
    L.m.material.color.set(isOpen ? 0xffb300 : 0xffffff);
    L.m.material.opacity = isOpen ? 0.45 + 0.25 * pulse : 0.07 + L.flash * 0.35;
  }
  s.boxHi.visible = G.phase === 'serve' || G.phase === 'toss' || G.serveFlight;
}
