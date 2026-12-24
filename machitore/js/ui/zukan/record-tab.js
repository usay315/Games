// ずかんの「きろく」のタブ。遊んだ回数、最高記録、よく行ったまち、旅のしおり、最近の遊び
import { formatMoney } from '../../config.js';
import { quizLog } from '../../save/quiz-log.js';
import { records } from '../../save/records.js';
import { recentTrips } from '../../save/trips.js';
import { nameWithKana } from '../dom.js';
import { mapName, mapNameWithIcon } from '../map-names.js';
import { openNotebook } from '../print/study-note.js';
import { knownFace } from '../print/trip-data.js';
import { openTripSheet } from '../print/trip-sheet.js';
import { loadMapData } from '../screens/screen-base.js';

const FAVORITE_COUNT = 5;

// 1回の遊びでいちばん多かった数。[絵, 名前, 単位]
const TOP_RECORDS = {
  arrived: ['🚩', 'もくてきちに {着|つ}いた', '回'],
  shops: ['🏪', 'もって いた お店', 'こ'],
  towns: ['📍', '行った まち', 'の まち'],
  quiz: ['❓', 'クイズ せいかい', '{問|もん}'],
  friends: ['🐾', 'いっしょの なかま', 'しゅるい'],
  km: ['🛤️', '{旅|たび}した きょり', 'km'],
  areas: ['🗾', '通った {県|けん}や 国', 'こ'],
  ms: ['📌', 'よりみち ミッション', 'こ'],
};

function playCounts({ plays, wins }) {
  return [
    `<div class="facts3"><div><small>{遊|あそ}んだ 回数</small><b>${plays}回</b></div>`,
    `<div><small>1{位|い}に なった</small><b>${wins}回</b></div>`,
    `<div><small>クイズ せいかい</small><b>${quizLog().ok}{問|もん}</b></div></div>`,
  ].join('');
}

// best の鍵は「japan:3」のように、地図と遊ぶ年数をつないだもの
function bestWorths({ best }) {
  const rows = Object.entries(best).map(([key, record]) => {
    const [map, years] = key.split(':');
    return `<div>${knownFace(record.char)}<b>${formatMoney(record.w)}</b><small>${mapName(map)}・${years}年　${record.name}　${record.d}</small></div>`;
  });
  const list = rows.length
    ? `<div class="recL">${rows.join('')}</div>`
    : '<p class="sub">さいごまで {遊|あそ}ぶと ここに のこるよ。</p>';
  return `<h3>🏆 さいこうの そうしさん</h3>${list}`;
}

function topRecords({ top }) {
  const rows = Object.entries(TOP_RECORDS).map(([key, [icon, name, unit]]) => {
    const record = top[key];
    const value = record ? `${record.v}${unit}` : 'まだ';
    const holder = record ? `　${record.name}` : '';
    return `<div class="${record ? '' : 'no'}"><i>${icon}</i><b>${value}</b><small>${name}${holder}</small></div>`;
  });
  return `<h3>⭐ 1回の いちばん</h3><div class="recL">${rows.join('')}</div>`;
}

function favoriteTowns({ map, towns, collected }) {
  const rows = Object.entries(collected.towns)
    .sort(([, a], [, b]) => b - a)
    .filter(([key]) => key.startsWith(`${map}:`))
    .slice(0, FAVORITE_COUNT)
    .map(([key, visitCount]) => ({ town: towns[key.split(':')[1]], visitCount }))
    .filter(({ town }) => town)
    .map(({ town, visitCount }) => `<div><i>📍</i><b>${nameWithKana(town)}</b><small>${visitCount}回</small></div>`);
  if (!rows.length) return '';
  return `<h3>💗 よく 行った まち（${mapName(map)}）</h3><div class="recL">${rows.join('')}</div>`;
}

function tripButton(trip, index) {
  const faces = trip.p.map((player) => knownFace(player.c)).join('');
  const note = `${trip.d}　${trip.years}年の {旅|たび}`;
  return `<button class="sv" data-trip="${index}"><b>📔 ${mapName(trip.map)}の {旅|たび}</b><span>${faces}</span><small>${note}</small></button>`;
}

function tripSheets() {
  const trips = recentTrips();
  if (!trips.length) return '';
  const notebookButton =
    '<button class="btn sun" data-note>📚 {自由研究|じゆうけんきゅう} ノートを 作る<small class="b">しおりと 白{地図|ちず}を、ひょうし つきの 1さつに</small></button>';
  return [
    '<h3>🖨️ {旅|たび}の しおり</h3><p class="sub">さいきんの 5回。A4の 紙に {印刷|いんさつ} できるよ</p>',
    `<div class="svL">${trips.map(tripButton).join('')}</div><div class="row">${notebookButton}</div>`,
  ].join('');
}

function logRow(play) {
  const teamResult = play.coop ? `　🤝 ${play.ok ? 'めあて たっせい！' : 'あと 少し'}` : '';
  const title = `${play.d}　${mapNameWithIcon(play.map)}${play.part ? '（ちほう）' : ''}・${play.years}年${teamResult}`;
  const ranks = play.rank.map(
    (player, i) =>
      `<span class="${player.h ? 'me' : ''}">${i + 1}{位|い} ${knownFace(player.c)}${formatMoney(player.w)}</span>`,
  );
  return `<div><small>${title}</small><div>${ranks.join('')}</div></div>`;
}

function recentPlays({ log }) {
  if (!log.length) return '';
  return `<h3>📜 さいきんの たび</h3><div class="logL">${log.map(logRow).join('')}</div>`;
}

export const recordTab = {
  id: 'rec',
  label: '📜 きろく',
  hidesMapButtons: true,
  body: (context) => {
    const saved = records();
    return [
      playCounts(context.collected),
      bestWorths(saved),
      topRecords(saved),
      favoriteTowns(context),
      tripSheets(),
      recentPlays(saved),
    ].join('');
  },
  clicks: () => ({
    '[data-trip]': async (button) => {
      const trip = recentTrips()[Number(button.dataset.trip)];
      openTripSheet(await loadMapData(trip.map), trip);
    },
    '[data-note]': () => openNotebook(),
  }),
};
