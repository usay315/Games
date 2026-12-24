// 「本当に行った！」の長押しボタン。子どもが何となく触っても変わらないように、2秒押し続けた時だけ動く
const HOLD_MS = 2000;

export function holdButtonHTML(isVisited) {
  const label = isVisited ? 'とりけす' : '🌟 本当に 行った！';
  return `<button class="btn hold ${isVisited ? '' : 'sun'}" data-hold><i></i><span>${label}<small>おうちの 人が 2びょう おす</small></span></button>`;
}

// ms ミリ秒押し続けたら onDone を1回だけ呼ぶ。途中で離すと最初からになる。
// 押している間のゲージの動きは CSS の .go と --hold が付ける
export function onHold(button, onDone, ms = HOLD_MS) {
  let timer = 0; // 押していない時は 0
  let isDone = false;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
    button.classList.remove('go');
  };
  const start = (event) => {
    if (isDone || timer) return;
    event.preventDefault?.();
    button.style.setProperty('--hold', `${ms}ms`);
    button.classList.add('go');
    timer = setTimeout(() => {
      isDone = true;
      stop();
      onDone();
    }, ms);
  };
  button.addEventListener('pointerdown', start);
  for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, stop);
  button.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) start(event);
  });
  button.addEventListener('keyup', stop);
}

// 移した先の中継ぎ。使う側の import を直したら消す
export { realVisitDate, countRealVisits, setRealVisit } from '../save/real-visits.js';
