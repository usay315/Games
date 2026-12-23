// カメラ。場面ごとに置く場所と見る場所を決め、画面が変わるときはなめらかに移す
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { createDirector } from '../director.js';
import { $ } from '../dom.js';
import { cap, updateCrank, capsuleView } from '../ui/capsule-screen.js';
import { placeView, menuShift } from '../ui/menu-tour.js';
import { preview } from '../ui/preview.js';
import { screens } from '../ui/screen-flow.js';
import { me, cpu } from './actors.js';
import { demo } from './demo-match.js';
import { SP_SHOW_ON } from './feel.js';
import { aimCutinLight, updatePortraitLight } from './portrait-light.js';
import { endReplay } from './replay-view.js';
import { renderer, camera, fx, showcase, view } from './scene-setup.js';
import { G, flow, ball } from './state.js';

const SP_SHOW = CONFIG.spShow;
const CUTIN = CONFIG.cutin;
const { clamp, degToRad, smoothstep, smootherstep } = THREE.MathUtils;

// 画面が変わったときの、カメラの「シュッ」という移動（js/director.js）
export const director = createDirector();

// このフレームでカメラを置く場所と、見る場所
const camPos = new THREE.Vector3();
const lookPos = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();

// タイトルやメニューで、コートのまわりを回るカメラ。
// a は角度、rx・rz は楕円の半径、y は高さ、ly は見る高さ。pos・look は、いま映している場所
export const orbit = {
  a: 0.6,
  rx: 13.5,
  rz: 20.5,
  y: 11,
  ly: 0,
  pos: new THREE.Vector3(),
  look: new THREE.Vector3(),
  on: false,
};
// VS の画面を出しているあいだのカメラ（メニューで最後に映していた場所で止める）
export const vsHold = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

// 得点した人や勝った人のアップ（カットイン）。blend が 1 なら、完全にアップのカメラ
export const cutin = { who: null, blend: 0, bars: false };

export function initCamera() {
  renderer.domElement.addEventListener('pointerdown', skipCutin);
  addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') skipCutin();
  });
}

export function updateCamera(dt, shake) {
  matchView();
  if (G.phase === 'vs') {
    camPos.copy(vsHold.pos);
    lookPos.copy(vsHold.look);
  }
  if (G.spUp) specialUpView(dt);
  if (G.ccam) ballChaseView(dt);
  cutinView(dt);
  updatePortraitLight(dt);
  if (G.phase === 'replay') replayView();
  if (flow.swoop) {
    director.swoop(orbit.pos, orbit.look, flow.swoop);
    flow.swoop = null;
  }
  if (G.phase === 'title' && !G.closeUp) titleView(dt);
  else {
    director.apply(dt, camPos, lookPos); // VS のあとや練習のはじめに、低い所から上がってくる動き
    orbit.pos.copy(camPos); // メニューにもどるときは、ここから回りはじめる
    orbit.look.copy(lookPos);
  }

  camera.position.copy(camPos);
  camera.lookAt(lookPos);
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  if (shake.r) camera.rotateZ(shake.r);
  if (window.__cam) {
    // 動作確認用：開発者ツールからカメラを固定する（window.__cam = { p, l }）
    camera.position.copy(window.__cam.p);
    camera.lookAt(window.__cam.l);
  }
}

// ---------- 試合中 ----------

// 自分のうしろから。左右と前後に、少しだけついていく
function matchView() {
  const px = me.pos.x;
  const dz = (me.pos.z - (HALF_L + 0.6)) * 0.8;
  if (view.portrait) camPos.set(px * 0.35, 13, HALF_L + 13 + dz);
  else camPos.set(px * 0.4, 9.5, HALF_L + 12 + dz);
  lookPos.set(px * 0.25, 0, (view.portrait ? 0 : 2.4) + dz);
}

// 必殺ショットを打った瞬間のアップ：打った人を正面ななめから映して、もどる
function specialUpView(dt) {
  const UP = SP_SHOW.up;
  const up = G.spUp;
  const { who } = up;
  up.t += dt;
  if (up.t >= up.dur || !G.match) {
    G.spUp = null;
    $('spLines').className = '';
    if (up.first && G.phase === 'rally') G.ccam = { t: 0, cfg: SP_SHOW.fly }; // その試合ではじめての必殺ショットは、続けてボールを追う
    return;
  }
  const size = who.size || 1;
  const front = who === me ? -1 : 1;
  const side = who.pos.x > 0 ? -1 : 1;
  const k = smoothstep(up.t, 0, UP.in) * (1 - smoothstep(up.t, up.dur - UP.out, up.dur));
  const dist = UP.dist * size * (view.portrait ? UP.portrait : 1) * (1 - UP.push * Math.min(1, up.t / up.dur)); // 縦長の画面は横がせまいので、はなれる
  tmpPos.set(who.pos.x + side * UP.side * size, UP.y * size + who.pos.y, who.pos.z + front * dist);
  tmpLook.set(who.pos.x, UP.lookY * size + who.pos.y, who.pos.z).lerp(ball.p, UP.ball); // 体とボールのあいだを見る
  camPos.lerp(tmpPos, k);
  lookPos.lerp(tmpLook, k);
}

// ミラクルカウンターなどで返したボールを、うしろの上から追う
function ballChaseView(dt) {
  const CAM = G.ccam.cfg || CONFIG.miracle.cam;
  const u = (G.ccam.t += dt) / CAM.dur;
  if (u >= 1 || G.phase !== 'rally') {
    G.ccam = null;
    return;
  }
  const k = CAM.amount * smoothstep(u, 0, 0.18) * (1 - smoothstep(u, CAM.hold, 1));
  tmpPos.set(ball.p.x + (ball.p.x > 0 ? CAM.side : -CAM.side), ball.p.y + CAM.up, ball.p.z + CAM.back);
  camPos.lerp(tmpPos, k);
  lookPos.lerp(ball.p, k);
}

// 得点のあとと試合のあと：勝った人を、正面の低い所から見上げる
function cutinView(dt) {
  if (G.closeUp) {
    const before = G.closeUp.t;
    G.closeUp.t += dt;
    cutin.who = G.closeUp.who;
    if (before <= CUTIN.start && G.closeUp.t > CUTIN.start && cutin.who === me && G.phase === 'point') {
      fx.burst(tmpPos.copy(me.pos).setY(2.8), CUTIN.confetti, 0.8); // 頭の上から紙ふぶき
    }
  }
  const want = G.closeUp && G.closeUp.t > CUTIN.start && ['point', 'over', 'vs'].includes(G.phase) ? 1 : 0; // vs はボスの乱入
  cutin.blend += (want - cutin.blend) * Math.min(1, dt * 5);
  setCutinBars(want > 0 || G.spUp?.who === me);
  if (!(cutin.blend > 0.001 && cutin.who)) return;

  const { who } = cutin;
  const front = who === me ? -1 : 1;
  const side = who.pos.x > 0 ? -1 : 1; // コートのまん中の側から
  const size = who.size || 1; // きょだいなボスは、はなれて全身を入れる（高さは変えずに見上げる）
  const u = G.closeUp ? smootherstep((G.closeUp.t - CUTIN.start) / CUTIN.dur, 0, 1) : 1;
  const at = ([from, to]) => from + (to - from) * u;
  tmpPos.set(who.pos.x + side * at(CUTIN.side) * size, at(CUTIN.camY), who.pos.z + front * at(CUTIN.dist) * size);
  tmpLook.set(who.pos.x, CUTIN.lookY * size, who.pos.z);
  camPos.lerp(tmpPos, cutin.blend);
  lookPos.lerp(tmpLook, cutin.blend);
  aimCutinLight(tmpPos, tmpLook);
}

// アップのあいだは上下に黒い帯を出し、点数板やボタンをかくす（CSS の body.cutin）
function setCutinBars(on) {
  if (on === cutin.bars) return;
  cutin.bars = on;
  document.body.classList.toggle('cutin', on);
}

// 画面を押す（スペース・Enter）と、アップやリプレイを飛ばす
export function skipCutin() {
  if (G.phase === 'point' && G.closeUp && G.closeUp.t > CUTIN.start + CUTIN.skipAfter) {
    G.timer = Math.min(G.timer, 0.05);
  }
  if (SP_SHOW_ON && G.phase === 'replay' && G.rp && G.rp.real > SP_SHOW.replay.skipAfter) {
    G.skipLock = performance.now() + SP_SHOW.replay.lock * 1000;
    endReplay();
  }
}

// リプレイ：観客席の上から横向きに。ふたりとボールがぜんぶ入るまで引く
function replayView() {
  const zs = [me.char.root.position.z, cpu.char.root.position.z, ball.p.z];
  const z0 = Math.min(...zs) - 2.5;
  const z1 = Math.max(...zs) + 2.5;
  const cz = (z0 + z1) / 2;
  const halfAngle = Math.atan(Math.tan(degToRad(camera.fov / 2)) * camera.aspect);
  const dist = (z1 - z0) / 2 / Math.tan(halfAngle) + 2;
  camPos.set(dist * 0.82, dist * 0.5, cz);
  lookPos.set(0, 0.4, cz);
}

// ---------- タイトルとメニュー ----------

function titleView(dt) {
  if (cap.on) {
    updateCrank(dt);
    capsuleView(dt, camPos, lookPos);
    if (!cap.hide) {
      preview.update(dt);
      me.lookAt = camera.position;
    }
    follow(dt, ease(dt, 2.5));
    orbit.on = true;
  } else if (preview.on) {
    preview.update(dt);
    previewView(dt);
    follow(dt, ease(dt, 2.5));
    me.lookAt = camera.position;
  } else if (placeView() && showPlace(placeView(), dt)) {
    follow(dt, ease(dt, 2.5));
    orbit.on = true;
  } else if (demo.on) {
    demo.camera(dt, view.portrait, camPos, lookPos);
    follow(dt, ease(dt, 1.6));
    orbit.on = true;
  } else {
    orbitView(dt);
    follow(dt, orbit.on ? ease(dt, 2.5) : 1);
    orbit.on = true;
  }
}

const ease = (dt, speed) => Math.min(1, dt * speed);

// 決めた場所へ、割合 k だけ近づく。画面が変わった直後は、代わりに「シュッ」の途中の位置を使う
function follow(dt, k) {
  if (director.apply(dt, camPos, lookPos)) {
    orbit.pos.copy(camPos);
    orbit.look.copy(lookPos);
    return;
  }
  orbit.pos.lerp(camPos, k);
  orbit.look.lerp(lookPos, k);
  camPos.copy(orbit.pos);
  lookPos.copy(orbit.look);
}

// コートのまわりをゆっくり回る。楕円は、照明塔より内側で観客席より外側を通る（木やスコアボードにも入らない）
function orbitView(dt) {
  const CAM = CONFIG.screens.cam[screens.current] || CONFIG.screens.cam.menu;
  const k = Math.min(1, dt * 1.5);
  orbit.a += dt * CAM.speed;
  for (const n of ['rx', 'rz', 'y', 'ly']) orbit[n] = director.on ? CAM[n] : orbit[n] + (CAM[n] - orbit[n]) * k;
  camPos.set(Math.sin(orbit.a) * orbit.rx, orbit.y, Math.cos(orbit.a) * orbit.rz);
  lookPos.set(0, orbit.ly, 0);
}

// キャラ選び・ずかん：台座のキャラを正面から。横長の画面では左に、縦長の画面では上に映す
function previewView(dt) {
  const PREVIEW = CONFIG.screens.preview;
  const size = (me.size || 1) * (PREVIEW.far[me.key] || 1); // 大きいキャラや背の高いキャラは、頭が切れないようにはなれる
  const side = view.portrait ? 0 : previewSide(size, dt);
  const dist = PREVIEW.dist * (view.portrait ? 1.25 : 1) * size;
  camPos.set(me.pos.x - side, PREVIEW.y * size + me.pos.y, me.pos.z - dist);
  lookPos.set(me.pos.x - side, (view.portrait ? PREVIEW.ly - 0.75 : PREVIEW.ly) * size + me.pos.y, me.pos.z);
}

// 横長の画面で、キャラを右の板の左側のあきに入れるために、カメラを横へずらす量（m）。
// スマホの横画面は板が画面の半分より広いので、板の場所を 0.25 秒ごとに測って決める
let panelLeft = 1; // 板の左はし（画面の幅に対する割合）
let panelTimer = 0;
function previewSide(size, dt) {
  const PREVIEW = CONFIG.screens.preview;
  if ((panelTimer -= dt) <= 0) {
    panelTimer = 0.25;
    const rect = $(screens.current || 'free')
      ?.querySelector('.card')
      ?.getBoundingClientRect();
    panelLeft = rect?.width ? clamp(rect.left / innerWidth, 0.2, 1) : 1;
  }
  const halfWidth = Math.tan(degToRad(camera.fov / 2)) * camera.aspect;
  return Math.max(PREVIEW.side * size, (1 - panelLeft) * PREVIEW.dist * size * halfWidth);
}

// 塔・表彰台・トロフィー棚など、決まった場所を映す（js/showcase.js）。映せたら true
function showPlace(name, dt) {
  const t = performance.now() / 1000;
  if (name === 'shelf') return showcase.shelfView(camera, freeRegion(dt), t, camPos, lookPos);
  const shift = name.startsWith('menu') ? menuShift(dt) : null;
  return showcase.view(name, view.portrait, camera, t, camPos, lookPos, shift);
}

// 板（.card）にかくれていない範囲を、画面の -1〜1 の四角で返す。板の左と上の、広いほうを使う
const region = { x0: -1, x1: 1, y0: -1, y1: 1 };
let regionTimer = 0;
export function freeRegion(dt) {
  if ((regionTimer -= dt) > 0) return region;
  regionTimer = 0.25;
  const margin = 0.04;
  const top = 2 * Math.min(0.2, 64 / innerHeight); // 上の「もどる」ボタンの分
  Object.assign(region, { x0: -1 + margin, x1: 1 - margin, y0: -1 + margin, y1: 1 - top });
  const rect = $(screens.current)?.querySelector('.card')?.getBoundingClientRect();
  if (rect?.width) {
    const left = rect.left / innerWidth;
    const above = rect.top / innerHeight;
    if (left >= above) region.x1 = Math.max(-0.4, 2 * left - 1 - margin);
    else region.y0 = Math.min(region.y1 - 0.4, 1 - 2 * above + margin);
  }
  return region;
}
