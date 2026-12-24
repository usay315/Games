// ずかんの「まち」と「本当に 行った」のタブ
import { storyBody, storyOf } from '../../rules/shop-stories.js';
import { checkMedals } from '../../save/medals.js';
import { countRealVisits, realVisitDate, setRealVisit } from '../../save/real-visits.js';
import { sfx } from '../../sound/effects.js';
import { $, nameWithKana, toast } from '../dom.js';
import { mapName } from '../map-names.js';
import { holdButtonHTML, onHold } from '../hold-button.js';
import { placeName } from '../texts.js';
import { countCollected, groupByRegion, openDetail, townHint, UNKNOWN } from './zukan-parts.js';

const allTownsByRegion = ({ mapData, areas }, cell) =>
  groupByRegion(mapData, mapData.towns, { regionOf: (town) => areas[town.area].region, cell });

const goldNote = (date) => (date ? `<div class="goldN"><b>🌟 本当に 行った まち</b>　${date}</div>` : '');

// ---------- まち ----------
function townButton({ map, areas, collected, keyOf }, town) {
  const isVisited = collected.towns[keyOf(town.id)];
  const isGold = isVisited && realVisitDate(map, town.id);
  const stamp = isVisited ? '<span class="stamp">✓</span>' : '';
  const name = isVisited ? nameWithKana(town) : UNKNOWN;
  const classes = `tn ${isVisited ? '' : 'no'} ${isGold ? 'gold' : ''}`;
  return `<button class="${classes}" data-t="${town.id}">${stamp}${name}<small>${placeName(areas[town.area])}</small></button>`;
}

// 聞いたことのある「なぜ ここ？」の話
function heardStories({ mapData, collected, keyOf }, town) {
  const stories = town.shops.map(([icon, name], i) => {
    const story = storyOf(mapData, town.id, name);
    const isHeard = collected.whys[keyOf(`${town.id}:${i}`)];
    if (!story || !isHeard) return '';
    return storyBody({ ...story, text: `<b>${icon} ${name}</b>${story.text}` });
  });
  return `<div class="whyL">${stories.join('')}</div>`;
}

function famousThings({ map }, area) {
  const names = area.famous.map(({ icon, name, top }) => `${icon}${name}${top ? `（${mapName(map)}一）` : ''}`);
  return `<p class="sub">${placeName(area)}の {名物|めいぶつ}：${names.join('・')}</p>`;
}

function townDetail(context, town) {
  const { map, areas, collected, keyOf } = context;
  const area = areas[town.area];
  const visitCount = collected.towns[keyOf(town.id)];
  if (!visitCount) return townHint(town, '', 'ゲームで 行くと、ここに のるよ');
  const festival = town.fest ? `<br>🏮 ${town.fest.m}月は「${town.fest.name}」` : '';
  const { hello } = area;
  const shops = town.shops.map(([icon, name]) => `<span>${icon} ${name}</span>`).join('');
  return [
    `<div class="tHead"><h2>${nameWithKana(town)}</h2><span class="ar">${placeName(area)}</span><div class="mo"><small>行った 回数</small>${visitCount}回</div></div>`,
    goldNote(realVisitDate(map, town.id)),
    `<div class="fact"><span>${town.fact}${festival}</span></div>`,
    hello ? `<p class="ctr">👋 ${hello.lang}の あいさつ「<b>${hello.text}</b>」</p>` : '',
    `<div class="bagL">${shops}</div>`,
    heardStories(context, town),
    famousThings(context, area),
  ].join('');
}

export const townTab = {
  id: 'town',
  label: '📍 まち',
  count: (context) => countCollected(context, context.mapData.towns, 'towns', (town) => town.id),
  body: (context) => allTownsByRegion(context, (town) => townButton(context, town)),
  clicks: (context) => ({
    '[data-t]': (button) => openDetail(townDetail(context, context.towns[button.dataset.t])),
  }),
};

// ---------- 本当に行った ----------
function realVisitButton({ map, areas }, town) {
  const date = realVisitDate(map, town.id);
  const stamp = date ? '<span class="stamp">🌟</span>' : '';
  const note = date || placeName(areas[town.area]);
  return `<button class="tn ${date ? 'gold' : ''}" data-re="${town.id}">${stamp}${nameWithKana(town)}<small>${note}</small></button>`;
}

// 金色にする、または取り消す。画面を描きなおし、スクロールの位置を戻す
async function toggleRealVisit({ map, screen, openTab }, town) {
  const willBeGold = !realVisitDate(map, town.id);
  setRealVisit(map, town.id, willBeGold);
  if (willBeGold) sfx.star();
  const [newMedal] = checkMedals();
  const { scrollTop } = screen;
  $('#panel').innerHTML = '';
  await openTab(map, 'real');
  const newScreen = $('#screen .scr');
  if (newScreen) newScreen.scrollTop = scrollTop;
  if (!willBeGold) return;
  const medalText = newMedal ? `<br>🏅 メダル「${newMedal.name}」` : '';
  toast(`🌟 ${placeName(town)}が 金色に なった！${medalText}`, 2200);
}

function openRealVisitDetail(context, town) {
  const date = realVisitDate(context.map, town.id);
  const detail = openDetail(
    [
      `<div class="tHead"><h2>${nameWithKana(town)}</h2><span class="ar">${placeName(context.areas[town.area])}</span></div>`,
      goldNote(date),
      `<div class="fact"><span>${town.fact}</span></div>`,
      `<div class="row">${holdButtonHTML(!!date)}</div>`,
    ].join(''),
  );
  onHold($('[data-hold]', detail.el), () => toggleRealVisit(context, town));
}

const REAL_VISIT_NOTE =
  'じっさいに 行った ことが ある まちを、おうちの 人と いっしょに <b>金色</b>に しよう。{写真|しゃしん}や いまいる {場所|ばしょ}は {使|つか}わないよ。この きかいの 中だけに のこって、どこにも {送|おく}らない。';

export const realVisitTab = {
  id: 'real',
  label: '🌟 本当に 行った',
  count: ({ map, mapData }) => [countRealVisits(`${map}:`), mapData.towns.length],
  body: (context) =>
    `<p class="sub">${REAL_VISIT_NOTE}</p>${allTownsByRegion(context, (town) => realVisitButton(context, town))}`,
  clicks: (context) => ({
    '[data-re]': (button) => openRealVisitDetail(context, context.towns[button.dataset.re]),
  }),
};
