// 遊びの画面の部品を組み立てて、1つの context にまとめる。play/ のほかのファイルは、これを受けとって使う
import { CONFIG } from '../config.js';
import { createGame } from '../rules/engine.js';
import { withKana } from '../rules/quiz.js';
import { createStage } from '../scene/stage.js';
import { setHorn, sfx } from '../sound/sound.js';
import { $, createHud } from '../ui/dom.js';
import { goalPanel, loadMapShape, playerPanel } from '../ui/panels.js';
import { yearPanel } from '../ui/cards.js';
import { saveGame, store, zukan } from '../save/profile.js';
import { equippedGoods } from '../save/tickets.js';
import { STAGE_OPTIONS } from '../scene/stage-options.js';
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
  const areaName = withKana(area.name, area.kana);
  const hints = [
    town.hint,
    `${region.name}に あるよ`,
    mapData.id === 'world' ? `国は ${areaName}` : `${areaName}に あるよ`,
  ];
  return hints.slice(0, Math.max(1, state.hints));
}

// 上の表示とボタンを押したときの動き。部品どうしが互いを使うので、押されたときに context から取り出す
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

/**
 * slot は保存する場所の番号、lesson は練習か（途中の保存と記録をしない）。onQuit はメニューから
 * タイトルへ戻るときに呼ぶ。
 */
export async function createPlayContext({ mapData, opts, canvas, slot, lesson, onQuit }) {
  const game = createGame(mapData, opts);
  const { state, board } = game;
  const mapShape = loadMapShape(mapData.id); // 県や国の形（クイズに使う）の Promise。使うときに待つ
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
  context.emotes = createEmotes({ ...context, floatEmote: context.effects.floatEmote });
  context.mapView = createMapView(context);
  context.menu = createPlayMenu(context, onQuit);
  return context;
}
