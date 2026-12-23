// はじめての場面で案内役が出す説明と、★のゲージ、フィーバーリングの案内
import { readJSON, readList, writeJSON, removeItem } from '../storage.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { $ } from '../dom.js';
import { me } from '../game/actors.js';
import { addCharge } from '../game/player-shot.js';
import { fx, bus, fever } from '../game/scene-setup.js';
import { G } from '../game/state.js';
import { updateHud, showCombo, placeOver } from './hud.js';
import { navi } from './navigator.js';
import { meetNote } from './notes-view.js';

// 端末に保存する記録。seen はもう出さない説明、hintCounts は説明ごとの出した回数
const SEEN_KEY = 'tennis.seen';
const HINT_COUNT_KEY = 'tennis.hintN';
const seen = new Set(readList(SEEN_KEY));
const hintCounts = readJSON(HINT_COUNT_KEY, {});
function saveSeen() {
  writeJSON(SEEN_KEY, [...seen]);
  writeJSON(HINT_COUNT_KEY, hintCounts);
}
// 記録を消して、説明をはじめから出しなおす（設定の「もう一度 出す」）
export function resetHints() {
  seen.clear();
  for (const k of Object.keys(hintCounts)) delete hintCounts[k];
  removeItem(SEEN_KEY);
  removeItem(HINT_COUNT_KEY);
}

// 説明の名前から、ひみつノートのページ名への対応。ここにない説明は同じ名前を使う
const NOTE_OF = { power: 'special', full: 'special' };
// はじめて出会ったしくみを、案内役が1行で説明する。コーチ OFF でも出し、試合は止めない。出したら true を返す。
// 同じ説明は1試合に1回だけ。hintDone が呼ばれるか、CONFIG.hints.repeat 回出すまで、次の試合でもくり返す。
// o.once が true なら1回で終える。o のほかの項目は navi.say に渡す。
// ひみつノートのページは、説明を出さないときも増やす
export function firstHint(key, text, o = {}) {
  meetNote(NOTE_OF[key] || key);
  if (seen.has(key) || G.practice || G.hinted?.has(key)) return false;
  const { once, ...say } = o;
  G.hinted?.add(key);
  hintCounts[key] = (hintCounts[key] || 0) + 1;
  if (once || hintCounts[key] >= CONFIG.hints.repeat) seen.add(key);
  saveSeen();
  navi.say(text, { mood: 'happy', ...say });
  return true;
}

// できるようになったしくみの説明を、もう出さないようにする
export function hintDone(key) {
  if (seen.has(key)) return;
  seen.add(key);
  saveSeen();
}

// フィーバーリングの上に出す「ここを 通すと ★+1」。輪が動くので、毎フレーム置きなおす
export function paintRingTag() {
  const el = $('ringTag');
  const r = fever.ring;
  const on = !!G.ringTag && G.live && r.visible && r.material.opacity > 0.25;
  if (on !== el._on) {
    el._on = on;
    el.style.display = on ? 'block' : 'none';
  }
  if (on) placeOver(el, r.position.x, r.position.y + CONFIG.fever.ring.r * r.scale.x + 0.3, r.position.z);
}

// ★のゲージをタップすると出る、★のためかたの説明。もう一度タップするか、CONFIG.hints.starTip 秒たつと消える
let starTipTimer = 0;
export function hideStarTip() {
  clearTimeout(starTipTimer);
  $('starTip').classList.remove('show');
}

// ★のゲージの下に、★のためかたを出す。出ていれば消す
function toggleStarTip() {
  const tip = $('starTip');
  if (tip.classList.contains('show')) {
    hideStarTip();
    return;
  }
  meetNote('star');
  const board = $('board').getBoundingClientRect();
  tip.style.top = `${Math.round(board.bottom + 6)}px`;
  tip.style.left = `${Math.round(board.left)}px`;
  tip.innerHTML =
    `<b>★の ためかた</b>` +
    `<div class="row">ジャスト <i>★+1</i>・フィーバーリング <i>★+1</i>・ミラクルカウンター <i>★+2</i></div>` +
    `<div>★が ${me.mod.charge}こ たまったら、相手を 左・右に ふると <i>金色の レーン</i>。そこへ ジャストで ひっさつ！</div>`;
  tip.classList.add('show');
  clearTimeout(starTipTimer);
  starTipTimer = setTimeout(hideStarTip, CONFIG.hints.starTip * 1000);
}

// 自分の球がフィーバーリングを通った
function onFeverBonus({ pos }) {
  addCharge(1);
  updateHud();
  hintDone('fever');
  hintDone('ring');
  G.ringTag = false;
  showCombo('フィーバーボーナス！ ★+1', 'just');
  sfx.feverBonus();
  fx.ring(pos, new THREE.Color(CONFIG.fever.ring.color).getHex(), 1.2); // 色は数で渡す
  fx.burst(pos, 30, 0.7);
}

// ヒートアップでは、フィーバーと輪のしくみを案内役が説明する。
// フィーバータイムでは、輪の上に「ここを 通すと ★+1」を出す。輪を通せるか、CONFIG.hints.ringTag 回出したら終える
function onStruck({ practice, rally }) {
  if (practice) return;
  if (rally === CONFIG.fever.heat) {
    firstHint('fever', 'ラリーが 10回 つづくと フィーバータイム{ロボ}！ ピンクの わに 通すと ★+1{ロボね}！', {
      delay: 0.4,
    });
  }
  if (rally !== CONFIG.fever.at) return;
  meetNote('ring');
  if (seen.has('ring')) return;
  hintCounts.ring = (hintCounts.ring || 0) + 1;
  if (hintCounts.ring >= CONFIG.hints.ringTag) seen.add('ring');
  saveSeen();
  G.ringTag = true;
}

export function initHints() {
  bus.on('feverBonus', onFeverBonus);
  bus.on('struck', onStruck);
  bus.on('pointEnd', () => {
    G.ringTag = false;
  });
  $('chargeRow').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleStarTip();
  });
}
