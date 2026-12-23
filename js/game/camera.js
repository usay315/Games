// カメラ。場面ごとに置く場所と見る場所を決め、画面が変わるときは滑らかに移す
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

// 画面が変わったときに、カメラを短い時間で移す（js/director.js）
export const director = createDirector();

// このフレームでカメラを置く場所と、見る場所
const camPos = new THREE.Vector3();
const lookPos = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();

// タイトルやメニューで、コートのまわりを回るカメラ。
// a は角度、rx・rz は楕円の半径、y は高さ、ly は見る高さ。pos・look は、いま映している場所。
// on が false のあいだは、最初の位置へ移動の動きなしで置く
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
// 対戦前の画面（VS）のあいだのカメラ。直前に映していた場所で止める
export const vsHold = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

// 得点した人や勝った人のアップ（カットイン）。blend はアップのカメラに寄せる割合で、1 なら完全にアップ
export const cutin = { who: null, blend: 0, bars: false };

export function initCamera() {
  renderer.domElement.addEventListener('pointerdown', skipCutin);
  addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') skipCutin();
  });
}

// 毎フレーム呼ぶ。試合中のカメラを基準にして、アップやリプレイのカメラを順に重ねる。
// shake は画面の揺れ（x・y は m、r は回転のラジアン）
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
    // 対戦前の画面のあとや練習の始めに、直前のカメラからコートへ滑らかに移す
    director.apply(dt, camPos, lookPos);
    orbit.pos.copy(camPos); // 次にメニューへ戻るとき、この場所から動きはじめる
    orbit.look.copy(lookPos);
  }

  camera.position.copy(camPos);
  camera.lookAt(lookPos);
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  if (shake.r) camera.rotateZ(shake.r);
  if (window.__cam) {
    // 確認用。開発者ツールで window.__cam = { p, l } を入れると、カメラを固定できる
    camera.position.copy(window.__cam.p);
    camera.lookAt(window.__cam.l);
  }
}

// ---------- 試合中 ----------

// 自分の後ろから映す。左右と前後の動きには、少しだけついていく
function matchView() {
  const px = me.pos.x;
  const dz = (me.pos.z - (HALF_L + 0.6)) * 0.8;
  if (view.portrait) camPos.set(px * 0.35, 13, HALF_L + 13 + dz);
  else camPos.set(px * 0.4, 9.5, HALF_L + 12 + dz);
  lookPos.set(px * 0.25, 0, (view.portrait ? 0 : 2.4) + dz);
}

// 必殺ショットを打った瞬間のアップ。打った人を斜め前から映して、元のカメラに戻る
function specialUpView(dt) {
  const UP = SP_SHOW.up;
  const up = G.spUp;
  const { who } = up;
  up.t += dt;
  if (up.t >= up.dur || !G.match) {
    G.spUp = null;
    $('spLines').className = '';
    // その試合で最初の必殺ショットは、続けてボールを追う
    if (up.first && G.phase === 'rally') G.ccam = { t: 0, cfg: SP_SHOW.fly };
    return;
  }
  const size = who.size || 1;
  const front = who === me ? -1 : 1;
  const side = who.pos.x > 0 ? -1 : 1;
  const k = smoothstep(up.t, 0, UP.in) * (1 - smoothstep(up.t, up.dur - UP.out, up.dur));
  // 縦長の画面は横幅が狭いので、離れて映す
  const dist = UP.dist * size * (view.portrait ? UP.portrait : 1) * (1 - UP.push * Math.min(1, up.t / up.dur));
  tmpPos.set(who.pos.x + side * UP.side * size, UP.y * size + who.pos.y, who.pos.z + front * dist);
  // 体とボールの間を見る
  tmpLook.set(who.pos.x, UP.lookY * size + who.pos.y, who.pos.z).lerp(ball.p, UP.ball);
  camPos.lerp(tmpPos, k);
  lookPos.lerp(tmpLook, k);
}

// ミラクルカウンターなどで打ったボールを、後ろの上から追う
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

// 得点のあとと試合のあとに、勝った人を正面の低い所から見上げる。
// ボス HP バトルで自分が得点したときは、やられたボスを映す（who は js/game/points.js が決める）
function cutinView(dt) {
  if (G.closeUp) {
    const before = G.closeUp.t;
    G.closeUp.t += dt;
    cutin.who = G.closeUp.who;
    if (before <= CUTIN.start && G.closeUp.t > CUTIN.start && cutin.who === me && G.phase === 'point') {
      // 自分が得点したら、頭の上から紙ふぶきを出す
      fx.burst(tmpPos.copy(me.pos).setY(2.8), CUTIN.confetti, 0.8);
    }
  }
  // vs で使うのは、ボス登場の警告のとき
  const want = G.closeUp && G.closeUp.t > CUTIN.start && ['point', 'over', 'vs'].includes(G.phase) ? 1 : 0;
  cutin.blend += (want - cutin.blend) * Math.min(1, dt * 5);
  setCutinBars(want > 0 || G.spUp?.who === me);
  if (!(cutin.blend > 0.001 && cutin.who)) return;

  const { who } = cutin;
  const front = who === me ? -1 : 1;
  // コートの中央側から映す
  const side = who.pos.x > 0 ? -1 : 1;
  // 体の大きいボスは、全身が入るように離れる。カメラの高さは変えない
  const size = who.size || 1;
  const u = G.closeUp ? smootherstep((G.closeUp.t - CUTIN.start) / CUTIN.dur, 0, 1) : 1;
  const at = ([from, to]) => from + (to - from) * u;
  tmpPos.set(who.pos.x + side * at(CUTIN.side) * size, at(CUTIN.camY), who.pos.z + front * at(CUTIN.dist) * size);
  tmpLook.set(who.pos.x, CUTIN.lookY * size, who.pos.z);
  camPos.lerp(tmpPos, cutin.blend);
  lookPos.lerp(tmpLook, cutin.blend);
  aimCutinLight(tmpPos, tmpLook);
}

// アップのあいだは上下に黒い帯を出し、点数板やボタンを隠す（CSS の body.cutin）
function setCutinBars(on) {
  if (on === cutin.bars) return;
  cutin.bars = on;
  document.body.classList.toggle('cutin', on);
}

// アップやリプレイを飛ばす。画面を押すか、スペースか Enter で呼ばれる。
// リプレイを飛ばせるのは CONFIG.spShow が ON のときだけ
export function skipCutin() {
  if (G.phase === 'point' && G.closeUp && G.closeUp.t > CUTIN.start + CUTIN.skipAfter) {
    G.timer = Math.min(G.timer, 0.05);
  }
  if (SP_SHOW_ON && G.phase === 'replay' && G.rp && G.rp.real > SP_SHOW.replay.skipAfter) {
    G.skipLock = performance.now() + SP_SHOW.replay.lock * 1000;
    endReplay();
  }
}

// リプレイは観客席の上から横向きに映す。2人とボールがすべて入るまで離れる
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

// カプセル、台座のキャラ、決まった場所、デモ試合、コートを回るカメラの順に、当てはまるものを使う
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

// 決めた場所へ、割合 k だけ近づける。画面が変わった直後は、代わりに director の移動を使う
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

// コートのまわりをゆっくり回る。楕円は照明塔の内側で観客席の外側を通るので、木やスコアボードには入らない
function orbitView(dt) {
  const CAM = CONFIG.screens.cam[screens.current] || CONFIG.screens.cam.menu;
  const k = Math.min(1, dt * 1.5);
  orbit.a += dt * CAM.speed;
  for (const n of ['rx', 'rz', 'y', 'ly']) orbit[n] = director.on ? CAM[n] : orbit[n] + (CAM[n] - orbit[n]) * k;
  camPos.set(Math.sin(orbit.a) * orbit.rx, orbit.y, Math.cos(orbit.a) * orbit.rz);
  lookPos.set(0, orbit.ly, 0);
}

// キャラ選びとずかん。台座のキャラを正面から映す。横長の画面では左側に、縦長の画面では上側に来るようにする
function previewView(dt) {
  const PREVIEW = CONFIG.screens.preview;
  // 体の大きいキャラや背の高いキャラは、頭が切れないように離れる
  const size = (me.size || 1) * (PREVIEW.far[me.key] || 1);
  const side = view.portrait ? 0 : previewSide(size, dt);
  const dist = PREVIEW.dist * (view.portrait ? 1.25 : 1) * size;
  camPos.set(me.pos.x - side, PREVIEW.y * size + me.pos.y, me.pos.z - dist);
  lookPos.set(me.pos.x - side, (view.portrait ? PREVIEW.ly - 0.75 : PREVIEW.ly) * size + me.pos.y, me.pos.z);
}

// 横長の画面で、キャラが右側のパネルに隠れないように、カメラを横へずらす量（m）。
// スマホの横画面ではパネルが画面の半分より広いので、パネルの位置を 0.25 秒ごとに測って決める
// パネルの左端。画面の幅に対する割合
let panelLeft = 1;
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

// タワー、トーナメント、トロフィーの棚など、決まった場所を映す（js/showcase.js）。映せたら true を返す
function showPlace(name, dt) {
  const t = performance.now() / 1000;
  if (name === 'shelf') return showcase.shelfView(camera, freeRegion(dt), t, camPos, lookPos);
  const shift = name.startsWith('menu') ? menuShift(dt) : null;
  return showcase.view(name, view.portrait, camera, t, camPos, lookPos, shift);
}

// パネル（.card）に隠れていない範囲を、画面座標（-1〜1）の四角で返す。
// パネルの左側と上側のうち、広いほうを使う
const region = { x0: -1, x1: 1, y0: -1, y1: 1 };
let regionTimer = 0;
export function freeRegion(dt) {
  if ((regionTimer -= dt) > 0) return region;
  regionTimer = 0.25;
  const margin = 0.04;
  // 上の「もどる」ボタンの高さ
  const top = 2 * Math.min(0.2, 64 / innerHeight);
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
