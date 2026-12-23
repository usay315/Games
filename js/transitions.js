// 画面のつなぎ（docs/screens-3d.md の A）：画面の上にかぶせる 2D の演出。3D の描画は ふえない
// ・ボール・ワイプ：大きなテニスボールが ころがって 画面を横切る。ボールのうしろの帯が 画面を ぜんぶ かくした時に 切りかえる（js/screens.js）
//   かくし終わるまで → 切りかえ（重い読みこみも ここ）→ 見せる、の2つに分けて動かす。切りかえが重くても、とちゅうの画面が見えない
// ・画面の出だし：カード・ボタンが 少しずれた所から すっと入る（もどるときは 反対から）
// ・VS：まん中の ななめの帯が 上から切りこむ（タワーの「けいこく」の帯と同じ しま）→ さいごは 画面が われて 試合へ
// ・「動きをへらす」の設定の端末では、どれも しない（すぐ切りかえる）
// ・数字は js/config.js の CONFIG.screens.wipe・shatter
import { CONFIG } from './config.js';

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const canAnimate = () => typeof Element !== 'undefined' && !!Element.prototype.animate && !reducedMotion();

// ---------- ボール・ワイプ ----------
// el：<div id="wipe"><div class="band"><i></i><i></i><i></i><svg class="ball">…</svg></div></div>
// run(dir, mid, end)：dir 1 ＝ 左から右（すすむ）、-1 ＝ 右から左（もどる）。mid は 画面が ぜんぶ かくれた時、end は 終わった時
export function createWipe(el, { sound } = {}) {
  const band = el.querySelector('.band');
  const ball = el.querySelector('.ball');
  const spin = ball.querySelector('.spin') || ball;
  let anim = [];
  return {
    get busy() {
      return el.classList.contains('on');
    },
    run(dir, mid, end) {
      if (!canAnimate()) {
        mid();
        end();
        return;
      }
      const W = CONFIG.screens.wipe;
      const w = innerWidth;
      const h = innerHeight;
      // 帯：はばは 画面＋高さの半分（先は 半円）。ボールは 半円の中心に
      const r = h / 2;
      const T = w + r;
      const d = Math.min(h * W.ball, w * 1.1);
      band.style.width = `${T}px`;
      ball.style.width = ball.style.height = `${d}px`;
      ball.style.left = `${T - r - d / 2}px`;
      ball.style.top = `${(h - d) / 2}px`;
      el.classList.toggle('rev', dir < 0);
      el.classList.add('on');
      const deg = (px) => (px / (d / 2)) * 57.3; // ころがった 長さ → 回った角度
      const a1 = deg(T);
      const a2 = a1 + deg(w);
      sound?.();
      const go = (from, to, rot0, rot1, ms, easing, done) => {
        anim.forEach((a) => a.cancel());
        const o = { duration: ms, easing, fill: 'forwards' };
        anim = [
          band.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], o),
          spin.animate([{ transform: `rotate(${rot0}deg)` }, { transform: `rotate(${rot1}deg)` }], o),
        ];
        anim[0].onfinish = done;
      };
      go(-T, 0, 0, a1, W.inMs, 'cubic-bezier(.45,0,.9,.55)', () => {
        mid();
        go(0, w, a1, a2, W.outMs, 'cubic-bezier(.1,.45,.55,1)', () => {
          anim.forEach((a) => a.cancel());
          anim = [];
          el.classList.remove('on', 'rev');
          end();
        });
      });
    },
  };
}

// ---------- 画面の出だし ----------
// dir 1：右から、-1：左から。CSS の .screen.in（index.html）
export function panelIn(el, dir = 1) {
  if (!el || reducedMotion()) return;
  el.classList.remove('in');
  el.style.setProperty('--dx', `${dir * 46}px`);
  void el.offsetWidth; // もう一度 はじめから動かす
  el.classList.add('in');
  clearTimeout(el._inT);
  el._inT = setTimeout(() => el.classList.remove('in'), 900);
}

// ---------- VS：ななめの帯 ----------
// まん中の しま帯の かたむきを、画面の形に合わせる（上は 56%、下は 44% の所を通る）
export function vsLayout(vs) {
  const seam = vs.querySelector('.vsSeam');
  if (!seam) return;
  const deg = Math.atan2(innerWidth * 0.12, innerHeight) * 57.3;
  seam.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(2)}deg)`;
}

// ---------- VS が われる ----------
// VS の絵を何まいかに うつして、まん中（VS の字）から ひびが入ったように 切りわけ、外へ とばす。白く光る
// layer：かけらを入れる所（#vsShards）。かけらは 終わったら すてる
export function shatter(vs, layer) {
  if (!canAnimate()) return;
  const S = CONFIG.screens.shatter;
  const N = S.pieces;
  const cx = 50;
  const cy = 45;
  const R = 170;
  const w = innerWidth;
  const h = innerHeight;
  const far = Math.max(w, h) * S.fly;
  const P = (t) => `${(cx + Math.cos(t) * R).toFixed(1)}% ${(cy + Math.sin(t) * R).toFixed(1)}%`;
  const cuts = [];
  const a0 = Math.random() * Math.PI * 2;
  const step = (Math.PI * 2) / N;
  for (let i = 0; i < N; i++) cuts.push(a0 + i * step + (Math.random() - 0.5) * step * 0.5);
  layer.textContent = '';
  let longest = 0;
  for (let i = 0; i < N; i++) {
    const t0 = cuts[i];
    const t1 = i + 1 < N ? cuts[i + 1] : cuts[0] + Math.PI * 2;
    const tm = (t0 + t1) / 2;
    const piece = vs.cloneNode(true);
    piece.removeAttribute('id');
    piece.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    piece.className = vs.className.replace(/\bshow\b/, 'shard'); // ボスの色（dark など）は のこす。出てくる動きは つけない
    piece.style.clipPath = piece.style.webkitClipPath = `polygon(${cx}% ${cy}%, ${P(t0)}, ${P(tm)}, ${P(t1)})`;
    // まわる中心：かけらの まん中あたり
    piece.style.transformOrigin = `${(cx + Math.cos(tm) * 30).toFixed(1)}% ${(cy + Math.sin(tm) * 30).toFixed(1)}%`;
    layer.appendChild(piece);
    const k = 0.75 + Math.random() * 0.5;
    const dx = Math.cos(tm) * far * k;
    const dy = Math.sin(tm) * far * k + h * 0.15; // 少し下へ おちる
    const rot = (Math.random() - 0.5) * 2 * S.spin;
    const ms = S.ms * (0.85 + Math.random() * 0.3);
    longest = Math.max(longest, ms);
    piece.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${(dx * 0.03).toFixed(1)}px, ${(dy * 0.03).toFixed(1)}px)`, opacity: 1, offset: 0.18 }, // ひびが入る
        {
          transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(.86)`,
          opacity: 0,
        },
      ],
      { duration: ms, easing: 'cubic-bezier(.5,0,.85,.6)', fill: 'forwards' },
    );
  }
  const flash = document.createElement('div');
  flash.className = 'shardFlash';
  layer.appendChild(flash);
  flash.animate([{ opacity: S.flash }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
  clearTimeout(layer._t);
  layer._t = setTimeout(() => {
    layer.textContent = '';
  }, longest + 80);
}
