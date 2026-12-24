// 対戦中のメニュー。設定のほかに、残りの長さと、人と CPU の入れかえができる
import { CONFIG } from '../../config.js';
import { settings } from '../../save/settings.js';
import { $$, faceImage, sheet } from '../dom.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import {
  changeVolume,
  graphicsRow,
  guideRow,
  optionRow,
  paceRows,
  saveOption,
  tuneRow,
  voiceRow,
  volumeRows,
} from '../settings-rows.js';
import { waitForChoice } from './common.js';

// 終わりの年は、いまの年より前にはできない
function yearsRow({ year, opts }) {
  const choices = [...new Set([year, ...CONFIG.years, opts.years])]
    .filter((years) => years >= year)
    .sort((a, b) => a - b)
    .map((years) => [years, `${years}年`]);
  return optionRow('長さ', '', segmentButtons('years', choices, opts.years));
}

const PLAYER_KEY = 'who'; // プレイヤーの行の data-seg は、これに番号を付けたもの
const PLAYER_OPTIONS = [
  ['me', '人'],
  ['cpu', 'CPU'],
];
function playerRow(player) {
  const buttons = segmentButtons(`${PLAYER_KEY}${player.i}`, PLAYER_OPTIONS, player.human ? 'me' : 'cpu');
  return `<div class="opt"><span class="who">${faceImage(player.char)} ${player.name}</span>${buttons}</div>`;
}

function menuHTML(state) {
  const current = settings();
  return [
    '<h2 class="ctr">メニュー</h2>',
    volumeRows(),
    paceRows(current),
    guideRow(current),
    voiceRow(current),
    tuneRow(current),
    graphicsRow(current),
    '<h3>とちゅうで かえる</h3>',
    yearsRow(state),
    ...state.players.map(playerRow),
    '<div class="row"><button class="btn" data-q>タイトルへ もどる<small class="b">じどうで ほぞん ずみ</small></button>',
    '<button class="btn red" data-x data-snd="back">つづける</button></div>',
  ].join('');
}

// 変えたことは、すぐに保存して on〜 で知らせる。onPlayer には番号と、人になったかを渡す。
// 「タイトルへ もどる」なら 'quit'、「つづける」なら null を返す
export function menuPanel(root, game, { onSpeed, onPlayer, onYears, onTune, onGfx } = {}) {
  const { state } = game;
  const panel = sheet(root, menuHTML(state));

  function changePlayer(key, value) {
    const playerIndex = Number(key.slice(PLAYER_KEY.length));
    const isHuman = value === 'me';
    const hasOtherHuman = state.players.some((player) => player.human && player.i !== playerIndex);
    if (isHuman || hasOtherHuman) {
      onPlayer?.(playerIndex, isHuman);
      return;
    }
    // 人が1人もいなくなる変更は受けつけず、印を元に戻す
    $$(`[data-seg="${key}"] button`, panel.el).forEach((button) =>
      button.classList.toggle('on', button.dataset.v === 'me'),
    );
  }

  onSegment(panel.el, (key, value) => {
    if (changeVolume(key, value)) return;
    if (key === 'years') {
      onYears?.(Number(value));
      return;
    }
    if (key.startsWith(PLAYER_KEY)) {
      changePlayer(key, value);
      return;
    }
    saveOption(key, value);
    if (key === 'tune') onTune?.();
    if (key === 'gfx') onGfx?.();
    if (['pace', 'cpu', 'scene'].includes(key)) onSpeed?.();
  });
  return waitForChoice(panel, '[data-q]', () => 'quit');
}
