// 遊び方の画面。しくみごとのカードを、上のボタンで切りかえる
import { CONFIG } from '../config.js';
import { $ } from '../dom.js';
import { resetHints } from './hints.js';
import { toast } from './hud.js';

// 開いているカード。画面を開きなおしたときも、最後に見たカードから始める
export let helpAt = 'ctrl';
export function helpTab(t) {
  helpAt = t;
  for (const b of document.querySelectorAll('[data-htab]')) b.classList.toggle('on', b.dataset.htab === t);
  for (const c of document.querySelectorAll('#help .hc')) c.classList.toggle('on', c.dataset.hc === t);
  $('help').querySelector('.card').scrollTop = 0;
}

export function initHelpScreen() {
  // 文の中の数（カプセルの値段など）に、js/config.js の値を入れる
  for (const el of document.querySelectorAll('[data-cfg]')) {
    el.textContent = { capCost: CONFIG.capsule.cost, capStamp: CONFIG.capsule.stamp.need }[el.dataset.cfg] ?? '';
  }
  $('help').addEventListener('click', (e) => {
    const t = e.target.closest('[data-htab]');
    if (t && t.dataset.htab !== helpAt) helpTab(t.dataset.htab);
  });
  // 設定の画面のボタン。はじめての場面の説明（js/ui/hints.js）を、また出るようにする
  $('seenReset').onclick = () => {
    resetHints();
    toast('はじめての ひとことを もう一度 出すよ');
  };
}
