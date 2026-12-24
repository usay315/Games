// 自由研究ノート、遊びの記録、速さの計測、画質の設定を見る
// 速さの計測は10秒かかるので、2つの大きさの画面だけで実際に測る
const MEASURED_VIEWPORTS = ['ipad-land', 'phone-port'];

// ノートに入れる地図の選び方と、ページの数
const NOTEBOOK_PAGES = { no: 7, japan: 8, world: 8, both: 9 };
const PAGES_FOR_ONE_TRIP = 5;

async function checkNotebook(tour, label, expectedPages) {
  const overflowing = await tour.overflowingPapers();
  if (overflowing.length) tour.addError(`ノート（${label}）が A4 からはみ出す：${overflowing.join('、')}ページ`);
  const pageCount = await tour.page.evaluate(() => document.querySelectorAll('#paper > .paper').length);
  if (pageCount !== expectedPages) {
    tour.addError(`ノート（${label}）の枚数が違う：${pageCount}枚、正しくは${expectedPages}枚`);
  }
}

async function visitNotebook(tour) {
  await tour.go('zukan');
  await tour.waitFor('[data-note]');
  await tour.shot('h01-rec');
  await tour.tap('[data-note]');
  await tour.waitFor('.shi .paper.pE');
  await tour.shot('h02-note');
  for (const [choice, expectedPages] of Object.entries(NOTEBOOK_PAGES)) {
    await tour.tap(`.shi [data-seg="map"] [data-v="${choice}"]`);
    await checkNotebook(tour, `地図は ${choice}`, expectedPages);
  }
  await tour.page.evaluate(() => {
    document.querySelector('.shi .paper.pE').closest('.pBox').scrollIntoView({ block: 'start' });
  });
  await tour.shot('h03-note-end');
  // 5つの旅のうち、1つだけを残す
  for (const tripIndex of [0, 2, 3, 4]) await tour.tap(`[data-pick] [data-p="${tripIndex}"]`);
  await checkNotebook(tour, '旅は1つ', PAGES_FOR_ONE_TRIP);
  await tour.page.evaluate(() => {
    document.querySelector('.shi').scrollTop = 0;
  });
  await tour.shot('h04-note-one');
  await tour.tap('.shi [data-x]');
}

async function visitPlayLog(tour) {
  await tour.go('settings');
  await tour.waitFor('[data-spd]');
  await tour.page.evaluate(() => document.querySelector('[data-del]').scrollIntoView({ block: 'end' }));
  await tour.shot('h05-option');
  await tour.tap('[data-wat]');
  await tour.waitFor('.wtP');
  await tour.shot('h06-watch');
  await tour.tap('.wtC [data-i="1"]');
  await tour.shot('h07-watch-ok');
  await tour.closeSheet();
}

async function measureSpeed(tour) {
  await tour.tap(`.sheet [data-m="${tour.mapId}"]`);
  await tour.waitFor('.spdN');
  await tour.wait(2500);
  await tour.shot('h09-speed-run');
  await tour.waitFor('.spdP', 90000);
  await tour.wait(500);
}

// 測ったあとの記録を入れておき、「まえのけっか」で開く
async function openPreviousSpeed(tour) {
  const part = (fps, low) => ({ fps, low, n: 99 });
  const { width, height } = tour.viewport;
  await tour.closeSheet();
  await tour.page.evaluate((result) => localStorage.setItem('machitore.speed', JSON.stringify(result)), {
    d: '2026-12-23',
    map: tour.mapId,
    res: { dice: part(59, 52), go: part(41, 28), map: part(24, 15) },
    gfx: { dpr: 1.65, shadow: true, low: false },
    draw: [166, 514581],
    size: [width, height],
    dpr: 2,
  });
  await tour.tap('[data-spd]');
  await tour.tap('[data-old]');
  await tour.waitFor('.spdP');
}

async function visitSpeedTest(tour) {
  await tour.tap('[data-spd]');
  await tour.waitFor('[data-m="japan"]');
  await tour.shot('h08-speed-pick');
  if (MEASURED_VIEWPORTS.includes(tour.viewport.id)) await measureSpeed(tour);
  else await openPreviousSpeed(tour);
  await tour.shot('h10-speed');
  await tour.tap('[data-cp]');
  await tour.wait(200);
  // コピーを許さないブラウザでは、文を選べる形で出して「えらんで」と案内する
  if (!/うつしました|えらんで/.test(await tour.page.textContent('.sheet [data-cp]'))) {
    tour.addError('速さの数字をコピーできない');
  }
  await tour.tap('[data-li]');
  const graphics = await tour.page.evaluate(() => JSON.parse(localStorage.getItem('machitore.settings')).gfx);
  if (graphics !== 'light') tour.addError('画質の設定が変わらない');
}

export async function tourNotebookAndSpeed(tour) {
  await tour.makeSaves('saveNotebookTrips');
  await visitNotebook(tour);
  await visitPlayLog(tour);
  await visitSpeedTest(tour);
}
