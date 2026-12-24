// ずかんのタブで共通に使う部分。集めた数、地方ごとの並び、くわしい説明のシート
import { $, sheet } from '../dom.js';

export const UNKNOWN = '？？？'; // まだ集めていないものの名前

// 集めた数と全部の数。kind は collected の項目名、idOf は1つの要素からキーの id を取りだす関数
export const countCollected = ({ collected, keyOf }, list, kind, idOf) => [
  list.filter((entry) => collected[kind][keyOf(idOf(entry))]).length,
  list.length,
];

// 地方ごとに見出しを付けて並べる。1つも入らない地方は出さない
export function groupByRegion(mapData, list, { regionOf, cell, className = 'zkGrid' }) {
  const sections = mapData.regions.map((region) => {
    const members = list.filter((entry) => regionOf(entry) === region.id);
    if (!members.length) return '';
    return `<h3><span class="badge" style="background:${region.color}">${region.name}</span></h3><div class="${className}">${members.map(cell).join('')}</div>`;
  });
  return sections.join('');
}

// くわしい説明のシート。外側か「とじる」を押すと閉じる
export function openDetail(html, className = '') {
  const detail = sheet(
    $('#panel'),
    `${html}<div class="row"><button class="btn" data-snd="back">とじる</button></div>`,
    { cls: className },
  );
  const closeButton = detail.el.lastElementChild.firstElementChild;
  detail.veil.onclick = detail.close;
  closeButton.onclick = detail.close;
  return detail;
}

// まだ行っていないまちのヒント。howTo は、どうすれば集まるか
export const townHint = (town, icon, howTo) =>
  `<h2 class="ctr">${icon} ${UNKNOWN}</h2><p class="ctr">ヒント：${town.hint}</p><p class="ctr sub">${howTo}</p>`;
