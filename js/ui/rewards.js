// トロフィー・ごほうび・合体ワザの「新しく手に入れた」表示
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

// キャラ：10人＋タワーの ボス（たおすと 出る）。えらぶと 左に 大きく 3D（キャラ選びと同じ）。ステータス5つ・とくい・ひっさつ・この キャラの かち まけ
// がったいワザ：はっけんした 合体ワザ（66とおり。js/combos.js）
// きろく：しあい・タワー・れんしゅうの きろくと、トロフィー21こ（js/trophies.js。とれていない ものは とりかたを 見せる）
export const trophiesNow = (rec = record) => earnedTrophies(trophyStats(rec, tower, ROSTER));
// 見た トロフィー（ずかんの 棚で）：とった じゅんに ならぶ。まだ 見ていない ものは「NEW」（メニューの ずかん・棚で 点めつ）
const TROPHY_SEEN_KEY = 'tennis.trophySeen';
const trophySeen = readList(TROPHY_SEEN_KEY);
export const trophyFresh = () => trophiesNow().filter((id) => !trophySeen.includes(id));
export function markTrophiesSeen() {
  const f = trophyFresh();
  if (!f.length) return;
  trophySeen.push(...f);
  writeJSON(TROPHY_SEEN_KEY, trophySeen);
}

// 観客席の 旗：とった トロフィー 1こに 1本。見た じゅん → まだ 見ていない もの（ふえた 旗が いつも うしろに つく）。pop：ふえた 旗を 生やす
export function growStadium(pop = true) {
  const got = trophiesNow();
  const order = [...trophySeen.filter((id) => got.includes(id)), ...got.filter((id) => !trophySeen.includes(id))];
  standFlags.set(
    order.map((id) => TROPHIES.findIndex((t) => t.id === id)).filter((i) => i >= 0),
    { pop },
  );
}

// しあい・練習の あと：新しく もらえた ギア → けっかの 画面の 文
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

// 新しく とれた トロフィー（before：前の id）→ けっかの 画面の 文。観客席に 旗が 生える
export function trophyNews(before) {
  const fresh = trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id));
  if (!fresh.length) return '';
  setTimeout(() => sfx.charge(), 600);
  growStadium(true);
  return `${icon('medal')} トロフィー ゲット！ ${fresh.map((t) => `<span style="white-space:nowrap">${icon(t.icon)}${t.name}</span>`).join('・')}<small>ずかんの たなに かざったよ！ スタジアムに はたも 立ったよ</small>`;
}

// コインが カプセル 1回ぶん（cost の かず）を こえた → けっかの 画面で「なかまカプセルを 回せるよ！」（coins0：しあいの 前）
export const capsuleNews = (coins0) =>
  !capsuleDone(record, CAPSULE, gearLeft(record)) &&
  Math.floor(coins0 / CAPSULE.cost) < Math.floor((record.coins || 0) / CAPSULE.cost)
    ? `${icon('capsule')} なかまカプセルを 回せるよ！<small>メニューの「なかま」の「なかまカプセル」（1回 コイン ${CAPSULE.cost}）</small>`
    : '';
// この しあいで はっけんした 合体ワザ → けっかの 画面の 文
export const comboNews = (found = []) =>
  found.length
    ? `${icon('puzzle')} 合体ワザ 発見！ ${found.map((c) => `<span style="white-space:nowrap">${c.name}</span>`).join('・')}<small>ずかんの「合体ワザ」で 見られるよ（${comboCount(record.combos)}/${COMBO_TOTAL}）</small>`
    : '';
// 見た 合体ワザ（ずかんで）：まだ 見ていない ものは「NEW」
const COMBO_SEEN_KEY = 'tennis.comboSeen';
const comboSeen = readList(COMBO_SEEN_KEY);
export const comboFresh = () => (record.combos || []).filter((k) => !comboSeen.includes(k));
export function markCombosSeen() {
  const f = comboFresh();
  if (!f.length) return;
  comboSeen.push(...f);
  writeJSON(COMBO_SEEN_KEY, comboSeen);
}

// とった トロフィー（before：前の id）の tier の ならび（コインの おまけ）
export const freshTiers = (before) =>
  trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id)?.tier)
    .filter(Boolean);

export function initRewards() {
  growStadium(false);
  // ギアの ごほうび（G-2・js/gears.js の gearRewards）：前に とった トロフィー・うちゅうの かち の ぶんも、ひらいた ときに わたす（NEW の しるし）
  if (gearRewards(record, new Set(trophiesNow())).length) saveRecord();
}
