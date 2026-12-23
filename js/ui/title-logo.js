// タイトルのロゴと、読みこみの進み具合のバー
import { CONFIG } from '../config.js';
import { initSound, sfx } from '../sound.js';
import { onProgress } from '../assets.js';
import { logoSVG } from '../logo.js';
import { fillIcons } from '../icons.js';
import { createUiFx } from '../uifx.js';
import { $ } from '../dom.js';

// ボタンやロゴに触れたときの動きと音（js/uifx.js）
export let uifx;

export function initTitleLogo() {
  $('logo').innerHTML = logoSVG({ ...CONFIG.ui, mode: 'title', parts: true });
  uifx = createUiFx({ sfx, initSound });
  uifx.logoNotes($('logo')); // 文字をつつくと音階が鳴る
  fillIcons(); // data-ic の要素にアイコンを入れる

  const bar = document.querySelector('#loading i');
  const text = document.querySelector('#loading span');
  let shown = 0;
  onProgress((p) => {
    // 読むファイルが途中で増えると割合が下がるので、バーは進むだけにする
    shown = Math.max(shown, p);
    const percent = `${Math.round(shown * 100)}%`;
    if (bar) bar.style.width = percent;
    if (text) text.textContent = `じゅんび中… ${percent}`;
  });
}
