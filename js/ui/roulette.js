// 「おまかせ」のルーレット。カードを順番に光らせて、1枚を選ぶ
import { CONFIG } from '../config.js';
import { rouletteTimes } from '../roulette-times.js';
import { initSound, sfx } from '../sound.js';
import { pick } from '../util.js';
import { screens } from './screen-flow.js';

// 途中でやめる。手でカードを押したときと、画面を離れたときに呼ぶ
export function stopRoulette(btn) {
  const roll = btn._roll;
  if (!roll) return;
  clearTimeout(roll.timer);
  btn.classList.remove('spin');
  for (const b of roll.items) b.classList.remove('roll');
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
  const end = pick([...items.keys()].filter((i) => i !== start));
  const steps = R.steps + ((((end - start - R.steps) % n) + n) % n); // ちょうど end で止まる回数
  const times = rouletteTimes(R, steps);
  const startedAt = performance.now();
  let k = 0;
  const roll = (btn._roll = { items, timer: 0 });
  btn.classList.add('spin');
  const step = () => {
    if (screens.current !== screen) return stopRoulette(btn);
    const now = (performance.now() - startedAt) / 1000;
    const before = k;
    while (k < steps && times[k] <= now) k++;
    const lit = items[(start + k) % n];
    for (const b of items) b.classList.toggle('roll', b === lit);
    if (k !== before) sfx.tick();
    if (k < steps) {
      roll.timer = setTimeout(step, Math.max(0, times[k] - now) * 1000);
      return;
    }
    roll.timer = setTimeout(() => {
      stopRoulette(btn);
      if (screens.current !== screen) return;
      lit.click();
      sfx.chance();
    }, R.hold * 1000);
  };
  step();
}
