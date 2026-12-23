// 試合中の表示：得点板・メッセージ・操作の案内
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { currentServer, pointLabels, statusText } from '../match.js';
import { icon } from '../icons.js';
import { kinetic } from '../uifx.js';
import { escapeHtml, clamp } from '../util.js';
import { $, TOUCH } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { paintBossHud } from '../game/boss-battle.js';
import { cpuSpecialNeed } from '../game/cpu-shot.js';
import { stadium, camera } from '../game/scene-setup.js';
import { G } from '../game/state.js';
import { tutorial } from './navigator.js';

let toastTimer = 0;
export function toast(text, ic = '') {
  // ic：前に つける アイコン（js/icons.js）
  $('toast').innerHTML = `${ic ? `${icon(ic)} ` : ''}${escapeHtml(text)}`;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1700);
}

export function updateHud() {
  const m = G.match;
  if (m) {
    const pl = pointLabels(m);
    $('gMe').textContent = m.games.me;
    $('gCpu').textContent = m.games.cpu;
    $('pMe').textContent = pl.me;
    $('pCpu').textContent = pl.cpu;
    const s = currentServer(m);
    $('srvMe').style.visibility = s === 'me' ? 'visible' : 'hidden';
    $('srvCpu').style.visibility = s === 'cpu' ? 'visible' : 'hidden';
    const st = G.boss
      ? [
          G.boss.rage ? 'いかりモード！' : G.boss.hearts === 1 && !m.winner ? 'ピンチ！ ハート のこり 1' : '',
          m.faults ? 'セカンドサーブ' : '',
        ]
          .filter(Boolean)
          .join('・')
      : [statusText(m), m.faults ? 'セカンドサーブ' : ''].filter(Boolean).join('・');
    if (G.boss) paintBossHud();
    $('status').textContent = st;
    $('status').style.display = st ? 'block' : 'none';
    // 試合の BGM：どちらかのマッチポイントのときは、もりあがる曲へ（決まったら、けっかの画面で切りかえる）
    //   ボス戦は、ずっと ボスの曲（らんにゅうの あいだは まだ鳴らさない）
    if (!m.winner && G.phase !== 'vs') {
      sfx.bgm(G.bossBgm ? 'boss' : st.includes('マッチポイント') ? 'matchpoint' : 'match', {
        vol: CONFIG.sound.matchBgm,
        fade: CONFIG.sound.mpFade,
      });
    }
  }
  $('rally').textContent = G.rally >= 2 ? `ラリー ${G.rally}` : '';
  const P = G.practice;
  if (P?.kind === 'tut') {
    // はじめての れんしゅう：「はじめての れんしゅう 3/7」と、できた かず（●○）・★
    const h = tutorial.hud();
    $('pBig').textContent = h.big;
    $('pSub').innerHTML = `${icon(h.ic)} ${escapeHtml(h.sub)}`;
    stadium.setScore([
      [me.name, h.n, '-'],
      [cpu.name, '-', '-'],
    ]);
  } else if (P) {
    // れんしゅう：まん中の上に てん（かず）と のこり（ベスト）。点数板の かわり
    const tg = P.kind === 'target';
    const v = tg ? P.score : P.count;
    const best = Math.max(P.best, v);
    $('pBig').innerHTML = tg ? `${icon('target')} ${P.score}点` : `${icon('loop')} ${P.count}回`;
    $('pSub').textContent = tg
      ? `のこり ${P.left}球${P.best ? `　ハイスコア ${best}` : ''}`
      : `ベスト ${best}回　目指せ ${CONFIG.practice.rally.goal}回`;
    stadium.setScore([
      [me.name, v, '-'],
      [cpu.name, '-', '-'],
    ]);
  } else if (G.boss) {
    stadium.setScore([
      [me.name, `♥${G.boss.hearts}`, '-'],
      [cpu.name, `HP${G.boss.hp}`, '-'],
    ]);
  } // ⑤ ボス HP バトル：会場の 点数板も ハートと HP
  else if (m) {
    const pl = pointLabels(m);
    stadium.setScore([
      [me.name, m.games.me, pl.me || '-'],
      [cpu.name, m.games.cpu, pl.cpu || '-'],
    ]);
  }
  $('charge').textContent = '★'.repeat(G.charge) + '☆'.repeat(Math.max(0, me.mod.charge - G.charge));
  $('chargeRow').classList.toggle('full', G.charge >= me.mod.charge);
  const cn = cpuSpecialNeed();
  $('cpuCharge').textContent =
    '★'.repeat(Math.min(cn, G.cpuCharge || 0)) + '☆'.repeat(Math.max(0, cn - (G.cpuCharge || 0)));
  $('cpuChargeRow').classList.toggle('full', (G.cpuCharge || 0) >= cn);
  $('assistBtn').textContent = `いどうアシスト：${G.assist ? 'ON' : 'OFF'}`;
  $('assistBtn').classList.toggle('on', G.assist);
}

// 操作の帯：はじめの サーブ2回だけ出して、うすく消える。しばらく さわらないと、また出る
let lastGuide = '';
let servesSeen = 0;
let lastInput = performance.now();
export function countServe() {
  servesSeen++;
}
export function updateGuide() {
  const p = G.phase;
  let t = '';
  if (p === 'serve' || p === 'toss') {
    if (currentServer(G.match) === 'me') {
      t = TOUCH
        ? '右を タップで トス → 一番 上で ↖ ↑ ↗ に スワイプ'
        : '[A D] 立つ場所　[スペース] トス → 一番 上で [J K L] サーブ';
    } else t = `${cpu.name}の サーブ。かまえて まとう`;
  } else if (p === 'feed') {
    t = `${cpu.name}が ボールを 出すよ。かまえて まとう`;
  } else if (p === 'rally' || p === 'point') {
    t = TOUCH
      ? '左：走る　右：↑スピン ↓スライス　ボタン：ロブ・ドロップ'
      : '[WASD] 走る　[J K L] スピン　[M , .] スライス　[U I O] 強く　[Q] ロブ　[E] ドロップ';
  }
  if (G.practice?.kind === 'tut' && p !== 'serve' && p !== 'toss') t = ''; // はじめての れんしゅう：やることは ロボマルの ふきだしで（サーブの 操作だけ 帯も）
  if (t !== lastGuide) {
    $('guide').textContent = t;
    $('guide').style.display = t ? 'block' : 'none';
    lastGuide = t;
  }
  const idle = (performance.now() - lastInput) / 1000 > CONFIG.ui.guideIdle;
  $('guide').classList.toggle('on', !!t && (servesSeen <= CONFIG.ui.guideServes || idle));
}

let msgTimer = 0;
// vars：CSS の 色の 変数（合体ワザ：{ '--ca': 自分の 色, '--cb': あいての 色 }）
// kt：生きている 文字の 動き（js/uifx.js の kinetic。'fire'・'wave rainbow' など）
export function showMsg(text, cls = '', sub = '', vars = null, kt = '') {
  const m = $('msg');
  m.innerHTML = kt ? kinetic(text, kt) : '';
  m.style.cssText = '';
  if (vars) for (const [k, v] of Object.entries(vars)) m.style.setProperty(k, v);
  if (!kt) m.append(text);
  if (sub) {
    const s = document.createElement('small');
    if (sub.ic) s.innerHTML = `${icon(sub.ic)} ${escapeHtml(sub.text)}`;
    else s.textContent = sub;
    m.append(s);
  } // sub：文字 か { ic, text }
  m.className = '';
  void m.offsetWidth;
  m.className = `show ${cls}`;
  msgTimer = 1.6;
  if (tipTimer > 0) {
    tipTimer = 0;
    $('tip').className = '';
  } // 前の おしらせは消す（重ねない）
}

// コツ・おしらせ：文字は1つずつ。点の文字（msg）が出ているあいだは待って、消えてから出す
// コーチの文（コツ・ナイス・あいての ★）は ④ から ロボマルの ふきだし（coachSay・js/navi.js）
let tipTimer = 0;
let tipWait = null;
export function showTip(text, cls) {
  if (msgTimer > 0) {
    tipWait = [text, cls];
    return;
  }
  const t = $('tip');
  t.textContent = text;
  t.className = '';
  void t.offsetWidth;
  t.className = `show ${cls}`;
  tipTimer = 1.6;
}

export let comboTimer = 0;
export function showCombo(text, cls = 'just') {
  if (cls === 'miss' && !G.coach) return; // 「おしい！」の ヒントは コーチ ON のときだけ
  if (cls === 'just' && text.startsWith('ジャスト')) {
    $('combo').innerHTML = kinetic(text, 'just');
  } // ピカッと 光って はねる
  else $('combo').textContent = text;
  $('combo').className = cls;
  comboTimer = 1.0;
}

// 時間がたったメッセージを消す。待っていた「コツ」は、メッセージが消えてから出す
export function updateMessages(dt) {
  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if (tipTimer > 0 && (tipTimer -= dt) <= 0) $('tip').className = '';
  if (tipWait && msgTimer <= 0) {
    const [text, cls] = tipWait;
    tipWait = null;
    showTip(text, cls);
  }
  if (comboTimer > 0) comboTimer -= dt;
}

// 3Dの位置に合わせて、画面の要素を置く
const tmpPos = new THREE.Vector3();
export function placeOver(el, x, y, z) {
  tmpPos.set(x, y, z).project(camera);
  const W = window.innerWidth;
  const H = window.innerHeight;
  // 画面の外にはみ出さない：長い文字は はばの半分だけ 内がわへ（はばは 文字が 変わったときだけ はかる）
  if (el._hwText !== el.textContent || !el._hw) {
    el._hwText = el.textContent;
    el._hw = el.offsetWidth / 2;
  }
  const mx = Math.min(W / 2, Math.max(70, el._hw + 8));
  el.style.left = `${clamp(((tmpPos.x + 1) / 2) * W, mx, W - mx)}px`;
  el.style.top = `${clamp(((1 - tmpPos.y) / 2) * H, 60, H - 50)}px`;
}

export function initHud() {
  for (const ev of ['keydown', 'pointerdown']) {
    addEventListener(
      ev,
      () => {
        lastInput = performance.now();
      },
      true,
    );
  }
}
