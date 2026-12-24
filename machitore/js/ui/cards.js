// 出来事を知らせるカード。土地だけの出来事、まちのなかま、三大めぐり、年のニュース、天気予報、おみくじ、月の絵
// 〜Body はカードの中身の HTML を返す。{漢字|かな} のままなので、card() か ruby() を通して画面に出す
import { CONFIG, CATEGORY_NAME, CATEGORY_ICON, formatMoney } from '../config.js';
import { PLAYER_COLORS } from '../characters.js';
import { FORTUNES } from '../rules/happenings.js';
import { $, ruby, faceImage, htmlToElement, sheet } from './dom.js';
import { monthArt, MONTH_EVENT } from './month-art.js';
import { placeName, regionName, friendPowerText, WEATHER } from './texts.js';

// ---------- カードを出す ----------
export function card(root, body, cls = '') {
  $('.mPop', root)?.remove();
  return sheet(root, `<div class="evC">${ruby(body)}</div>`, { veil: false, cls: `cp evs ${cls}` });
}

// 月の絵を右上に小さく出す。ms ミリ秒たつと、ひとりでに消える
const FADE_MS = 400;
export function monthPop(root, month, note, ms = 2600) {
  $('.mPop', root)?.remove();
  const noteHTML = note ? `<small>${ruby(note)}</small>` : '';
  const element = htmlToElement(
    `<div class="mPop">${monthArt(month)}<div><b>${month}月</b> ${ruby(MONTH_EVENT[month])}${noteHTML}</div></div>`,
  );
  root.append(element);
  setTimeout(() => element.classList.add('out'), ms);
  setTimeout(() => element.remove(), ms + FADE_MS);
}

// ---------- カードの中身 ----------
// 左に絵、右に小見出し、見出し、本文を置く。stamp は絵に重ねるハンコ
function eventBody({ icon, stamp = '', label = '', title, content, cls = '' }) {
  const labelHTML = label ? `<small class="evT">${label}</small>` : '';
  return `<div class="ev${cls}"><div class="evI"><i>${icon}</i>${stamp}</div><div>${labelHTML}<h2>${title}</h2>${content}</div></div>`;
}

// 土地だけの出来事。inSeason は、もらえる物が2倍になる月か
export function localBody(event, area, { hot: inSeason = false, stamp = '' } = {}) {
  const season = inSeason ? ' <b class="hot">今が {旬|しゅん}！ 2{倍|ばい}</b>' : '';
  return eventBody({
    icon: event.icon,
    stamp,
    label: `📍 ${placeName(area)}だけの {出来事|できごと}${season}`,
    title: event.name,
    content: `<p>${event.text}</p>`,
  });
}

const FRIEND_KIND = { animal: '{動物|どうぶつ}', master: '名人', person: '{歴史|れきし}の 人' };
export const friendBody = (friend, town, { stamp = '' } = {}) =>
  eventBody({
    cls: ' fr',
    icon: friend.icon,
    stamp,
    label: `🐾 ${placeName(town)}の なかま（${FRIEND_KIND[friend.kind]}）`,
    title: friend.name,
    content: `<p>${friend.text}</p><p class="pw">✨ ${friendPowerText(friend.pw)}</p>`,
  });

// visited は、三大めぐりの3つのうち、もう行ったまちの id
export function trioBody(trio, towns, visited) {
  const spots = trio.towns.map((townId, i) => {
    const isVisited = visited.includes(townId);
    const town = towns[townId] ? placeName(towns[townId]) : '';
    return `<div class="${isVisited ? 'on' : ''}"><i>${isVisited ? '✓' : i + 1}</i><b>${trio.spots[i]}</b><small>${town}</small></div>`;
  });
  return `<div class="trio"><small class="evT">${trio.icon} 三大めぐり</small><h2>${trio.name}</h2><div class="tri">${spots.join('')}</div><p>${trio.text}</p></div>`;
}

// 年のニュースの [印, 見出し, 本文]。news は state.news か、ニュースの出来事
export function newsInfo(news, board) {
  switch (news.id) {
    case 'boom': {
      const category = CATEGORY_NAME[news.cat];
      return [
        CATEGORY_ICON[news.cat],
        `${category} ブーム！`,
        `この 1年、${category}の もうけが ${CONFIG.news.boom}{倍|ばい}`,
      ];
    }
    case 'expo': {
      const town = `<b>${placeName(board.towns[news.town])}</b>`;
      return ['🎪', 'はくらん会が ひらかれる！', `${town}へ 行くと、お金と カプセルが もらえる（1人 1回）`];
    }
    case 'newtrain':
      return ['🚄', '新がた {列車|れっしゃ} デビュー！', 'みんな 3か月の 間、さいころが 2こに なる'];
    case 'quizcup':
      return ['🎓', 'クイズ大会の 年', 'クイズの マスで もらえる お金が 2{倍|ばい}'];
    case 'capfes':
      return ['🎊', 'カプセル まつりの 年', 'カプセルの マスで 2こ もらえる'];
    case 'stars':
      return ['🌠', 'ながれ星の 年', '3か月ごとに 星が 5つ おちて くる。ひろうと お金に なる'];
    case 'sale':
      return ['🏷️', 'お店の 大売り出し', 'この 1年、お店の ねだんが 1わり引き'];
    case 'bumper':
      return ['🌾', '大{豊作|ほうさく}の 年', '「しゅうかく」で もらえる お金が 2{倍|ばい}'];
    default:
      throw new Error(`知らないニュース：${news.id}`);
  }
}
export function newsBody(news, board) {
  const [icon, title, text] = newsInfo(news, board);
  const event = eventBody({ icon, title, content: `<p>${text}</p>` });
  return `<div class="news"><div class="newsH">📰 ${news.year}年目の ニュース</div>${event}</div>`;
}

// 天気予報。odds は10回のうち何回来るか。ask は、そなえるかどうかを聞く時に足す文
export function warnBody(forecast, mapData, { ask = '' } = {}) {
  const { odds } = forecast;
  const [icon, name] = WEATHER[forecast.kind];
  const marks = Array.from({ length: 10 }, (_, i) => (i < odds ? `<i class="on">${icon}</i>` : '<i class="">☀️</i>'));
  return eventBody({
    icon,
    label: '📡 天気よほう',
    title: `${forecast.m}月に ${regionName(mapData, forecast.region)}へ ${name}？`,
    content: [
      `<div class="odds" aria-label="10回に ${odds}回">${marks.join('')}</div>`,
      `<p>10回の うち <b class="ngT">${odds}回</b>は 来る 天気。お店が ある 人は、<b>そなえる</b>か えらぼう。${ask}</p>`,
    ].join(''),
  });
}

// お正月のおみくじ。rows はプレイヤーごとの結果で、p は番号、k は FORTUNES の何番目か、d はもらえるお金
export function omikujiBody(state, rows) {
  const results = rows.map((row, i) => {
    const fortune = FORTUNES[row.k][0].replace('吉', '{吉|きち}');
    const bonus = row.k === 0 ? '<br>💊 つき' : '';
    return [
      `<div style="--c:${PLAYER_COLORS[row.p]};--d:${i * 0.35}s">${faceImage(state.players[row.p].char)}`,
      `<b class="k${row.k}">${fortune}</b><small>＋${formatMoney(row.d)}${bonus}</small></div>`,
    ].join('');
  });
  return `<div class="omi"><h2>⛩️ お正月の おみくじ</h2><div class="omiR">${results.join('')}</div></div>`;
}

// 移した先の中継ぎ。使う側の import を直したら消す
export {
  placeName as areaName,
  placeName as townName,
  regionName,
  friendPowerText,
  LOCAL_EFFECT_TEXT,
  WEATHER,
  missionText,
  missionIcon,
  missionLine,
} from './texts.js';
export { yearPanel } from './panels/year.js';
