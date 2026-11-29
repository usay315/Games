// 操作：タッチ（左でスティック、右でスワイプ／タップ）、キーボード、マウス（クリック＝まん中）
// onShot には { lane: -1（左）/ 0（まん中）/ 1（右）, power: 0〜1, touch? } が渡る
// onPress は指が右側にふれた瞬間に呼ばれる（タイミングはこの瞬間で判定する）
import { CONFIG } from './config.js';

const S = CONFIG.swipe;
const JOY_R = 60;
const SIDE = (S.sideAngle * Math.PI) / 180;
const LANE_TEXT = { '-1': '↖ ひだり', 0: '↑ まんなか', 1: '↗ みぎ' };

export function createInput(el, onShot, onPress) {
  const move = { x: 0, z: 0 };
  const keys = new Set();
  const joy = { id: null, x0: 0, y0: 0, x: 0, z: 0 };
  const swipes = new Map();
  const base = document.getElementById('joyBase');
  const knob = document.getElementById('joyKnob');

  // 指の軌跡（スワイプがどう判定されたか目で見てわかるように）
  const trail = document.getElementById('trail');
  const tctx = trail.getContext('2d');
  const tag = document.getElementById('laneTag');
  const fitTrail = () => {
    const dpr = Math.min(window.devicePixelRatio, 2);
    trail.width = window.innerWidth * dpr; trail.height = window.innerHeight * dpr;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fitTrail();
  window.addEventListener('resize', fitTrail);
  let fadeTimer = 0;
  const drawTrail = (pts, color) => {
    clearTimeout(fadeTimer);
    trail.style.transition = 'none';
    trail.style.opacity = '1';
    tctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    tctx.lineCap = tctx.lineJoin = 'round';
    tctx.lineWidth = 10;
    tctx.strokeStyle = color;
    tctx.beginPath();
    pts.forEach(([x, y], i) => (i ? tctx.lineTo(x, y) : tctx.moveTo(x, y)));
    tctx.stroke();
  };
  const fadeTrail = () => {
    fadeTimer = setTimeout(() => { trail.style.transition = 'opacity .5s'; trail.style.opacity = '0'; }, 250);
  };
  const showTag = (lane, x, y) => {
    tag.textContent = LANE_TEXT[lane];
    tag.style.left = `${x}px`;
    tag.style.top = `${y}px`;
    tag.className = '';
    void tag.offsetWidth;
    tag.className = 'show';
  };

  // スワイプ全体（指を置いた所 → 今の所）の向きでレーンを決める
  const resolve = (s, x, y) => {
    s.done = true;
    const dx = x - s.x0, dy = y - s.y0;
    const angle = Math.atan2(dx, Math.max(Math.abs(dy), 1));
    const lane = angle > SIDE ? 1 : angle < -SIDE ? -1 : 0;
    const speed = (Math.hypot(dx, dy) / window.innerHeight) / Math.max((performance.now() - s.t0) / 1000, 0.016);
    const power = Math.max(0, Math.min(1, (speed - S.slowSpeed) / (S.fastSpeed - S.slowSpeed)));
    drawTrail(s.pts, lane === 0 ? 'rgba(255,255,255,.9)' : 'rgba(255,210,63,.95)');
    showTag(lane, x, y);
    fadeTrail();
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
    swipes.set(e.pointerId, { x0: e.clientX, y0: e.clientY, t0: performance.now(), done: false, pts: [[e.clientX, e.clientY]] });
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
    s.pts.push([e.clientX, e.clientY]);
    drawTrail(s.pts, 'rgba(255,255,255,.75)');
    // ふつうは指を離したときに決める。長く動かしたときはその時点で決める
    if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > S.resolvePx) resolve(s, e.clientX, e.clientY);
  });

  const end = (e) => {
    if (e.pointerId === joy.id) {
      joy.id = null; joy.x = 0; joy.z = 0;
      base.style.display = 'none';
      return;
    }
    const s = swipes.get(e.pointerId);
    if (s && !s.done) {
      if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > S.tapPx) resolve(s, e.clientX, e.clientY);
      else { s.done = true; onShot({ lane: 0, power: 0.45, touch: true }); }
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
