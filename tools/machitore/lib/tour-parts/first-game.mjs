// 初めの画面から、準備、ずかん、クイズの練習を通り、1年の旅の終わりを結果の画面まで遊ぶ
import { BUTTONS } from '../page-robot.mjs';
import { GAME_TIMEOUT } from '../tour-page.mjs';

const PLAY_LIMIT = 45000; // ミリ秒

// 遊んでいる間に出る画面の見分け方。先に書いたものを優先する
const PLAY_SCREENS = {
  result: ['.winner'],
  quizAnswer: [BUTTONS.quizNext],
  quiz: [BUTTONS.quizChoice],
  town: ['.sheet.town'],
  move: [BUTTONS.confirmMove, '.act.mv'],
  roll: [BUTTONS.roll],
  report: ['.sheet .foot .btn', '.sheet .btn.big'],
  message: ['.sheet .btn'],
  choice: ['.sheet button'],
};

// 画面ごとに押すボタン
const ANSWERS = {
  quizAnswer: [BUTTONS.quizNext],
  quiz: [BUTTONS.quizChoice],
  town: [BUTTONS.leaveTown, '.sheet.town [data-a="close"]'],
  move: [BUTTONS.confirmMove, BUTTONS.moveTarget, BUTTONS.nextNode],
  roll: [BUTTONS.roll],
  report: ['.sheet .foot .btn', '.sheet .btn.big'],
  message: ['.sheet .btn'],
  choice: ['.sheet button'],
};

// 初めて出たときに撮る画面
const SHOT_NAMES = { town: '19-town', settle: '20-settle', rank: '21-rank', result: '22-result' };

async function visitMenus(tour) {
  await tour.shot('01-title');
  await tour.go('mapSelect');
  await tour.shot('02-mode');
  await tour.tap('[data-m="part"]');
  await tour.waitFor('[data-r]');
  await tour.shot('03-part');
  await tour.tap('[data-go]');
  await tour.tap(`[data-m="${tour.mapId}"]`);
  await tour.waitFor('[data-start]');
  await tour.shot('04-setup');
  await tour.tap('[data-face]');
  await tour.shot('05-face');
  await tour.tap('.faces [data-c="mio"]');
}

async function visitZukan(tour) {
  await tour.go('zukan');
  await tour.waitFor('[data-t]');
  await tour.shot('06-zukan');
  await tour.tap('[data-t="aomori"]');
  await tour.shot('07-zukan-town');
  await tour.tap('.sheet button');
  await tour.tap('[data-tab="mark"]');
  await tour.waitFor('[data-lm]');
  await tour.tap('[data-lm="himeji"]');
  await tour.shot('07b-zukan-photo');
  await tour.tap('.sheet button');
  await tour.tap('[data-lm="tokyo"]');
  await tour.shot('07c-zukan-nophoto');
  await tour.tap('.sheet button');
}

async function visitGuideAndTraining(tour) {
  await tour.go('howToPlay');
  await tour.shot('08-how');
  await tour.go('settings');
  await tour.shot('09-option');
  await tour.go('quizTraining');
  await tour.shot('10-train');
  await tour.tap('[data-start]');
  await tour.waitFor(BUTTONS.quizChoice);
  await tour.shot('11-quiz');
  await tour.tap(BUTTONS.quizChoice);
  await tour.waitFor(BUTTONS.quizNext);
  await tour.shot('12-answer');
  await tour.clearPanel();
}

// 盤の名所を画面の真ん中に出して、さわる
async function tapLandmark(tour, townId) {
  await tour.page.evaluate((id) => {
    const { stage } = window.__mt.play;
    stage.look(stage.landmarkOf(id).frame.p, { now: true });
  }, townId);
  await tour.wait(200);
  await tour.page.evaluate((id) => {
    const { stage } = window.__mt.play;
    const point = stage.project(stage.landmarkOf(id).frame, 1);
    stage.handlers.onTap(point.x, point.y);
  }, townId);
  await tour.waitFor('.sheet.lm');
}

async function visitGameSheets(tour) {
  await tour.go('title');
  await tour.shot('13-title-saved');
  await tour.go('resume');
  await tour.waitFor(BUTTONS.roll, GAME_TIMEOUT);
  await tour.shot('14-roll');
  await tour.tap('[data-t="menu"]');
  await tour.shot('15-menu');
  await tour.closeSheet();
  await tapLandmark(tour, tour.mapId === 'world' ? 'cairo' : 'himeji');
  await tour.shot('15b-landmark');
  await tour.closeSheet();
  await tour.tap('.pl');
  await tour.shot('16-player');
  await tour.closeSheet();
  await tour.tap('[data-a="bag"]');
  await tour.shot('17-bag');
  await tour.closeSheet();
  await tour.wait(150);
  await tour.tap(BUTTONS.roll);
  await tour.waitFor(BUTTONS.confirmMove);
  await tour.wait(500);
  await tour.shot('18-move');
}

// 出てきた画面に答えながら結果の画面まで進み、決算や順位を初めて見たときに撮る
async function playToResult(tour) {
  const shotScreens = new Set();
  const deadline = Date.now() + PLAY_LIMIT;
  while (Date.now() < deadline && !shotScreens.has('result')) {
    const screen = await tour.visibleScreen(PLAY_SCREENS);
    if (screen) {
      let name = screen;
      if (screen === 'report') {
        const heading = await tour.page.evaluate(() => document.querySelector('.sheet h2')?.textContent || '');
        name = heading.includes('けっさん') ? 'settle' : 'rank';
      }
      if (SHOT_NAMES[name] && !shotScreens.has(name)) {
        shotScreens.add(name);
        if (name !== 'result') await tour.wait(350);
        await tour.shot(SHOT_NAMES[name]);
      }
      if (screen !== 'result') await tour.pressFirst(ANSWERS[screen]);
    }
    await tour.wait(60);
  }
  for (const name of ['settle', 'rank', 'result']) {
    if (!shotScreens.has(name)) tour.addError(`画面が出なかった：${name}`);
  }
}

export async function tourFirstGame(tour) {
  await visitMenus(tour);
  await visitZukan(tour);
  await visitGuideAndTraining(tour);
  await tour.makeSaves('saveLastMonth', tour.mapId);
  await visitGameSheets(tour);
  await playToResult(tour);
}
