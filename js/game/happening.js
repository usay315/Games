// ハプニング（イベント球）の進行と帯。種類と物理は js/happenings.js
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

// ・サバイバル：ルーレットの 4つめの 枠で きまる（survPickNext の happen）→ VS の あとに 帯
// ・フリーたいせんの「おまつりルール」（コート＆てんきの 画面の スイッチ。この 端末に 覚える）：試合の はじめと 1ゲーム ごとに ミニ ルーレット
// ・G.hap：いまの ハプニング（null は ふだん）。点数板の 下に 小さな しるし（#hapRow）
const FESTA_KEY = 'tennis.festa';
export let festa = readText(FESTA_KEY) === 'on';
let hapToken = 0;
export function setFesta(on) {
  festa = !!on;
  paintFesta();
}
export function setHap(key) {
  const k = HAPPENINGS[key] ? key : null;
  const H = HAPPENINGS[k];
  G.hap = k;
  if (k) G.hapPlayed = true;
  stage.setMods(hapPhys(k)); // でかボール・ふわふわ重力・ぽよんぽよん（js/stages.js → js/ball.js。CPU の 読みも 同じ）
  weather.spin(k === 'spin' ? HAPPEN.turn : 0); // かぜグルグル（js/weather.js）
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

// 帯「ハプニング　でかボール！」。spin：ミニ ルーレット（アイコンと 名前が くるくる → だんだん ゆっくり → きまる）
//   きまったら ハプニングを かえて、ロボマルの 1行。band 秒 たったら 帯を けして done（とちゅうで やめたら なにも しない）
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
  const at = [0]; // k 回めに かわる 時刻（サバイバルの ルーレットと 同じ）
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

// おまつりルール：ゲームが おわったら、つぎの サーブの 前に ミニ ルーレット（さっきと ちがう ハプニング）
export function startNextHap() {
  if (SIM) {
    setHap(happenFor(stage.state.court, G.hap));
    G.phase = 'point';
    G.next = 'serve';
    G.timer = 0.15;
    return;
  } // バランス監査：ルーレットなしで きめる
  G.phase = 'point';
  G.next = 'serve';
  G.timer = Infinity; // ルーレットの あいだは まつ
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
