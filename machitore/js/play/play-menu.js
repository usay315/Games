// 遊びの途中のメニュー。設定のほかに、遊ぶ長さと、だれが人でだれが CPU かを変えられる
import { menuPanel } from '../ui/panels/menu.js';

// これらの局面では画面の答えを待っているので、人と CPU が入れかわっても待ちなおさない
const KEEPS_WAITING = ['quiz', 'cup', 'janken'];

export function createPlayMenu(context, onQuit) {
  const { game, state, stage, hud, panel, progress, speedControl, music, isPanelOpen, save } = context;

  function changeYears(years) {
    game.setYears(years);
    hud.calendar();
    save();
  }

  // 人と CPU を入れかえる。いま手番のプレイヤーなら、手番の続きから入れかわる
  function changeHuman(playerIndex, isHuman) {
    game.setHuman(playerIndex, isHuman);
    hud.players();
    save();
    if (playerIndex !== state.turn || !progress.restartAction || KEEPS_WAITING.includes(state.phase)) return;
    progress.openShop?.close();
    progress.openShop = null;
    stage.shift();
    speedControl.switchTo(isHuman);
    progress.restartAction();
  }

  async function open() {
    if (isPanelOpen()) return;
    const result = await menuPanel(panel, game, {
      onSpeed: speedControl.refresh,
      onTune: music.play,
      onGfx: stage.setGraphics,
      onYears: changeYears,
      onPlayer: changeHuman,
    });
    if (result === 'quit') {
      save();
      onQuit();
    }
  }

  return { open };
}
