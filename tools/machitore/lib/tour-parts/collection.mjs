// つづきの一覧、ずかんの全部のタブ、自分で作る駅、準備の画面を見る
const ZUKAN_TABS = [
  { tab: 'town', shotName: 'b03-z-town' },
  { tab: 'mark', shotName: 'b04-z-photo' },
  { tab: 'shop', shotName: 'b05-z-shop' },
  { tab: 'friend', shotName: 'b06-z-friend' },
  { tab: 'local', shotName: 'b07-z-local' },
  { tab: 'trio', shotName: 'b08-z-trio' },
  { tab: 'item', shotName: 'b09-z-item' },
  { tab: 'fest', shotName: 'b10-z-fest' },
  { tab: 'flag', shotName: 'b11-z-flag', onlyWorld: true },
  { tab: 'medal', shotName: 'b12-z-medal' },
  { tab: 'rec', shotName: 'b13-z-record' },
];

async function visitZukanTabs(tour) {
  const isWorld = tour.mapId === 'world';
  await tour.go('zukan');
  await tour.waitFor('[data-tab]');
  if (isWorld) {
    await tour.tap('[data-v="world"]');
    await tour.waitFor('[data-tab="flag"]');
  }
  for (const { tab, shotName, onlyWorld } of ZUKAN_TABS) {
    if (onlyWorld && !isWorld) continue;
    await tour.tap(`[data-tab="${tab}"]`);
    await tour.waitFor(`.tabs .on[data-tab="${tab}"]`);
    await tour.shot(shotName);
  }
  await tour.tap('[data-tab="local"]');
  await tour.waitFor('[data-lo]');
  await tour.tap('[data-lo]:not(.no)');
  await tour.shot('b14-z-local-one');
  await tour.tap('#panel .sheet .btn');
}

async function visitMyTown(tour) {
  await tour.go('myTown');
  await tour.waitFor('[data-new]');
  await tour.shot('b15-mine');
  await tour.tap('[data-ed="0"]');
  await tour.waitFor('.mMap path');
  await tour.shot('b16-mine-edit');
  // 県の場所を実際にさわると、地図がその県に寄る
  const { x, y } = await tour.page.evaluate(() => {
    const box = document.querySelector('path[data-a="iwate"]').getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  await tour.page.mouse.click(x, y);
  await tour.shot('b17-mine-zoom');
  await tour.tap('[data-ic="0"]');
  await tour.shot('b18-mine-icon');
  await tour.tap('#panel .icG button');
}

async function visitSetup(tour) {
  await tour.go('mapSelect');
  await tour.tap(`[data-m="${tour.mapId}"]`);
  await tour.waitFor('[data-start]');
  await tour.tap('[data-seg="team"] [data-v="2"]');
  await tour.waitFor('[data-skin]');
  await tour.shot('b19-setup');
  await tour.tap('[data-more]');
  await tour.waitFor('[data-seg="hand"]');
  await tour.tap('[data-seg="hand"] [data-v="1"]');
  await tour.shot('b19-setup-more');
  await tour.scrollToEnd('.scr');
  await tour.shot('b19b-setup-end');
  await tour.tap('[data-skin]');
  await tour.shot('b20-skin');
  await tour.closeSheet();
}

export async function tourCollection(tour) {
  await tour.makeSaves('saveShopForecastAndCoop', tour.mapId);
  await tour.go('title');
  await tour.shot('b01-title');
  await tour.tap('[data-go="resume"]');
  await tour.shot('b02-saves');
  await tour.closeSheet();
  await visitZukanTabs(tour);
  await visitMyTown(tour);
  await visitSetup(tour);
}
