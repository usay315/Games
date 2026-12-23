// 新しい版が公開されたら、タイトル画面で読みなおす
import { CONFIG } from '../config.js';
import { G } from '../game/state.js';
import { screens } from './screen-flow.js';

// 新しい版の 見はり：公開中の index.html を 取りに行き、main.js の ?v= が いまと ちがえば、タイトルの 画面で 読みなおす
//   開いたままの タブは 古い版の まま 動きつづける（12/9：スマホで デモの カメラが 照明塔に 入る・キャラが 暗い が、直したあとも 古いまま 見えた）
//   ?u=（新しい版）を つけて 読みなおす：ブラウザに のこった 古い index.html を 使わないように。同じ版へは 1回だけ（くりかえさない）
//   試合・メニューの とちゅうでは 読みなおさない（タイトルに もどったとき）
export const newVersion = { now: new URL(import.meta.url).searchParams.get('v'), next: null, t: CONFIG.update.first };
async function checkUpdate() {
  if (!newVersion.now || newVersion.next) return;
  try {
    const html = await (await fetch(`./index.html?check=${Date.now()}`, { cache: 'no-store' })).text();
    const v = html.match(/js\/main\.js\?v=([\w-]+)/)?.[1];
    if (v && v !== newVersion.now && sessionStorage.getItem('tennis.update') !== v) newVersion.next = v;
  } catch {
    /* つながらない ときは そのまま 遊ぶ */
  }
}

export function stepUpdate(dt) {
  if ((newVersion.t -= dt) <= 0) {
    newVersion.t = CONFIG.update.every;
    checkUpdate();
  }
  if (!newVersion.next || G.phase !== 'title' || G.match || screens.current !== 'title' || screens.busy) return;
  try {
    sessionStorage.setItem('tennis.update', newVersion.next);
  } catch {
    /* 保存できなくても 1回は 読みなおす */
  }
  const u = new URL(location.href);
  u.searchParams.set('u', newVersion.next);
  newVersion.now = newVersion.next = null;
  location.replace(u.href);
}

export function initUpdateCheck() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') newVersion.t = Math.min(newVersion.t, 0.5);
  });
}
