// せっていの画面。音、進む速さ、画質などの設定と、速さの計測・遊びの記録・記録を消すボタン
import { settings } from '../../save/settings.js';
import { store } from '../../save/storage.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import { changeVolume, graphicsRow, paceRows, saveOption, tuneRow, voiceRow, volumeRows } from '../settings-rows.js';
import { showPlayLog } from './play-log-view.js';
import { confirmDelete, handleClicks, optionRow, showScreen, topBar } from './screen-base.js';
import { showSpeedMenu } from './speed-result.js';

const GUIDE_CHOICES = [
  ['auto', 'おまかせ'],
  ['on', '出す'],
  ['off', '出さない'],
];

// 「きろく」を消すときに消す、store の項目。設定（settings）と音量は残す
const RECORD_KEYS = [
  'zukan',
  'quiz',
  'save',
  'save2',
  'save3',
  'setup',
  'seen',
  'train',
  'zmap',
  'ztab',
  'rec',
  'medals',
  'mine',
  'feat',
  'tix',
  'trips',
  'real',
  'watch',
  'speed',
];

function optionsHTML(current) {
  // guide の初めの値は false。まだ選んでいないので「おまかせ」と同じに見せる
  const guide = current.guide === false ? 'auto' : current.guide;
  const rows = [
    volumeRows(),
    paceRows(current),
    optionRow(
      '道あんない',
      segmentButtons('guide', GUIDE_CHOICES, guide),
      'もくてきちに 近づく 道に ⭐を 出す（おまかせ：1・2年だけ）',
    ),
    voiceRow(current),
    tuneRow(current),
    graphicsRow(current),
    optionRow(
      'はやさ しらべ',
      '<button class="btn" data-spd>しらべる</button>',
      'この きかいで 絵が なめらかに うごくか、10びょうで はかる',
    ),
    optionRow(
      '{遊|あそ}びの ようす',
      '<button class="btn" data-wat>見る</button>',
      'おうちの 人へ：どこで まよったか、何を 読んだか',
    ),
    optionRow(
      'きろく',
      '<button class="btn" data-del>{消|け}す</button>',
      'ずかん・メダル・せいせき・つづき・しおり・「本当に 行った！」・じぶんの えきを {消|け}す',
    ),
  ].join('');
  return `${topBar('⚙️ せってい')}<div class="box" style="max-width:36em;width:100%">${rows}</div>`;
}

function deleteRecords(button) {
  if (!confirmDelete(button)) return;
  RECORD_KEYS.forEach(store.del);
  button.textContent = 'けしました';
  button.disabled = true;
}

export function showOptions(go) {
  const screen = showScreen(optionsHTML(settings()), 'solid');
  onSegment(screen, (key, value) => {
    const isVolume = changeVolume(key, value);
    if (!isVolume) saveOption(key, value);
  });
  handleClicks(screen, {
    '[data-go]': () => go('title'),
    '[data-spd]': () => showSpeedMenu(go),
    '[data-wat]': () => showPlayLog(),
    '[data-del]': deleteRecords,
  });
}
