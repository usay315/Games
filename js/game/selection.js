// 自分と CPU のキャラ、CPU の強さの選択。端末に保存する
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { readJSON, readText, writeJSON } from '../storage.js';
import { canUse } from './profile.js';
import { ROSTER } from './roster.js';
import { play } from './state.js';

export const sel = {
  me: 'yu',
  cpu: 'random', // 'random' はおまかせ
  level: 'normal', // CONFIG.cpuLevels のキー
  // 選んだへんしんチケット（'gold.rin' など）。js/ui/me-picker.js が入れる。端末には保存しない
  tk: null,
};

export const saveSel = () => writeJSON('tennis.sel', { me: sel.me, cpu: sel.cpu });

// 保存した選択を読む。マイせんしゅも選べるように、キャラの一覧と記録がそろってから呼ぶ
export function initSelection() {
  const level = readText('tennis.level');
  if (CONFIG.cpuLevels[level]) sel.level = level;
  play.cpuLevel = CONFIG.cpuLevels[sel.level];

  const saved = readJSON('tennis.sel', {});
  if (CHARACTERS[saved.me] && canUse(saved.me)) sel.me = saved.me;
  if (ROSTER.includes(saved.cpu)) sel.cpu = saved.cpu;
}
