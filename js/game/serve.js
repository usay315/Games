// サーブ。ポイントの初めの準備、トス、自分と CPU の打球、フォルト、レット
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

// いまのサーブ。server は打つ人、sx は立つ側の x の向き（±1）、box は入れるサービスボックスの x（[小, 大]）。
// ボックスは、立つ側の斜め向かいにある
export function serveSide() {
  const server = currentServer(G.match);
  const sx = (isDeuceCourt(G.match) ? 1 : -1) * (server === 'me' ? 1 : -1);
  return { server, sx, box: -sx > 0 ? [0, HALF_W] : [-HALF_W, 0] };
}

// ポイントの初めに、ラリーの状態とボールをもとに戻す。サーブの前と、練習で球を出す前に呼ぶ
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
  // このポイントで自分が決めた見せ場。ミラクル新聞の写真を選ぶのに使う
  G.pt = { miracle: false, combo: null, dive: false };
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
  specials.clear();
  landMarker.visible = false;
  me.pending = null;
  me.recover = cpu.recover = 0;
  me.dive = cpu.dive = null;
  me.slowT = cpu.slowT = 0;
  bus.emit('reset');
}

// サーブを待つ状態にする。2人をサーブの位置に立たせ、天気が「かぜ」なら風を変える
export function setupServe() {
  resetRally();
  countServe();
  // 風が変わるのは2ポイントごと。ハプニング「かぜグルグル」では1ポイントごとに向きが回る。セカンドサーブと練習では変えない
  const wp = G.match && !G.practice && !G.match.faults && weather.point();
  if (wp) {
    toast(wp === 'turn' ? '風が ぐるっと まわった！' : '風が かわった！', 'wind');
    sfx.swoosh();
  }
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
  // ボスのコートに、マトといかりゾーンを置きなおす
  if (G.boss) {
    G.bossCrit = false;
    G.bossZone = false;
    bossMarks.place(cpu.pos, G.boss.rage);
    document.body.classList.remove('bossShow');
  }
  G.timer = CPU.serveDelay;
  updateHud();
}

// サーブの前のボールを、ラケットを持たない手に置く
export function holdBallInHand() {
  const srvMe = currentServer(G.match) === 'me';
  const s = srvMe ? me : cpu;
  ball.p.set(
    s.pos.x + (srvMe ? -0.3 : 0.3) * (s.hand === 'L' ? -1 : 1),
    SERVE.tossHand,
    s.pos.z + (srvMe ? -0.3 : 0.3),
  );
}

export function toss() {
  holdBallInHand();
  ball.v.set(0, tossSpeed(), 0);
  ball.w.set(0, 0, 0);
  ball.kind = 'flat';
  G.phase = 'toss';
  (currentServer(G.match) === 'me' ? me : cpu).char.act('serve');
  G.tossT = 0;
  G.tossAt = G.clock;
  G.beep = 0;
  // CPU は、トスが最高点に来る時刻の前後 0.06 秒で打つ
  G.cpuServeAt = tossApex() + rand(-0.06, 0.06);
  // トスのあいだは観客を静かにする。打つと hush(true) で、ラリー中の大きさに戻る
  sfx.hush('toss', tossApex() + 0.4);
}

// サーブを打ち出し、ラリーを始める。v の .w に回転を入れて渡す（なければ回転なし）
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

// 自分のサーブ。トスの最高点に近いタイミングで打つほど、狙いどおりに入る
export function playerServe(shot) {
  const off = shot.pressAt - (G.tossAt + tossApex()); // 最高点からのずれ（秒）。負なら早い
  const just = Math.abs(off) <= SERVE.apexWindow;
  const q = clamp(1 - Math.max(0, Math.abs(off) - SERVE.apexWindow) / 0.35, 0.15, 1);
  const { box } = serveSide();
  const tx = lerp(box[0] + 0.4, box[1] - 0.4, ((shot.aim ?? shot.lane) + 1) / 2);
  const tz = -(SERVICE_LINE - SERVE.boxDepth);
  const err = (1 - q) * lerp(SERVE.errorBase, SERVE.errorPower, shot.power) + shot.power * (just ? 0.08 : 0.2);
  const T = (lerp(SERVE.slowTime, SERVE.fastTime, shot.power) + (1 - q) * 0.2) * me.mod.shotT * timeK();
  windTo(cpu);
  // フォルトにするか決める（js/miss.js）。強く打ったときと、最高点からずれたときに起きやすく、セカンドサーブでは起きにくい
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
  // フォルトにするか決める。確率は CONFIG.miss.cpu.serve で、CPU の強さとテクニックでも変わる。
  // セカンドサーブでも起きるので、ダブルフォルトもある
  const fp = CONFIG.miss.cpu.serve[second ? 1 : 0] * cpu.mod.cpuErr * (play.cpuLevel.miss ?? 1);
  const sm = G.practice ? null : rollMiss({ p: fp, t: { base: fp } }, 'flat');
  let v;
  if (sm) {
    const a = missAim(sm.type, tx, SERVICE_LINE - SERVE.boxDepth, 1, box);
    v = sm.type === 'net' ? solveNetShot(ball.p, a.tx, 1, 'flat', a.depth) : solveShot(ball.p, a.tx, a.tz, T);
  } else v = solveShot(ball.p, tx + gauss() * err, SERVICE_LINE - SERVE.boxDepth + gauss() * err, T);
  sfx.hit(second ? 0.45 : 0.8, { pos: ball.p, hard: !second });
  if (HIT_FEEL_ON) hitFeel(second ? 'normal' : 'strong', cpu, ball.p, { stop: false });
  // ファーストサーブは強打として扱う（ギア「アイスクリスタル」が、ジャストの幅を広げる）
  G.inHard = !second;
  cpu.target.set(0, 0, -CPU.homeZ);
  launchServe(v, 'cpu');
}

// フォルト。1回目ならセカンドサーブに進み、2回目なら相手の得点にする。text は画面に出す文
export function fault(text) {
  // はじめての練習では、セカンドサーブにせず、何回でもやり直せる
  if (G.practice?.kind === 'tut') return endTutorial({ ok: false, why: text });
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

// サーブが白帯にかすって入ったので、打ち直す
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
