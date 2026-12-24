// 旅のずかんの画面。上の帯とタブの切りかえを受けもつ。中身は、タブごとのファイルが作る
//
// タブは次の項目を持つオブジェクト。context は createContext の戻り値
//   id、label          保存と data-tab に使う名前、タブに出す文
//   body(context)      中身の HTML
//   count(context)     集めた数と全部の数。省くと数を出さない
//   clicks(context)    押したときの処理。handleClicks に渡す形
//   isWorldOnly        世界の地図のときだけ出すタブ
//   hidesMapButtons    日本と世界の切りかえを出さないタブ
import { store } from '../../save/storage.js';
import { zukan } from '../../save/zukan.js';
import { $ } from '../dom.js';
import { MAP_CHOICES } from '../map-names.js';
import { mapPaths, loadMapShape } from '../map-svg.js';
import { handleClicks, loadMapData, showScreen, topBar } from '../screens/screen-base.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import {
  festivalTab,
  flagTab,
  friendTab,
  itemTab,
  landmarkTab,
  localTab,
  medalTab,
  trioTab,
} from './collection-tabs.js';
import { recordTab } from './record-tab.js';
import { shopTab } from './shop-tab.js';
import { realVisitTab, townTab } from './town-tabs.js';
import { whiteMapTab } from './white-map-tab.js';

const TABS = [
  townTab,
  whiteMapTab,
  realVisitTab,
  landmarkTab,
  shopTab,
  friendTab,
  localTab,
  trioTab,
  itemTab,
  festivalTab,
  flagTab,
  medalTab,
  recordTab,
];

// 店の記録のキーが「japan:12」（店の通し番号）の保存データを、「japan:まちの id:何番目の店」に直す
function repairShopKeys(mapData) {
  const collected = zukan();
  const newKeys = mapData.towns.flatMap((town) => town.shops.map((_, i) => `${mapData.id}:${town.id}:${i}`));
  let isRepaired = false;
  for (const oldKey of Object.keys(collected.shops)) {
    const [, map, number] = oldKey.match(/^(\w+):(\d+)$/) || [];
    if (map !== mapData.id) continue;
    isRepaired = true;
    const newKey = newKeys[Number(number)];
    if (newKey) collected.shops[newKey] = (collected.shops[newKey] || 0) + collected.shops[oldKey];
    delete collected.shops[oldKey];
  }
  if (isRepaired) store.set('zukan', collected);
}

const indexById = (list) => Object.fromEntries(list.map((entry) => [entry.id, entry]));

// タブの中身を作るときに使うもの。collected は集めた記録で、キーは「japan:まちの id」のような形
function createContext({ go, map, mapData, flatMap }) {
  const collected = zukan();
  const keyOf = (id) => `${map}:${id}`;
  const hasVisitedTownIn = (areaId) =>
    mapData.towns.some((town) => town.area === areaId && collected.towns[keyOf(town.id)]);
  return {
    map,
    mapData,
    flatMap,
    collected,
    keyOf,
    towns: indexById(mapData.towns),
    areas: indexById(mapData.areas),
    hasVisitedTownIn,
    hasPassedArea: (areaId) => Boolean(collected.areas[keyOf(areaId)] || hasVisitedTownIn(areaId)),
    openTab: (nextMap, tabId) => showZukanScreen(go, nextMap, tabId),
    screen: null, // 画面に出したあとに入れる
  };
}

function countBar(count) {
  if (!count) return '';
  const [collectedCount, total] = count;
  const percent = (collectedCount / Math.max(1, total)) * 100;
  return `<span class="zkN"><b class="okT">${collectedCount}</b> ／ ${total}<i><s style="width:${percent}%"></s></i></span>`;
}

function zukanHTML(tab, tabs, context) {
  const mapButtons = tab.hidesMapButtons ? '' : segmentButtons('map', MAP_CHOICES, context.map);
  const tabButtons = tabs.map(
    ({ id, label }) => `<button role="tab" data-tab="${id}" class="${id === tab.id ? 'on' : ''}">${label}</button>`,
  );
  return [
    `${topBar('📔 たびの ずかん')}<div class="zk"><div class="zkBar">${mapButtons}${countBar(tab.count?.(context))}</div>`,
    `<div class="tabs" role="tablist">${tabButtons.join('')}</div>`,
    `<div class="zkB">${tab.body(context)}</div></div>`,
  ].join('');
}

// 選んだタブが真ん中に来るように、タブの列を横に動かす
function centerChosenTab(screen) {
  const tabList = $('.tabs', screen);
  const chosen = $('.tabs .on', screen);
  tabList.scrollLeft = chosen.offsetLeft - tabList.clientWidth / 2 + chosen.clientWidth / 2;
}

// 地図とタブを省くと、前に開いていたものを開く
export async function showZukanScreen(go, map = store.get('zmap', 'japan'), tabId = store.get('ztab', 'town')) {
  const mapData = await loadMapData(map);
  repairShopKeys(mapData);
  const tabs = TABS.filter((tab) => map === 'world' || !tab.isWorldOnly);
  const tab = tabs.find(({ id }) => id === tabId) || townTab;
  store.set('zmap', map);
  store.set('ztab', tab.id);
  const flatMap = tab === whiteMapTab ? mapPaths(mapData, await loadMapShape(map)) : null;
  const context = createContext({ go, map, mapData, flatMap });
  const screen = showScreen(zukanHTML(tab, tabs, context), 'solid');
  context.screen = screen;
  centerChosenTab(screen);

  onSegment(screen, (_, nextMap) => context.openTab(nextMap, tab.id));
  handleClicks(screen, {
    '[data-go]': () => go('title'),
    '[data-tab]': (button) => context.openTab(map, button.dataset.tab),
    ...tab.clicks?.(context),
  });
}
