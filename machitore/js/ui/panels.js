// 移した先の中継ぎ。使う側の import を直したら、このファイルを消す
import { landmarkPanel as openLandmarkPanel } from './panels/landmark.js';
import { quizPanel as openQuizPanel } from './panels/quiz.js';

// 移した先では、使っていなかった mapData を引数から外した
export const landmarkPanel = (root, game, mapData, ...rest) => openLandmarkPanel(root, game, ...rest);
export const quizPanel = (root, game, mapData, ...rest) => openQuizPanel(root, game, ...rest);

export { loadMapShape } from './map-svg.js';
export { PEST_INFO, seasonNote } from './texts.js';
export { segmentButtons, onSegment } from './segment-buttons.js';
export {
  SPEED_OPTIONS,
  CPU_SPEED_RATE,
  paceRows,
  saveOption as savePace,
  volumeRows,
  changeVolume,
  voiceRow,
  tuneRow,
  graphicsRow,
} from './settings-rows.js';
export { airportPanel } from './panels/airport.js';
export { goalPanel } from './panels/goal.js';
export { itemsPanel, discardPanel, capsulePanel } from './panels/items.js';
export { landmarkCard } from './panels/landmark.js';
export { lessonEndPanel } from './panels/lesson-end.js';
export { menuPanel } from './panels/menu.js';
export { jankenPanel, jankenResultPanel, cupResultPanel, duelPanel, givePanel } from './panels/party.js';
export { playerPanel } from './panels/player.js';
export { settlePanel, rankPanel, rankRows, teamBar } from './panels/settle.js';
export { townPanel } from './panels/town.js';
