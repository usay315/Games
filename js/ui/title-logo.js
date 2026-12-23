// タイトルのロゴと、読みこみのバー
import { CONFIG } from '../config.js';
import { initSound, sfx } from '../sound.js';
import { onProgress } from '../assets.js';
import { logoSVG } from '../logo.js';
import { fillIcons } from '../icons.js';
import { createUiFx } from '../uifx.js';
import { $ } from '../dom.js';

// 文字やボタンをさわったときの反応（js/uifx.js）
export let uifx;

export function initTitleLogo() {
  $('logo').innerHTML = logoSVG({ ...CONFIG.ui, mode: 'title', parts: true });
  uifx = createUiFx({ sfx, initSound });
  uifx.logoNotes($('logo')); // ロゴは1文字ずつつつけて、音階が鳴る
  fillIcons(); // index.html の <i data-ic="…"> にアイコンを入れる

  const bar = document.querySelector('#loading i');
  const text = document.querySelector('#loading span');
  let shown = 0;
  onProgress((p) => {
    shown = Math.max(shown, p); // 読むものがあとから増えても、バーはもどさない
    const percent = `${Math.round(shown * 100)}%`;
    if (bar) bar.style.width = percent;
    if (text) text.textContent = `じゅんび中… ${percent}`;
  });
}
