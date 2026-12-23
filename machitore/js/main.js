// 入り口：画面の 行き来・タイトルの うしろで 回る 地球・音の じゅんび・エラーの 受け皿
import { initSound, playBgm } from './sound/sound.js';
import { $, wipe } from './ui/dom.js';
import { startPlay } from './play/play.js';
import { createGame } from './rules/engine.js';
import { createStage } from './scene/stage.js';
import { saves, freeSlot, myTowns } from './save/profile.js';
import { CONFIG } from './config.js';
import * as Scr from './ui/screens.js';
import { LESSON } from './play/lesson.js';
import { measure, keep } from './scene/speed-test.js';

const canvas = $('#view');
const V = new URL(import.meta.url).search;
let cur = null;
let demo = null;
const fonts = Promise.race([
  Promise.all(
    ["400 40px 'MT Head'", "400 40px 'MT Display'", "700 20px 'MT Body'"].map((f) =>
      document.fonts.load(f, 'まち日本').catch(() => {}),
    ),
  ),
  new Promise((r) => setTimeout(r, 3500)),
]);

async function startDemo() {
  // タイトルの うしろ：地球が ゆっくり 回る（CPUも 動かない ので かるい）
  if (demo) return;
  const D = await Scr.loadData('world');
  const g = createGame(D, { years: 1, seed: 7, pest: 'off', players: [{ char: 'yu', name: '' }] });
  g.apply({ type: 'start' });
  g.S.shops.forEach((s, i) => {
    if (i % 3 === 0) {
      s.o = i % 4;
      s.l = 1 + (i % 3);
    }
  });
  const st = await createStage(canvas, g, D, { url: V, font: "'MT Head', sans-serif" });
  let lon = 132;
  demo = st;
  st.map.labels.visible = false;
  st.setPest(-1);
  st.setOff(-0.1);
  st.look({ lon, lat: 26 }, { dist: 158, pitch: 62, now: true });
  let last = 0;
  st.ui.onFrame = (t) => {
    const d = Math.min(0.1, t - last);
    last = t;
    lon += d * 3.2;
    if (lon > 180) lon -= 360;
    st.look({ lon, lat: 24 }, { dist: innerWidth < innerHeight ? 190 : 158, pitch: 62, k: 3 });
  };
}
const stopDemo = () => {
  demo?.dispose();
  demo = null;
};
async function start({ map, opts, slot = 0, lesson = false }) {
  await wipe(async () => {
    Scr.clear();
    $('#panel').innerHTML = '';
    stopDemo();
    cur?.dispose();
    const D = await Scr.loadData(map);
    cur = await startPlay({
      D,
      opts,
      canvas,
      slot,
      lesson,
      onQuit: (to) => (to === 'again' ? go('lesson') : go(to || 'title')),
      onOver: (game) => {
        $('#hud').hidden = true;
        document.querySelectorAll('#panel .toast, #panel .mPop').forEach((e) => e.remove());
        const next = (map, x) =>
          start({ map, slot: Math.max(0, freeSlot()), opts: { ...fromState(game.S), ...x } }).catch(fail);
        Scr.result(
          go,
          game,
          () => next(map, {}),
          () => next('world', abroad(game)),
        );
      },
    });
  });
  window.__mt.play = cur;
  cur.run().catch(fail);
}
const fromState = (S) => ({
  ...S.opts,
  regions: S.regions,
  custom: S.custom,
  players: S.players.map((p) => ({
    char: p.char,
    name: p.name,
    human: p.human,
    level: p.level,
    quizLv: p.quizLv,
    weak: p.weak,
    skin: p.skin,
  })),
});
// 日本の つづきで 世界へ：そうしさんの 一部と カプセルを もって いく
const abroad = (g) => ({
  regions: null,
  custom: myTowns().filter((t) => t.map === 'world'),
  leg: { map: 'japan', worth: g.S.players.map((p) => g.worth(p.i)) },
  carry: g.S.players.map((p) => ({
    money: Math.min(CONFIG.carry.max, Math.max(0, Math.round((g.worth(p.i) * CONFIG.carry.rate) / 10) * 10)),
    items: p.items.slice(0, 4),
  })),
});
// はやさ しらべ：タイトルの 地球を かたづけて、はかる ための 舞台に 入れかえる → せっていに もどって けっかを 見せる
async function speed(map) {
  let r = null;
  await wipe(async () => {
    stopDemo();
    $('#panel').innerHTML = '';
  });
  const part = Scr.speedBar();
  const D = await Scr.loadData(map);
  r = await measure({ createStage, canvas, D, url: V, font: "'MT Head', sans-serif", onPart: part });
  keep(r);
  await wipe(async () => {
    await startDemo();
    Scr.options(go);
  });
  Scr.speedPop(go, r);
}
async function go(to, arg) {
  if (to === 'speed') return cur ? null : speed(arg || 'japan').catch(fail);
  if (to === 'start') return start(arg).catch(fail);
  if (to === 'lesson') return start({ ...LESSON, slot: -1, lesson: true }).catch(fail);
  if (to === 'resume') {
    const x = saves()[arg ?? 0] || saves().find(Boolean);
    return x ? start({ map: x.s.map, opts: x.s, slot: x.slot }).catch(fail) : null;
  }
  if (cur) {
    await wipe(async () => {
      cur.dispose();
      cur = null;
      window.__mt.play = null;
      await startDemo();
      if (to === 'title') Scr.title(go);
      else if (to === 'mode') Scr.mode(go);
    });
    if (to === 'title' || to === 'mode') return null;
  }
  ({
    title: Scr.title,
    mode: Scr.mode,
    zukan: Scr.zukanScr,
    mine: Scr.mineScr,
    tix: Scr.tix,
    train: Scr.train,
    how: Scr.how,
    opt: Scr.options,
  })[to](go);
  return null;
}
function fail(e) {
  // 止まったら：つづきから もどれる ことを 伝える
  console.error(e);
  $('#boot')?.remove();
  const b = document.createElement('div');
  b.className = 'oops';
  b.innerHTML =
    '<div><h2>ごめんね、うまく うごかなかったよ</h2><p>「やりなおす」を おすと、つづきから あそべます。</p><button class="btn red big">やりなおす</button></div>';
  b.querySelector('button').onclick = () => location.reload();
  document.body.append(b);
}
window.__mt = {
  go,
  play: null,
  get demo() {
    return demo;
  },
  errors: [],
};
addEventListener('error', (e) => window.__mt.errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => window.__mt.errors.push(String(e.reason?.stack || e.reason)));
for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, initSound, { passive: true });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, (e) => e.preventDefault());

(async () => {
  await fonts;
  await startDemo();
  Scr.title(go);
  playBgm('menu');
  const b = $('#boot');
  b.style.opacity = 0;
  setTimeout(() => b.remove(), 350);
  window.__mt.ready = true;
})().catch(fail);
