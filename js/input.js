// 操作：タッチ（左でスティック、右でスワイプ／タップ）、キーボード、マウス（クリック＝まん中）
// onShot には { lane: -1（左）/ 0（まん中）/ 1（右）, power: 0〜1 } が渡る
import { CONFIG } from './config.js';

const S = CONFIG.swipe;
const JOY_R = 60;
const SIDE = (S.sideAngle * Math.PI) / 180;

// onPress は指が右側にふれた瞬間に呼ばれる（タイミングはこの瞬間で判定する）
export function createInput(el, onShot, onPress) {
  const move = { x: 0, z: 0 };
  const keys = new Set();
  const joy = { id: null, x0: 0, y0: 0, x: 0, z: 0 };
  const swipes = new Map();
  const minPx = () => Math.min(S.minDist * window.innerHeight, S.maxPx);
  const base = document.getElementById('joyBase');
  const knob = document.getElementById('joyKnob');

  // スワイプ全体の向きでレーンを決める（ある程度指が動いてから判定）
  const fire = (dx, dy, dtMs) => {
    const angle = Math.atan2(dx, Math.max(Math.abs(dy), 1));
    const lane = angle > SIDE ? 1 : angle < -SIDE ? -1 : 0;
    const speed = (Math.hypot(dx, dy) / window.innerHeight) / Math.max(dtMs / 1000, 0.016);
    const power = Math.max(0, Math.min(1, (speed - S.slowSpeed) / (S.fastSpeed - S.slowSpeed)));
    onShot({ lane, power, touch: true });
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) onShot({ lane: 0, power: 0.45 });
      return;
    }
    if (e.clientX < window.innerWidth * 0.5 && joy.id === null) {
      Object.assign(joy, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, z: 0 });
      base.style.display = 'block';
      base.style.left = `${e.clientX}px`;
      base.style.top = `${e.clientY}px`;
      knob.style.transform = 'translate(-50%, -50%)';
      return;
    }
    onPress?.();
    swipes.set(e.pointerId, { x0: e.clientX, y0: e.clientY, t0: performance.now(), done: false });
  });

  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.x0, dy = e.clientY - joy.y0;
      const d = Math.hypot(dx, dy);
      if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
      joy.x = dx / JOY_R;
      joy.z = dy / JOY_R;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    const s = swipes.get(e.pointerId);
    if (!s || s.done) return;
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
    if (Math.hypot(dx, dy) > minPx()) {
      s.done = true;
      fire(dx, dy, performance.now() - s.t0);
    }
  });

  const end = (e) => {
    if (e.pointerId === joy.id) {
      joy.id = null; joy.x = 0; joy.z = 0;
      base.style.display = 'none';
      return;
    }
    const s = swipes.get(e.pointerId);
    if (s && !s.done) {
      const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
      if (Math.hypot(dx, dy) > minPx() * 0.4) fire(dx, dy, performance.now() - s.t0);
      else if (performance.now() - s.t0 < 350) onShot({ lane: 0, power: 0.45, touch: true });
    }
    swipes.delete(e.pointerId);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // J・K・L＝左・まん中・右、U・I・O＝つよく、スペース＝まん中
  const KEY_SHOT = { j: [-1, 0.45], k: [0, 0.45], l: [1, 0.45], u: [-1, 0.95], i: [0, 0.95], o: [1, 0.95], ' ': [0, 0.45] };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k in KEY_SHOT) { e.preventDefault(); if (!e.repeat) onShot({ lane: KEY_SHOT[k][0], power: KEY_SHOT[k][1] }); }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    // -1〜1 の移動量（x: 右が+、z: 手前が+）
    read() {
      let x = joy.x, z = joy.z;
      if (keys.has('arrowleft') || keys.has('a')) x -= 1;
      if (keys.has('arrowright') || keys.has('d')) x += 1;
      if (keys.has('arrowup') || keys.has('w')) z -= 1;
      if (keys.has('arrowdown') || keys.has('s')) z += 1;
      const len = Math.hypot(x, z);
      move.x = len > 1 ? x / len : x;
      move.z = len > 1 ? z / len : z;
      return move;
    },
  };
}
