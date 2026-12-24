// 巡回の部分の一覧。キーは tour.mjs の --part に書く名前で、撮った絵のファイル名の先頭にも使う
// （a だけは番号で始まる。events の絵は、collection と続きの番号なので b で始まる）
import { BEGINNER_STORAGE, EXPERIENCED_STORAGE } from '../tour-fixtures.mjs';
import { tourCollection } from './collection.mjs';
import { tourEvents } from './events.mjs';
import { tourFamily } from './family.mjs';
import { tourFirstGame } from './first-game.mjs';
import { tourLesson } from './lesson.mjs';
import { tourMapAndAirport } from './map-and-airport.mjs';
import { tourNotebookAndSpeed } from './notebook-and-speed.mjs';
import { tourStoriesAndPrint } from './stories-and-print.mjs';

// storage は、ページを開く前に端末に入れておく記録
export const TOUR_PARTS = {
  a: { run: tourFirstGame, storage: BEGINNER_STORAGE },
  b: { run: tourCollection, storage: EXPERIENCED_STORAGE },
  c: { run: tourEvents, storage: EXPERIENCED_STORAGE },
  d: { run: tourLesson, storage: EXPERIENCED_STORAGE },
  e: { run: tourFamily, storage: EXPERIENCED_STORAGE },
  f: { run: tourMapAndAirport, storage: EXPERIENCED_STORAGE },
  g: { run: tourStoriesAndPrint, storage: EXPERIENCED_STORAGE },
  h: { run: tourNotebookAndSpeed, storage: EXPERIENCED_STORAGE },
};
