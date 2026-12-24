// カプセル屋、天気の予報、カプセルの使い道、出来事のカード、「みんなで」を見る
import { MAPS } from '../maps.mjs';
import { BUTTONS } from '../page-robot.mjs';

const TOP_SHEET = '#panel .sheet:last-of-type';
const COOP_LIMIT = 40000; // ミリ秒

// 「みんなで」の残りの手番を進めるときに押すボタン。上にあるものを優先する
const COOP_BUTTONS = [
  BUTTONS.quizNext,
  BUTTONS.jankenHand,
  BUTTONS.quizChoice,
  '.sheet .foot .btn',
  '.sheet .btn.big',
  BUTTONS.confirmMove,
  BUTTONS.nextNode,
  BUTTONS.leaveTown,
  BUTTONS.roll,
  BUTTONS.item,
];

async function visitStore(tour) {
  await tour.resumeSave(0, '.sheet.town');
  await tour.shot('c01-store');
  await tour.scrollToEnd('.sheet.town');
  await tour.shot('c02-store-end');
  await tour.tap('[data-sellp]');
  await tour.page.waitForFunction(() => document.querySelectorAll('#panel .sheet').length > 1);
  await tour.shot('c03-sell');
  await tour.tap(`${TOP_SHEET} [data-x]`);
}

async function visitForecast(tour) {
  await tour.returnToTitle();
  await tour.resumeSave(1, '[data-a="prep"]');
  await tour.shot('c04-prep');
  await tour.tap('.goalBar');
  await tour.waitFor('.gp');
  await tour.shot('c06-goal');
  await tour.closeSheet();
  await tour.tap('.cal');
  await tour.waitFor('.ypS');
  await tour.shot('c05-year');
  await tour.closeSheet();
  await tour.tap('.pl');
  await tour.shot('c07-friends');
  await tour.closeSheet();
  await tour.tap('[data-t="menu"]');
  await tour.waitFor('[data-seg="years"]');
  await tour.scrollToEnd('#panel .sheet');
  await tour.shot('c08-menu');
  await tour.closeSheet();
}

// 使う相手や行き先を選ぶカプセル。番号は、持ち物の中の順番
async function visitItemChoices(tour) {
  for (const [itemIndex, shotName] of [
    [0, 'c09-air'],
    [1, 'c10-phone'],
  ]) {
    await tour.wait(120);
    await tour.tap('[data-a="bag"]');
    await tour.waitFor('.items [data-k]');
    await tour.tap(`.items [data-k="${itemIndex}"]`);
    await tour.waitFor(`${TOP_SHEET} [data-v]`);
    await tour.shot(shotName);
    await tour.tap(`${TOP_SHEET} [data-x]`);
    await tour.wait(120);
    if (await tour.exists('#panel .sheet [data-x]')) await tour.closeSheet();
  }
}

function eventScenes(mapData) {
  const [trio] = mapData.trios;
  const card = '.sheet.evs';
  return [
    { name: 'friend', selector: card, event: { type: 'friend', p: 0, town: mapData.friends[0].town } },
    { name: 'local', selector: card, event: { type: 'local', p: 0, area: mapData.events[3].area, hot: true } },
    { name: 'trio', selector: card, event: { type: 'trio', p: 0, id: trio.id, n: 1, town: trio.towns[0] } },
    { name: 'news', selector: card, event: { type: 'news', id: 'boom', cat: 'fish', year: 2 } },
    {
      name: 'warn',
      selector: card,
      event: { type: 'warn', kind: 'typhoon', region: mapData.regions[2].id, m: 9, odds: 7, safe: [] },
    },
    {
      name: 'omikuji',
      selector: card,
      event: { type: 'omikuji', rows: [0, 1, 2, 3].map((p) => ({ p, k: p, d: 100 * (4 - p) })) },
    },
    {
      name: 'mission',
      selector: '.toast.nt',
      event: { type: 'mission', p: 0, m: { k: 'dir', w: 'E', from: trio.towns[0], n: 0, t: 1 } },
    },
    {
      name: 'msdone',
      selector: '.shout',
      event: { type: 'msdone', p: 0, m: { k: 'areas', n: 3, t: 3 }, last: true },
    },
    { name: 'half', selector: '.toast.nt', event: { type: 'half', p: 0, left: 9 } },
  ];
}

// 出来事のカードは対戦の状態も読むので、その出来事が起きたあとの形にする。ページの中で動く
function applyEventToState(event) {
  const { state } = window.__mt.play.game;
  if (event.type === 'warn') state.fc = event;
  if (event.type === 'news') state.news = { ...event, got: [] };
  if (event.type === 'trio') state.players[0].visited[event.town] = 1;
}

// 初めての説明が割りこまないように、新しい遊びは全部知っていることにする。ページの中で動く
function learnAllFeatures() {
  const features = ['store', 'cat', 'weather', 'news', 'rainbow', 'line', 'mission'];
  localStorage.setItem('machitore.feat', JSON.stringify(Object.fromEntries(features.map((feature) => [feature, 1]))));
}

async function visitEventCards(tour) {
  await tour.page.evaluate(learnAllFeatures);
  for (const { name, selector, event } of eventScenes(MAPS[tour.mapId])) {
    await tour.page.evaluate(applyEventToState, event);
    await tour.shotEvent(event, selector, `b31-${name}`);
  }
}

async function visitCoop(tour) {
  await tour.returnToTitle();
  await tour.resumeSave(2, '.team');
  await tour.waitFor(BUTTONS.roll);
  await tour.shot('c12-coop');
  await tour.tap('[data-a="give"]');
  await tour.waitFor('.pick');
  await tour.shot('c12b-give');
  await tour.closeSheet();
  await tour.wait(150);
  const deadline = Date.now() + COOP_LIMIT;
  while (Date.now() < deadline && !(await tour.exists('.winner'))) {
    await tour.pressFirst(COOP_BUTTONS);
    await tour.wait(60);
  }
  await tour.waitFor('.winner', 2000);
  await tour.shot('c13-coop-result');
}

export async function tourEvents(tour) {
  await tour.makeSaves('saveShopForecastAndCoop', tour.mapId);
  await visitStore(tour);
  await visitForecast(tour);
  await visitItemChoices(tour);
  await visitEventCards(tour);
  await visitCoop(tour);
}
