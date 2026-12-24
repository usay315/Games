// 1回の遊びの進行。ルールの計算が返す出来事を順に見せ、次の行動を待ち、計算に渡すことをくり返す
//
// 部品の組み立ては context.js、出来事ごとの見せ方は event-scenes/、行動の選び方は turn-action.js にある。
import { deleteSave } from '../save/saves.js';
import { playBgm } from '../sound/sound.js';
import { hush } from '../sound/voice.js';
import { lessonEndPanel } from '../ui/panels/lesson-end.js';
import { createPlayContext } from './context.js';
import { createEventScenes } from './event-scenes/index.js';
import { createTurnAction } from './turn-action.js';

/**
 * 遊びの画面を用意する。始めるには、返り値の run を呼ぶ。
 *
 * onQuit(to) は途中でやめたときに呼ぶ。to は練習のあとに選んだ行き先で、'again' か 'mode'。
 * onOver(game) は最後まで遊んだときに呼ぶ。
 * slot は保存する場所の番号。練習（lesson）では使わない。
 */
export async function startPlay({ mapData, opts, canvas, onQuit, onOver, slot = 0, lesson = false }) {
  const context = await createPlayContext({ mapData, opts, canvas, slot, lesson, onQuit });
  const { game, state, stage, hud, panel, floatLayer, progress, coach, playLog, save } = context;
  const { waits, messages, emotes, mapView, music, speedControl } = context;
  const scenes = createEventScenes(context);
  const chooseNextAction = createTurnAction(context);
  let trace = null;

  // 出来事を順に見せる。見せ方のない出来事と、前の出来事と一緒に見せたもの（done）は飛ばす
  async function present(events) {
    for (const [index, event] of events.entries()) {
      if (progress.isDisposed) return;
      const startedAt = stage.stats.t;
      if (event.type === 'money' && event.why === 'goal') playLog.goal();
      if (event.done) continue;
      await scenes[event.type]?.(event, events.slice(index + 1));
      const name = event.type === 'money' ? `money:${event.why}` : event.type;
      trace?.push([name, event.p ?? -1, stage.stats.t - startedAt]);
    }
  }

  async function resume() {
    const isHuman = state.players[state.turn].human;
    hud.all();
    speedControl.switchTo(isHuman);
    mapView.focusPlayer(state.turn, { now: true });
    await messages.tell('つづきから {始|はじ}めるよ！', { emoji: '📖' }, 1200);
  }

  // 行動を1つ待つ。メニューで人と CPU が入れかわったときは null を返す
  function waitForAction() {
    const restarted = new Promise((resolve) => {
      progress.restartAction = () => {
        progress.cancelInput?.();
        resolve(null);
      };
    });
    return Promise.race([chooseNextAction(), restarted]);
  }

  // 練習が終わったら、次にどうするかを聞いて画面を閉じる。終わったら true
  async function finishLesson(events) {
    const ending = coach.watch(events);
    if (!ending || progress.openShop || progress.isDisposed) return false;
    playBgm('win');
    const next = await lessonEndPanel(panel, ending);
    if (!progress.isDisposed) onQuit(next);
    return true;
  }

  async function run() {
    music.play();
    if (state.phase === 'start') await present(game.apply({ type: 'start' }));
    else await resume();
    save();

    const lessonEvents = [];
    let lapAt = performance.now();
    while (!progress.isDisposed && state.phase !== 'over') {
      const actor = game.actor();
      const startedAt = performance.now();
      // 考えた時間を記録するのは、手番の人がさいころと行き先を決めるときだけ
      const isTurnChoice = state.players[actor].human && ['roll', 'move'].includes(state.phase);
      const isOwnTurn = actor === state.turn;
      const action = await waitForAction();
      progress.restartAction = null;
      if (progress.isDisposed) return;
      if (isTurnChoice && isOwnTurn) playLog.act(actor, performance.now() - startedAt);
      playLog.time(performance.now() - lapAt);
      lapAt = performance.now();
      if (!action) continue;

      if (action.type === 'move' && isTurnChoice) playLog.end();
      const events = game.apply(action);
      save();
      playLog.put();
      messages.hideCoachTip();
      await present(events);
      progress.openShop?.render();
      if (lesson) {
        lessonEvents.push(...events);
        if (await finishLesson(lessonEvents)) return;
      }
    }
    if (progress.isDisposed) return;
    playLog.over();
    deleteSave(slot);
    onOver(game);
  }

  function dispose() {
    progress.isDisposed = true;
    hush();
    emotes.close();
    waits.skip();
    waits.dispose();
    progress.openShop?.close();
    progress.cancelInput?.();
    floatLayer.innerHTML = '';
    panel.innerHTML = '';
    hud.root.hidden = true;
    hud.root.innerHTML = '';
    stage.dispose();
  }

  return {
    game,
    stage,
    hud,
    mapData,
    run,
    dispose,
    // 出来事を1つずつ見せるために、画面を巡回する道具が使う
    present,
    // tools/machitore/pace.mjs が渡す配列。出来事ごとに [種類, プレイヤー, かかった時間（秒）] を足す
    set trace(list) {
      trace = list;
    },
  };
}
