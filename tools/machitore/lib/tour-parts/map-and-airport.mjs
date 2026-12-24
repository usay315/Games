// 白地図、空港、温泉、西日本だけの盤を見る
import { BUTTONS } from '../page-robot.mjs';
import { GAME_TIMEOUT } from '../tour-page.mjs';

const BLANK_MAPS = [
  { mapId: 'japan', area: 'hokkaido', zoomRegion: 'kyushu', shotNumbers: { map: 1, tap: 3 } },
  { mapId: 'world', area: 'singapore', zoomRegion: 'europe', shotNumbers: { map: 2, tap: 4 } },
];

async function visitBlankMaps(tour) {
  await tour.go('zukan');
  await tour.waitFor('[data-t]');
  for (const { mapId, area, zoomRegion, shotNumbers } of BLANK_MAPS) {
    await tour.tap(`[data-seg="map"] [data-v="${mapId}"]`);
    await tour.wait(300);
    await tour.tap('[data-tab="white"]');
    await tour.waitFor('.wMap');
    await tour.shot(`f0${shotNumbers.map}-white-${mapId}`);
    // SVG の要素には click() がないので、出来事を直接送る
    await tour.page.evaluate(
      (selector) => document.querySelector(selector).dispatchEvent(new MouseEvent('click', { bubbles: true })),
      `.wMap [data-a="${area}"]`,
    );
    await tour.shot(`f0${shotNumbers.tap}-white-tap-${mapId}`);
    await tour.tap(`[data-zm="${zoomRegion}"]`);
    await tour.shot(`f0${shotNumbers.tap}b-white-zoom-${mapId}`);
  }
}

async function visitAirportAndOnsen(tour, onsenTown) {
  await tour.resumeSave(0, '.sheet.port');
  await tour.shot('f05-airport');
  await tour.tap('[data-fly]:not(:disabled)');
  await tour.wait(400);
  await tour.returnToTitle();
  await tour.resumeSave(1, BUTTONS.roll);
  await tour.shot('f06-onsen-near');
  await tour.shotEvent({ type: 'onsen', p: 0, town: onsenTown, pest: true }, '.shout', 'f07-onsen');
}

// 近畿から九州までの、西日本だけの盤で始める
async function visitWesternJapan(tour) {
  await tour.returnToTitle();
  await tour.go('mapSelect');
  await tour.tap('[data-m="part"]');
  await tour.waitFor('[data-r]');
  await tour.tap('[data-r^="kinki,chugoku"]');
  await tour.waitFor('[data-start]');
  await tour.tap('[data-start]');
  await tour.waitFor(BUTTONS.roll, GAME_TIMEOUT);
  await tour.wait(400);
  await tour.shot('f08-west');
}

export async function tourMapAndAirport(tour) {
  const onsenTown = await tour.makeSaves('saveAirportAndOnsen', tour.mapId);
  await visitBlankMaps(tour);
  await visitAirportAndOnsen(tour, onsenTown);
  await visitWesternJapan(tour);
}
