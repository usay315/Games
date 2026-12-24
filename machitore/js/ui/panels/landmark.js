// ランドマークの記念写真
import { withoutKana } from '../../kana.js';
import { landmarkPhotoUrl, nameWithKana, ruby, sheet } from '../dom.js';
import { CLOSE_ROW, makeClosable } from './common.js';

export const findLandmark = (mapData, townId) => (mapData.landmarks || []).find((mark) => mark.town === townId);

// 写真と説明。ずかんでも使う
export const landmarkCard = (landmark, town, area, { stamp = '' } = {}) =>
  [
    `<div class="lmCard"><div class="ph"><img src="${landmarkPhotoUrl(landmark.town)}" alt="${withoutKana(landmark.name)}の 絵">${stamp}</div>`,
    `<h2>${ruby(landmark.name)}</h2><p class="pl2">📍 ${nameWithKana(area)}・${nameWithKana(town)}</p><p>${ruby(landmark.fact)}</p></div>`,
  ].join('');

// auto なら「とじる」を付けず、出した側が閉じる。first は初めて見た時のハンコ
export function landmarkPanel(root, { board }, landmark, { auto = false, first = false } = {}) {
  const town = board.towns[landmark.town];
  const card = landmarkCard(landmark, town, board.areas[town.area], {
    stamp: first ? '<span class="stamp">パシャ！<br>ゲット</span>' : '',
  });
  if (auto) return sheet(root, card, { veil: false, cls: 'lm' });
  return makeClosable(sheet(root, card + CLOSE_ROW, { cls: 'lm' }));
}
