// ゲームの進行：サーブ、ラリー、自分とCPUの動き、ポイント判定、サイン表示
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, isIn, createBallState, stepBall, solveShot, predict } from './ball.js';
import { createWorld, createCharacter, createBall, createRing } from './scene.js';
import { createInput } from './input.js';
import { initSound, sfx } from './sound.js';
import { createMatch, pointWon, currentServer, isDeuceCourt, pointLabels, statusText } from './match.js';

const PL = CONFIG.player, SH = CONFIG.shot, CP = CONFIG.cpu, SV = CONFIG.serve;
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

const me = makeActor(0xff7a3d, 0xffd23f, HALF_L + 0.6);
const cpu = makeActor(0x7b5cff, 0x4dd6ff, -(HALF_L + 0.6));
cpu.char.group.rotation.y = Math.PI;

const ball = createBallState();
const ballView = createBall(scene);
const landMarker = createRing(scene, 0xffef5a, 0.4);
const aimMarker = createRing(scene, 0xff4d6d, 0.45);
const marks = Array.from({ length: 6 }, () => createRing(scene, 0xffffff, 0.22));
let markIdx = 0;

// いまだ！サイン：外の輪＝届く範囲、緑の輪＝ジャストの距離
const flat = (geo, color, opacity) => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.visible = false;
  scene.add(m);
  return m;
};
const footOuter = flat(new THREE.RingGeometry(PL.reach - 0.06, PL.reach, 48), 0xffffff, 0.3);
const footJust = flat(new THREE.RingGeometry(PL.sweetSpot - PL.justTol, PL.sweetSpot + PL.justTol, 48), 0x3dff8a, 0.18);
const boxHi = flat(new THREE.PlaneGeometry(HALF_W, SL), 0xffef5a, 0.22); // サーブで狙うサービスボックス

function makeActor(color, accent, z) {
  const char = createCharacter(color, accent);
  scene.add(char.group);
  return {
    char, pos: new THREE.Vector3(0, 0, z), vel: new THREE.Vector3(), target: new THREE.Vector3(0, 0, z),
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
};
window.__game = { G, me, cpu, ball }; // 動作確認用

const input = createInput(renderer.domElement, onShot);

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
    if (currentServer(G.match) === 'me') t = TOUCH ? 'みぎを タップで トス → いちばん 上で スワイプして サーブ'
      : '[← →] 立つ位置　[クリック] トス → いちばん上で ねらう場所を [クリック]';
    else t = 'CPUの サーブ。かまえて まとう';
  } else if (p === 'rally' || p === 'point') {
    t = TOUCH ? 'ひだり：はしる　みぎ：スワイプで打つ（むき＝コース／はやさ＝つよさ）'
      : '[やじるし / WASD] はしる　[クリック] ねらった場所に打つ　[Shift＋クリック] つよく打つ';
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
  tipTimer = 1.1;
}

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
  ball.netHit = false; ball.v.set(0, 0, 0);
  landMarker.visible = false;
  const zs = server === 'me' ? 1 : -1;
  const srv = server === 'me' ? me : cpu, rcv = server === 'me' ? cpu : me;
  srv.pos.set(sx * 0.9, 0, zs * (HALF_L + 0.35));
  rcv.pos.set(-sx * 2.0, 0, -zs * (HALF_L + 0.5));
  me.vel.set(0, 0, 0); cpu.vel.set(0, 0, 0);
  cpu.target.copy(cpu.pos);
  me.pending = null;
  boxHi.position.set(-sx * HALF_W / 2, 0.012, -zs * SL / 2);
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
  G.cpuServeAt = TOSS_APEX + rand(-0.06, 0.06);
}

function launchServe(v, hitter) {
  ball.v.copy(v);
  ball.netHit = false;
  G.phase = 'rally';
  G.live = true; G.serveFlight = true; G.cord = false;
  G.hitter = hitter; G.bounces = 0;
  startSwing(hitter === 'me' ? me : cpu, true);
  onBallStruck();
}

function playerServe(shot) {
  const off = G.tossT - TOSS_APEX; // マイナス＝はやい、プラス＝おそい
  const just = Math.abs(off) <= SV.apexWindow;
  const q = clamp(1 - Math.max(0, Math.abs(off) - SV.apexWindow) / 0.35, 0.15, 1);
  const { box } = serveSide();
  let tx, tz = -(SL - SV.boxDepth);
  if (shot.target) { tx = shot.target.x; tz = clamp(shot.target.z, -HALF_L, -0.5); }
  else tx = lerp(box[0] + 0.35, box[1] - 0.35, (shot.aim + 1) / 2);
  const err = (1 - q) * lerp(SV.errorBase, SV.errorPower, shot.power) + shot.power * (just ? 0.08 : 0.2);
  const T = lerp(SV.slowTime, SV.fastTime, shot.power) + (1 - q) * 0.2;
  const v = solveShot(ball.p, tx + gauss() * err, tz + gauss() * err, T);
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
  showMsg(text, winner === 'me' ? 'good' : 'bad', sub);
  (winner === 'me' ? sfx.win : sfx.lose)();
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
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundPoint(sx, sy) {
  raycaster.setFromCamera({ x: (sx / window.innerWidth) * 2 - 1, y: -(sy / window.innerHeight) * 2 + 1 }, camera);
  return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
}

function onShot(shot) {
  if (!G.match || G.phase === 'title' || G.phase === 'over') return;
  if (shot.click) shot.target = groundPoint(shot.sx, shot.sy);
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) { toss(); return; }
  if (G.phase === 'toss' && srvMe) { playerServe(shot); return; }
  startSwing(me, ball.p.x >= me.pos.x);
  me.pending = { ...shot, window: PL.swingWindow };
}

// ジャストかどうか、ずれたなら理由（はやい・おそい・ちかい・とおい）
function judge(d) {
  const L = Math.hypot(ball.v.x, ball.v.z) || 1;
  const wx = me.pos.x - ball.p.x, wz = me.pos.z - ball.p.z;
  const lateral = Math.abs(wx * ball.v.z - wz * ball.v.x) / L; // ボールの通り道と自分の横の距離
  const along = (wx * ball.v.x + wz * ball.v.z) / L;           // プラス＝まだ近づいてくる途中
  if (lateral < PL.jamDist) return 'near';
  if (Math.abs(d - PL.sweetSpot) <= PL.justTol) return 'just';
  if (d < PL.sweetSpot) return 'late';
  if (lateral > PL.sweetSpot + PL.justTol) return 'far';
  return along > 0 ? 'early' : 'late';
}

const TIPS = {
  early: 'はやい！ ひきつけて', late: 'おそい！ はやめに', near: 'ちかい！ はなれて', far: 'とおい！ ちかづいて',
  serveEarly: 'はやい！ いちばん上で', serveLate: 'おそい！ いちばん上で',
};
function judgeFeedback(res) {
  if (res === 'just') {
    G.streak++;
    showTip(G.streak >= 2 ? `ジャスト×${G.streak}！` : 'ジャスト！', 'just');
    sfx.perfect();
  } else {
    G.streak = 0;
    showTip(TIPS[res], 'miss');
  }
}

const hittable = () => G.live && G.hitter === 'cpu' && !ball.netHit && !G.serveFlight && ball.p.z > 0.2 && ball.p.y < 2.6;

function tryPlayerHit(dt) {
  const p = me.pending;
  if (!p) return;
  p.window -= dt;
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  if (hittable() && d < PL.reach) {
    me.pending = null;
    const res = judge(d);
    let q = clamp(1 - Math.max(0, Math.abs(d - PL.sweetSpot) - PL.justTol) / 0.8, 0.2, 1);
    if (res === 'near') q = Math.min(q, 0.45);
    let tx, tz;
    if (p.target && p.target.z < -0.5) {
      tx = clamp(p.target.x, -HALF_W - 1.5, HALF_W + 1.5);
      tz = clamp(p.target.z, -HALF_L - 1.5, -1);
    } else {
      const aim = p.target ? clamp(p.target.x / HALF_W, -1, 1) : p.aim;
      tx = aim * HALF_W * SH.aimSpread;
      tz = -lerp(SH.depthSlow, SH.depthFast, p.power);
    }
    const err = (1 - q) * lerp(SH.errorBase, SH.errorPower, p.power) + p.power * (res === 'just' ? 0.1 : 0.25);
    const T = lerp(SH.slowTime, SH.fastTime, p.power) + (1 - q) * 0.3;
    const v = solveShot(ball.p, tx + gauss() * err, tz + gauss() * err, T);
    v.y += (Math.random() - 0.65) * (1 - q) * 2.2;
    ball.v.copy(v);
    G.hitter = 'me';
    G.bounces = 0;
    sfx.hit(p.power);
    judgeFeedback(res);
    onBallStruck();
  } else if (p.window <= 0) {
    me.pending = null;
  }
}

// ---------- CPUのショット ----------
function tryCpuHit() {
  if (!G.live || G.hitter !== 'me' || ball.netHit || G.bounces !== 1 || ball.p.z > 0) return;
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
  startSwing(cpu, ball.p.x <= cpu.pos.x);
  sfx.hit(0.5);
  cpu.target.set(ball.p.x * 0.25, 0, -CP.homeZ);
  onBallStruck();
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

function updatePlayer(dt) {
  const m = input.read();
  const srvMe = G.match && currentServer(G.match) === 'me';
  if (G.phase === 'toss' && srvMe) { me.vel.set(0, 0, 0); return; }
  if (G.phase === 'serve' && srvMe) {
    // サーブ前は、ベースラインの後ろで左右だけ動ける
    const { sx } = serveSide();
    me.pos.x = sx > 0 ? clamp(me.pos.x + m.x * PL.speed * 0.6 * dt, 0.2, HALF_W - 0.1)
      : clamp(me.pos.x + m.x * PL.speed * 0.6 * dt, -HALF_W + 0.1, -0.2);
    return;
  }
  let wish = new THREE.Vector3(m.x, 0, m.z);
  let speed = PL.speed;
  if (G.assist && wish.lengthSq() < 0.01 && G.live && G.hitter === 'cpu') {
    me.planTimer -= dt;
    if (me.planTimer <= 0) { me.plan = predict(ball, 1); me.planTimer = 0.15; }
    if (me.plan) {
      const h = me.plan.hit;
      const side = h.x - me.pos.x >= 0 ? 1 : -1;
      wish = toward(me, { x: h.x - side * PL.sweetSpot, z: Math.max(h.z + 0.3, 1.5) });
      speed *= PL.assistSpeedRate;
    }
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

function startSwing(a, forehand) {
  a.swing = forehand ? { t: 0, from: -1.1, to: 1.4 } : { t: 0, from: -2.2, to: -4.2 };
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
          G.serveFlight = false;
          if (!inBox) { G.serveFlight = true; fault('フォルト'); }
          else if (G.cord) letServe();
          else G.bounces = 1;
        } else if (!isIn(e.x, e.z, rs)) endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'アウト！');
        else G.bounces = 1;
      } else if (G.rally === 1) {
        endPoint(G.hitter, G.hitter === 'me' ? 'サービスエース！' : 'エースを とられた…');
      } else {
        endPoint(G.hitter, G.hitter === 'me' ? 'ナイスショット！' : 'とれなかった…');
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

// ---------- サイン表示 ----------
const nowPos = new THREE.Vector3();
function updateSigns() {
  let showNow = false;
  const rallyView = G.phase === 'rally' || G.phase === 'point';
  footOuter.visible = footJust.visible = rallyView;
  if (rallyView) {
    footOuter.position.set(me.pos.x, 0.02, me.pos.z);
    footJust.position.set(me.pos.x, 0.021, me.pos.z);
    const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
    const inReach = hittable() && d < PL.reach;
    const isJust = inReach && judge(d) === 'just';
    footOuter.material.color.set(inReach ? 0xffe14d : 0xffffff);
    footOuter.material.opacity = inReach ? 0.9 : 0.3;
    footJust.material.opacity = isJust ? 0.95 : 0.18;
    showNow = isJust;
  }
  if (G.phase === 'toss' && currentServer(G.match) === 'me') showNow = Math.abs(G.tossT - TOSS_APEX) <= SV.apexWindow;
  const nowEl = $('now');
  nowEl.style.display = showNow ? 'block' : 'none';
  if (showNow) {
    nowPos.set(me.pos.x, 2.5, me.pos.z).project(camera);
    nowEl.style.left = `${(nowPos.x + 1) / 2 * window.innerWidth}px`;
    nowEl.style.top = `${(1 - nowPos.y) / 2 * window.innerHeight}px`;
  }

  // ねらいマーク（マウス）とサーブで狙うボックス
  const aimPhase = ['rally', 'serve', 'toss'].includes(G.phase);
  const pt = aimPhase && input.mouse.inside ? groundPoint(input.mouse.x, input.mouse.y) : null;
  aimMarker.visible = !!(pt && pt.z < -0.5 && pt.z > -HALF_L - 3);
  if (aimMarker.visible) aimMarker.position.set(pt.x, 0.016, pt.z);
  boxHi.visible = G.phase === 'serve' || G.phase === 'toss' || G.serveFlight;
}

// ---------- 見た目の更新 ----------
function syncActor(a, dt) {
  const g = a.char.group;
  g.position.copy(a.pos);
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

function render(dt) {
  syncActor(me, dt);
  syncActor(cpu, dt);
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

  // カメラは自分の後ろから、左右・前後に少しついていく
  const px = me.pos.x, dz = (me.pos.z - (HALF_L + 0.6)) * 0.8;
  if (view.portrait) camera.position.set(px * 0.35, 13, HALF_L + 13 + dz);
  else camera.position.set(px * 0.4, 9.5, HALF_L + 12 + dz);
  camera.lookAt(px * 0.25, 0, (view.portrait ? -1 : 1) + dz);
  if (G.match) { updateSigns(); updateGuide(); }
  renderer.render(scene, camera);

  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if (tipTimer > 0 && (tipTimer -= dt) <= 0) $('tip').className = '';
}

// ---------- メインループ ----------
const STEP = 1 / 120;
let acc = 0, last = performance.now();
function tick(dt) {
  if (G.phase === 'title' || G.phase === 'over') return;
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
  acc += dt;
  while (acc >= STEP) { acc -= STEP; tick(STEP); }
  render(dt);
  requestAnimationFrame(frame);
}
updateHud();
requestAnimationFrame(frame);
