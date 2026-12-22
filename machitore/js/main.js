// 入り口：画面の 行き来・タイトルの うしろで 回る 地球・音の じゅんび・エラーの 受け皿
import { initSound, playBgm } from './sound.js';
import { $, wipe } from './ui.js';
import { startPlay } from './play.js';
import { createGame } from './engine.js';
import { createStage } from './stage.js';
import { saved } from './profile.js';
import * as Scr from './screens.js';

const canvas = $('#view'), V = new URL(import.meta.url).search;
let cur = null, demo = null;
const fonts = Promise.race([Promise.all(["400 40px 'MT Head'", "400 40px 'MT Display'", "700 20px 'MT Body'"].map((f) => document.fonts.load(f, 'まち日本').catch(() => {}))), new Promise((r) => setTimeout(r, 3500))]);

async function startDemo() { // タイトルの うしろ：地球が ゆっくり 回る（CPUも 動かない ので かるい）
  if (demo) return; const D = await Scr.loadData('world'), g = createGame(D, { years: 1, seed: 7, pest: 'off', players: [{ char: 'yu', name: '' }] }); g.apply({ type: 'start' });
  g.S.shops.forEach((s, i) => { if (i % 3 === 0) { s.o = i % 4; s.l = 1 + (i % 3); } });
  const st = await createStage(canvas, g, D, { url: V, font: "'MT Head', sans-serif" }); let lon = 132; demo = st; st.map.labels.visible = false; st.setPest(-1); st.setOff(-0.1); st.look({ lon, lat: 26 }, { dist: 158, pitch: 62, now: true }); let last = 0;
  st.ui.onFrame = (t) => { const d = Math.min(0.1, t - last); last = t; lon += d * 3.2; if (lon > 180) lon -= 360; st.look({ lon, lat: 24 }, { dist: innerWidth < innerHeight ? 190 : 158, pitch: 62, k: 3 }); };
}
const stopDemo = () => { demo?.dispose(); demo = null; };
async function start({ map, opts }) {
  await wipe(async () => {
    Scr.clear(); $('#panel').innerHTML = ''; stopDemo(); cur?.dispose(); const D = await Scr.loadData(map);
    cur = await startPlay({ D, opts, canvas, onQuit: () => go('title'), onOver: (game) => { $('#hud').hidden = true; Scr.result(go, game, () => start({ map, opts: { ...opts, v: undefined, ...(opts.v ? fromState(game.S) : {}), seed: undefined } })); } });
  });
  window.__mt.play = cur; cur.run().catch(fail);
}
const fromState = (S) => ({ ...S.opts, regions: S.regions, players: S.players.map((p) => ({ char: p.char, name: p.name, human: p.human, level: p.level, quizLv: p.quizLv, weak: p.weak })) });
async function go(to, arg) {
  if (to === 'start') return start(arg).catch(fail);
  if (to === 'resume') { const s = saved(); return s ? start({ map: s.map, opts: s }).catch(fail) : null; }
  if (cur) { await wipe(async () => { cur.dispose(); cur = null; window.__mt.play = null; await startDemo(); if (to === 'title') Scr.title(go); }); if (to === 'title') return null; }
  ({ title: Scr.title, mode: Scr.mode, zukan: Scr.zukanScr, train: Scr.train, how: Scr.how, opt: Scr.options }[to])(go); return null;
}
function fail(e) { // 止まったら：つづきから もどれる ことを 伝える
  console.error(e); $('#boot')?.remove(); const b = document.createElement('div'); b.className = 'oops'; b.innerHTML = '<div><h2>ごめんね、うまく うごかなかったよ</h2><p>「やりなおす」を おすと、つづきから あそべます。</p><button class="btn red big">やりなおす</button></div>'; b.querySelector('button').onclick = () => location.reload(); document.body.append(b);
}
window.__mt = { go, play: null, get demo() { return demo; }, errors: [] };
addEventListener('error', (e) => window.__mt.errors.push(String(e.message))); addEventListener('unhandledrejection', (e) => window.__mt.errors.push(String(e.reason?.stack || e.reason)));
for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, initSound, { passive: true });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, (e) => e.preventDefault());

(async () => {
  await fonts; await startDemo(); Scr.title(go); playBgm('menu'); const b = $('#boot'); b.style.opacity = 0; setTimeout(() => b.remove(), 350); window.__mt.ready = true;
})().catch(fail);
