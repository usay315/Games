// 試合中の表示。得点板、メッセージ、操作の案内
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
// 短い知らせを 1.7 秒だけ出す。ic は文の前に付けるアイコンの名前（js/icons.js）
export function toast(text, ic = '') {
  $('toast').innerHTML = `${ic ? `${icon(ic)} ` : ''}${escapeHtml(text)}`;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1700);
}

// 得点板、会場のスコアボード、★のゲージを、今の試合に合わせて描きなおす。試合の BGM もここで切りかえる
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
    // どちらかのマッチポイントでは盛り上がる曲に変える。ボス戦はボスの曲のまま通す。
    // VS の画面のあいだは変えない（ボスの乱入のときは、サイレンのあとで曲を始めるため）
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
    // はじめての練習。段階（3/7 など）と、できた数か★を出す
    const h = tutorial.hud();
    $('pBig').textContent = h.big;
    $('pSub').innerHTML = `${icon(h.ic)} ${escapeHtml(h.sub)}`;
    stadium.setScore([
      [me.name, h.n, '-'],
      [cpu.name, '-', '-'],
    ]);
  } else if (P) {
    // 練習では、得点板の代わりに、点か回数と、残りかベストを中央の上に出す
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
    // ボスの HP バトルでは、会場のスコアボードにもハートと HP を出す
    stadium.setScore([
      [me.name, `♥${G.boss.hearts}`, '-'],
      [cpu.name, `HP${G.boss.hp}`, '-'],
    ]);
  } else if (m) {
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

// 操作の案内の帯。初めのサーブのあいだ（CONFIG.ui.guideServes 回まで）出しておく。
// そのあとは、CONFIG.ui.guideIdle 秒のあいだ操作がないときだけ出す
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
  // はじめての練習では、することを案内役のふきだしで教える。帯はサーブの操作だけ出す
  if (G.practice?.kind === 'tut' && p !== 'serve' && p !== 'toss') t = '';
  if (t !== lastGuide) {
    $('guide').textContent = t;
    $('guide').style.display = t ? 'block' : 'none';
    lastGuide = t;
  }
  const idle = (performance.now() - lastInput) / 1000 > CONFIG.ui.guideIdle;
  $('guide').classList.toggle('on', !!t && (servesSeen <= CONFIG.ui.guideServes || idle));
}

let msgTimer = 0;
// 中央の大きな文字。sub は下に添える小さな文字で、文字列か { ic, text }。
// vars は CSS の変数（合体ワザの2人の色など）、kt は文字の動き（js/uifx.js の kinetic に渡す種類）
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
  }
  m.className = '';
  void m.offsetWidth;
  m.className = `show ${cls}`;
  msgTimer = 1.6;
  // 前の知らせが出ていれば消して、重ならないようにする
  if (tipTimer > 0) {
    tipTimer = 0;
    $('tip').className = '';
  }
}

// コツや知らせの短い文。中央の文字（showMsg）が出ているあいだは待ち、消えてから出す。
// コーチの助言はここではなく、案内役のふきだしで出す（js/ui/navigator.js の coachSay）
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

// 「ジャスト」や「おしい！」の文字を出しておく残りの秒数。位置は js/game/just-timing.js が合わせる
export let comboTimer = 0;
export function showCombo(text, cls = 'just') {
  // 「おしい！」のヒントは、コーチ ON のときだけ出す
  if (cls === 'miss' && !G.coach) return;
  if (cls === 'just' && text.startsWith('ジャスト')) {
    $('combo').innerHTML = kinetic(text, 'just');
  } else $('combo').textContent = text;
  $('combo').className = cls;
  comboTimer = 1.0;
}

// 時間がたった文字を消す。待たせていた知らせがあれば、中央の文字が消えてから出す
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

const tmpPos = new THREE.Vector3();
// 3D の位置（m）の真上に、画面の要素を重ねる
export function placeOver(el, x, y, z) {
  tmpPos.set(x, y, z).project(camera);
  const W = window.innerWidth;
  const H = window.innerHeight;
  // 画面の外にはみ出さないように、要素の幅の半分だけ内側に収める。幅を測るのは、文字が変わったときだけ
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
