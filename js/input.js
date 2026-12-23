// 操作の入力。タッチ、キーボード、マウスを、移動の向きと打つ指示に変える
//
// タッチは、画面の左半分がスティック、右半分がスワイプとタップ。上へのスワイプはスピン（速ければ強打）、下へはスライス。
// スワイプの角度でコースが決まり、真上なら自分の位置からまっすぐ、傾けるほど左右へ寄る。タップはまっすぐ。
//
// onShot({ aim, lane, power, kind, touch }) は、打ち方が決まったときに呼ぶ
//   aim    コース。-1（左）〜 1（右）
//   lane   aim を3つに分けた値。-1、0、1
//   power  打つ強さ。0〜1
//   kind   'spin'、'flat'（強打）、'slice'、'lob'、'drop'
//   touch  タッチ操作のときだけ true
// onPress() は、画面の右半分かロブ・ドロップのボタンに指が触れた瞬間に呼ぶ。打つタイミングはこの瞬間で判定する。
import { CONFIG } from './config.js';
import { clamp01 } from './util.js';

const S = CONFIG.swipe;
// スティックを倒せる半径（px）
const JOY_R = 60;
const DEAD = (S.deadAngle * Math.PI) / 180;
const MAXA = (S.maxAngle * Math.PI) / 180;
const laneOf = (aim) => (aim > 1 / 3 ? 1 : aim < -1 / 3 ? -1 : 0);
// 指を離したときに出すコースの表示。矢印を角度に合わせて傾け、言葉を添える
const aimText = (aim) => {
  const a = Math.abs(aim);
  const side = aim > 0 ? '右' : '左';
  // 「まっすぐ」は、コートの中央ではなく自分の位置からまっすぐ
  const word = a < 0.12 ? 'まっすぐ' : a <= 1 / 3 ? `ちょい${side}` : a < 0.8 ? side : `${side}ギリギリ`;
  return `<span class="arr" style="transform:rotate(${(aim * S.maxAngle).toFixed(0)}deg)">↑</span> ${word}`;
};
const KIND_TEXT = { spin: '', flat: '・強く', slice: '・スライス', lob: '・ロブ', drop: '・ドロップ' };

export function createInput(el, onShot, onPress) {
  const move = { x: 0, z: 0 };
  const keys = new Set();
  const joy = { id: null, x0: 0, y0: 0, x: 0, z: 0 };
  const swipes = new Map();
  const base = document.getElementById('joyBase');
  const knob = document.getElementById('joyKnob');

  // 指の軌跡。スワイプがどう判定されたかが目で見てわかるように描く
  const trail = document.getElementById('trail');
  const tctx = trail.getContext('2d');
  const tag = document.getElementById('laneTag');
  const fitTrail = () => {
    const dpr = Math.min(window.devicePixelRatio, 2);
    trail.width = window.innerWidth * dpr;
    trail.height = window.innerHeight * dpr;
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
    fadeTimer = setTimeout(() => {
      trail.style.transition = 'opacity .5s';
      trail.style.opacity = '0';
    }, 250);
  };
  const showTag = (aim, kind, x, y) => {
    tag.innerHTML = aimText(aim) + KIND_TEXT[kind];
    tag.style.left = `${x}px`;
    tag.style.top = `${y}px`;
    tag.className = '';
    void tag.offsetWidth;
    tag.className = 'show';
  };

  // 指を置いた所から今の所までの、全体の向きと速さで打ち方を決める
  const resolve = (s, x, y) => {
    s.done = true;
    const dx = x - s.x0;
    const dy = y - s.y0;
    const angle = Math.atan2(dx, Math.max(Math.abs(dy), 1));
    const aim = Math.sign(angle) * Math.min(1, Math.max(0, Math.abs(angle) - DEAD) / (MAXA - DEAD));
    const lane = laneOf(aim);
    const speed = Math.hypot(dx, dy) / window.innerHeight / Math.max((performance.now() - s.t0) / 1000, 0.016);
    const power = clamp01((speed - S.slowSpeed) / (S.fastSpeed - S.slowSpeed));
    // ロブ・ドロップのボタンから始まったスワイプは、向きや速さによらず、その球種にする
    const kind = s.kind || (dy > S.tapPx ? 'slice' : power >= CONFIG.shot.strongPower ? 'flat' : 'spin');
    drawTrail(
      s.pts,
      s.kind
        ? 'rgba(255,255,255,.9)'
        : kind === 'slice'
          ? 'rgba(77,171,255,.95)'
          : Math.abs(aim) < 0.12
            ? 'rgba(255,255,255,.9)'
            : 'rgba(255,210,63,.95)',
    );
    showTag(aim, kind, x, y);
    fadeTrail();
    onShot({ aim, lane, power, kind, touch: true });
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) onShot({ aim: 0, lane: 0, power: 0.45, kind: 'spin' });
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
    swipes.set(e.pointerId, {
      x0: e.clientX,
      y0: e.clientY,
      t0: performance.now(),
      done: false,
      pts: [[e.clientX, e.clientY]],
    });
  });

  // ロブとドロップのボタン。押した瞬間がタイミングになり、押したまま指を滑らせた向きがコースになる
  for (const b of document.querySelectorAll('[data-shot]')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onPress?.();
      swipes.set(e.pointerId, {
        x0: e.clientX,
        y0: e.clientY,
        t0: performance.now(),
        done: false,
        pts: [[e.clientX, e.clientY]],
        kind: b.dataset.shot,
      });
    });
  }

  // 指の動きは window で受けとる。el だけで受けると、ボタンから始まった指の動きが届かない
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.x0;
      let dy = e.clientY - joy.y0;
      const d = Math.hypot(dx, dy);
      if (d > JOY_R) {
        dx *= JOY_R / d;
        dy *= JOY_R / d;
      }
      joy.x = dx / JOY_R;
      joy.z = dy / JOY_R;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    const s = swipes.get(e.pointerId);
    if (!s || s.done) return;
    s.pts.push([e.clientX, e.clientY]);
    drawTrail(s.pts, 'rgba(255,255,255,.75)');
    // ふつうは指を離したときに決める。長く動かしたら、離すのを待たずに決める
    if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > S.resolvePx) resolve(s, e.clientX, e.clientY);
  });

  const end = (e) => {
    if (e.pointerId === joy.id) {
      joy.id = null;
      joy.x = 0;
      joy.z = 0;
      base.style.display = 'none';
      return;
    }
    const s = swipes.get(e.pointerId);
    if (s && !s.done) {
      if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > S.tapPx) resolve(s, e.clientX, e.clientY);
      else {
        s.done = true;
        onShot({ aim: 0, lane: 0, power: 0.45, kind: s.kind || 'spin', touch: true });
      }
    }
    swipes.delete(e.pointerId);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  // [コース, 強さ, 球種]。J・K・L が左・中央・右へのスピン、U・I・O が強打、M・,・. がスライス。
  // スペースは中央へのスピン、Q はロブ、E はドロップ
  const KEY_SHOT = {
    j: [-1, 0.45, 'spin'],
    k: [0, 0.45, 'spin'],
    l: [1, 0.45, 'spin'],
    ' ': [0, 0.45, 'spin'],
    u: [-1, 0.95, 'flat'],
    i: [0, 0.95, 'flat'],
    o: [1, 0.95, 'flat'],
    m: [-1, 0.45, 'slice'],
    ',': [0, 0.45, 'slice'],
    '.': [1, 0.45, 'slice'],
    q: [0, 0.45, 'lob'],
    e: [0, 0.45, 'drop'],
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k in KEY_SHOT) {
      e.preventDefault();
      if (!e.repeat) onShot({ aim: KEY_SHOT[k][0], lane: KEY_SHOT[k][0], power: KEY_SHOT[k][1], kind: KEY_SHOT[k][2] });
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    // 移動の向き。長さは最大 1 で、x は右が正、z は手前が正
    read() {
      let x = joy.x;
      let z = joy.z;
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
