// 設定の行と、その中で使う、横に並んだボタンから1つを選ぶ部品（「ゆっくり・ふつう・はやい」など）
import { $$, ruby } from './dom.js';

// 設定などの1行。左に名前と説明、右にボタン
export const optionRow = (name, control, note = '') =>
  `<div class="opt"><span>${name}${note ? `<small>${note}</small>` : ''}</span>${control}</div>`;

// options は [値, 表示する文] の配列。current と同じ値のボタンに印を付ける
export function segmentButtons(key, options, current) {
  const buttons = options.map(
    ([value, label]) =>
      `<button data-v="${value}" class="${String(value) === String(current) ? 'on' : ''}">${ruby(label)}</button>`,
  );
  return `<div class="seg" data-seg="${key}">${buttons.join('')}</div>`;
}

// root の中のどのボタンが押されても、印を付けかえて onChange(key, 値) を呼ぶ。値はいつも文字列
export function onSegment(root, onChange) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-seg] button');
    if (!button) return;
    const group = button.parentElement;
    $$('button', group).forEach((other) => other.classList.toggle('on', other === button));
    onChange(group.dataset.seg, button.dataset.v);
  });
}
