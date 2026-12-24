// とちゅうでやめた遊び（つづき）の名前と、1つを選ばせる一覧
import { faceImage } from '../dom.js';
import { savedGames } from '../../save/profile.js';
import { mapName } from '../map-names.js';
import { handleClicks, openPopup } from './screen-base.js';

export const savedGameName = (state) =>
  `${mapName(state.map)}${state.regions ? '（ちほう）' : ''}・${state.year}年目 ${state.month}月`;

function savedGameButton(saved) {
  if (!saved) return '';
  const { slot, s: state } = saved;
  const faces = state.players.map((player) => faceImage(player.char)).join('');
  const date = state.savedAt ? new Date(state.savedAt).toLocaleDateString('ja-JP') : '';
  return `<button class="sv" data-s="${slot}"><b>${savedGameName(state)}</b><span>${faces}</span><small>${date}　${state.opts.years}年の たび</small></button>`;
}

// つづきを1つ選ばせる。選ぶと onPick({ slot, s }) を呼ぶ
export function pickSavedGame({ title, note = '', onPick }) {
  const list = savedGames().map(savedGameButton).join('');
  const popup = openPopup(
    `<h2 class="ctr">${title}</h2>${note}<div class="svL">${list}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
  );
  handleClicks(popup.el, {
    '[data-s]': (button) => {
      popup.close();
      onPick(savedGames()[Number(button.dataset.s)]);
    },
  });
}
