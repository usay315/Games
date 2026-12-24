// ずかんのタブのうち、集めたものを1種類ずつ並べるもの
// 写真、なかま、ごとうち、三大めぐり、カプセル、おまつり、国旗、メダル
import { withKana } from '../../kana.js';
import { ITEMS, LISTED_ITEMS } from '../../rules/items.js';
import { MEDALS, medals } from '../../save/medals.js';
import { friendBody, localBody, trioBody } from '../cards.js';
import { landmarkPhotoUrl, nameWithKana } from '../dom.js';
import { landmarkCard } from '../panels/landmark.js';
import { placeName } from '../texts.js';
import { countCollected, groupByRegion, openDetail, townHint, UNKNOWN } from './zukan-parts.js';

// 集めるもの1つのボタン。まだのものは、名前を隠してうすく見せる
const collectionButton = ({ isFound, attribute, picture, name, place }) =>
  [
    `<button class="${isFound ? '' : 'no'}" ${attribute}>${picture}<b>${isFound ? name : UNKNOWN}</b>`,
    `${place ? `<small>${place}</small>` : ''}</button>`,
  ].join('');

const eventCard = (body) => `<div class="evC">${body}</div>`;

// まだ集めていないものの説明
const unknownDetail = (icon, hint) => `<h2 class="ctr">${icon} ${UNKNOWN}</h2><p class="ctr">${hint}</p>`;

// ---------- 写真 ----------
function landmarkButton({ towns, areas, collected, keyOf }, landmark) {
  const town = towns[landmark.town];
  const isFound = collected.marks[keyOf(town.id)];
  return collectionButton({
    isFound,
    attribute: `data-lm="${town.id}"`,
    picture: `<span class="ph2"><img src="${landmarkPhotoUrl(town.id)}" alt="" loading="lazy"></span>`,
    name: landmark.name,
    place: isFound ? nameWithKana(town) : placeName(areas[town.area]),
  });
}

function openLandmark({ mapData, towns, areas, collected, keyOf }, townId) {
  const town = towns[townId];
  const landmark = mapData.landmarks.find((entry) => entry.town === townId);
  const detail = collected.marks[keyOf(townId)]
    ? landmarkCard(landmark, town, areas[town.area])
    : townHint(town, '📸', 'この まちに 止まると、{写真|しゃしん}が とれるよ');
  openDetail(detail, 'lm');
}

export const landmarkTab = {
  id: 'mark',
  label: '📸 {写真|しゃしん}',
  count: (context) => countCollected(context, context.mapData.landmarks, 'marks', (landmark) => landmark.town),
  body: (context) =>
    `<div class="zkP">${context.mapData.landmarks.map((landmark) => landmarkButton(context, landmark)).join('')}</div>`,
  clicks: (context) => ({ '[data-lm]': (button) => openLandmark(context, button.dataset.lm) }),
};

// ---------- なかま ----------
const friendButton = ({ towns, collected, keyOf }, friend) =>
  collectionButton({
    isFound: collected.friends[keyOf(friend.town)],
    attribute: `data-fr="${friend.town}"`,
    picture: `<i>${friend.icon}</i>`,
    name: friend.name,
    place: nameWithKana(towns[friend.town]),
  });

function friendBodyHTML(context) {
  const buttons = context.mapData.friends.map((friend) => friendButton(context, friend)).join('');
  return `<p class="sub">まちの お店を ぜんぶ 買うと、なかまに なって くれるよ。</p><div class="zkI big">${buttons}</div>`;
}

function openFriend({ mapData, towns, collected, keyOf }, townId) {
  const town = towns[townId];
  const friend = mapData.friends.find((entry) => entry.town === townId);
  const detail = collected.friends[keyOf(townId)]
    ? eventCard(friendBody(friend, town))
    : unknownDetail(friend.icon, `<b>${placeName(town)}</b>の お店を ぜんぶ 買うと 会えるよ`);
  openDetail(detail, 'evs');
}

export const friendTab = {
  id: 'friend',
  label: '🐾 なかま',
  count: (context) => countCollected(context, context.mapData.friends, 'friends', (friend) => friend.town),
  body: friendBodyHTML,
  clicks: (context) => ({ '[data-fr]': (button) => openFriend(context, button.dataset.fr) }),
};

// ---------- ごとうち ----------
const localButton = ({ areas, collected, keyOf }, localEvent) =>
  collectionButton({
    isFound: collected.locals[keyOf(localEvent.area)],
    attribute: `data-lo="${localEvent.area}"`,
    picture: `<i>${localEvent.icon}</i>`,
    name: localEvent.name,
    place: placeName(areas[localEvent.area]),
  });

function localBodyHTML(context) {
  const { map, mapData, areas } = context;
  const areaKind = map === 'world' ? '国' : '{都道府県|とどうふけん}';
  const list = groupByRegion(mapData, mapData.events, {
    regionOf: (localEvent) => areas[localEvent.area].region,
    cell: (localEvent) => localButton(context, localEvent),
    className: 'zkI big',
  });
  return `<p class="sub">その ${areaKind}に 止まると、ときどき {出来事|できごと}に 出会えるよ。</p>${list}`;
}

function openLocalEvent({ mapData, areas, collected, keyOf }, areaId) {
  const area = areas[areaId];
  const localEvent = mapData.events.find((entry) => entry.area === areaId);
  const detail = collected.locals[keyOf(areaId)]
    ? eventCard(localBody(localEvent, area))
    : unknownDetail(localEvent.icon, `<b>${placeName(area)}</b>の まちに 止まると 出会えるかも`);
  openDetail(detail, 'evs');
}

export const localTab = {
  id: 'local',
  label: '📖 ごとうち',
  count: (context) => countCollected(context, context.mapData.events, 'locals', (localEvent) => localEvent.area),
  body: localBodyHTML,
  clicks: (context) => ({ '[data-lo]': (button) => openLocalEvent(context, button.dataset.lo) }),
};

// ---------- 三大めぐり ----------
const foundTrioTowns = ({ collected, keyOf }, trio) =>
  trio.towns.filter((townId) => collected.trios[keyOf(`${trio.id}:${townId}`)]);

export const trioTab = {
  id: 'trio',
  label: '🗾 三大めぐり',
  count: (context) => {
    const { trios } = context.mapData;
    const isComplete = (trio) => foundTrioTowns(context, trio).length === trio.towns.length;
    return [trios.filter(isComplete).length, trios.length];
  },
  body: (context) => {
    const cards = context.mapData.trios.map((trio) => trioBody(trio, context.towns, foundTrioTowns(context, trio)));
    return `<p class="sub">ゲームで 3つの まちを めぐると、大きな ごほうびが あるよ。</p><div class="zkT">${cards.join('')}</div>`;
  },
};

// ---------- カプセル ----------
function itemRow({ collected }, itemId) {
  const { icon, name, text } = ITEMS[itemId];
  const isFound = collected.items[itemId];
  const description = isFound
    ? `<b>${name}</b><span>${text}</span>`
    : `<b>${UNKNOWN}</b><span>まだ 手に 入れて いない</span>`;
  return `<div class="item ${isFound ? '' : 'no'}"><span class="ei">${icon}</span><div>${description}</div></div>`;
}

export const itemTab = {
  id: 'item',
  label: '💊 カプセル',
  hidesMapButtons: true,
  count: ({ collected }) => [LISTED_ITEMS.filter((itemId) => collected.items[itemId]).length, LISTED_ITEMS.length],
  body: (context) => `<div class="items">${LISTED_ITEMS.map((itemId) => itemRow(context, itemId)).join('')}</div>`,
};

// ---------- おまつり ----------
const FIRST_MONTH = 4; // ゲームの1年は4月に始まる
const MONTHS = Array.from({ length: 12 }, (_, i) => ((FIRST_MONTH - 1 + i) % 12) + 1);

function festivalCell({ collected, keyOf }, town) {
  const isVisited = collected.fests[keyOf(town.id)];
  return `<div class="${isVisited ? '' : 'no'}"><i>🏮</i><b>${town.fest.name}</b><small>${nameWithKana(town)}${isVisited ? '　✓ 行った' : ''}</small></div>`;
}

function festivalBody(context) {
  const sections = MONTHS.map((month) => {
    const towns = context.mapData.towns.filter((town) => town.fest?.m === month);
    if (!towns.length) return '';
    const cells = towns.map((town) => festivalCell(context, town)).join('');
    return `<h3><span class="badge">${month}月</span></h3><div class="zkI big">${cells}</div>`;
  });
  return `<p class="sub">おまつりの 月に その まちへ 行くと、お{祝|いわ}いの お金が もらえるよ。</p>${sections.join('')}`;
}

export const festivalTab = {
  id: 'fest',
  label: '🏮 おまつり',
  count: (context) => {
    const towns = context.mapData.towns.filter((town) => town.fest);
    return countCollected(context, towns, 'fests', (town) => town.id);
  },
  body: festivalBody,
};

// ---------- 国旗（世界の地図だけ） ----------
const flagUrl = (area) => new URL(`../../../img/flags/${area.iso2}.svg`, import.meta.url).href;

const flagButton = ({ hasVisitedTownIn }, area) =>
  collectionButton({
    isFound: hasVisitedTownIn(area.id),
    attribute: `data-fl="${area.id}"`,
    picture: `<img src="${flagUrl(area)}" alt="" loading="lazy">`,
    name: nameWithKana(area),
  });

function openFlag({ areas, hasVisitedTownIn }, areaId) {
  const area = areas[areaId];
  if (!hasVisitedTownIn(areaId)) {
    openDetail('<p class="ctr">この 国に 行くと、名前が わかるよ</p>');
    return;
  }
  const { hello } = area;
  const greeting = hello ? `<p>👋 ${hello.lang}の あいさつ「<b>${hello.text}</b>」</p>` : '';
  const capital = withKana(area.capital, area.capitalKana);
  openDetail(
    `<div class="ctr"><img class="flagImg" src="${flagUrl(area)}" alt=""><h2>${nameWithKana(area)}</h2><p>{首都|しゅと}：${capital}</p>${greeting}</div>`,
  );
}

export const flagTab = {
  id: 'flag',
  label: '🚩 {国旗|こっき}',
  isWorldOnly: true,
  count: ({ mapData, hasVisitedTownIn }) => [
    mapData.areas.filter((area) => hasVisitedTownIn(area.id)).length,
    mapData.areas.length,
  ],
  body: (context) =>
    groupByRegion(context.mapData, context.mapData.areas, {
      regionOf: (area) => area.region,
      cell: (area) => flagButton(context, area),
      className: 'zkF',
    }),
  clicks: (context) => ({ '[data-fl]': (button) => openFlag(context, button.dataset.fl) }),
};

// ---------- メダル ----------
function medalCell(medal, isEarned) {
  const [value, goal] = medal.now();
  const progress = isEarned ? '' : `<br>${Math.min(value, goal)}／${goal}`;
  return `<div class="${isEarned ? 'got' : 'no'}"><i>${medal.icon}</i><b>${medal.name}</b><small>${medal.text}${progress}</small></div>`;
}

export const medalTab = {
  id: 'medal',
  label: '🏅 メダル',
  hidesMapButtons: true,
  count: () => [Object.keys(medals()).length, MEDALS.length],
  body: () => {
    const earned = medals();
    const cells = MEDALS.map((medal) => medalCell(medal, earned[medal.id])).join('');
    return `<p class="sub">メダルが ふえると、<b>{汽車|きしゃ}の 色</b>が ふえるよ（じゅんびの ところで えらべる）。</p><div class="zkI big md">${cells}</div>`;
  },
};
