// 遊び方
import { CONFIG } from '../config.js';
import { $ } from '../dom.js';
import { resetHints } from './hints.js';
import { toast } from './hud.js';

// 遊び方（12/13）：しくみ ごとの カード。上の ボタンで きりかえ（さいごに 見た カードを 覚えて おく）。数は js/config.js から
export let helpAt = 'ctrl';
export function helpTab(t) {
  helpAt = t;
  for (const b of document.querySelectorAll('[data-htab]')) b.classList.toggle('on', b.dataset.htab === t);
  for (const c of document.querySelectorAll('#help .hc')) c.classList.toggle('on', c.dataset.hc === t);
  $('help').querySelector('.card').scrollTop = 0;
}

export function initHelpScreen() {
  for (const el of document.querySelectorAll('[data-cfg]')) {
    el.textContent = { capCost: CONFIG.capsule.cost, capStamp: CONFIG.capsule.stamp.need }[el.dataset.cfg] ?? '';
  }
  $('help').addEventListener('click', (e) => {
    const t = e.target.closest('[data-htab]');
    if (t && t.dataset.htab !== helpAt) helpTab(t.dataset.htab); // 音は ボタンの 音（上の 画面ごとの click）
  });
  // はじめての ひとこと（ひっさつチャンス・ロブ／ドロップ・フィーバー・CPU の ひっさつ・ボス）を、もういちど 出す（できるまで くりかえす）
  $('seenReset').onclick = () => {
    resetHints();
    toast('はじめての ひとことを もう一度 出すよ');
  };
}
