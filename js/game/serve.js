// サーブ
import { CONFIG } from '../config.js';
import { HALF_L, HALF_W, solveShot, solveNetShot, timeK, tossSpeed, tossApex } from '../ball.js';
import { rateServe, rollMiss, missAim } from '../miss.js';
import { sfx } from '../sound.js';
import { currentServer, isDeuceCourt } from '../match.js';
import { clamp, lerp, rand, gauss } from '../util.js';
import { $ } from '../dom.js';
import { me, cpu } from './actors.js';
import { HIT_FEEL_ON, feelTier, hitFeel } from './feel.js';
import { judgeFeedback } from './player-shot.js';
import { endPoint } from './points.js';
import { endTutorial } from './practice-match.js';
import { landMarker, signs, fx, bus, weather, trajectory, specials, bossMarks } from './scene-setup.js';
import { onBallStruck } from './shot.js';
import { G, play, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { toast, updateHud, countServe, showMsg } from '../ui/hud.js';
import { coachSay } from '../ui/navigator.js';
import { windTo } from '../ui/screen-flow.js';

const CPU = CONFIG.cpu;
const SERVE = CONFIG.serve;
const SERVICE_LINE = CONFIG.court.serviceLine;

// sx：サーバーが立つ側（xの向き）。ねらうサービスボックスは対角の -sx 側
export function serveSide() {
  const server = currentServer(G.match);
  const sx = (isDeuceCourt(G.match) ? 1 : -1) * (server === 'me' ? 1 : -1);
  return { server, sx, box: -sx > 0 ? [0, HALF_W] : [-HALF_W, 0] };
}

// 1ポイントの はじめ：ラリーの数・ひっさつ・チャンス・ボールを もとにもどす（サーブ・れんしゅうの 球出し）
export function resetRally() {
  trajectory.clear();
  G.live = false;
  G.serveFlight = false;
  G.cord = false;
  G.rally = 0;
  G.special = false;
  G.specialBy = null;
  G.prov = null;
  G.chance = null;
  G.chanceSeen = false;
  G.chanceWas = null;
  G.myLanes = [];
  G.counter = false;
  G.ccam = null;
  G.pt = { miracle: false, combo: null, dive: false }; // ミラクル新聞：この 1点で 自分が した すごい こと
  $('chance').className = '';
  G.cpuStretch = 0;
  G.misses = {};
  G.tj = null;
  G.cpuMiss = null;
  G.serveMiss = null;
  fx.setSpecial(false);
  G.closeUp = null;
  ball.netHit = false;
  ball.v.set(0, 0, 0);
  ball.w.set(0, 0, 0);
  ball.bounceK = null;
  specials.clear(); // ボールの「止まる」「すりぬけ」・にせもの・光も もとに
  landMarker.visible = false;
  me.pending = null;
  me.recover = cpu.recover = 0;
  me.dive = cpu.dive = null;
  me.slowT = cpu.slowT = 0;
  bus.emit('reset');
}

export function setupServe() {
  resetRally();
  countServe();
  // ハプニング天気の かぜ：2点ごとに 向き・強さが かわる（セカンドサーブ・れんしゅうは 数えない）
  const wp = G.match && !G.practice && !G.match.faults && weather.point();
  if (wp) {
    toast(wp === 'turn' ? '風が ぐるっと まわった！' : '風が かわった！', 'wind');
    sfx.swoosh();
  } // かぜグルグル（イベント球）は 1点 ごと
  const { server, sx } = serveSide();
  G.phase = 'serve';
  const zs = server === 'me' ? 1 : -1;
  const srv = server === 'me' ? me : cpu;
  const rcv = server === 'me' ? cpu : me;
  srv.pos.set(sx * 0.9, 0, zs * (HALF_L + 0.35));
  rcv.pos.set(-sx * 2.0, 0, -zs * (HALF_L + 0.5));
  me.vel.set(0, 0, 0);
  cpu.vel.set(0, 0, 0);
  cpu.target.copy(cpu.pos);
  signs.boxHi.position.set((-sx * HALF_W) / 2, 0.012, (-zs * SERVICE_LINE) / 2);
  if (G.boss) {
    G.bossCrit = false;
    G.bossZone = false;
    bossMarks.place(cpu.pos, G.boss.rage);
    document.body.classList.remove('bossShow');
  } // ⑤ ボス HP バトル
  G.timer = CPU.serveDelay;
  updateHud();
}

export function holdBallInHand() {
  const srvMe = currentServer(G.match) === 'me';
  const s = srvMe ? me : cpu;
  ball.p.set(
    s.pos.x + (srvMe ? -0.3 : 0.3) * (s.hand === 'L' ? -1 : 1),
    SERVE.tossHand,
    s.pos.z + (srvMe ? -0.3 : 0.3),
  ); // トスはラケットを持たない手から
}

export function toss() {
  holdBallInHand();
  ball.v.set(0, tossSpeed(), 0);
  ball.w.set(0, 0, 0); // トスは回転なし
  ball.kind = 'flat';
  G.phase = 'toss';
  (currentServer(G.match) === 'me' ? me : cpu).char.act('serve');
  G.tossT = 0;
  G.tossAt = G.clock;
  G.beep = 0;
  G.cpuServeAt = tossApex() + rand(-0.06, 0.06);
  sfx.hush('toss', tossApex() + 0.4); // S-1：トスの「しーん」（打つと hush(true)）
}

function launchServe(v, hitter) {
  ball.v.copy(v);
  if (v.w) ball.w.copy(v.w);
  else ball.w.set(0, 0, 0);
  ball.kind = 'flat';
  ball.netHit = false;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = true;
  G.cord = false;
  G.hitter = hitter;
  G.bounces = 0;
  (hitter === 'me' ? me : cpu).char.hit(ball.p);
  snapBall(hitter === 'me' ? me : cpu);
  sfx.hush(true);
  onBallStruck();
}

export function playerServe(shot) {
  const off = shot.pressAt - (G.tossAt + tossApex()); // マイナス＝はやい、プラス＝おそい
  const just = Math.abs(off) <= SERVE.apexWindow;
  const q = clamp(1 - Math.max(0, Math.abs(off) - SERVE.apexWindow) / 0.35, 0.15, 1);
  const { box } = serveSide();
  const tx = lerp(box[0] + 0.4, box[1] - 0.4, ((shot.aim ?? shot.lane) + 1) / 2);
  const tz = -(SERVICE_LINE - SERVE.boxDepth);
  const err = (1 - q) * lerp(SERVE.errorBase, SERVE.errorPower, shot.power) + shot.power * (just ? 0.08 : 0.2);
  const T = (lerp(SERVE.slowTime, SERVE.fastTime, shot.power) + (1 - q) * 0.2) * me.mod.shotT * timeK(); // うちゅうコートでは ゆっくり
  windTo(cpu);
  // フォルト：強い サーブ・トスの いちばん上から ずれた ときに おきやすい（セカンドは ていねい。js/miss.js）
  const sm = G.practice
    ? null
    : rollMiss(rateServe({ q, off, just, power: shot.power, second: G.match.faults === 1 }), 'flat');
  G.serveMiss = sm?.cause ?? null;
  let v;
  if (sm) {
    const a = missAim(sm.type, tx, tz, -1, box);
    v = sm.type === 'net' ? solveNetShot(ball.p, a.tx, -1, 'flat', a.depth) : solveShot(ball.p, a.tx, a.tz, T);
  } else {
    v = solveShot(ball.p, tx + gauss() * err * 0.6, tz + gauss() * err, T);
    v.y += (Math.random() - 0.6) * (1 - q) * 2.5;
  }
  sfx.hit(shot.power, { pos: ball.p, hard: shot.power >= 0.75 });
  if (HIT_FEEL_ON) hitFeel(feelTier({ res: just ? 'just' : null, power: shot.power }), me);
  me.lastHitZ = me.pos.z;
  me.home = null;
  sfx.swing(shot.power, me.pos);
  judgeFeedback(just ? 'just' : off < 0 ? 'serveEarly' : 'serveLate');
  launchServe(v, 'me');
}

export function cpuServe() {
  const { box } = serveSide();
  const second = G.match.faults === 1;
  const err = second ? CPU.serveSecondError : CPU.serveFirstError;
  const T = (second ? CPU.serveTimes[1] + 0.1 : rand(CPU.serveTimes[0], CPU.serveTimes[1])) * cpu.mod.shotT * timeK();
  windTo(me);
  const tx = lerp(box[0] + 0.35, box[1] - 0.35, Math.random());
  // フォルト：ファーストは ときどき・セカンドは たまに（つよさ・テクニックで かわる。ダブルフォルトも ある）
  const fp = CONFIG.miss.cpu.serve[second ? 1 : 0] * cpu.mod.cpuErr * (play.cpuLevel.miss ?? 1);
  const sm = G.practice ? null : rollMiss({ p: fp, t: { base: fp } }, 'flat');
  let v;
  if (sm) {
    const a = missAim(sm.type, tx, SERVICE_LINE - SERVE.boxDepth, 1, box);
    v = sm.type === 'net' ? solveNetShot(ball.p, a.tx, 1, 'flat', a.depth) : solveShot(ball.p, a.tx, a.tz, T);
  } else v = solveShot(ball.p, tx + gauss() * err, SERVICE_LINE - SERVE.boxDepth + gauss() * err, T);
  sfx.hit(second ? 0.45 : 0.8, { pos: ball.p, hard: !second });
  if (HIT_FEEL_ON) hitFeel(second ? 'normal' : 'strong', cpu, ball.p, { stop: false });
  G.inHard = !second; // ファーストサーブは 強打（ギアの アイスクリスタル）
  cpu.target.set(0, 0, -CPU.homeZ);
  launchServe(v, 'cpu');
}

export function fault(text) {
  if (G.practice?.kind === 'tut') return endTutorial({ ok: false, why: text }); // はじめての れんしゅう：セカンドサーブに しない（何回でも）
  if (G.match.faults === 0) {
    G.live = false;
    G.serveFlight = false;
    landMarker.visible = false;
    G.match.faults = 1;
    G.phase = 'point';
    G.next = 'serve';
    G.timer = CONFIG.timing.faultDelay;
    showMsg(text, 'info', 'セカンドサーブ');
    if (G.hitter === 'me' && G.serveMiss === 'power') {
      coachSay('セカンドは ゆっくり 打つと 入りやすい{ロボね}！', 'normal', CONFIG.navi.delay);
    }
    sfx.call('Fault');
    sfx.hush(false);
    updateHud();
  } else {
    sfx.call('Double fault');
    endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ダブルフォルト');
  }
}

export function letServe() {
  G.live = false;
  G.serveFlight = false;
  G.phase = 'point';
  G.next = 'serve';
  G.timer = CONFIG.timing.faultDelay;
  showMsg('レット', 'info', 'もう一度 サーブ');
  sfx.call('Let');
  sfx.hush(false);
}
