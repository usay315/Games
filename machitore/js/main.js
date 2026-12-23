// 入り口：画面の行き来・タイトルのうしろで回る地球・音のじゅんび・エラーの受け皿
import { initSound, playBgm } from './sound/sound.js';
import { $, wipe } from './ui/dom.js';
import { startPlay } from './play/play.js';
import { createGame } from './rules/engine.js';
import { createStage } from './scene/stage.js';
import { savedGames, freeSlot, myTowns } from './save/profile.js';
import { CONFIG } from './config.js';
import * as Scr from './ui/screens.js';
import { LESSON } from './play/lesson.js';
import { measureSpeed, saveSpeedResult } from './scene/speed-test.js';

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
  // タイトルのうしろ：地球がゆっくり回る（CPUも動かないのでかるい）
  if (demo) return;
  const mapData = await Scr.loadMapData('world');
  const g = createGame(mapData, { years: 1, seed: 7, pest: 'off', players: [{ char: 'yu', name: '' }] });
  g.apply({ type: 'start' });
  g.state.shops.forEach((s, i) => {
    if (i % 3 === 0) {
      s.o = i % 4;
      s.l = 1 + (i % 3);
    }
  });
  const st = await createStage(canvas, g, mapData, { url: V, font: "'MT Head', sans-serif" });
  let lon = 132;
  demo = st;
  st.map.labels.visible = false;
  st.setPest(-1);
  st.setOffset(-0.1);
  st.look({ lon, lat: 26 }, { dist: 158, pitch: 62, now: true });
  let last = 0;
  st.handlers.onFrame = (t) => {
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
    Scr.clearScreen();
    $('#panel').innerHTML = '';
    stopDemo();
    cur?.dispose();
    const mapData = await Scr.loadMapData(map);
    cur = await startPlay({
      mapData,
      opts,
      canvas,
      slot,
      lesson,
      onQuit: (to) => (to === 'again' ? go('lesson') : go(to || 'title')),
      onOver: (game) => {
        $('#hud').hidden = true;
        document.querySelectorAll('#panel .toast, #panel .mPop').forEach((e) => e.remove());
        const next = (map, x) =>
          start({ map, slot: Math.max(0, freeSlot()), opts: { ...fromState(game.state), ...x } }).catch(fail);
        Scr.showResult(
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
const fromState = (state) => ({
  ...state.opts,
  regions: state.regions,
  custom: state.custom,
  players: state.players.map((p) => ({
    char: p.char,
    name: p.name,
    human: p.human,
    level: p.level,
    quizLv: p.quizLv,
    weak: p.weak,
    skin: p.skin,
  })),
});
// 日本のつづきで世界へ：そうしさんの一部とカプセルをもっていく
const abroad = (g) => ({
  regions: null,
  custom: myTowns().filter((t) => t.map === 'world'),
  leg: { map: 'japan', worth: g.state.players.map((p) => g.worth(p.i)) },
  carry: g.state.players.map((p) => ({
    money: Math.min(CONFIG.carry.max, Math.max(0, Math.round((g.worth(p.i) * CONFIG.carry.rate) / 10) * 10)),
    items: p.items.slice(0, 4),
  })),
});
// はやさしらべ：タイトルの地球をかたづけて、はかるための舞台に入れかえる→せっていにもどってけっかを見せる
async function speed(map) {
  let r = null;
  await wipe(async () => {
    stopDemo();
    $('#panel').innerHTML = '';
  });
  const part = Scr.showSpeedProgress();
  const mapData = await Scr.loadMapData(map);
  r = await measureSpeed({ createStage, canvas, mapData, url: V, font: "'MT Head', sans-serif", onPart: part });
  saveSpeedResult(r);
  await wipe(async () => {
    await startDemo();
    Scr.showOptions(go);
  });
  Scr.showSpeedResult(go, r);
}
async function go(to, arg) {
  if (to === 'speed') return cur ? null : speed(arg || 'japan').catch(fail);
  if (to === 'start') return start(arg).catch(fail);
  if (to === 'lesson') return start({ ...LESSON, slot: -1, lesson: true }).catch(fail);
  if (to === 'resume') {
    const x = savedGames()[arg ?? 0] || savedGames().find(Boolean);
    return x ? start({ map: x.s.map, opts: x.s, slot: x.slot }).catch(fail) : null;
  }
  if (cur) {
    await wipe(async () => {
      cur.dispose();
      cur = null;
      window.__mt.play = null;
      await startDemo();
      if (to === 'title') Scr.showTitle(go);
      else if (to === 'mode') Scr.showMapSelect(go);
    });
    if (to === 'title' || to === 'mode') return null;
  }
  ({
    title: Scr.showTitle,
    mode: Scr.showMapSelect,
    zukan: Scr.showZukanScreen,
    mine: Scr.showMyTownScreen,
    tix: Scr.showTickets,
    train: Scr.showQuizTraining,
    how: Scr.showHowToPlay,
    opt: Scr.showOptions,
  })[to](go);
  return null;
}
function fail(e) {
  // 止まったら：つづきからもどれることを伝える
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
  Scr.showTitle(go);
  playBgm('menu');
  const b = $('#boot');
  b.style.opacity = 0;
  setTimeout(() => b.remove(), 350);
  window.__mt.ready = true;
})().catch(fail);
