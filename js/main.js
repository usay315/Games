// ゲームの進行：ラリー、自分とCPUの動き、ポイントの判定
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, isIn, createBallState, stepBall, solveShot, predict } from './ball.js';
import { createWorld, createCharacter, createBall, createRing } from './scene.js';
import { createInput } from './input.js';
import { initSound, sfx } from './sound.js';

const PL = CONFIG.player, SH = CONFIG.shot, CP = CONFIG.cpu;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const $ = (id) => document.getElementById(id);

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
const marks = Array.from({ length: 6 }, () => createRing(scene, 0xffffff, 0.22));
let markIdx = 0;

function makeActor(color, accent, z) {
  const char = createCharacter(color, accent);
  scene.add(char.group);
  return {
    char, pos: new THREE.Vector3(0, 0, z), vel: new THREE.Vector3(), target: new THREE.Vector3(0, 0, z),
    swing: { t: 1, from: 0, to: 0 }, pending: null, react: 0, plan: null, planTimer: 0, runPhase: 0,
  };
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const portrait = h > w;
  camera.fov = portrait ? 60 : 45;
  camera.updateProjectionMatrix();
  $('rotateHint').style.display = portrait && matchMedia('(pointer: coarse)').matches ? 'block' : 'none';
  view.portrait = portrait;
}
const view = { portrait: false };
window.addEventListener('resize', resize);
resize();

// ---------- ゲームの状態 ----------
const G = {
  phase: 'title',  // title → ready → rally → point → ready ...
  timer: 0,
  live: false,       // ボールがインプレー中か
  hitter: null,      // 最後に打ったのは 'me' か 'cpu'
  bounces: 0,        // 最後に打たれてからのバウンド回数
  score: { me: 0, cpu: 0 },
  rally: 0,
  assist: PL.assistDefault,
};
window.__game = { G, me, cpu, ball }; // 動作確認用

const input = createInput(renderer.domElement, onShot);

$('startBtn').addEventListener('click', () => {
  initSound();
  $('title').style.display = 'none';
  startPoint();
});
$('assistBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  G.assist = !G.assist;
  updateHud();
});

function updateHud() {
  $('sMe').textContent = G.score.me;
  $('sCpu').textContent = G.score.cpu;
  $('rally').textContent = G.rally >= 2 ? `ラリー ${G.rally}` : '';
  $('assistBtn').textContent = `いどうアシスト：${G.assist ? 'ON' : 'OFF'}`;
  $('assistBtn').classList.toggle('on', G.assist);
}

let msgTimer = 0;
function showMsg(text, cls = '') {
  const m = $('msg');
  m.textContent = text;
  m.className = '';
  void m.offsetWidth;
  m.className = `show ${cls}`;
  msgTimer = 1.3;
}

// ---------- ポイントの流れ ----------
function startPoint() {
  G.phase = 'ready';
  G.timer = CONFIG.timing.readyDelay;
  G.live = false;
  G.rally = 0;
  ball.netHit = false;
  ball.v.set(0, 0, 0);
  me.pos.set(0, 0, HALF_L + 0.6); me.vel.set(0, 0, 0);
  cpu.pos.set(0, 0, -CP.homeZ); cpu.vel.set(0, 0, 0);
  cpu.target.copy(cpu.pos);
  landMarker.visible = false;
  updateHud();
}

function feed() {
  ball.p.set(cpu.pos.x - 0.6, 1.0, cpu.pos.z + 0.4);
  ball.v.copy(solveShot(ball.p, rand(-1.8, 1.8), CONFIG.feed.depth, CONFIG.feed.time));
  ball.netHit = false;
  G.live = true;
  G.hitter = 'cpu';
  G.bounces = 0;
  G.phase = 'rally';
  startSwing(cpu, true);
  sfx.hit(0.3);
  onBallStruck();
}

function endPoint(winner, text) {
  if (!G.live) return;
  G.live = false;
  G.phase = 'point';
  G.timer = CONFIG.timing.pointDelay;
  G.score[winner]++;
  landMarker.visible = false;
  showMsg(text, winner === 'me' ? 'good' : 'bad');
  (winner === 'me' ? sfx.win : sfx.lose)();
  updateHud();
}

// だれかが打った直後に呼ぶ
function onBallStruck() {
  G.rally++;
  updateHud();
  const target = G.hitter === 'cpu' ? me : cpu;
  target.plan = null;
  target.planTimer = 0;
  if (G.hitter === 'me') cpu.react = CP.reaction;
  const pr = predict(ball, G.hitter === 'cpu' ? 1 : -1);
  if (G.hitter === 'cpu' && pr) {
    landMarker.position.x = pr.bounce.x;
    landMarker.position.z = pr.bounce.z;
    landMarker.visible = true;
  } else {
    landMarker.visible = false;
  }
}

// ---------- 自分のショット ----------
function onShot(shot) {
  if (G.phase === 'title') return;
  startSwing(me, ball.p.x >= me.pos.x);
  me.pending = { ...shot, window: PL.swingWindow };
}

function tryPlayerHit(dt) {
  if (!me.pending) return;
  me.pending.window -= dt;
  const canHit = G.live && G.hitter === 'cpu' && !ball.netHit && ball.p.z > 0.2 && ball.p.y < 2.6;
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  if (canHit && d < PL.reach) {
    const { aim, power } = me.pending;
    me.pending = null;
    const q = clamp(1 - Math.abs(d - PL.sweetSpot) / 0.9, 0.15, 1);
    let T = lerp(SH.slowTime, SH.fastTime, power) + (1 - q) * 0.3;
    const err = (1 - q) * lerp(SH.errorBase, SH.errorPower, power) + power * 0.25;
    const tx = aim * HALF_W * SH.aimSpread + gauss() * err;
    const tz = -lerp(SH.depthSlow, SH.depthFast, power) + gauss() * err;
    const v = solveShot(ball.p, tx, tz, T);
    v.y += (Math.random() - 0.65) * (1 - q) * 2.2;
    ball.v.copy(v);
    G.hitter = 'me';
    G.bounces = 0;
    sfx.hit(power);
    if (q >= SH.perfect) { showMsg('ジャスト！', 'just'); sfx.perfect(); }
    onBallStruck();
  } else if (me.pending.window <= 0) {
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
    // くずされた：あまい球が返ってくる
    tx = rand(-1.6, 1.6); tz = rand(5.5, 8); T = CP.maxTime + 0.25;
  } else if (Math.random() < CP.aggression) {
    // 空いているコースを狙う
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
  const desired = wish.clone().multiplyScalar(speed);
  const dv = desired.sub(a.vel);
  const maxDv = accel * dt;
  if (dv.length() > maxDv) dv.setLength(maxDv);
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
  if (G.live && G.hitter === 'me' && !ball.netHit) {
    if (cpu.react > 0) { cpu.react -= dt; moveActor(cpu, new THREE.Vector3(), CP.speed, CP.accel, dt, -HALF_L - 4, -1); return; }
    cpu.planTimer -= dt;
    if (cpu.planTimer <= 0) {
      const pr = predict(ball, -1);
      if (pr) {
        const h = pr.hit;
        cpu.target.set(h.x + (h.x > 0 ? -0.6 : 0.6), 0, Math.min(h.z - 0.3, -1.5));
      }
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
  if (G.phase === 'ready') {
    ball.p.set(cpu.pos.x - 0.6, 1.0, cpu.pos.z + 0.4);
    return;
  }
  events.length = 0;
  stepBall(ball, dt, events);
  for (const e of events) {
    if (e.type === 'net') {
      sfx.net();
      if (G.live) endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ネット！');
    } else if (e.type === 'bounce') {
      if (Math.abs(ball.v.y) > 0.5) sfx.bounce();
      leaveMark(e.x, e.z);
      if (!G.live) continue;
      const receiverSide = G.hitter === 'me' ? -1 : 1;
      const other = G.hitter === 'me' ? 'cpu' : 'me';
      if (G.bounces === 0) {
        landMarker.visible = false;
        if (!isIn(e.x, e.z, receiverSide)) endPoint(other, 'アウト！');
        else G.bounces = 1;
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

// ---------- 見た目の更新 ----------
function syncActor(a, dt) {
  const g = a.char.group;
  g.position.copy(a.pos);
  const spd = a.vel.length();
  a.runPhase += dt * (4 + spd * 2.2);
  const swingAmt = Math.min(spd / 4, 1);
  a.char.legs[0].rotation.x = Math.sin(a.runPhase) * 0.7 * swingAmt;
  a.char.legs[1].rotation.x = -Math.sin(a.runPhase) * 0.7 * swingAmt;
  a.char.body.position.y = 0.92 + Math.abs(Math.sin(a.runPhase)) * 0.06 * swingAmt;
  const s = a.swing;
  if (s.t < 1) {
    s.t = Math.min(1, s.t + dt / 0.28);
    const e = 1 - (1 - s.t) ** 3;
    a.char.arm.rotation.y = lerp(s.from, s.to, e);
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
  renderer.render(scene, camera);

  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
}

// ---------- メインループ ----------
const STEP = 1 / 120;
let acc = 0, last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    if (G.phase !== 'title') {
      updatePlayer(STEP);
      updateCpu(STEP);
      tryPlayerHit(STEP);
      updateBall(STEP);
      tryCpuHit();
      if (G.phase === 'ready' && (G.timer -= STEP) <= 0) feed();
      else if (G.phase === 'point' && (G.timer -= STEP) <= 0) startPoint();
    }
  }
  render(dt);
  requestAnimationFrame(frame);
}
updateHud();
requestAnimationFrame(frame);
