// タイトルの画面。どの画面へ行くかは navigator.js の go に任せる
import { medals } from '../../save/medals.js';
import { savedGames } from '../../save/saves.js';
import { tickets } from '../../save/tickets.js';
import { zukan } from '../../save/zukan.js';
import { playBgm } from '../../sound/sound.js';
import { pickSavedGame, savedGameName } from './saved-games.js';
import { handleClicks, showScreen } from './screen-base.js';
import { LOGO } from './title-logo.js';

const CREDIT =
  '地図：Natural Earth　{国旗|こっき}：flag-icons　文字：Dela Gothic One・Mochiy Pop One・M PLUS Rounded 1c';

const countBadge = (count) => (count ? `<small>${count}</small>` : '');

function menuButtons({ isFirstTime }) {
  const townCount = Object.keys(zukan().towns).length;
  const medalCount = Object.keys(medals()).length;
  const medalBadge = medalCount ? `<small class="md">🏅${medalCount}</small>` : '';
  return [
    `<button class="btn" data-go="zukan">📔 ずかん ${countBadge(townCount)}${medalBadge}</button>`,
    '<button class="btn" data-go="myTown">🏠 じぶんの えき</button>',
    `<button class="btn" data-go="tickets">🎫 きっぷ ${countBadge(tickets().n)}</button>`,
    '<button class="btn" data-go="quizTraining">❓ クイズとっくん</button>',
    `<button class="btn${isFirstTime ? ' sun' : ''}" data-go="lesson">🔰 れんしゅう<small> 3分</small></button>`,
    '<button class="btn" data-go="howToPlay">📘 あそびかた</button>',
    '<button class="btn" data-go="settings">⚙️ せってい</button>',
  ].join('');
}

export function showTitle(go) {
  const saves = savedGames().filter(Boolean);
  const isFirstTime = !zukan().plays && !saves.length;
  const resumeButton = saves.length ? '<button class="btn sun big" data-go="resume">📖 つづきから</button>' : '';
  const resumeNote = saves.length
    ? `<p class="cap">つづき：${saves.map((saved) => savedGameName(saved.s)).join('　／　')}</p>`
    : '';
  const mainRow = `<div class="tRow"><button class="btn red big pulse" data-go="mapSelect">🚂 あそぶ</button>${resumeButton}</div>`;
  const menuRow = `<div class="tRow">${menuButtons({ isFirstTime })}</div>`;
  const screen = showScreen(
    `<div style="height:.5em"></div><div class="mid">${LOGO}${mainRow}${resumeNote}${menuRow}</div><p class="cap">${CREDIT}</p>`,
    'title',
  );

  const resume = () => {
    if (saves.length === 1) go('resume', saves[0].slot);
    else pickSavedGame({ title: '📖 どの つづき？', onPick: (saved) => go('resume', saved.slot) });
  };
  handleClicks(screen, {
    '[data-go="resume"]': resume,
    '[data-go]': (button) => go(button.dataset.go),
  });
  playBgm('menu');
}
