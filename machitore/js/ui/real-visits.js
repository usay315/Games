// 「本当に行った！」：じっさいに行ったまちを、おうちの人が 2びょうおして金色にする
// 写真もいまいる場所も使わない。のこるのはこのきかいの中（localStorage）だけで、どこにも送らない。ゲームのお金や強さは変わらない
import { store } from '../save/profile.js';
export const HOLD_MS = 2000;
export const realVisits = () => store.get('real', {});
export const realVisitDate = (map, town) => realVisits()[`${map}:${town}`] || '';
export const countRealVisits = (map = '') => Object.keys(realVisits()).filter((k) => k.startsWith(map)).length;
export function setRealVisit(map, town, on, day = new Date()) {
  const r = realVisits();
  const k = `${map}:${town}`;
  if (on) r[k] ||= `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  else delete r[k];
  return store.set('real', r);
}
export const holdButtonHTML = (on) =>
  `<button class="btn hold ${on ? '' : 'sun'}" data-hold><i></i><span>${on ? 'とりけす' : '🌟 本当に 行った！'}<small>おうちの 人が 2びょう おす</small></span></button>`;
// 長おし：おしている間だけ進む。はなすともどる（子どもが何となくさわっても変わらない）
export function onHold(b, f, ms = HOLD_MS) {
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
