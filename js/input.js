// 操作：タッチ（左でスティック、右でスワイプ／タップ）、マウス（クリック）、キーボード
import { CONFIG } from './config.js';

const S = CONFIG.swipe;
const JOY_R = 60;

// onShot には { aim: -1〜1, power: 0〜1 } か、クリックなら { click: true, sx, sy, power } が渡る
export function createInput(el, onShot) {
  const move = { x: 0, z: 0 };
  const keys = new Set();
  const joy = { id: null, x0: 0, y0: 0, x: 0, z: 0 };
  const swipes = new Map();
  const mouse = { x: 0, y: 0, inside: false };
  const base = document.getElementById('joyBase');
  const knob = document.getElementById('joyKnob');

  const fire = (dx, dy, dtMs) => {
    const H = window.innerHeight;
    const angle = Math.atan2(dx, Math.max(Math.abs(dy), 1));
    const aim = Math.max(-1, Math.min(1, angle / (Math.PI / 3)));
    const speed = (Math.hypot(dx, dy) / H) / Math.max(dtMs / 1000, 0.016);
    const power = Math.max(0, Math.min(1, (speed - S.slowSpeed) / (S.fastSpeed - S.slowSpeed)));
    onShot({ aim, power });
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) onShot({ click: true, sx: e.clientX, sy: e.clientY, aim: 0, power: e.shiftKey ? 0.95 : 0.45 });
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
    swipes.set(e.pointerId, { x0: e.clientX, y0: e.clientY, t0: performance.now(), done: false });
  });

  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true; return; }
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
    if (Math.hypot(dx, dy) > S.minDist * window.innerHeight) {
      s.done = true;
      fire(dx, dy, performance.now() - s.t0);
    }
  });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') mouse.inside = false; });

  const end = (e) => {
    if (e.pointerId === joy.id) {
      joy.id = null; joy.x = 0; joy.z = 0;
      base.style.display = 'none';
      return;
    }
    const s = swipes.get(e.pointerId);
    if (s && !s.done) {
      const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
      if (Math.hypot(dx, dy) > S.minDist * 0.5 * window.innerHeight) fire(dx, dy, performance.now() - s.t0);
      else if (performance.now() - s.t0 < 350) onShot({ aim: 0, power: 0.45, tap: true });
    }
    swipes.delete(e.pointerId);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  const KEY_SHOT = { j: -0.8, k: 0, l: 0.8, ' ': 0 };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k in KEY_SHOT && !e.repeat) { e.preventDefault(); onShot({ aim: KEY_SHOT[k], power: e.shiftKey ? 0.95 : 0.45 }); }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    mouse,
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
