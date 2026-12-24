// ずかんの「お店」のタブ。種類ごとに並べ、「なぜ ここ？」の話を聞いた店は、押すともう一度読める
import { CATEGORY_NAME } from '../../config.js';
import { storyBody, storyOf } from '../../rules/shop-stories.js';
import { nameWithKana } from '../dom.js';
import { openDetail, UNKNOWN } from './zukan-parts.js';

// 店を1つずつ並べる。key は「まちの id:何番目の店」
function listShops({ mapData, collected, keyOf }) {
  return mapData.towns.flatMap((town) =>
    town.shops.map(([icon, name, category], i) => {
      const key = `${town.id}:${i}`;
      const story = storyOf(mapData, town.id, name);
      return {
        key,
        town,
        icon,
        name,
        category,
        isBought: Boolean(collected.shops[keyOf(key)]),
        isStoryHeard: Boolean(story && collected.whys[keyOf(key)]),
      };
    }),
  );
}

function shopCell({ key, town, icon, name, isBought, isStoryHeard }) {
  const tag = isStoryHeard ? 'button' : 'div';
  const storyKey = isStoryHeard ? `data-wy="${key}"` : '';
  const shownName = isBought || isStoryHeard ? name : UNKNOWN;
  const storyMark = isStoryHeard ? '<small class="wy">💡 なぜ？</small>' : '';
  return `<${tag} class="${isBought ? '' : 'no'}" ${storyKey}><i>${icon}</i><b>${shownName}</b><small>${nameWithKana(town)}</small>${storyMark}</${tag}>`;
}

function shopBody(context) {
  const shops = listShops(context);
  const heardCount = shops.filter((shop) => shop.isStoryHeard).length;
  const storyCount = (context.mapData.whys || []).length;
  const sections = Object.entries(CATEGORY_NAME).map(([category, categoryName]) => {
    const members = shops.filter((shop) => shop.category === category);
    const boughtCount = members.filter((shop) => shop.isBought).length;
    const heading = `<h3><span class="badge">${categoryName}</span><small>${boughtCount}／${members.length}</small></h3>`;
    return `${heading}<div class="zkI">${members.map(shopCell).join('')}</div>`;
  });
  return `<p class="sub">買った お店が 色つきに なるよ。💡の お店は、タップで「なぜ ここ？」の 話が 読める（聞いた 話 <b>${heardCount}</b>／${storyCount}）。</p>${sections.join('')}`;
}

function openStory({ mapData, towns }, shopKey) {
  const [townId, shopIndex] = shopKey.split(':');
  const town = towns[townId];
  const [icon, name] = town.shops[Number(shopIndex)];
  openDetail(
    `<h2 class="ctr">${icon} ${name}</h2><p class="ctr sub">📍 ${nameWithKana(town)}</p>${storyBody(storyOf(mapData, townId, name))}`,
    'evs',
  );
}

export const shopTab = {
  id: 'shop',
  label: '🏪 お店',
  count: ({ map, mapData, collected }) => [
    Object.keys(collected.shops).filter((key) => key.startsWith(`${map}:`)).length,
    mapData.towns.reduce((sum, town) => sum + town.shops.length, 0),
  ],
  body: shopBody,
  clicks: (context) => ({ '[data-wy]': (button) => openStory(context, button.dataset.wy) }),
};
