// 遊びの記録を見せるシート。保護者向けに、迷った所や読んだ話の数と、こうするとよいという目安を並べる
import { advise, minutes, playLogs, playLogText } from '../../play/play-log.js';
import { MAP_ICONS, mapName } from '../map-names.js';
import { copyText, handleClicks, openPopup } from './screen-base.js';

const TITLE = '<h2 class="ctr">👀 {遊|あそ}びの ようす</h2>';
const CLOSE_BUTTON = '<button class="btn" data-x data-snd="back">とじる</button>';

// 記録が2つ以上あるときの、日づけのボタン
function logTabs(logs, chosenIndex) {
  if (logs.length < 2) return '';
  const buttons = logs.map((log, i) => {
    const monthAndDay = log.d.replace(/^\d+\//, '');
    return `<button data-i="${i}" class="${i === chosenIndex ? 'on' : ''}">${MAP_ICONS[log.map]} ${monthAndDay}</button>`;
  });
  return `<div class="wtC">${buttons.join('')}</div>`;
}

const adviceRow = ({ ok, icon, name, val, todo }) =>
  `<div class="${ok ? 'ok' : 'do'}"><i>${icon}</i><b>${name}</b><span>${val}</span>${ok ? '<em>✓</em>' : `<small>👉 ${todo}</small>`}</div>`;

function adviceTip(advice) {
  if (!advice.length) return '';
  const hasTodo = advice.some((row) => !row.ok);
  const summary = hasTodo
    ? '👉は、こう すると よく なるかも、という {目安|めやす}です。'
    : 'この まま つづけて だいじょうぶ そうです。';
  return `<p class="tip">${summary}数より、お子さんの ようすを 大切に して ください。</p>`;
}

export function showPlayLog(index = 0) {
  const logs = playLogs();
  const log = logs[index];
  if (!log) {
    openPopup(
      `${TITLE}<p class="ctr">まだ ないよ。いちど {遊|あそ}ぶと、ここに 出るよ。</p><div class="row">${CLOSE_BUTTON}</div>`,
    );
    return;
  }
  const advice = advise(log);
  const summary = `${mapName(log.map)}・${log.years}年・${minutes(log)}分${log.over ? '' : '（とちゅう）'}`;
  const rows = advice.map(adviceRow).join('') || '<p class="ctr">人が {遊|あそ}んで いない 回だよ。</p>';
  const popup = openPopup(
    [
      `${TITLE}${logTabs(logs, index)}`,
      `<p class="ctr sub">${summary}。この きかいの 中だけの きろくです</p>`,
      `<div class="wtL">${rows}</div>${adviceTip(advice)}`,
      `<div class="row"><button class="btn sun" data-cp>この {数字|すうじ}を コピー</button>${CLOSE_BUTTON}</div>`,
    ].join(''),
    'wtP',
  );
  handleClicks(popup.el, {
    '[data-cp]': (button) => copyText(button, playLogText(log)),
    '[data-i]': (button) => {
      popup.close();
      showPlayLog(Number(button.dataset.i));
    },
  });
}
