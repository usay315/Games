// ハプニングの進行と、知らせる帯の表示。種類の表と、球への効果は js/happenings.js
import { readText, writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { icon } from '../icons.js';
import { HAPPENINGS, happenFor, happenList, hapPhys } from '../happenings.js';
import { rouletteTimes } from '../roulette-times.js';
import { SIM } from '../url-params.js';
import { $ } from '../dom.js';
import { weather, stage } from './scene-setup.js';
import { G } from './state.js';
import { navi } from '../ui/navigator.js';

const HAPPEN = CONFIG.happen;

// おまつりルールの ON/OFF。コートを選ぶ画面で切りかえ、端末に保存する。
// ON のフリー対戦では、試合の初めと1ゲームごとに、抽選でハプニングが変わる。
// サバイバルでは、相手を決めるルーレットがハプニングも決める（js/ui/survival-screen.js）
const FESTA_KEY = 'tennis.festa';
export let festa = readText(FESTA_KEY) === 'on';
// 帯を出すたびに増やす番号。前の帯のタイマーが残っていても、番号が違えば何もしない
let hapToken = 0;
// 確認用の API（js/debug-api.js）から切りかえる。端末には保存しない
export function setFesta(on) {
  festa = !!on;
  paintFesta();
}
// ハプニングを始める。null なら、ふだんの状態に戻す
export function setHap(key) {
  const happening = HAPPENINGS[key];
  const k = happening ? key : null;
  G.hap = k;
  if (k) G.hapPlayed = true;
  // 球の大きさ、重力、弾み方を変える。CPU の先読みも同じ計算を使う
  stage.setMods(hapPhys(k));
  // 「かぜグルグル」では、1ポイントごとに風の向きを回す
  weather.spin(k === 'spin' ? HAPPEN.turn : 0);
  $('hapRow').innerHTML = happening ? `${icon(happening.icon)}<b>${happening.name}</b>` : '';
  document.body.classList.toggle('happening', !!k);
}

export function hideHapBand() {
  hapToken++;
  $('hapBand').className = '';
}

function paintHapBand(key) {
  const happening = HAPPENINGS[key];
  $('hbIc').innerHTML = icon(happening.icon);
  $('hbName').textContent = `${happening.name}！`;
}

// ハプニングの名前を帯で知らせてから、効果を始める。
// spin が true なら、先にルーレットを回して key で止める。
// CONFIG.happen.band 秒たったら帯を消して done を呼ぶ。途中で試合が中止されたら、何もしない
export function showHapBand(key, spin, done) {
  const token = ++hapToken;
  const match = G.match;
  const el = $('hapBand');
  const alive = () => token === hapToken && G.match === match;
  const land = () => {
    if (!alive()) return;
    paintHapBand(key);
    el.className = 'show land';
    setHap(key);
    sfx.chance();
    navi.say(HAPPENINGS[key].say, { mood: 'happy', delay: 0.4 });
    setTimeout(() => {
      if (!alive()) return;
      el.className = '';
      done();
    }, HAPPEN.band * 1000);
  };
  el.className = spin ? 'show spin' : 'show';
  if (spin) spinHapBand(key, alive, land);
  else land();
}

// 帯の中で候補をだんだん遅く入れかえ、最後に land を呼ぶ。alive が false を返したら、途中でやめる
function spinHapBand(key, alive, land) {
  const pool = happenList(stage.state.court);
  const { steps } = HAPPEN.spin;
  const times = rouletteTimes(HAPPEN.spin, steps);
  const startedAt = performance.now();
  let k = 0;
  let shown = key;
  const step = () => {
    if (!alive()) return;
    const now = (performance.now() - startedAt) / 1000;
    const before = k;
    while (k < steps && times[k] <= now) k++;
    if (k >= steps) {
      land();
      return;
    }
    if (k !== before) {
      let next;
      do {
        next = pool[Math.floor(Math.random() * pool.length)];
      } while (pool.length > 1 && next === shown);
      shown = next;
      paintHapBand(next);
      sfx.tick();
    }
    setTimeout(step, Math.max(0, times[k] - now) * 1000);
  };
  paintHapBand(pool[0]);
  step();
}

// おまつりルールで、次のサーブの前にハプニングを変える。直前と同じものは選ばない
export function startNextHap() {
  const key = happenFor(stage.state.court, G.hap);
  G.phase = 'point';
  G.next = 'serve';
  // 早送り（?sim=1）では、ルーレットを出さずに決める
  if (SIM) {
    setHap(key);
    G.timer = 0.15;
    return;
  }
  // ルーレットが止まるまで、サーブに進まないようにする
  G.timer = Infinity;
  showHapBand(key, true, () => {
    if (G.phase === 'point' && G.next === 'serve') G.timer = 0.15;
  });
}

export function paintFesta() {
  $('festaBtn').classList.toggle('on', festa);
  $('festaBtn').setAttribute('aria-pressed', festa ? 'true' : 'false');
  $('festaOn').textContent = festa ? 'ON' : 'OFF';
}

export function initHappening() {
  $('festaBtn').onclick = () => {
    festa = !festa;
    writeText(FESTA_KEY, festa ? 'on' : 'off');
    paintFesta();
    if (festa) sfx.chance();
  };
}
