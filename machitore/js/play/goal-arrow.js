// 行き先を選ぶ間、目的地が画面の外にあるときに、その方向を示す矢印
import { htmlToElement } from '../ui/dom.js';

// 矢印を置く範囲の、画面の端からの余白（px）。縦は上の表示と下のボタンの分だけ広い
const MARGIN_X = 60;
const MARGIN_Y = 170;

export function createGoalArrow({ canvas, game, stage, floatLayer, speedControl }) {
  const { state } = game;
  const arrow = htmlToElement('<div class="dirArrow" hidden><i></i></div>');
  floatLayer.append(arrow);

  const isNeeded = () =>
    state.phase === 'move' && state.players[state.turn].human && game.goalKnown() && !speedControl.isWatching();

  function update() {
    const goalPoint = isNeeded() ? stage.project(state.goal, 1) : null;
    arrow.hidden = !goalPoint || goalPoint.on;
    if (arrow.hidden) return;
    const halfWidth = canvas.clientWidth / 2;
    const halfHeight = canvas.clientHeight / 2;
    let dx = goalPoint.x - halfWidth;
    let dy = goalPoint.y - halfHeight;
    if (goalPoint.back) {
      // カメラの後ろにある点は、投影すると上下左右が逆になる
      dx = -dx;
      dy = -dy;
    }
    const scale = Math.min(
      (halfWidth - MARGIN_X) / Math.max(1, Math.abs(dx)),
      (halfHeight - MARGIN_Y) / Math.max(1, Math.abs(dy)),
    );
    arrow.style.left = `${halfWidth + dx * scale}px`;
    arrow.style.top = `${halfHeight + dy * scale}px`;
    arrow.firstElementChild.innerHTML = `🚩 あと${game.distance(state.goal, state.players[state.turn].at)}`;
  }

  return { update };
}
