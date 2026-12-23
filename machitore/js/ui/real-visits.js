// 「本当に 行った！」：じっさいに 行った まちを、おうちの 人が 2びょう おして 金色に する
// 写真も いまいる 場所も 使わない。のこるのは この きかいの 中（localStorage）だけで、どこにも 送らない。ゲームの お金や 強さは 変わらない
import { store } from '../save/profile.js';
export const HOLD = 2000;
export const reals = () => store.get('real', {});
export const realDay = (map, town) => reals()[`${map}:${town}`] || '';
export const realN = (map = '') => Object.keys(reals()).filter((k) => k.startsWith(map)).length;
export function setReal(map, town, on, day = new Date()) {
  const r = reals();
  const k = `${map}:${town}`;
  if (on) r[k] ||= `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  else delete r[k];
  return store.set('real', r);
}
export const holdHTML = (on) =>
  `<button class="btn hold ${on ? '' : 'sun'}" data-hold><i></i><span>${on ? 'とりけす' : '🌟 本当に 行った！'}<small>おうちの 人が 2びょう おす</small></span></button>`;
// 長おし：おして いる 間 だけ 進む。はなすと もどる（子どもが 何となく さわっても 変わらない）
export function onHold(b, f, ms = HOLD) {
  let t = 0;
  let done = false;
  const stop = () => {
    clearTimeout(t);
    t = 0;
    b.classList.remove('go');
  };
  const start = (e) => {
    if (done || t) return;
    e.preventDefault?.();
    b.style.setProperty('--hold', `${ms}ms`);
    b.classList.add('go');
    t = setTimeout(() => {
      done = true;
      stop();
      f();
    }, ms);
  };
  b.addEventListener('pointerdown', start);
  for (const k of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(k, stop);
  b.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(e);
  });
  b.addEventListener('keyup', stop);
}
