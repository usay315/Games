// 「おまかせ」のルーレット。カードを順番に光らせて、1枚を選ぶ
import { CONFIG } from '../config.js';
import { initSound, sfx } from '../sound.js';
import { screens } from './screen-flow.js';

// 途中でやめる。手でカードを押したときと、画面を離れたときに呼ぶ
export function stopRoulette(btn) {
  const r = btn._roll;
  if (!r) return;
  clearTimeout(r.timer);
  btn.classList.remove('spin');
  for (const b of r.items) b.classList.remove('roll');
  btn._roll = null;
}

// items のカードを順番に光らせ、だんだん遅くして、いまと違う1枚で止める。止まったら、そのカードを押す
// カードが何枚でも、CONFIG.screens.roulette の time 秒で止まる
// btn は「おまかせ」のボタン。ボタンごとに動くので、コートと天気を同時に回せる
export function roulette(btn, screen, items) {
  if (btn._roll || items.length < 2) return;
  initSound();
  const R = CONFIG.screens.roulette;
  const n = items.length;
  const start = Math.max(
    0,
    items.findIndex((b) => b.classList.contains('on')),
  );
  const pool = [...Array(n).keys()].filter((i) => i !== start);
  const end = pool[Math.floor(Math.random() * pool.length)];
  const steps = R.steps + ((((end - start - R.steps) % n) + n) % n); // ちょうど end で止まる回数
  const gap = (k) => R.first + (R.last - R.first) * (k / steps) ** 2; // 間隔の比。だんだん長くする
  // k 回目に光る時刻。端末が重くて遅れても time 秒で止まるように、時計に合わせて進める
  const at = [0];
  for (let k = 1; k <= steps; k++) at.push(at[k - 1] + gap(k));
  const scale = R.time / at[steps];
  const t0 = performance.now();
  let k = 0;
  const r = (btn._roll = { items, timer: 0 });
  btn.classList.add('spin');
  const step = () => {
    if (screens.current !== screen) return stopRoulette(btn);
    const now = (performance.now() - t0) / 1000;
    const k0 = k;
    while (k < steps && at[k] * scale <= now) k++;
    const i = (start + k) % n;
    for (const b of items) b.classList.toggle('roll', b === items[i]);
    if (k !== k0) sfx.tick();
    if (k < steps) {
      r.timer = setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
      return;
    }
    r.timer = setTimeout(() => {
      stopRoulette(btn);
      if (screens.current === screen) {
        items[i].click();
        sfx.chance();
      }
    }, R.hold * 1000);
  };
  step();
}
