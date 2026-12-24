// ボタンを押した時の音。どの画面のボタンもここで鳴らす
// 赤と黄のボタンは決定の音、data-snd="back" は戻る音。自分で音を鳴らすボタンには data-snd="none" を付ける
import { sfx } from '../sound/effects.js';

function playButtonSound(event) {
  const button = event.target.closest?.('button');
  if (!button || button.disabled || button.dataset.snd === 'none') return;
  if (button.classList.contains('red') || button.classList.contains('sun')) sfx.ok();
  else if (button.dataset.snd === 'back') sfx.back();
  else sfx.tap();
}

// 押すとすぐ消えるボタンでも鳴るように、ボタン自身の処理より先（capture）に受けとる
export const initButtonSounds = () => document.addEventListener('click', playButtonSound, true);
