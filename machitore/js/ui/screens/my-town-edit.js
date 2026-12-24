// じぶんのえきを作る・直す画面。場所、駅の名前、3つの店を決めて保存する
import { checkMedals } from '../../save/medals.js';
import { cleanName, deleteMyTown, myTowns, saveMyTown } from '../../save/my-towns.js';
import { $ } from '../dom.js';
import { MAP_CHOICES } from '../map-names.js';
import { loadMapShape } from '../map-svg.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import { createTownMap } from './my-town-map.js';
import { changeShopSize, DEFAULT_SHOPS, drawShops, openShopKindSheet, renameShop } from './my-town-shops.js';
import { confirmDelete, handleClicks, loadMapData, showScreen, topBar } from './screen-base.js';

// 地図のデータの towns と同じ形。area が null のあいだは、場所をまだ選んでいない
const newTown = (map) => ({
  id: `my${Date.now().toString(36)}`,
  mine: true,
  map,
  area: null,
  name: '',
  kana: '',
  lon: 0,
  lat: 0,
  shops: structuredClone(DEFAULT_SHOPS),
});

function editorHTML({ map, isNew, townMapHTML }) {
  const mapButtons = isNew ? segmentButtons('map', MAP_CHOICES, map) : '';
  const deleteButton = isNew ? '' : '<button class="btn" data-del>この えきを けす</button>';
  const place = `<div class="box"><h3>1. ばしょを タップ</h3>${mapButtons}${townMapHTML}</div>`;
  const details = [
    '<h3>2. えきの 名前</h3><input class="inp" data-name maxlength="12" placeholder="ひらがな・カタカナ" autocomplete="off" autocapitalize="off" spellcheck="false">',
    '<h3>3. お店 3つ</h3><div class="shops" id="mShops"></div>',
    `<div class="row">${deleteButton}<button class="btn red big" data-ok>できた！</button></div><p class="ctr ngT" id="mErr"></p>`,
  ].join('');
  return `${topBar('🏠 えきを 作る')}<div class="mineE">${place}<div class="box">${details}</div></div>`;
}

// 保存できないときの説明。保存できるなら空文字
function problemOf(town, mapData) {
  if (!town.area) return '地図で ばしょを えらんでね';
  if (!town.name) return 'えきの 名前を 入れてね';
  const otherTowns = [...mapData.towns, ...myTowns().filter(({ id }) => id !== town.id)];
  if (otherTowns.some(({ name }) => name === town.name)) return 'その 名前の まちは もう あるよ';
  return '';
}

function saveTown(town) {
  Object.assign(town, {
    kana: town.name,
    fact: `「${town.name}」は、自分で 作った えき。`,
    hint: 'だれかが 作った えき',
  });
  saveMyTown(town);
  checkMedals();
}

// savedTown は直す駅。null なら新しく作る
export async function editMyTown(go, savedTown, map = savedTown?.map || 'japan') {
  const mapData = await loadMapData(map);
  const geo = await loadMapShape(map);
  const town = savedTown ? structuredClone(savedTown) : newTown(map);
  const townMap = createTownMap(mapData, geo, town);
  const screen = showScreen(editorHTML({ map, isNew: !savedTown, townMapHTML: townMap.html }), 'solid');
  const nameInput = $('[data-name]', screen);
  nameInput.value = town.name;
  townMap.attach(screen);
  drawShops(town.shops);

  const finish = () => {
    town.name = cleanName(nameInput.value);
    const problem = problemOf(town, mapData);
    if (problem) {
      $('#mErr').textContent = problem;
      return;
    }
    saveTown(town);
    go('myTown');
  };
  onSegment(screen, (key, value) => {
    if (key === 'map') editMyTown(go, null, value);
    else changeShopSize(screen, town.shops, key, Number(value));
  });
  screen.addEventListener('change', ({ target }) => {
    if (target === nameInput) {
      town.name = cleanName(target.value);
      target.value = town.name;
    } else if (target.dataset.sn) {
      renameShop(target, town.shops);
    }
  });
  handleClicks(screen, {
    '[data-go]': () => go('myTown'),
    '[data-ic]': (button) => openShopKindSheet(town.shops, Number(button.dataset.ic)),
    '[data-del]': (button) => {
      if (!confirmDelete(button)) return;
      deleteMyTown(town.id);
      go('myTown');
    },
    '[data-ok]': finish,
  });
}
