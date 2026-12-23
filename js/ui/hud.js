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
  const { match, practice } = G;
  if (match) {
    const status = matchStatus(match);
    paintBoard(match, status);
    playMatchBgm(match, status);
  }
  $('rally').textContent = G.rally >= 2 ? `ラリー ${G.rally}` : '';
  if (practice) paintPracticeBoard(practice);
  else if (match) paintStadiumBoard(match);
  paintGauges();
  $('assistBtn').textContent = `いどうアシスト：${G.assist ? 'ON' : 'OFF'}`;
  $('assistBtn').classList.toggle('on', G.assist);
}

// 得点板に添える状況の文（マッチポイント、セカンドサーブなど）
function matchStatus(match) {
  let main = statusText(match);
  if (G.boss?.rage) main = 'いかりモード！';
  else if (G.boss) main = G.boss.hearts === 1 && !match.winner ? 'ピンチ！ ハート のこり 1' : '';
  return [main, match.faults ? 'セカンドサーブ' : ''].filter(Boolean).join('・');
}

// 左上の得点板。サーブをする人に印を付ける
function paintBoard(match, status) {
  const points = pointLabels(match);
  const server = currentServer(match);
  $('gMe').textContent = match.games.me;
  $('gCpu').textContent = match.games.cpu;
  $('pMe').textContent = points.me;
  $('pCpu').textContent = points.cpu;
  $('srvMe').style.visibility = server === 'me' ? 'visible' : 'hidden';
  $('srvCpu').style.visibility = server === 'cpu' ? 'visible' : 'hidden';
  if (G.boss) paintBossHud();
  $('status').textContent = status;
  $('status').style.display = status ? 'block' : 'none';
}

// どちらかのマッチポイントでは盛り上がる曲に変える。ボス戦はボスの曲のまま通す。
// VS の画面のあいだは変えない（ボスの乱入のときは、サイレンのあとで曲を始めるため）
function playMatchBgm(match, status) {
  if (match.winner || G.phase === 'vs') return;
  let song = 'match';
  if (G.bossBgm) song = 'boss';
  else if (status.includes('マッチポイント')) song = 'matchpoint';
  sfx.bgm(song, { vol: CONFIG.sound.matchBgm, fade: CONFIG.sound.mpFade });
}

// 練習では、得点板の代わりに、点か回数と、残りかベストを中央の上に出す。
// はじめての練習では、段階（3/7 など）と、できた数か★を出す
function paintPracticeBoard(practice) {
  let score;
  if (practice.kind === 'tut') {
    const h = tutorial.hud();
    score = h.n;
    $('pBig').textContent = h.big;
    $('pSub').innerHTML = `${icon(h.ic)} ${escapeHtml(h.sub)}`;
  } else if (practice.kind === 'target') {
    score = practice.score;
    $('pBig').innerHTML = `${icon('target')} ${score}点`;
    const best = practice.best ? `　ハイスコア ${Math.max(practice.best, score)}` : '';
    $('pSub').textContent = `のこり ${practice.left}球${best}`;
  } else {
    score = practice.count;
    $('pBig').innerHTML = `${icon('loop')} ${score}回`;
    $('pSub').textContent = `ベスト ${Math.max(practice.best, score)}回　目指せ ${CONFIG.practice.rally.goal}回`;
  }
  stadium.setScore([
    [me.name, score, '-'],
    [cpu.name, '-', '-'],
  ]);
}

// 会場のスコアボード。ボスの HP バトルでは、点の代わりにハートと HP を出す
function paintStadiumBoard(match) {
  if (G.boss) {
    stadium.setScore([
      [me.name, `♥${G.boss.hearts}`, '-'],
      [cpu.name, `HP${G.boss.hp}`, '-'],
    ]);
    return;
  }
  const points = pointLabels(match);
  stadium.setScore([
    [me.name, match.games.me, points.me || '-'],
    [cpu.name, match.games.cpu, points.cpu || '-'],
  ]);
}

// 2人の★のゲージ。いっぱいになったら光らせる
function paintGauges() {
  const need = me.mod.charge;
  $('charge').textContent = '★'.repeat(G.charge) + '☆'.repeat(Math.max(0, need - G.charge));
  $('chargeRow').classList.toggle('full', G.charge >= need);
  const cpuNeed = cpuSpecialNeed();
  const cpuCharge = G.cpuCharge || 0;
  $('cpuCharge').textContent = '★'.repeat(Math.min(cpuNeed, cpuCharge)) + '☆'.repeat(Math.max(0, cpuNeed - cpuCharge));
  $('cpuChargeRow').classList.toggle('full', cpuCharge >= cpuNeed);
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
  const text = guideText();
  if (text !== lastGuide) {
    $('guide').textContent = text;
    $('guide').style.display = text ? 'block' : 'none';
    lastGuide = text;
  }
  const idle = (performance.now() - lastInput) / 1000 > CONFIG.ui.guideIdle;
  $('guide').classList.toggle('on', !!text && (servesSeen <= CONFIG.ui.guideServes || idle));
}

function guideText() {
  const { phase } = G;
  if (phase === 'serve' || phase === 'toss') {
    if (currentServer(G.match) !== 'me') return `${cpu.name}の サーブ。かまえて まとう`;
    return TOUCH
      ? '右を タップで トス → 一番 上で ↖ ↑ ↗ に スワイプ'
      : '[A D] 立つ場所　[スペース] トス → 一番 上で [J K L] サーブ';
  }
  // はじめての練習では、サーブのほかは、することを案内役のふきだしで教える
  if (G.practice?.kind === 'tut') return '';
  if (phase === 'feed') return `${cpu.name}が ボールを 出すよ。かまえて まとう`;
  if (phase === 'rally' || phase === 'point') {
    return TOUCH
      ? '左：走る　右：↑スピン ↓スライス　ボタン：ロブ・ドロップ'
      : '[WASD] 走る　[J K L] スピン　[M , .] スライス　[U I O] 強く　[Q] ロブ　[E] ドロップ';
  }
  return '';
}

let msgTimer = 0;
// 中央の大きな文字。sub は下に添える小さな文字で、文字列か { ic, text }。
// vars は CSS の変数（合体ワザの2人の色など）、motion は文字の動き（js/uifx.js の kinetic に渡す種類）
export function showMsg(text, cls = '', sub = '', vars = null, motion = '') {
  const el = $('msg');
  el.innerHTML = motion ? kinetic(text, motion) : '';
  el.style.cssText = '';
  if (vars) for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  if (!motion) el.append(text);
  if (sub) {
    const small = document.createElement('small');
    if (sub.ic) small.innerHTML = `${icon(sub.ic)} ${escapeHtml(sub.text)}`;
    else small.textContent = sub;
    el.append(small);
  }
  el.className = '';
  void el.offsetWidth;
  el.className = `show ${cls}`;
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
