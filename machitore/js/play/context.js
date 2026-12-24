// 遊びの画面の部品を組み立てて、1つの context にまとめる。play/ のほかのファイルは、これを受けとって使う
import { CONFIG } from '../config.js';
import { createGame } from '../rules/engine.js';
import { saveGame } from '../save/saves.js';
import { store } from '../save/storage.js';
import { equippedGoods } from '../save/tickets.js';
import { zukan } from '../save/zukan.js';
import { STAGE_OPTIONS } from '../scene/stage-options.js';
import { createStage } from '../scene/stage.js';
import { setHorn, sfx } from '../sound/effects.js';
import { $ } from '../ui/dom.js';
import { createHud } from '../ui/hud.js';
import { loadMapShape } from '../ui/map-svg.js';
import { goalPanel } from '../ui/panels/goal.js';
import { playerPanel } from '../ui/panels/player.js';
import { yearPanel } from '../ui/panels/year.js';
import { placeName } from '../ui/texts.js';
import { createEffects } from './effects.js';
import { createEmotes } from './emotes.js';
import { createCoach } from './lesson.js';
import { createMapView } from './map-view.js';
import { createMessages } from './messages.js';
import { createPlayLog } from './play-log.js';
import { createPlayMenu } from './play-menu.js';
import { createPlayMusic } from './play-music.js';
import { createSpeedControl, isTestRun } from './speed-control.js';
import { createWaits } from './waits.js';

// 複数のファイルから書きかえる、進行中の状態
const createProgress = () => ({
  // 遊びの画面を片づけた。待ち時間と出来事の続きをやめる
  isDisposed: false,
  // 開いている店の画面（townPanel の戻り値）
  openShop: null,
  // 答え合わせを待っている問題の画面（quizPanel の戻り値）
  openQuiz: null,
  // さいころか行き先の入力をやめる関数
  cancelInput: null,
  // 行動の待ちをやめて、同じ局面から待ちなおす関数。待っていない間は null
  restartAction: null,
});

// 練習では最後まで助言を出す。練習をせずに初めて遊ぶ人にも、最初の数か月だけ同じ助言を出す
function createCoachIfNeeded(game, isLesson, hasHuman) {
  if (isLesson) return createCoach(game);
  const isFirstPlay = !zukan().plays && !store.get('feat', {}).lesson;
  if (!isFirstPlay || !hasHuman || game.state.round >= CONFIG.calm) return null;
  return createCoach(game, { months: CONFIG.calm });
}

// 目的地のヒント。「なぞなぞ」では1か月に1つずつ増える
function readGoalHints(game, mapData) {
  const { state, board } = game;
  const town = board.towns[board.nodes[state.goal].town];
  const area = board.areas[town.area];
  const region = mapData.regions.find(({ id }) => id === town.region);
  const hints = [
    town.hint,
    `${region.name}に あるよ`,
    mapData.id === 'world' ? `国は ${placeName(area)}` : `${placeName(area)}に あるよ`,
  ];
  return hints.slice(0, Math.max(1, state.hints));
}

// 上の表示とボタンを押したときの動き。項目の名前は、createHud が作るボタンの data-t と同じにする。
// hud を先に作るので、後から作る部品は、押されたときに context から取り出す
function createHudHandlers(context) {
  const { game, state, mapData, panel, goalHints, isPanelOpen } = context;
  return {
    hints: goalHints,
    emo: () => context.emotes.toggle(),
    map: () => context.mapView.toggle(),
    fast: () => context.speedControl.cyclePace(),
    menu: () => context.menu.open(),
    year: () => {
      if (!isPanelOpen()) yearPanel(panel, game, mapData);
    },
    goal: () => {
      if (state.goal < 0 || state.phase === 'start' || isPanelOpen()) return;
      sfx.toggle();
      goalPanel(panel, game, mapData, { hints: goalHints });
    },
    player: (playerIndex) => {
      if (!isPanelOpen()) playerPanel(panel, game, playerIndex);
    },
  };
}

// 引数は startPlay と同じ。返り値の context に、計算（game）、舞台（stage）、上の表示（hud）と、play/ の各部品が入る。
// panel と floatLayer は、重ねる HTML の置き場所。mapShape は、クイズに使う県や国の形の Promise。
// coach は、助言を出さないときは null。
export async function createPlayContext({ mapData, opts, canvas, slot, lesson, onQuit }) {
  const game = createGame(mapData, opts);
  const { state, board } = game;
  const mapShape = loadMapShape(mapData.id); // 読みこみは待たずに始める
  const stage = await createStage(canvas, game, mapData, { ...STAGE_OPTIONS, dieSkin: equippedGoods('dice') });
  const panel = $('#panel');
  const floatLayer = $('#float');
  const progress = createProgress();
  setHorn(equippedGoods('horn')?.id);

  const context = { game, state, board, mapData, mapShape, canvas, stage, panel, floatLayer, progress };
  context.hasHuman = () => state.players.some((player) => player.human);
  context.coach = createCoachIfNeeded(game, lesson, context.hasHuman());
  context.playLog = createPlayLog(state, { save: !lesson && !isTestRun });
  context.goalHints = () => readGoalHints(game, mapData);
  // 閉じるまで先へ進めない画面が開いているか。自動で消えるカード（.cp）と店の画面（.town）は数えない
  context.isPanelOpen = () => !!$('.sheet:not(.cp):not(.town)', panel);
  context.save = () => {
    if (!lesson && state.phase !== 'over' && state.phase !== 'start') saveGame(slot, state);
  };

  // 後の部品が前の部品を使うので、作る順番を変えない
  context.hud = createHud($('#hud'), game, createHudHandlers(context));
  context.waits = createWaits(context);
  context.speedControl = createSpeedControl(context);
  context.music = createPlayMusic(game);
  context.messages = createMessages(context);
  context.effects = createEffects(context);
  context.emotes = createEmotes(context);
  context.mapView = createMapView(context);
  context.menu = createPlayMenu(context, onQuit);
  return context;
}
