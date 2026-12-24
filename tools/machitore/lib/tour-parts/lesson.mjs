// 初めての練習を、案内のとおりに終わりまで進める
import { BUTTONS } from '../page-robot.mjs';
import { GAME_TIMEOUT } from '../tour-page.mjs';

const LESSON_LIMIT = 45000; // ミリ秒
const LESSON_END = '.sheet.les';

// 案内（.coach）が出ている間に撮る画面。先に書いたものを優先する
const COACHED_SCREENS = [
  { shotName: 'd02-lesson-shop', selector: '.sheet.town' },
  { shotName: 'd02-lesson-move', selector: '.act.mv' },
];

// 練習を進めるときに押すボタン。上にあるものを優先する
const LESSON_BUTTONS = [
  BUTTONS.quizNext,
  BUTTONS.jankenHand,
  BUTTONS.quizChoice,
  '.sheet.town [data-buy]:not(:disabled)',
  BUTTONS.leaveTown,
  BUTTONS.confirmMove,
  BUTTONS.moveTarget,
  BUTTONS.roll,
  BUTTONS.nextNode,
  '.sheet:not(.les) .btn',
];

async function coachedShotName(tour) {
  if (!(await tour.exists('.coach'))) return null;
  for (const { shotName, selector } of COACHED_SCREENS) {
    if (await tour.exists(selector)) return shotName;
  }
  return null;
}

export async function tourLesson(tour) {
  await tour.go('lesson');
  await tour.waitFor('.coach', GAME_TIMEOUT);
  await tour.waitFor(BUTTONS.roll);
  await tour.shot('d01-lesson-roll');
  const shotNames = new Set();
  const deadline = Date.now() + LESSON_LIMIT;
  while (Date.now() < deadline && !(await tour.exists(LESSON_END))) {
    const shotName = await coachedShotName(tour);
    if (shotName && !shotNames.has(shotName)) {
      shotNames.add(shotName);
      await tour.shot(shotName);
    }
    await tour.pressFirst(LESSON_BUTTONS);
    await tour.wait(70);
  }
  await tour.waitFor(LESSON_END, 2000);
  await tour.shot('d03-lesson-end');
  await tour.tap(`${LESSON_END} [data-r="mapSelect"]`);
  await tour.waitFor('.mode');
}
