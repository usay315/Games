// UI-3 さわって 楽しい 4つ（docs/ui-look.md の「UI-3」）。数字は config.js の uifx・sound.ui
//   1. ガット反発：大きい ボタンを 押すと、表面に ラケットの あみ目が 光って たわみ、はなすと バネで もどる。指の 所から 小さい ボールが ポンッ
//   2. スマッシュで スタート：ロゴと スタートの 写しが、ワイプの 上で 手前に はねて、回りながら 奥へ とぶ（本物は すぐ かくす。ワイプは おそく しない）
//   3. 生きている 文字：kinetic() が 文字を 1文字ずつ <i> に 分ける。動きは index.html の .kt-〇〇（CSS の アニメ）
//   4. 音階の ロゴ：ロゴの 1文字ずつ（js/logo.js の parts）を つつくと はねて ドレミ。ぜんぶ つつくと 紙ふぶき。ロゴを つついても はじまらない
//   ・ボタンの 音を 4つに 分ける（soundOf：決める・もどる・切りかえ・そのほか）
// 動きを へらす 設定の 端末（prefers-reduced-motion）では、とぶ つぶ・スマッシュ・紙ふぶきは 出さない
import { CONFIG } from './config.js';

const U = CONFIG.uifx;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const CONF_COLORS = ['#ff4f9a', '#ffd23f', '#6ff7ff', '#8fe04a', '#ff7a3d', '#b89cff'];

// ひっさつの 種類（characters.js の special.kind）→ 文字の 動き（index.html の .kt-〇〇）
export const KT = {
  zigzag: 'zap',
  heavy: 'fire',
  meteor: 'fire',
  sonic: 'sonic',
  feather: 'feather',
  clone: 'clone',
  warp: 'ghost',
  phase: 'ghost',
  charge: 'laser',
  pinpoint: 'pin',
  giant: 'giant',
  tornado: 'spin',
};

// 文字を 1文字ずつ <i style="--i:番号"> に 分けた HTML。kind：'fire'・'wave rainbow' など（空白は 分けない）
export function kinetic(text, kind) {
  let n = 0;
  const body = [...String(text)].map((c) => (c.trim() ? `<i style="--i:${n++}">${ESC[c] || c}</i>` : c)).join('');
  const cls = String(kind || '')
    .split(' ')
    .filter(Boolean)
    .map((k) => ` kt-${k}`)
    .join('');
  return `<span class="kt${cls}" style="--n:${n}">${body}</span>`;
}

// ボタンの 音の 種類（main.js の ボタンの 音で 使う）
const SND_BACK = '#backBtn, .big.sub, #quitYes, #survQuit, #cupQuit';
const SND_TOGGLE = '.levels button, .mTab, [data-c], [data-ztab], .chr, .tile, .dice, .cf, summary';
const SND_OK = '.big, .mode, .bCard, .pMode, .cupT, [data-go], [data-mode], [data-format]';
export const soundOf = (el) =>
  el.matches(SND_BACK) ? 'back' : el.matches(SND_TOGGLE) ? 'toggle' : el.matches(SND_OK) ? 'ok' : 'tap';

// ガットが 出る ボタン（押せない ボタンは のぞく）
const NET = '.big, .mode, .bCard, .pMode, .cupT';

export function createUiFx({ sfx, initSound }) {
  // 画面の いちばん 上の 層（ワイプより 上）：とぶ ボール・スマッシュの 写し・紙ふぶき
  const layer = document.createElement('div');
  layer.id = 'uifx';
  document.body.append(layer);

  // ---- 1. ガット反発 ----
  const balls = Array.from({ length: U.ballMax }, () => {
    const b = document.createElement('i');
    b.className = 'tb';
    layer.append(b);
    return b;
  });
  let nextBall = 0;
  function popBalls(x, y) {
    if (calm()) return;
    const n = U.balls[0] + Math.floor(Math.random() * (U.balls[1] - U.balls[0] + 1));
    for (let i = 0; i < n; i++) {
      const b = balls[nextBall++ % balls.length];
      b.getAnimations().forEach((a) => a.cancel());
      const ang = (rnd(-150, -30) * Math.PI) / 180;
      const sp = rnd(U.ballSpeed[0], U.ballSpeed[1]);
      const life = U.ballLife * rnd(0.8, 1.1);
      const vx = Math.cos(ang) * sp;
      const vy = Math.sin(ang) * sp;
      const spin = rnd(-420, 420);
      const kf = [];
      for (let s = 0; s <= 10; s++) {
        // 放物線を 10に 分けて キーフレームに
        const k = s / 10;
        const t = k * life;
        kf.push({
          transform: `translate(${vx * t}px, ${vy * t + 0.5 * U.ballGravity * t * t}px) rotate(${spin * k}deg) scale(${k < 0.15 ? 0.4 + 4 * k : 1 - 0.3 * k})`,
          opacity: k < 0.7 ? 1 : (1 - k) / 0.3,
        });
      }
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      b.animate(kf, { duration: life * 1000, fill: 'forwards' });
    }
  }
  let held = null; // 押している ボタン { el, net, id }
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.button > 0) return;
      const el = e.target.closest?.(NET);
      if (!el || el.disabled || el.matches('.lock, .wait')) return;
      let net = el.querySelector(':scope > gut-net');
      if (!net) {
        net = document.createElement('gut-net');
        el.append(net);
      } // ボタンの 中身が 作り直されたら、また 作る
      const r = el.getBoundingClientRect();
      net.style.setProperty('--gx', `${((e.clientX - r.left) / r.width) * 100}%`);
      net.style.setProperty('--gy', `${((e.clientY - r.top) / r.height) * 100}%`);
      net.classList.remove('boing');
      net.classList.add('on');
      held = { el, net, id: e.pointerId };
    },
    { capture: true, passive: true },
  );
  const release = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { el, net } = held;
    held = null;
    net.classList.remove('on');
    void net.offsetWidth; // もう一度 はじめから 動かす
    net.classList.add('boing');
    if (e.type !== 'pointerup' || !el.isConnected) return;
    const r = el.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      popBalls(e.clientX, e.clientY);
    }
  };
  addEventListener('pointerup', release, true);
  addEventListener('pointercancel', release, true);

  // ---- 2. スマッシュで スタート ----
  // els：とばす 要素（ロゴ・スタート）。写しを 作って とばし、本物は かくす（ワイプの あとで もどす）
  function smash(els) {
    if (calm()) return;
    const W = innerWidth;
    const H = innerHeight;
    const gx = W * 0.62;
    const gy = H * 0.3; // とんで いく 先（奥）
    els.forEach((el, i) => {
      if (!el?.offsetWidth) return;
      const r = el.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const s = r.height / h; // s：デモ中は 小さく して ある
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const box = document.createElement('div');
      box.className = 'smashBox';
      box.style.cssText = `left:${cx - w / 2}px; top:${cy - h / 2}px; width:${w}px; height:${h}px;`;
      const c = el.cloneNode(true);
      c.removeAttribute('id');
      c.classList.remove('pop');
      for (const n of c.querySelectorAll('gut-net')) n.remove();
      for (const n of c.querySelectorAll('[id]')) n.id = `x${n.id}`; // ロゴの 色の id を 本物と 分ける（本物は すぐ かくれる）
      for (const n of c.querySelectorAll('*')) {
        for (const a of ['fill', 'stroke']) {
          const v = n.getAttribute(a);
          if (v?.startsWith('url(#')) n.setAttribute(a, `url(#x${v.slice(5)}`);
        }
      }
      c.style.cssText += 'margin:0; width:100%; height:100%; animation:none; translate:none; scale:none;';
      for (const n of c.querySelectorAll('svg')) n.style.animation = 'none';
      box.append(c);
      layer.append(box);
      const turn = i % 2 ? 420 : -540;
      box.animate(
        [
          { transform: `scale(${s})`, opacity: 1, easing: 'cubic-bezier(.2,.8,.4,1)' },
          { transform: `scale(${s * 1.18})`, opacity: 1, offset: 0.22, easing: 'cubic-bezier(.55,0,.9,.5)' },
          { transform: `translate(${gx - cx}px, ${gy - cy}px) rotate(${turn}deg) scale(${s * 0.1})`, opacity: 0 },
        ],
        { duration: U.smash * 1000, fill: 'forwards' },
      ).onfinish = () => box.remove();
      el.classList.add('smashed');
    });
    setTimeout(() => els.forEach((el) => el?.classList.remove('smashed')), U.smash * 1000 + 400);
  }

  // ---- 4. 音階の ロゴ ----
  function confetti(r) {
    if (calm()) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.45;
    for (let i = 0; i < U.confetti; i++) {
      const p = document.createElement('i');
      p.className = 'conf';
      p.style.cssText = `left:${cx}px; top:${cy}px; background:${CONF_COLORS[i % CONF_COLORS.length]};`;
      layer.append(p);
      const ang = rnd(0, Math.PI * 2);
      const sp = rnd(220, 560);
      const life = rnd(1.2, 1.9);
      const spin = rnd(-900, 900);
      const vx = Math.cos(ang) * sp;
      const vy = Math.sin(ang) * sp - 320;
      const kf = [];
      for (let s = 0; s <= 12; s++) {
        const k = s / 12;
        const t = k * life;
        const d = (1 - Math.exp(-2.2 * t)) / 2.2; // 空気で だんだん おそく
        kf.push({
          transform: `translate(${vx * d}px, ${vy * d + 260 * t * t}px) rotate3d(1, .6, .2, ${spin * k}deg)`,
          opacity: k < 0.75 ? 1 : (1 - k) / 0.25,
        });
      }
      p.animate(kf, { duration: life * 1000, fill: 'forwards' }).onfinish = () => p.remove();
    }
  }
  // root：ロゴの 入れ物（中に .lgc[data-k] の 文字）
  function logoNotes(root) {
    const hit = new Set();
    root.addEventListener('click', (e) => {
      e.stopPropagation(); // ロゴを つついても ゲームは はじまらない
      const g = e.target.closest?.('.lgc');
      if (!g) return;
      initSound();
      const k = Number(g.dataset.k);
      sfx.note(k);
      g.classList.remove('pop');
      g.getBoundingClientRect(); // もう一度 はじめから はねる
      g.classList.add('pop');
      hit.add(k);
      if (hit.size >= root.querySelectorAll('.lgc').length) {
        hit.clear();
        sfx.fanfare();
        confetti(root.getBoundingClientRect());
      }
    });
  }

  return { smash, logoNotes, popBalls };
}
