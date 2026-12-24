// 出来事の種類（event.type）ごとの見せ方を、1つの表にまとめる
//
// 見せ方は async の関数で、見せおわるまで次の出来事を待たせる。引数は、その出来事と、後に続く出来事の配列。
// 待ち時間や表示時間は、すべてミリ秒で書く。
import { createCalendarScenes } from './calendar-scenes.js';
import { createCapsuleScenes } from './capsule-scenes.js';
import { createFamilyScenes } from './family-scenes.js';
import { createNewsScenes } from './news-scenes.js';
import { createPestScenes } from './pest-scenes.js';
import { createQuizScenes } from './quiz-scenes.js';
import { createShopScenes } from './shop-scenes.js';
import { createTownScenes } from './town-scenes.js';
import { createTravelScenes } from './travel-scenes.js';
import { createTripScenes } from './trip-scenes.js';
import { createTurnScenes } from './turn-scenes.js';

export const createEventScenes = (context) => ({
  ...createTurnScenes(context),
  ...createTravelScenes(context),
  ...createTripScenes(context),
  ...createTownScenes(context),
  ...createShopScenes(context),
  ...createCapsuleScenes(context),
  ...createPestScenes(context),
  ...createQuizScenes(context),
  ...createFamilyScenes(context),
  ...createCalendarScenes(context),
  ...createNewsScenes(context),
});
