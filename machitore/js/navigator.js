// 画面の行き来。タイトルとメニューの画面、対戦、速さの計測を切りかえる
//
// canvas は1つしかないので、タイトルの後ろの地球と対戦は、片方を片づけてからもう片方を始める。
import { setDebugPlay } from './debug-api.js';
import { sameTripOptions, worldTripOptions } from './next-trip.js';
import { LESSON } from './play/lesson.js';
import { startPlay } from './play/play.js';
import { freeSlot, savedGames } from './save/saves.js';
import { saveSpeedResult } from './save/speed-results.js';
import { measureSpeed } from './scene/speed-test.js';
import { STAGE_OPTIONS } from './scene/stage-options.js';
import { createStage } from './scene/stage.js';
import { $, $$, wipe } from './ui/dom.js';
import { showErrorScreen } from './ui/error-screen.js';
import { showHowToPlay } from './ui/screens/how-to-play.js';
import { showMapSelect } from './ui/screens/map-select.js';
import { showMyTownScreen } from './ui/screens/my-town.js';
import { showOptions } from './ui/screens/options.js';
import { showQuizTraining } from './ui/screens/quiz-training.js';
import { showResult } from './ui/screens/result.js';
import { clearScreen, loadMapData } from './ui/screens/screen-base.js';
import { showSpeedProgress, showSpeedResult } from './ui/screens/speed-result.js';
import { showTickets } from './ui/screens/tickets.js';
import { showTitle } from './ui/screens/title.js';
import { showZukanScreen } from './ui/zukan/zukan.js';

// go に渡す行き先の名前と、出す画面
const SCREENS = {
  title: showTitle,
  mode: showMapSelect,
  zukan: showZukanScreen,
  mine: showMyTownScreen,
  tix: showTickets,
  train: showQuizTraining,
  how: showHowToPlay,
  opt: showOptions,
};

function clearPanel() {
  $('#panel').innerHTML = '';
}

export function createNavigator({ canvas, titleGlobe }) {
  let currentPlay = null; // 遊んでいる対戦（startPlay の戻り値）

  // 最後まで遊んだ対戦の結果を出す。次の対戦は、空いている保存場所で始める
  function showPlayResult(map, game) {
    $('#hud').hidden = true;
    $$('#panel .toast, #panel .mPop').forEach((element) => element.remove());
    const startNext = (nextMap, opts) => go('start', { map: nextMap, slot: Math.max(0, freeSlot()), opts });
    showResult(
      go,
      game,
      () => startNext(map, sameTripOptions(game)),
      () => startNext('world', worldTripOptions(game)),
    );
  }

  async function startGame({ map, opts, slot = 0, lesson = false }) {
    await wipe(async () => {
      clearScreen();
      clearPanel();
      titleGlobe.stop();
      currentPlay?.dispose();
      currentPlay = await startPlay({
        mapData: await loadMapData(map),
        opts,
        canvas,
        slot,
        lesson,
        onQuit: (to = 'title') => go(to === 'again' ? 'lesson' : to),
        onOver: (game) => showPlayResult(map, game),
      });
    });
    setDebugPlay(currentPlay);
    currentPlay.run().catch(showErrorScreen);
  }

  // slotIndex の対戦の続き。なければ、保存してある最初の対戦
  async function resumeGame(slotIndex) {
    const saved = savedGames()[slotIndex ?? 0] || savedGames().find(Boolean);
    if (saved) await startGame({ map: saved.s.map, opts: saved.s, slot: saved.slot });
  }

  // 地球を片づけて計測用の舞台を動かし、終わったら設定の画面に戻って結果を見せる
  async function runSpeedTest(map) {
    await wipe(async () => {
      titleGlobe.stop();
      clearPanel();
    });
    const onPart = showSpeedProgress();
    const mapData = await loadMapData(map);
    const result = await measureSpeed({ createStage, canvas, mapData, ...STAGE_OPTIONS, onPart });
    saveSpeedResult(result);
    await wipe(async () => {
      await titleGlobe.start();
      showOptions(go);
    });
    showSpeedResult(go, result);
  }

  // 対戦を片づけて地球に戻す。タイトルと地図選びは、画面をおおっている間に出しておく
  async function leavePlay(to) {
    await wipe(async () => {
      currentPlay.dispose();
      currentPlay = null;
      setDebugPlay(null);
      await titleGlobe.start();
      if (to === 'title' || to === 'mode') SCREENS[to](go);
    });
    if (to !== 'title' && to !== 'mode') SCREENS[to](go);
  }

  // 画面を移る。to は SCREENS の名前か、start（対戦を始める）、lesson（練習）、resume（続き）、speed（速さの計測）
  async function go(to, arg) {
    if (to === 'start') await startGame(arg).catch(showErrorScreen);
    else if (to === 'lesson') await startGame({ ...LESSON, slot: -1, lesson: true }).catch(showErrorScreen);
    else if (to === 'resume') await resumeGame(arg).catch(showErrorScreen);
    else if (to === 'speed') {
      if (!currentPlay) await runSpeedTest(arg || 'japan').catch(showErrorScreen);
    } else if (currentPlay) await leavePlay(to);
    else SCREENS[to](go);
  }

  return { go };
}
