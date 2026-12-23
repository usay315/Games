// 新しい版が公開されていたら、タイトル画面で読みこみ直す
//
// タブを開いたままにすると、古い版が動き続けるため。公開中の index.html を取りに行き、
// js/main.js の ?v= が動いている版と違えば、新しい版があるとみなす。
// 試合やメニューの途中では読みこみ直さない。同じ版への読みこみ直しは1回だけにする。
import { CONFIG } from '../config.js';
import { G } from '../game/state.js';
import { screens } from './screen-flow.js';

// now は動いている版（index.html の importmap がこのファイルにつけた ?v=）、next は見つけた新しい版
// t は次に調べるまでの秒数
export const newVersion = { now: new URL(import.meta.url).searchParams.get('v'), next: null, t: CONFIG.update.first };
async function checkUpdate() {
  if (!newVersion.now || newVersion.next) return;
  try {
    const html = await (await fetch(`./index.html?check=${Date.now()}`, { cache: 'no-store' })).text();
    const v = html.match(/js\/main\.js\?v=([\w-]+)/)?.[1];
    if (v && v !== newVersion.now && sessionStorage.getItem('tennis.update') !== v) newVersion.next = v;
  } catch {
    /* つながらないときは、いまの版のまま遊べる */
  }
}

// 毎フレーム呼ぶ
export function stepUpdate(dt) {
  if ((newVersion.t -= dt) <= 0) {
    newVersion.t = CONFIG.update.every;
    checkUpdate();
  }
  if (!newVersion.next || G.phase !== 'title' || G.match || screens.current !== 'title' || screens.busy) return;
  try {
    sessionStorage.setItem('tennis.update', newVersion.next);
  } catch {
    /* 保存できなくても、読みこみ直しはする */
  }
  // ?u= をつけて、ブラウザに残っている古い index.html が使われないようにする
  const u = new URL(location.href);
  u.searchParams.set('u', newVersion.next);
  newVersion.now = newVersion.next = null;
  location.replace(u.href);
}

export function initUpdateCheck() {
  document.addEventListener('visibilitychange', () => {
    // タブにもどってきたら、すぐに調べる
    if (document.visibilityState === 'visible') newVersion.t = Math.min(newVersion.t, 0.5);
  });
}
