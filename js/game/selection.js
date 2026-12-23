// えらんだキャラと CPU の強さ。この端末に覚える
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { readJSON, readText, writeJSON } from '../storage.js';
import { canUse } from './profile.js';
import { ROSTER } from './roster.js';
import { play } from './state.js';

// cpu は 'random'（おまかせ）か、キャラのキー。level は CONFIG.cpuLevels のキー
export const sel = { me: 'yu', cpu: 'random', level: 'normal' };

export const saveSel = () => writeJSON('tennis.sel', { me: sel.me, cpu: sel.cpu });

// 前にえらんだものを読む。マイせんしゅも選べるように、キャラの一覧と記録がそろってから呼ぶ
export function initSelection() {
  const level = readText('tennis.level');
  if (CONFIG.cpuLevels[level]) sel.level = level;
  play.cpuLevel = CONFIG.cpuLevels[sel.level];

  const saved = readJSON('tennis.sel', {});
  if (CHARACTERS[saved.me] && canUse(saved.me)) sel.me = saved.me;
  if (ROSTER.includes(saved.cpu)) sel.cpu = saved.cpu;
}
