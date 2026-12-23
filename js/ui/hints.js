// はじめての場面で出す説明と、必殺ゲージ・フィーバーリングの案内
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

// はじめての ひとこと：新しい しくみが 出たとき、ロボマルが 1行（コーチ OFF でも。試合は 止めない）
//   12/13：1回で おわりに しない。できるように なるまで（hintDone）、1しあいに 1回・CONFIG.hints.repeat 回まで くりかえす。once：1回だけ
//   できた／もう 出さない ものは tennis.seen、出した 回数は tennis.hintN。せっていの「もう一度 出す」で わすれる
//   出会った しくみは ひみつノート（ずかん）に 1ページ ふえる：meetNote
const SEEN_KEY = 'tennis.seen';
const HINT_COUNT_KEY = 'tennis.hintN';
const seen = new Set(readList(SEEN_KEY));
const hintCounts = readJSON(HINT_COUNT_KEY, {});
function saveSeen() {
  writeJSON(SEEN_KEY, [...seen]);
  writeJSON(HINT_COUNT_KEY, hintCounts);
}
// 見せた記録を消して、はじめから出しなおす（設定の「もう一度 出す」）
export function resetHints() {
  seen.clear();
  for (const k of Object.keys(hintCounts)) delete hintCounts[k];
  removeItem(SEEN_KEY);
  removeItem(HINT_COUNT_KEY);
}

const NOTE_OF = { power: 'special', full: 'special' }; // ひとことの 名前 → ノートの ページ（同じ 名前は そのまま）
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

// できるように なった：もう 出さない
export function hintDone(key) {
  if (seen.has(key)) return;
  seen.add(key);
  saveSeen();
}

// フィーバーリングの 上の「ここを 通すと ★+1」：リングに ついて いく（frame から）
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

// ★の ゲージ（左上の「ひっさつ」）を タップ：★の ためかたと ひっさつの 打ち方（試合は 止めない。もう一度 タップか 数秒で きえる）
let starTipTimer = 0;
export function hideStarTip() {
  clearTimeout(starTipTimer);
  $('starTip').classList.remove('show');
}

export function initHints() {
  // フィーバーリングを 自分の球が 通った：★+1（ひっさつの ゲージ。れんしゅうでは リングは 出ない）
  bus.on('feverBonus', ({ pos }) => {
    addCharge(1);
    updateHud();
    hintDone('fever');
    hintDone('ring');
    G.ringTag = false; // フィーバーリングを 通せた：もう 教えない
    showCombo('フィーバーボーナス！ ★+1', 'just');
    sfx.feverBonus();
    fx.ring(pos, new THREE.Color(CONFIG.fever.ring.color).getHex(), 1.2); // setHex なので 数で わたす
    fx.burst(pos, 30, 0.7);
  });
  // 5ラリー（ヒートアップ）：フィーバーと リングを 教える（リングを 通せるまで）。10ラリー（フィーバータイム）：リングの 上に「通すと ★+1」
  bus.on('struck', (e) => {
    if (e.practice) return;
    if (e.rally === CONFIG.fever.heat) {
      firstHint('fever', 'ラリーが 10回 つづくと フィーバータイム{ロボ}！ ピンクの わに 通すと ★+1{ロボね}！', {
        delay: 0.4,
      });
    }
    if (e.rally === CONFIG.fever.at) {
      meetNote('ring');
      if (!seen.has('ring')) {
        hintCounts.ring = (hintCounts.ring || 0) + 1;
        if (hintCounts.ring >= CONFIG.hints.ringTag) seen.add('ring');
        saveSeen();
        G.ringTag = true;
      }
    }
  });
  bus.on('pointEnd', () => {
    G.ringTag = false;
  });
  $('chargeRow').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if ($('starTip').classList.contains('show')) return hideStarTip();
    meetNote('star');
    const b = $('board').getBoundingClientRect();
    $('starTip').style.top = `${Math.round(b.bottom + 6)}px`;
    $('starTip').style.left = `${Math.round(b.left)}px`;
    $('starTip').innerHTML =
      `<b>★の ためかた</b>` +
      `<div class="row">ジャスト <i>★+1</i>・フィーバーリング <i>★+1</i>・ミラクルカウンター <i>★+2</i></div>` +
      `<div>★が ${me.mod.charge}こ たまったら、相手を 左・右に ふると <i>金色の レーン</i>。そこへ ジャストで ひっさつ！</div>`;
    $('starTip').classList.add('show');
    clearTimeout(starTipTimer);
    starTipTimer = setTimeout(hideStarTip, CONFIG.hints.starTip * 1000);
  });
}
