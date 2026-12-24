// じぶんの えきの画面。作った駅の一覧
import { myTowns } from '../../save/profile.js';
import { mapNameWithIcon } from '../map-names.js';
import { editMyTown } from './my-town-edit.js';
import { handleClicks, showScreen, topBar } from './screen-base.js';

const MAX_TOWNS = 3;

function townRow(town, index) {
  const shopIcons = town.shops.map(([icon]) => icon).join(' ');
  const description = `<div class="nm">${town.name}</div><div class="nf">${mapNameWithIcon(town.map)}・${shopIcons}</div>`;
  return `<div class="shop"><span class="ei">🏠</span><div>${description}</div><button class="btn" data-ed="${index}">なおす</button></div>`;
}

export function showMyTownScreen(go) {
  const towns = myTowns().slice(0, MAX_TOWNS);
  const newButton = towns.length < MAX_TOWNS ? '<button class="btn sun big" data-new>＋ 新しく 作る</button>' : '';
  const guide =
    '<p class="ctr" style="margin:.2em">地図の すきな ところに、自分の えきと お店を 作ろう。つぎの たびから、ほんとうに 行けるよ。</p>';
  const list = `<div class="mineL">${towns.map(townRow).join('')}${newButton}</div>`;
  const screen = showScreen(
    `${topBar('🏠 じぶんの えき')}<div class="box" style="max-width:40em;width:100%">${guide}${list}</div>`,
    'solid',
  );
  handleClicks(screen, {
    '[data-go]': () => go('title'),
    '[data-ed]': (button) => editMyTown(go, towns[Number(button.dataset.ed)]),
    '[data-new]': () => editMyTown(go, null),
  });
}
