// 画面の切りかえに重ねる 2D のアニメーション。ボールのワイプ、画面の出だし、VS の画面が割れる演出
//
// 端末の「視差効果を減らす」（prefers-reduced-motion）が有効なら動かさず、すぐに切りかえる。
// 速さや大きさは CONFIG.screens の wipe と shatter にある。
import { CONFIG } from './config.js';

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const canAnimate = () => typeof Element !== 'undefined' && !!Element.prototype.animate && !reducedMotion();

// 大きなテニスボールが画面を横切り、後ろに続く帯で画面をかくすワイプ。el は index.html の #wipe。
// run(dir, mid, end) の dir は、1 なら左から右（進む）、-1 なら右から左（もどる）。
// 画面がすべてかくれたら mid、終わったら end を呼ぶ。「かくす」と「見せる」を別のアニメーションに分けてあり、
// mid で時間のかかる切りかえをしても、途中の画面は見えない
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
      // 帯の幅は、画面の幅に高さの半分を足した長さ。先が半円になっていて、ボールはその中心に置く
      const r = h / 2;
      const T = w + r;
      const d = Math.min(h * W.ball, w * 1.1);
      band.style.width = `${T}px`;
      ball.style.width = ball.style.height = `${d}px`;
      ball.style.left = `${T - r - d / 2}px`;
      ball.style.top = `${(h - d) / 2}px`;
      el.classList.toggle('rev', dir < 0);
      el.classList.add('on');
      // 転がった長さ（px）を、ボールが回った角度（度）に変える
      const deg = (px) => (px / (d / 2)) * 57.3;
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

// 画面の中身を、少しずれた所から滑りこませる。dir が 1 なら右から、-1 なら左から。動きは index.html の .screen.in にある
export function panelIn(el, dir = 1) {
  if (!el || reducedMotion()) return;
  el.classList.remove('in');
  el.style.setProperty('--dx', `${dir * 46}px`);
  // アニメーションを最初からやりなおす
  void el.offsetWidth;
  el.classList.add('in');
  clearTimeout(el._inT);
  el._inT = setTimeout(() => el.classList.remove('in'), 900);
}

// VS の画面の中央にある帯を、画面の縦横比に合わせて傾ける。画面の幅の、上の端で 56%、下の端で 44% の所を通る
export function vsLayout(vs) {
  const seam = vs.querySelector('.vsSeam');
  if (!seam) return;
  const deg = Math.atan2(innerWidth * 0.12, innerHeight) * 57.3;
  seam.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(2)}deg)`;
}

// VS の画面を割って、かけらを外へ飛ばし、一瞬白く光らせる。
// 画面の要素を複製して1枚ずつ別の形に切りぬき、layer（#vsShards）に入れる。終わったら layer を空にする
export function shatter(vs, layer) {
  if (!canAnimate()) return;
  const S = CONFIG.screens.shatter;
  const N = S.pieces;
  // 割れ目の中心（画面に対する%）。R はかけらの外側の頂点までの距離で、画面の外まで届く長さにする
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
    // dark などボスの色のクラスは残し、登場のアニメーションがつく show だけを外す
    piece.className = vs.className.replace(/\bshow\b/, 'shard');
    piece.style.clipPath = piece.style.webkitClipPath = `polygon(${cx}% ${cy}%, ${P(t0)}, ${P(tm)}, ${P(t1)})`;
    // かけらの中央あたりを中心に回す
    piece.style.transformOrigin = `${(cx + Math.cos(tm) * 30).toFixed(1)}% ${(cy + Math.sin(tm) * 30).toFixed(1)}%`;
    layer.appendChild(piece);
    const k = 0.75 + Math.random() * 0.5;
    const dx = Math.cos(tm) * far * k;
    // 重力で落ちるように、少し下へずらす
    const dy = Math.sin(tm) * far * k + h * 0.15;
    const rot = (Math.random() - 0.5) * 2 * S.spin;
    const ms = S.ms * (0.85 + Math.random() * 0.3);
    longest = Math.max(longest, ms);
    piece.animate(
      [
        { transform: 'none', opacity: 1 },
        // ここまでは少しだけずらして、ひびが入ったように見せる
        { transform: `translate(${(dx * 0.03).toFixed(1)}px, ${(dy * 0.03).toFixed(1)}px)`, opacity: 1, offset: 0.18 },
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
