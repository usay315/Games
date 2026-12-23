// ハプニングの進行と、知らせる帯の表示。種類の表と、球への効果は js/happenings.js
import { readText, writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { icon } from '../icons.js';
import { HAPPENINGS, happenFor, happenList, hapPhys } from '../happenings.js';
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
  const k = HAPPENINGS[key] ? key : null;
  const H = HAPPENINGS[k];
  G.hap = k;
  if (k) G.hapPlayed = true;
  // 球の大きさ、重力、弾み方を変える。CPU の先読みも同じ計算を使う
  stage.setMods(hapPhys(k));
  // 「かぜグルグル」では、1ポイントごとに風の向きを回す
  weather.spin(k === 'spin' ? HAPPEN.turn : 0);
  $('hapRow').innerHTML = H ? `${icon(H.icon)}<b>${H.name}</b>` : '';
  document.body.classList.toggle('happening', !!k);
}

export function hideHapBand() {
  hapToken++;
  $('hapBand').className = '';
}

function paintHapBand(k) {
  const H = HAPPENINGS[k];
  $('hbIc').innerHTML = icon(H.icon);
  $('hbName').textContent = `${H.name}！`;
}

// ハプニングの名前を帯で知らせてから、効果を始める。
// spin が true なら、先にルーレットを回す。候補がだんだん遅く入れかわり、最後に key で止まる。
// CONFIG.happen.band 秒たったら帯を消して done を呼ぶ。途中で試合が中止されたら、何もしない
export function showHapBand(key, spin, done) {
  const tok = ++hapToken;
  const m = G.match;
  const el = $('hapBand');
  const alive = () => tok === hapToken && G.match === m;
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
  if (!spin) {
    land();
    return;
  }
  const pool = happenList(stage.state.court);
  const R = HAPPEN.spin;
  // k 回目に候補が入れかわる時刻。サバイバルのルーレットと同じ計算
  const at = [0];
  for (let k = 1; k <= R.steps; k++) at.push(at[k - 1] + R.first + (R.last - R.first) * (k / R.steps) ** 2);
  const scale = R.time / at[R.steps];
  const t0 = performance.now();
  let k = 0;
  let last = key;
  const step = () => {
    if (!alive()) return;
    const now = (performance.now() - t0) / 1000;
    const k0 = k;
    while (k < R.steps && at[k] * scale <= now) k++;
    if (k >= R.steps) {
      land();
      return;
    }
    if (k !== k0) {
      let c;
      do {
        c = pool[Math.floor(Math.random() * pool.length)];
      } while (pool.length > 1 && c === last);
      last = c;
      paintHapBand(c);
      sfx.tick();
    }
    setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
  };
  paintHapBand(pool[0]);
  step();
}

// おまつりルールで、次のサーブの前にハプニングを変える。直前と同じものは選ばない
export function startNextHap() {
  // 早送り（?sim=1）では、ルーレットを出さずに決める
  if (SIM) {
    setHap(happenFor(stage.state.court, G.hap));
    G.phase = 'point';
    G.next = 'serve';
    G.timer = 0.15;
    return;
  }
  G.phase = 'point';
  G.next = 'serve';
  // ルーレットが止まるまで、サーブに進まないようにする
  G.timer = Infinity;
  showHapBand(happenFor(stage.state.court, G.hap), true, () => {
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
