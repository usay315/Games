// ゲームの進行：サーブ、ラリー、自分とCPUの動き、ポイント判定、サインと演出
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, isIn, createBallState, stepBall, solveShot, predict } from './ball.js';
import { createWorld, createCharacter, createBall, createRing } from './scene.js';
import { createInput } from './input.js';
import { initSound, sfx } from './sound.js';
import { createMatch, pointWon, currentServer, isDeuceCourt, pointLabels, statusText } from './match.js';
import { createSigns, LANE_X } from './signs.js';
import { createEffects } from './effects.js';

const PL = CONFIG.player, SH = CONFIG.shot, CP = CONFIG.cpu, SV = CONFIG.serve, SG = CONFIG.signs, SP = CONFIG.special;
const SL = CONFIG.court.serviceLine;
const TOSS_APEX = SV.tossSpeed / CONFIG.physics.gravity; // トスがいちばん上に来るまでの時間
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const $ = (id) => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches;

// ---------- 描画の準備 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
createWorld(scene);

const me = makeActor(0xff7a3d, 0xffd23f, HALF_L + 0.6, 0);
const cpu = makeActor(0x7b5cff, 0x4dd6ff, -(HALF_L + 0.6), Math.PI);

const ball = createBallState();
const ballView = createBall(scene);
const landMarker = createRing(scene, 0xffef5a, 0.4);
const marks = Array.from({ length: 6 }, () => createRing(scene, 0xffffff, 0.22));
let markIdx = 0;
const signs = createSigns(scene, TOUCH ? ['↖', '↑', '↗'] : ['J', 'K', 'L']);
const fx = createEffects(scene);

function makeActor(color, accent, z, yaw) {
  const char = createCharacter(color, accent);
  char.group.rotation.y = yaw;
  scene.add(char.group);
  return {
    char, yaw, twist: 0, pos: new THREE.Vector3(0, 0, z), vel: new THREE.Vector3(), target: new THREE.Vector3(0, 0, z),
    swing: { t: 1, from: 0, to: 0 }, pending: null, react: 0, plan: null, planTimer: 0, runPhase: 0,
  };
}

const view = { portrait: false };
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  view.portrait = h > w;
  camera.fov = view.portrait ? 60 : 45;
  camera.updateProjectionMatrix();
  $('rotateHint').style.display = view.portrait && TOUCH ? 'block' : 'none';
}
window.addEventListener('resize', resize);
resize();

// ---------- ゲームの状態 ----------
const G = {
  phase: 'title',   // title → serve → toss → rally → point → serve ... → over
  timer: 0, next: 'serve',
  live: false,      // ボールがインプレー中か
  hitter: null,     // 最後に打ったのは 'me' か 'cpu'
  bounces: 0,       // 最後に打たれてからのバウンド回数
  serveFlight: false, cord: false, tossT: 0, cpuServeAt: 0,
  match: null, rally: 0, streak: 0, assist: PL.assistDefault,
  misses: {}, beep: 0, tj: null, openLane: null, cpuStretch: 0, special: false,
  timeScale: 1, slowTimer: 0, clock: 0, justAt: null, justLock: false, tossAt: 0, prov: null,
};
window.__game = { G, me, cpu, ball }; // 動作確認用

me.pressAt = -9;
const input = createInput(renderer.domElement, onShot, onPress);

for (const b of document.querySelectorAll('[data-format]')) {
  b.addEventListener('click', () => startMatch(b.dataset.format));
}
$('againBtn').addEventListener('click', () => { $('over').style.display = 'none'; $('title').style.display = 'flex'; G.phase = 'title'; });
$('assistBtn').addEventListener('click', (e) => { e.stopPropagation(); G.assist = !G.assist; updateHud(); });

function startMatch(format) {
  initSound();
  $('title').style.display = 'none';
  const first = Math.random() < 0.5 ? 'me' : 'cpu';
  G.match = createMatch(format, first);
  G.streak = 0;
  setupServe();
  showMsg(first === 'me' ? 'あなたの サーブ' : 'CPUの サーブ', 'info');
}

// ---------- 表示 ----------
function updateHud() {
  const m = G.match;
  if (m) {
    const pl = pointLabels(m);
    $('gMe').textContent = m.games.me; $('gCpu').textContent = m.games.cpu;
    $('pMe').textContent = pl.me; $('pCpu').textContent = pl.cpu;
    const s = currentServer(m);
    $('srvMe').style.visibility = s === 'me' ? 'visible' : 'hidden';
    $('srvCpu').style.visibility = s === 'cpu' ? 'visible' : 'hidden';
    const st = [statusText(m), m.faults ? 'セカンドサーブ' : ''].filter(Boolean).join('・');
    $('status').textContent = st;
    $('status').style.display = st ? 'block' : 'none';
  }
  $('rally').textContent = G.rally >= 2 ? `ラリー ${G.rally}` : '';
  $('assistBtn').textContent = `いどうアシスト：${G.assist ? 'ON' : 'OFF'}`;
  $('assistBtn').classList.toggle('on', G.assist);
}

let lastGuide = '';
function updateGuide() {
  const p = G.phase;
  let t = '';
  if (p === 'serve' || p === 'toss') {
    if (currentServer(G.match) === 'me') t = TOUCH ? 'みぎを タップで トス →「ポン」で ↖ ↑ ↗ に スワイプ'
      : '[A D] 立つ位置　[スペース] トス →「ポン」で [J K L] サーブ';
    else t = 'CPUの サーブ。かまえて まとう';
  } else if (p === 'rally' || p === 'point') {
    t = TOUCH ? 'ひだり：はしる　みぎ：↖ ↑ ↗ に スワイプ。「ピッ・ピッ・ポン」の ポンで 打とう'
      : '[WASD] はしる　[J K L] 左・まん中・右に打つ　[U I O] つよく打つ';
  }
  if (t !== lastGuide) { $('guide').textContent = t; $('guide').style.display = t ? 'block' : 'none'; lastGuide = t; }
}

let msgTimer = 0;
function showMsg(text, cls = '', sub = '') {
  const m = $('msg');
  m.innerHTML = '';
  m.append(text);
  if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); }
  m.className = '';
  void m.offsetWidth;
  m.className = `show ${cls}`;
  msgTimer = 1.6;
}
let tipTimer = 0;
function showTip(text, cls) {
  const t = $('tip');
  t.textContent = text;
  t.className = '';
  void t.offsetWidth;
  t.className = `show ${cls}`;
  tipTimer = 1.6;
}
let comboTimer = 0;
function showCombo(text) { $('combo').textContent = text; comboTimer = 0.9; }

// 3Dの位置を画面の位置にして要素を置く
const tmpV = new THREE.Vector3();
function placeOver(el, x, y, z) {
  tmpV.set(x, y, z).project(camera);
  const W = window.innerWidth, H = window.innerHeight;
  el.style.left = `${clamp(((tmpV.x + 1) / 2) * W, 70, W - 70)}px`; // 画面の外にはみ出さない
  el.style.top = `${clamp(((1 - tmpV.y) / 2) * H, 60, H - 50)}px`;
}

function slowmo(scale, seconds) { G.timeScale = scale; G.slowTimer = seconds; }

// ---------- サーブ ----------
// sx：サーバーが立つ側（xの向き）。ねらうサービスボックスは対角の -sx 側
function serveSide() {
  const server = currentServer(G.match);
  const sx = (isDeuceCourt(G.match) ? 1 : -1) * (server === 'me' ? 1 : -1);
  return { server, sx, box: -sx > 0 ? [0, HALF_W] : [-HALF_W, 0] };
}

function setupServe() {
  const { server, sx } = serveSide();
  G.phase = 'serve';
  G.live = false; G.serveFlight = false; G.cord = false; G.rally = 0;
  G.special = false; G.prov = null; G.openLane = null; G.cpuStretch = 0; G.misses = {}; G.tj = null;
  fx.setSpecial(false);
  ball.netHit = false; ball.v.set(0, 0, 0);
  landMarker.visible = false;
  const zs = server === 'me' ? 1 : -1;
  const srv = server === 'me' ? me : cpu, rcv = server === 'me' ? cpu : me;
  srv.pos.set(sx * 0.9, 0, zs * (HALF_L + 0.35));
  rcv.pos.set(-sx * 2.0, 0, -zs * (HALF_L + 0.5));
  me.vel.set(0, 0, 0); cpu.vel.set(0, 0, 0);
  cpu.target.copy(cpu.pos);
  me.pending = null;
  signs.boxHi.position.set(-sx * HALF_W / 2, 0.012, -zs * SL / 2);
  G.timer = CP.serveDelay;
  updateHud();
}

function holdBallInHand() {
  const srvMe = currentServer(G.match) === 'me';
  const s = srvMe ? me : cpu;
  ball.p.set(s.pos.x + (srvMe ? -0.3 : 0.3), SV.tossHand, s.pos.z + (srvMe ? -0.3 : 0.3));
}

function toss() {
  holdBallInHand();
  ball.v.set(0, SV.tossSpeed, 0);
  G.phase = 'toss';
  G.tossT = 0;
  G.tossAt = G.clock;
  G.beep = 0;
  G.cpuServeAt = TOSS_APEX + rand(-0.06, 0.06);
}

function launchServe(v, hitter) {
  ball.v.copy(v);
  ball.netHit = false;
  G.phase = 'rally';
  G.live = true; G.serveFlight = true; G.cord = false;
  G.hitter = hitter; G.bounces = 0;
  startSwing(hitter === 'me' ? me : cpu, true, 0);
  onBallStruck();
}

function playerServe(shot) {
  const off = shot.pressAt - (G.tossAt + TOSS_APEX); // マイナス＝はやい、プラス＝おそい
  const just = Math.abs(off) <= SV.apexWindow;
  const q = clamp(1 - Math.max(0, Math.abs(off) - SV.apexWindow) / 0.35, 0.15, 1);
  const { box } = serveSide();
  const tx = lerp(box[0] + 0.4, box[1] - 0.4, (shot.lane + 1) / 2);
  const tz = -(SL - SV.boxDepth);
  const err = (1 - q) * lerp(SV.errorBase, SV.errorPower, shot.power) + shot.power * (just ? 0.08 : 0.2);
  const T = lerp(SV.slowTime, SV.fastTime, shot.power) + (1 - q) * 0.2;
  const v = solveShot(ball.p, tx + gauss() * err * 0.6, tz + gauss() * err, T);
  v.y += (Math.random() - 0.6) * (1 - q) * 2.5;
  sfx.hit(shot.power);
  judgeFeedback(just ? 'just' : off < 0 ? 'serveEarly' : 'serveLate');
  launchServe(v, 'me');
}

function cpuServe() {
  const { box } = serveSide();
  const second = G.match.faults === 1;
  const err = second ? CP.serveSecondError : CP.serveFirstError;
  const T = second ? CP.serveTimes[1] + 0.1 : rand(CP.serveTimes[0], CP.serveTimes[1]);
  const tx = lerp(box[0] + 0.35, box[1] - 0.35, Math.random());
  const v = solveShot(ball.p, tx + gauss() * err, SL - SV.boxDepth + gauss() * err, T);
  sfx.hit(second ? 0.4 : 0.7);
  cpu.target.set(0, 0, -CP.homeZ);
  launchServe(v, 'cpu');
}

function fault(text) {
  if (G.match.faults === 0) {
    G.live = false; G.serveFlight = false;
    landMarker.visible = false;
    G.match.faults = 1;
    G.phase = 'point'; G.next = 'serve'; G.timer = CONFIG.timing.faultDelay;
    showMsg(text, 'info', 'セカンドサーブ');
    updateHud();
  } else {
    endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ダブルフォルト');
  }
}

function letServe() {
  G.live = false; G.serveFlight = false;
  G.phase = 'point'; G.next = 'serve'; G.timer = CONFIG.timing.faultDelay;
  showMsg('レット', 'info', 'もういちど サーブ');
}

// ---------- ポイントの流れ ----------
const COACH = {
  early: 'コツ：「ポン」まで ひきつけて 打とう', late: 'コツ：「ポン」に あわせて すこし はやめに',
  near: 'コツ：あしあとマークに 立って 打とう', far: 'コツ：あしあとマークに 立って 打とう',
  serveEarly: 'コツ：トスが いちばん上に きてから 打とう', serveLate: 'コツ：トスが おちる まえに 打とう',
};

function endPoint(winner, text) {
  if (!G.live) return;
  G.live = false; G.serveFlight = false;
  G.phase = 'point'; G.next = 'serve'; G.timer = CONFIG.timing.pointDelay;
  landMarker.visible = false;
  const r = pointWon(G.match, winner);
  let sub = '';
  if (r.match) sub = winner === 'me' ? 'しあいに かった！' : 'しあいに まけた…';
  else if (r.game && winner === 'me') sub = r.broke ? 'ブレーク！ ゲーム あなた' : 'ゲーム あなた';
  else if (r.game) sub = r.broke ? 'ブレークされた… ゲーム CPU' : 'ゲーム CPU';
  showMsg(text, G.special && winner === 'me' ? 'special' : winner === 'me' ? 'good' : 'bad', sub);
  if (winner === 'me') {
    sfx.win();
    fx.burst(ball.p, G.special || r.game ? 80 : 45, G.special ? 1.4 : 1);
    fx.flash(G.special ? '#ffd23f' : '#ffffff');
    fx.shake(G.special ? 0.4 : 0.15);
    slowmo(0.4, 0.6);
  } else {
    sfx.lose();
  }
  // ポイントの合間に、いちばん多かったずれのコツを1つだけ出す
  const worst = Object.entries(G.misses).sort((a, b) => b[1] - a[1])[0];
  if (worst) showTip(COACH[worst[0]], 'miss');
  if (r.match) { G.next = 'over'; G.timer = 2.4; }
  updateHud();
}

function showOver() {
  G.phase = 'over';
  const m = G.match, won = m.winner === 'me';
  $('overTitle').textContent = won ? 'しょうり！' : 'まけちゃった…';
  $('overScore').textContent = `${m.f.label}　あなた ${m.games.me} - ${m.games.cpu} CPU`;
  $('over').style.display = 'flex';
}

// だれかが打った直後に呼ぶ
function onBallStruck() {
  G.rally++;
  G.beep = 0;
  G.justAt = null;
  G.justLock = false;
  updateHud();
  const target = G.hitter === 'cpu' ? me : cpu;
  target.plan = null;
  target.planTimer = 0;
  if (G.hitter === 'me') cpu.react = CP.reaction;
  const pr = G.hitter === 'cpu' ? predict(ball, 1) : null;
  landMarker.visible = !!pr;
  if (pr) landMarker.position.set(pr.bounce.x, 0.015, pr.bounce.z);
}

// ---------- 自分のショット ----------
function onShot(shot) {
  if (!G.match || G.phase === 'title' || G.phase === 'over') return;
  // タッチは指がふれた瞬間をタイミングにする（スワイプの向きが決まるまでの遅れを取りのぞく）
  shot.pressAt = shot.touch && G.clock - me.pressAt < 0.5 ? me.pressAt : G.clock;
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) { toss(); return; }
  if (G.phase === 'toss' && srvMe) { playerServe(shot); return; }
  if (shot.touch && me.pending && me.pending.lane === null) {
    // 指がふれた時点で構えていた → 向きだけ決める
    me.pending.lane = shot.lane;
    me.pending.power = shot.power;
    return;
  }
  if (shot.touch && G.prov && G.clock - G.prov.at < 0.35) {
    // 指がふれた瞬間にもう打っていた → スワイプの向きに打ち直す
    const { res, q, at } = G.prov;
    G.prov = null;
    finishShot(shot.lane, shot.power, res, shootTo(shot.lane, shot.power, res, q, G.clock - at));
    cpu.planTimer = 0;
    return;
  }
  startSwing(me, ball.p.x >= me.pos.x, shot.lane);
  me.pending = { ...shot, window: PL.swingWindow };
}

// 指が右側にふれた瞬間：ボールが来ているなら、すぐ構えて打てる状態にする
function onPress() {
  me.pressAt = G.clock;
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending) {
    startSwing(me, ball.p.x >= me.pos.x, 0);
    me.pending = { lane: null, power: 0.45, pressAt: G.clock, window: PL.swingWindow + 0.1, touch: true };
  }
}

// ジャストかどうか、ずれたなら理由（はやい・おそい・ちかい・とおい）
function judge(bp, bv, d) {
  const L = Math.hypot(bv.x, bv.z) || 1;
  const wx = me.pos.x - bp.x, wz = me.pos.z - bp.z;
  const lateral = Math.abs(wx * bv.z - wz * bv.x) / L; // ボールの通り道と自分の横の距離
  const along = (wx * bv.x + wz * bv.z) / L;           // プラス＝まだ近づいてくる途中
  if (lateral < PL.jamDist) return 'near';
  if (Math.abs(d - PL.sweetSpot) <= PL.justTol) return 'just';
  if (d < PL.sweetSpot) return 'late';
  if (lateral > PL.sweetSpot + PL.justTol) return 'far';
  return along > 0 ? 'early' : 'late';
}

// ジャストは頭の上に小さく。ずれはポイントの合間にまとめて伝える
function judgeFeedback(res) {
  if (res === 'just') {
    G.streak++;
    showCombo(G.streak >= 2 ? `ジャスト×${G.streak}` : 'ジャスト！');
    sfx.perfect();
  } else {
    G.streak = 0;
    G.misses[res] = (G.misses[res] || 0) + 1;
  }
}

const hittable = () => G.live && G.hitter === 'cpu' && !ball.netHit && !G.serveFlight && ball.p.z > 0.2 && ball.p.y < 2.6;

// lane・power・当たりの良さから、今のボールの位置で打ち出す（elapsed：打ち直しまでの経過秒）
function shootTo(lane, power, res, q, elapsed = 0, allowSpecial = true) {
  const special = allowSpecial && res === 'just' && G.openLane !== null && lane === G.openLane;
  const tx = lane * LANE_X * SH.laneAim;
  let tz, T, err;
  if (special) {
    tz = -SP.depth; T = SP.time; err = 0.08;
  } else {
    tz = -lerp(SH.depthSlow, SH.depthFast, power);
    T = lerp(SH.slowTime, SH.fastTime, power) + (1 - q) * 0.3;
    err = (1 - q) * lerp(SH.errorBase, SH.errorPower, power) + power * (res === 'just' ? 0.1 : 0.25);
  }
  const v = solveShot(ball.p, tx + gauss() * err * 0.6, tz + gauss() * err, Math.max(0.35, T - elapsed));
  if (!special) v.y += (Math.random() - 0.65) * (1 - q) * 2.2;
  ball.v.copy(v);
  return special;
}

// 打った結果の表示（レーンが光る・ジャスト・必殺ショットの演出）
function finishShot(lane, power, res, special) {
  G.special = special;
  signs.lanes[lane + 1].flash = 1;
  me.twist = -lane * 0.45;
  judgeFeedback(res);
  if (special) {
    sfx.special();
    fx.setSpecial(true);
    fx.flash('#ffd23f');
    fx.shake(0.3);
    slowmo(SP.slowmo, SP.slowmoTime);
    showMsg('ひっさつショット！', 'special');
  }
}

function tryPlayerHit(dt) {
  if (G.prov && G.clock - G.prov.at >= 0.35) {
    // 向きが決まらないまま時間がたった → まん中に打ったことにする
    finishShot(0, 0.45, G.prov.res, false);
    G.prov = null;
  }
  const p = me.pending;
  if (!p) return;
  p.window -= dt;
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  if (hittable() && d < PL.reach) {
    me.pending = null;
    // タイミングは「押した（指がふれた）瞬間」と「ポン」のずれで判定する
    let res, q;
    if (G.justAt !== null) {
      const off = p.pressAt - G.justAt;
      res = Math.abs(off) <= SH.justWindow ? 'just' : off < 0 ? 'early' : 'late';
      q = clamp(1 - Math.max(0, Math.abs(off) - SH.justWindow) / 0.3, 0.2, 1);
    } else {
      res = judge(ball.p, ball.v, d);
      q = clamp(1 - Math.max(0, Math.abs(d - PL.sweetSpot) - PL.justTol) / 0.8, 0.2, 1);
    }
    if (res === 'near') q = Math.min(q, 0.45);
    G.hitter = 'me';
    G.bounces = 0;
    sfx.hit(p.power);
    if (p.lane === null) {
      // スワイプの向きがまだ決まっていない：いったんまん中に打ち出し、決まったら打ち直す
      shootTo(0, p.power, res, q, 0, false);
      G.special = false;
      G.prov = { res, q, at: G.clock };
    } else {
      const special = shootTo(p.lane, p.power, res, q);
      finishShot(p.lane, p.power, res, special);
    }
    onBallStruck();
  } else if (p.window <= 0) {
    me.pending = null;
  }
}

// ---------- CPUのショット ----------
function tryCpuHit() {
  if (!G.live || G.hitter !== 'me' || G.special || ball.netHit || G.bounces !== 1 || ball.p.z > 0) return;
  const d = Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z);
  if (d > CP.reach || ball.p.y > 2.4) return;
  const stretch = clamp((d - 0.7) / (CP.reach - 0.7), 0, 1) + clamp(cpu.vel.length() / CP.speed - 0.6, 0, 0.4);
  let tx, tz, T;
  if (stretch > 0.6) {
    tx = rand(-1.6, 1.6); tz = rand(5.5, 8); T = CP.maxTime + 0.25; // くずされた：あまい球
  } else if (Math.random() < CP.aggression) {
    tx = (me.pos.x > 0 ? -1 : 1) * rand(2.0, 3.6); tz = rand(8.5, 10.5); T = rand(CP.minTime, (CP.minTime + CP.maxTime) / 2);
  } else {
    tx = rand(-2.2, 2.2); tz = rand(7.5, 10); T = rand((CP.minTime + CP.maxTime) / 2, CP.maxTime);
  }
  const err = CP.error * (0.5 + stretch * CP.stretchError);
  ball.v.copy(solveShot(ball.p, tx + gauss() * err, tz + gauss() * err, T));
  G.hitter = 'cpu';
  G.bounces = 0;
  G.cpuStretch = stretch;
  startSwing(cpu, ball.p.x <= cpu.pos.x, 0);
  sfx.hit(0.5);
  cpu.target.set(ball.p.x * 0.25, 0, -CP.homeZ);
  onBallStruck();
}

// 相手がいちばん遠いレーンが「がら空き」なら、そのレーン番号（-1/0/1）
function computeOpenLane() {
  if (!(G.live && G.hitter === 'cpu' && !G.serveFlight && G.rally >= 2)) return null;
  let best = 0, gap = -1;
  for (const l of [-1, 0, 1]) {
    const g = Math.abs(l * LANE_X - cpu.pos.x);
    if (g > gap) { gap = g; best = l; }
  }
  return gap >= SP.gap || G.cpuStretch > SP.weakStretch ? best : null;
}

// ---------- 動き ----------
function moveActor(a, wish, speed, accel, dt, zMin, zMax) {
  const dv = wish.clone().multiplyScalar(speed).sub(a.vel);
  if (dv.length() > accel * dt) dv.setLength(accel * dt);
  a.vel.add(dv);
  a.pos.addScaledVector(a.vel, dt);
  a.pos.x = clamp(a.pos.x, -HALF_W - 3, HALF_W + 3);
  a.pos.z = clamp(a.pos.z, zMin, zMax);
}

function toward(a, target, slow = 0.6) {
  const d = new THREE.Vector3(target.x - a.pos.x, 0, target.z - a.pos.z);
  const len = d.length();
  if (len < 0.05) return d.set(0, 0, 0);
  return d.multiplyScalar(Math.min(1, len / slow) / len);
}

// ボールを打つのにちょうどいい立ち位置（ボールの横、ラケット1本分）
function standSpot(plan) {
  const h = plan.hit;
  const side = h.x - me.pos.x >= 0 ? 1 : -1;
  return { x: h.x - side * PL.sweetSpot, z: Math.max(h.z + 0.3, 1.5) };
}

function updatePlayer(dt) {
  const m = input.read();
  const srvMe = G.match && currentServer(G.match) === 'me';
  if (G.phase === 'toss' && srvMe) { me.vel.set(0, 0, 0); return; }
  if (G.phase === 'serve' && srvMe) {
    // サーブ前は、ベースラインの後ろで左右だけ動ける
    const { sx } = serveSide();
    const x = me.pos.x + m.x * PL.speed * 0.6 * dt;
    me.pos.x = sx > 0 ? clamp(x, 0.2, HALF_W - 0.1) : clamp(x, -HALF_W + 0.1, -0.2);
    return;
  }
  if (G.live && G.hitter === 'cpu') {
    me.planTimer -= dt;
    if (me.planTimer <= 0) { me.plan = predict(ball, 1); me.planTimer = 0.15; }
  } else me.plan = null;
  let wish = new THREE.Vector3(m.x, 0, m.z);
  let speed = PL.speed;
  if (G.assist && wish.lengthSq() < 0.01 && me.plan) {
    wish = toward(me, standSpot(me.plan));
    speed *= PL.assistSpeedRate;
  }
  moveActor(me, wish, speed, PL.accel, dt, 1.0, HALF_L + 4);
}

function updateCpu(dt) {
  if (G.phase === 'serve' || G.phase === 'toss') return;
  if (G.live && G.hitter === 'me' && !ball.netHit) {
    if (cpu.react > 0) { cpu.react -= dt; moveActor(cpu, new THREE.Vector3(), CP.speed, CP.accel, dt, -HALF_L - 4, -1); return; }
    cpu.planTimer -= dt;
    if (cpu.planTimer <= 0) {
      const pr = predict(ball, -1);
      if (pr) cpu.target.set(pr.hit.x + (pr.hit.x > 0 ? -0.6 : 0.6), 0, Math.min(pr.hit.z - 0.3, -1.5));
      cpu.planTimer = 0.2;
    }
  }
  moveActor(cpu, toward(cpu, cpu.target), CP.speed, CP.accel, dt, -HALF_L - 4, -1);
}

// lane：打つ方向に体を少しひねる（-1 左 / 0 まん中 / 1 右）
function startSwing(a, forehand, lane) {
  a.swing = forehand ? { t: 0, from: -1.1, to: 1.4 + lane * 0.4 } : { t: 0, from: -2.2, to: -4.2 + lane * 0.4 };
  a.twist = -lane * 0.45;
}

// ---------- ボール ----------
const events = [];
function updateBall(dt) {
  if (G.phase === 'serve') { holdBallInHand(); return; }
  events.length = 0;
  stepBall(ball, dt, events);
  if (G.phase === 'toss') return;
  for (const e of events) {
    if (e.type === 'cord') {
      sfx.net();
      if (G.serveFlight) G.cord = true;
    } else if (e.type === 'net') {
      sfx.net();
      if (!G.live) continue;
      if (G.serveFlight) fault('ネット！');
      else endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ネット！');
    } else if (e.type === 'bounce') {
      if (Math.abs(ball.v.y) > 0.5) sfx.bounce();
      leaveMark(e.x, e.z);
      if (!G.live) continue;
      const rs = G.hitter === 'me' ? -1 : 1; // 受ける側のコート
      if (G.bounces === 0) {
        landMarker.visible = false;
        if (G.serveFlight) {
          const { box } = serveSide();
          const m = 0.03;
          const inBox = e.x >= box[0] - m && e.x <= box[1] + m && e.z * rs >= 0 && e.z * rs <= SL + m;
          if (!inBox) fault('フォルト');
          else if (G.cord) letServe();
          else { G.serveFlight = false; G.bounces = 1; }
        } else if (!isIn(e.x, e.z, rs)) endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'アウト！');
        else G.bounces = 1;
      } else if (G.rally === 1) {
        endPoint(G.hitter, G.hitter === 'me' ? 'サービスエース！' : 'エースを とられた…');
      } else {
        endPoint(G.hitter, G.special ? 'ひっさつショット！' : G.hitter === 'me' ? 'ナイスショット！' : 'とれなかった…');
      }
    }
  }
}

function leaveMark(x, z) {
  const m = marks[markIdx++ % marks.length];
  m.position.x = x; m.position.z = z;
  m.visible = true;
  m.userData.life = 1.2;
}

// ---------- 縮む輪と「ピッ・ピッ・ポン」 ----------
// 今の立ち位置のまま待ったら、あと何秒でジャストの距離に来るか（来ないなら null）
const simB = createBallState();
const simEv = [];
function timeToJust() {
  if (!(G.live && G.hitter === 'cpu' && !ball.netHit)) return null;
  simB.p.copy(ball.p); simB.v.copy(ball.v); simB.netHit = false;
  let bounces = 0, best = null, bestD = Infinity;
  const dt = 1 / 60;
  for (let t = 0; t < 2.2; t += dt) {
    simEv.length = 0;
    stepBall(simB, dt, simEv);
    if (simB.netHit) break;
    for (const e of simEv) if (e.type === 'bounce') bounces++;
    if (bounces >= 2) break;
    if (simB.p.z <= 0.2 || simB.p.y >= 2.6 || (G.serveFlight && bounces === 0)) continue;
    const d = Math.hypot(simB.p.x - me.pos.x, simB.p.z - me.pos.z);
    if (d <= PL.sweetSpot) return judge(simB.p, simB.v, d) === 'near' ? null : t; // ちょうどの距離まで来た
    if (d < bestD) { bestD = d; best = t; } else if (best !== null && d > bestD + 0.05) break; // 遠ざかりはじめた
  }
  // ちょうどの距離までは来なくても、いちばん近づくところが届くならそこを「ポン」にする
  return bestD <= PL.sweetSpot + PL.justTol + 0.15 ? best : null;
}

function beepFor(t) {
  const [b1, b2] = SG.beeps;
  if (G.beep === 0 && t <= b1) { sfx.tick(); G.beep = t <= b2 ? 2 : 1; }
  else if (G.beep === 1 && t <= b2) { sfx.tick(); G.beep = 2; }
  else if (G.beep === 2 && t <= 0.02) { sfx.pon(); G.beep = 3; }
}

function updateSigns(dt) {
  const s = signs;
  const rallyView = G.phase === 'rally' || G.phase === 'point';
  const coming = G.live && G.hitter === 'cpu';
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);

  // 「ポン」の時刻を予測（近づいている間だけ更新し、ポンの直前で固定）
  if (coming && !G.justLock) {
    const tj = timeToJust();
    G.justAt = tj === null ? null : G.clock + tj;
    if (tj !== null && tj <= 0.08) G.justLock = true; // コマ落ちしても予測が消えないよう少し前で固定
  }
  const srvToss = G.phase === 'toss' && currentServer(G.match) === 'me';
  let ringT = null;
  if (srvToss) ringT = G.tossAt + TOSS_APEX - G.clock;
  else if (coming && G.justAt !== null) ringT = G.justAt - G.clock;
  const isJust = ringT !== null && Math.abs(ringT) <= (srvToss ? SV.apexWindow : SH.justWindow);

  s.footOuter.visible = s.footJust.visible = rallyView;
  s.footOuter.position.set(me.pos.x, 0.02, me.pos.z);
  s.footJust.position.set(me.pos.x, 0.021, me.pos.z);
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  const inReach = hittable() && d < PL.reach;
  s.footOuter.material.color.set(inReach ? 0xffe14d : 0xffffff);
  s.footOuter.material.opacity = inReach ? 0.9 : 0.3;
  s.footJust.material.opacity = isJust ? 0.95 : 0.25;

  // 縮む輪：「ポン」に向かってだんだん小さくなる。位置がずれていたら灰色で止まる
  s.approach.visible = false;
  if (ringT !== null && ringT > -0.1 && ringT < SG.showTime) {
    s.approach.visible = true;
    s.approach.scale.setScalar(PL.sweetSpot + Math.max(0, ringT) * SG.ringSpeed);
    s.approach.material.color.set(isJust ? 0x3dff8a : 0xffffff);
    s.approach.material.opacity = 0.95;
    beepFor(ringT);
  } else if (coming && ringT === null && !G.serveFlight && rallyView) {
    s.approach.visible = true;
    s.approach.scale.setScalar(PL.sweetSpot + SG.showTime * SG.ringSpeed * 0.6);
    s.approach.material.color.set(0x8a94a6);
    s.approach.material.opacity = 0.5;
  }
  s.approach.position.set(me.pos.x, 0.023, me.pos.z);

  // ここに立つ（足あと）：今の位置では「ポン」が来ないとき
  const sp = coming && me.plan && !G.serveFlight && ringT === null ? standSpot(me.plan) : null;
  s.stand.visible = !!sp && Math.hypot(sp.x - me.pos.x, sp.z - me.pos.z) > 0.3;
  $('standLabel').style.display = s.stand.visible ? 'block' : 'none';
  s.standArrow.visible = s.stand.visible;
  if (s.stand.visible) {
    s.standArrow.position.set(me.pos.x, 0, me.pos.z);
    s.standArrow.scale.setScalar(1.4);
    s.standArrow.rotation.y = Math.atan2(-(sp.x - me.pos.x), -(sp.z - me.pos.z));
    s.stand.position.set(sp.x, 0, sp.z);
    s.stand.scale.setScalar(1.3 + 0.25 * pulse);
    // 札はキャラのすぐ横に、足あとの方向を指す矢印つきで出す（足あとが画面の外でもわかる）
    const W = window.innerWidth, H = window.innerHeight;
    tmpV.set(me.pos.x, 0.6, me.pos.z).project(camera);
    const x0 = ((tmpV.x + 1) / 2) * W, y0 = ((1 - tmpV.y) / 2) * H;
    tmpV.set(sp.x, 0, sp.z).project(camera);
    const ang = Math.atan2(((1 - tmpV.y) / 2) * H - y0, ((tmpV.x + 1) / 2) * W - x0);
    $('standLabel').style.left = `${clamp(x0 + Math.cos(ang) * 150, 100, W - 100)}px`;
    $('standLabel').style.top = `${clamp(y0 + Math.sin(ang) * 90, 70, H - 110)}px`;
    $('standArrowEl').style.transform = `rotate(${ang}rad)`;
  }

  // いま！
  $('now').style.display = isJust ? 'block' : 'none';
  if (isJust) placeOver($('now'), me.pos.x, 2.5, me.pos.z);
  $('combo').style.display = comboTimer > 0 ? 'block' : 'none';
  if (comboTimer > 0) placeOver($('combo'), me.pos.x, 3.0, me.pos.z);

  // レーン：がら空きは金色に光る。打ったレーンは白く光る
  G.openLane = computeOpenLane();
  for (const L of s.lanes) {
    L.flash = Math.max(0, L.flash - dt * 2.5);
    const open = G.openLane === L.l;
    L.m.material.color.set(open ? 0xffb300 : 0xffffff);
    L.m.material.opacity = open ? 0.45 + 0.25 * pulse : 0.07 + L.flash * 0.35;
    L.lab.material.color.set(open ? 0xffd23f : 0xffffff);
    L.lab.scale.setScalar(open ? 1.5 + 0.2 * pulse : 1.3);
  }
  s.boxHi.visible = G.phase === 'serve' || G.phase === 'toss' || G.serveFlight;
}

// ---------- 見た目の更新 ----------
function syncActor(a, dt) {
  const g = a.char.group;
  g.position.copy(a.pos);
  a.twist = lerp(a.twist, 0, Math.min(1, dt * 2.5));
  g.rotation.y = a.yaw + a.twist;
  const spd = a.vel.length();
  a.runPhase += dt * (4 + spd * 2.2);
  const amt = Math.min(spd / 4, 1);
  a.char.legs[0].rotation.x = Math.sin(a.runPhase) * 0.7 * amt;
  a.char.legs[1].rotation.x = -Math.sin(a.runPhase) * 0.7 * amt;
  a.char.body.position.y = 0.92 + Math.abs(Math.sin(a.runPhase)) * 0.06 * amt;
  const s = a.swing;
  if (s.t < 1) {
    s.t = Math.min(1, s.t + dt / 0.28);
    a.char.arm.rotation.y = lerp(s.from, s.to, 1 - (1 - s.t) ** 3);
  } else {
    a.char.arm.rotation.y = lerp(a.char.arm.rotation.y, 0.35, Math.min(1, dt * 6));
  }
}

function render(dt, gdt) {
  syncActor(me, gdt);
  syncActor(cpu, gdt);
  ballView.mesh.position.copy(ball.p);
  ballView.shadow.position.set(ball.p.x, 0.012, ball.p.z);
  ballView.shadow.scale.setScalar(1 + ball.p.y * 0.15);
  for (const m of marks) {
    if (!m.visible) continue;
    m.userData.life -= dt;
    m.material.opacity = Math.max(0, m.userData.life / 1.2) * 0.8;
    if (m.userData.life <= 0) m.visible = false;
  }
  landMarker.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.08);
  const shake = fx.update(gdt, ball.p, G.phase === 'rally' || G.phase === 'point');

  // カメラは自分の後ろから、左右・前後に少しついていく
  const px = me.pos.x, dz = (me.pos.z - (HALF_L + 0.6)) * 0.8;
  if (view.portrait) camera.position.set(px * 0.35, 13, HALF_L + 13 + dz);
  else camera.position.set(px * 0.4, 9.5, HALF_L + 12 + dz);
  camera.lookAt(px * 0.25, 0, (view.portrait ? 0 : 2.4) + dz);
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  if (G.match) { updateSigns(gdt); updateGuide(); }
  renderer.render(scene, camera);

  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if (tipTimer > 0 && (tipTimer -= dt) <= 0) $('tip').className = '';
  if (comboTimer > 0) comboTimer -= dt;
}

// ---------- メインループ ----------
const STEP = 1 / 120;
let acc = 0, last = performance.now();
function tick(dt) {
  if (G.phase === 'title' || G.phase === 'over') return;
  G.clock += dt;
  const srvMe = currentServer(G.match) === 'me';
  updatePlayer(dt);
  updateCpu(dt);
  tryPlayerHit(dt);
  updateBall(dt);
  tryCpuHit();
  if (G.phase === 'serve' && !srvMe && (G.timer -= dt) <= 0) toss();
  else if (G.phase === 'toss') {
    G.tossT += dt;
    if (!srvMe && G.tossT >= G.cpuServeAt) cpuServe();
    else if (srvMe && ball.v.y < 0 && ball.p.y < SV.tossHand - 0.3) { G.phase = 'serve'; showTip('もういちど トス', 'miss'); }
  } else if (G.phase === 'point' && (G.timer -= dt) <= 0) {
    if (G.next === 'over') showOver(); else setupServe();
  }
}
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (G.slowTimer > 0) G.slowTimer -= dt; else G.timeScale = 1;
  const gdt = dt * G.timeScale;
  acc += gdt;
  while (acc >= STEP) { acc -= STEP; tick(STEP); }
  render(dt, gdt);
  requestAnimationFrame(frame);
}
updateHud();
requestAnimationFrame(frame);
