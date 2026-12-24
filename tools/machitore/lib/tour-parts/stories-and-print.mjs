// 店の話、印刷する旅のしおりと白地図、「本当に行った！」、初めて遊ぶ人への案内を見る
import { BUTTONS } from '../page-robot.mjs';
import { GAME_TIMEOUT } from '../tour-page.mjs';

async function checkPaper(tour, label) {
  const pages = await tour.overflowingPapers();
  if (pages.length) tour.addError(`${label}が A4 からはみ出す：${pages.join('、')}ページ`);
}

async function visitTripSheet(tour) {
  await tour.go('zukan');
  await tour.waitFor('[data-trip]');
  await tour.tap('[data-trip="0"]');
  await tour.waitFor('.shi .paper');
  await tour.shot('g01-shiori');
  await checkPaper(tour, '旅のしおり');
  await tour.tap('.shi [data-x]');
}

async function visitBlankMapSheet(tour) {
  await tour.tap('[data-tab="white"]');
  await tour.waitFor('[data-blank]');
  await tour.tap('[data-blank]');
  await tour.waitFor('.shi .paper');
  await tour.shot('g02-blank');
  await checkPaper(tour, '白地図');
  await tour.tap('.shi [data-seg="ans"] [data-v="yes"]');
  const partButtons = '.shi [data-seg="part"] button';
  const partCount = await tour.page.evaluate((selector) => document.querySelectorAll(selector).length, partButtons);
  for (let i = 0; i < partCount; i++) {
    await tour.page.evaluate(
      ([selector, index]) => document.querySelectorAll(selector)[index].click(),
      [partButtons, i],
    );
    await checkPaper(tour, `白地図（範囲の${i + 1}番目）`);
  }
  await tour.shot('g03-blank-answer');
  await tour.tap('.shi [data-x]');
}

async function visitShopStories(tour) {
  await tour.tap('[data-tab="shop"]');
  await tour.waitFor('[data-wy]');
  await tour.shot('g04-z-shop');
  await tour.tap('[data-wy]');
  await tour.shot('g05-z-why');
  await tour.clearPanel();
}

async function visitRealVisit(tour) {
  const town = `[data-re="${tour.mapId === 'world' ? 'paris' : 'himeji'}"]`;
  await tour.tap('[data-tab="real"]');
  await tour.waitFor('[data-re]');
  await tour.tap(town);
  await tour.waitFor('[data-hold]');
  await tour.shot('g06-real');
  // 長押しで記録するボタン。指を離さずに待つ
  await tour.page.evaluate(() =>
    document
      .querySelector('[data-hold]')
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })),
  );
  await tour.waitFor('.tn.gold', 6000);
  await tour.wait(2400);
  await tour.shot('g07-real-gold');
  await tour.tap(town);
  await tour.shot('g08-real-done');
  await tour.clearPanel();
  await tour.tap('[data-tab="white"]');
  await tour.waitFor('.wMap circle');
  await tour.shot('g09-white-gold');
}

// 店の一覧の一番下までスクロールしたとき、最後の「なぜここ？」が下の固定の行に隠れないか。ページの中で動く
function isLastStoryButtonCovered() {
  const button = [...document.querySelectorAll('.sheet.town .whyB')].at(-1);
  button.closest('.sheet').scrollTop = 1e5;
  button.scrollIntoView({ block: 'center' });
  const box = button.getBoundingClientRect();
  return !button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
}

async function visitStoryInTown(tour, shopIndex) {
  await tour.resumeSave(0, '.sheet.town .whyB');
  await tour.wait(400);
  await tour.tap(`[data-why="${shopIndex}"]`);
  await tour.waitFor('.whyT');
  await tour.shot('g10-why');
  await tour.tap(`[data-buy="${shopIndex}"]`);
  await tour.waitFor('.shop.mine .whyT');
  await tour.shot('g11-why-bought');
  if (await tour.page.evaluate(isLastStoryButtonCovered)) tour.addError('一番下の「なぜここ？」が押せない');
}

// 遊んだ記録を消して、初めての人として始める。ページの中で動く
function startAsNewcomer(mapId) {
  for (const key of ['zukan', 'feat', 'save']) localStorage.removeItem(`machitore.${key}`);
  window.__mt.go('start', {
    map: mapId,
    slot: 0,
    opts: {
      feat: 0,
      years: 1,
      seed: 5,
      players: [
        { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
        { char: 'gaku', name: 'ガク' },
      ],
    },
  });
}

async function visitNewcomerGuide(tour) {
  await tour.returnToTitle();
  await tour.page.evaluate(startAsNewcomer, tour.mapId);
  await tour.waitFor('.coach', GAME_TIMEOUT);
  await tour.waitFor(BUTTONS.roll);
  await tour.wait(300);
  await tour.shot('g12-first');
}

export async function tourStoriesAndPrint(tour) {
  const shopIndex = await tour.makeSaves('saveTripAndStoryShop', tour.mapId);
  await visitTripSheet(tour);
  await visitBlankMapSheet(tour);
  await visitShopStories(tour);
  await visitRealVisit(tour);
  await visitStoryInTown(tour, shopIndex);
  await visitNewcomerGuide(tour);
}
