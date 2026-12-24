// 準備の画面から開くシート。キャラと汽車の色を選び、slots を書きかえてから onChange を呼ぶ
import { CHARACTERS, PLAYER_COLORS } from '../../characters.js';
import { SKINS } from '../../save/medals.js';
import { $, faceImage, sheet } from '../dom.js';
import { handleClicks, openPopup } from './screen-base.js';
import { skinBackground } from './setup-view.js';

export function openCharacterSheet(slots, index, onChange) {
  const indexOf = (char) => slots.findIndex((slot) => slot.char === char);
  const characterButton = ([char, { name, tag }]) => {
    const usedBy = indexOf(char);
    const isUsedByOther = usedBy >= 0 && usedBy !== index && slots[usedBy].on !== 'no';
    return `<button data-c="${char}" class="${isUsedByOther ? 'used' : ''}">${faceImage(char)}${name}<small>${tag}</small></button>`;
  };
  const popup = openPopup(
    `<h2 class="ctr">だれに する？</h2><div class="faces">${Object.entries(CHARACTERS).map(characterButton).join('')}</div>`,
  );
  handleClicks(popup.el, {
    '[data-c]': (button) => {
      const char = button.dataset.c;
      const usedBy = indexOf(char);
      // ほかの人が使っているキャラを選んだら、入れかえる
      if (usedBy >= 0 && usedBy !== index) slots[usedBy].char = slots[index].char;
      slots[index].char = char;
      popup.close();
      onChange();
    },
  });
}

export function openSkinSheet(slots, index, skins, onChange) {
  const slot = slots[index];
  const skinChoice = (skin) => {
    const isUnlocked = skins.includes(skin);
    const isChosen = (slot.skin || '') === skin.id;
    const background = skinBackground(skin, PLAYER_COLORS[index]);
    const label = isUnlocked ? skin.name : `🏅${skin.need}`;
    const attributes = `data-k="${skin.id}" ${isUnlocked ? '' : 'disabled'} class="${isChosen ? 'on' : ''}"`;
    return `<button ${attributes}><i style="background:${background}"></i>${label}</button>`;
  };
  const popup = sheet(
    $('#panel'),
    [
      '<h2 class="ctr">{汽車|きしゃ}の 色を えらぼう</h2><p class="ctr sub">🏅 メダルが ふえると、色が ふえるよ</p>',
      `<div class="skL">${SKINS.map(skinChoice).join('')}</div>`,
      '<div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>',
    ].join(''),
  );
  popup.veil.onclick = popup.close;
  handleClicks(popup.el, {
    '[data-x]': popup.close,
    '[data-k]': (button) => {
      slot.skin = button.dataset.k;
      popup.close();
      onChange();
    },
  });
}
