// 新しく手に入れたトロフィー・ギア・合体ワザのお知らせと、ずかんの「NEW」の印
// 名前が News で終わる関数は、結果の画面に出す HTML を返す。知らせることがなければ空の文字列を返す
import { readList, writeJSON } from '../storage.js';
import { sfx } from '../sound.js';
import { TROPHIES, trophyStats, earnedTrophies } from '../trophies.js';
import { comboCount, COMBO_TOTAL } from '../combos.js';
import { icon } from '../icons.js';
import { capsuleDone } from '../capsule.js';
import { gearDef, gearSplit, gearRewards, gearLeft } from '../gears.js';
import { CONFIG } from '../config.js';
import { record, saveRecord } from '../game/profile.js';
import { ROSTER } from '../game/roster.js';
import { standFlags } from '../game/scene-setup.js';
import { tower } from './tower-screen.js';

const CAPSULE = CONFIG.capsule;

// いま取っているトロフィーの id
export const trophiesNow = (rec = record) => earnedTrophies(trophyStats(rec, tower, ROSTER));
// ずかんで見たトロフィーの id を、見た順に保存する。まだ見ていないものに「NEW」をつける
const TROPHY_SEEN_KEY = 'tennis.trophySeen';
const trophySeen = readList(TROPHY_SEEN_KEY);
export const trophyFresh = () => trophiesNow().filter((id) => !trophySeen.includes(id));
export function markTrophiesSeen() {
  const f = trophyFresh();
  if (!f.length) return;
  trophySeen.push(...f);
  writeJSON(TROPHY_SEEN_KEY, trophySeen);
}

// 観客席の旗を、トロフィー1つにつき1本立てる。pop なら、増えた旗が生える動きをつける
// 見た順に並べ、まだ見ていないものを最後に置く。こうすると、増えた旗がいつも端につく
export function growStadium(pop = true) {
  const got = trophiesNow();
  const order = [...trophySeen.filter((id) => got.includes(id)), ...got.filter((id) => !trophySeen.includes(id))];
  standFlags.set(
    order.map((id) => TROPHIES.findIndex((t) => t.id === id)).filter((i) => i >= 0),
    { pop },
  );
}

// 条件を満たしたギアを渡し、そのお知らせを返す
export function gearNews() {
  const got = gearRewards(record, new Set(trophiesNow()));
  if (!got.length) return '';
  saveRecord();
  return `${icon('racket')} ごほうび！ ${got
    .map((k) => {
      const g = gearSplit(k);
      return `<span style="white-space:nowrap">${gearDef(g.slot, g.id).name}</span>`;
    })
    .join('・')} ゲット！<small>「どうぐの おみせ」か、キャラを えらぶ 画面の「ギア」で そうび できるよ</small>`;
}

// 新しく取ったトロフィーのお知らせ。観客席の旗も増やす。before は試合前の id
export function trophyNews(before) {
  const fresh = trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id));
  if (!fresh.length) return '';
  setTimeout(() => sfx.charge(), 600);
  growStadium(true);
  return `${icon('medal')} トロフィー ゲット！ ${fresh.map((t) => `<span style="white-space:nowrap">${icon(t.icon)}${t.name}</span>`).join('・')}<small>ずかんの たなに かざったよ！ スタジアムに はたも 立ったよ</small>`;
}

// カプセルを回せる回数が増えたときのお知らせ。coins0 は試合前のコイン
export const capsuleNews = (coins0) =>
  !capsuleDone(record, CAPSULE, gearLeft(record)) &&
  Math.floor(coins0 / CAPSULE.cost) < Math.floor((record.coins || 0) / CAPSULE.cost)
    ? `${icon('capsule')} なかまカプセルを 回せるよ！<small>メニューの「なかま」の「なかまカプセル」（1回 コイン ${CAPSULE.cost}）</small>`
    : '';
// この試合で見つけた合体ワザのお知らせ
export const comboNews = (found = []) =>
  found.length
    ? `${icon('puzzle')} 合体ワザ 発見！ ${found.map((c) => `<span style="white-space:nowrap">${c.name}</span>`).join('・')}<small>ずかんの「合体ワザ」で 見られるよ（${comboCount(record.combos)}/${COMBO_TOTAL}）</small>`
    : '';
// ずかんで見た合体ワザの key。まだ見ていないものに「NEW」をつける
const COMBO_SEEN_KEY = 'tennis.comboSeen';
const comboSeen = readList(COMBO_SEEN_KEY);
export const comboFresh = () => (record.combos || []).filter((k) => !comboSeen.includes(k));
export function markCombosSeen() {
  const f = comboFresh();
  if (!f.length) return;
  comboSeen.push(...f);
  writeJSON(COMBO_SEEN_KEY, comboSeen);
}

// 新しく取ったトロフィーのランク（tier）。コインのおまけの計算に使う
export const freshTiers = (before) =>
  trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id)?.tier)
    .filter(Boolean);

export function initRewards() {
  growStadium(false);
  // 条件を満たしているのに渡していないギアを、起動したときに渡す
  // ギアが追加される前に取ったトロフィーの分も、ここで届く
  if (gearRewards(record, new Set(trophiesNow())).length) saveRecord();
}
