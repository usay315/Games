// ボタンと文字をさわったときの演出
//
// 押すとガットがたわむボタン、スタートで奥へ飛ぶロゴ、1文字ずつ動く文字、つつくと音階が鳴るロゴを作る。
// 端末の「視差効果を減らす」設定（prefers-reduced-motion）では、小さいボール・飛ぶロゴ・紙ふぶきを出さない。
// 数字は CONFIG.uifx。
import { CONFIG } from './config.js';

const U = CONFIG.uifx;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const CONF_COLORS = ['#ff4f9a', '#ffd23f', '#6ff7ff', '#8fe04a', '#ff7a3d', '#b89cff'];

// 必殺ショットの型（characters.js の special.kind）と、名前の文字の動き（css/effects.css の .kt-〇〇）の対応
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

// 文字を1文字ずつ <i style="--i:番号"> に分けた HTML を返す。空白は分けない
// kind は動きの名前で、'fire' や 'wave rainbow' のように複数でもよい。動きは css/effects.css の .kt-〇〇 にある。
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

// ボタンを押したときの音の種類。ok は決定、back はもどる、toggle は切りかえ、tap はそのほか（js/ui/buttons.js で使う）
const SND_BACK = '#backBtn, .big.sub, #quitYes, #survQuit, #cupQuit';
const SND_TOGGLE = '.levels button, .mTab, [data-c], [data-ztab], .chr, .tile, .dice, .cf, summary';
const SND_OK = '.big, .mode, .bCard, .pMode, .cupT, [data-go], [data-mode], [data-format]';
export const soundOf = (el) =>
  el.matches(SND_BACK) ? 'back' : el.matches(SND_TOGGLE) ? 'toggle' : el.matches(SND_OK) ? 'ok' : 'tap';

// 押したときにガットを出すボタン
const NET = '.big, .mode, .bCard, .pMode, .cupT';

export function createUiFx({ sfx, initSound }) {
  // 画面のいちばん上の層。画面切りかえのワイプより上に、飛ぶボール・ロゴの写し・紙ふぶきを出す
  const layer = document.createElement('div');
  layer.id = 'uifx';
  document.body.append(layer);

  // ---------- ボタンのガット ----------
  // 押すと表面にラケットの網目が光ってたわみ、はなすとばねのように戻る。指の位置からは小さいボールが飛び散る。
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
        // 放物線を10に分けて、キーフレームにする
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
  // 押しているボタン { el, net, id（ポインターの番号） }
  let held = null;
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.button > 0) return;
      const el = e.target.closest?.(NET);
      if (!el || el.disabled || el.matches('.lock, .wait')) return;
      // ボタンの中身が作り直されるとガットも消えるので、なければ作る
      let net = el.querySelector(':scope > gut-net');
      if (!net) {
        net = document.createElement('gut-net');
        el.append(net);
      }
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
    void net.offsetWidth; // アニメーションを最初からやりなおす
    net.classList.add('boing');
    if (e.type !== 'pointerup' || !el.isConnected) return;
    const r = el.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      popBalls(e.clientX, e.clientY);
    }
  };
  addEventListener('pointerup', release, true);
  addEventListener('pointercancel', release, true);

  // ---------- スタートで奥へ飛ぶロゴ ----------
  // ロゴとスタートボタンの写しが、手前にはねてから、回りながら奥へ飛ぶ。
  // els は飛ばす要素。本物はすぐに隠し、画面が切りかわったあとで戻す。
  function smash(els) {
    if (calm()) return;
    const W = innerWidth;
    const H = innerHeight;
    // 飛んでいく先の画面上の位置
    const gx = W * 0.62;
    const gy = H * 0.3;
    els.forEach((el, i) => {
      if (!el?.offsetWidth) return;
      const r = el.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // 今の表示の倍率。デモ中はロゴが縮小されている
      const s = r.height / h;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const box = document.createElement('div');
      box.className = 'smashBox';
      box.style.cssText = `left:${cx - w / 2}px; top:${cy - h / 2}px; width:${w}px; height:${h}px;`;
      const c = el.cloneNode(true);
      c.removeAttribute('id');
      c.classList.remove('pop');
      for (const n of c.querySelectorAll('gut-net')) n.remove();
      // ロゴの中のグラデーションの id を、本物と重ならない名前にする。同じ id のままだと、本物を隠したときに写しの色も消える
      for (const n of c.querySelectorAll('[id]')) n.id = `x${n.id}`;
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

  // ---------- 音階が鳴るロゴ ----------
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
        // 空気抵抗でだんだん遅くなる
        const d = (1 - Math.exp(-2.2 * t)) / 2.2;
        kf.push({
          transform: `translate(${vx * d}px, ${vy * d + 260 * t * t}px) rotate3d(1, .6, .2, ${spin * k}deg)`,
          opacity: k < 0.75 ? 1 : (1 - k) / 0.25,
        });
      }
      p.animate(kf, { duration: life * 1000, fill: 'forwards' }).onfinish = () => p.remove();
    }
  }
  // ロゴの文字をつつくと、はねて音階が鳴る。全部の文字をつつくと紙ふぶきが出る
  // root はロゴの入れ物。中に、文字ごとの .lgc[data-k] がある（js/logo.js の parts）。
  function logoNotes(root) {
    const hit = new Set();
    root.addEventListener('click', (e) => {
      // ロゴをつついてもゲームを始めない
      e.stopPropagation();
      const g = e.target.closest?.('.lgc');
      if (!g) return;
      initSound();
      const k = Number(g.dataset.k);
      sfx.note(k);
      g.classList.remove('pop');
      // アニメーションを最初からやりなおす
      g.getBoundingClientRect();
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
