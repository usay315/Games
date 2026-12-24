// 自由研究ノート。表紙、旅のしおり、白地図、たしかめる紙を1さつにまとめて、一度に印刷する
// ゲームで聞いた話を写すだけで終わらないように、本や地図で本当かを調べて書く欄を付ける
import { STORY_KINDS } from '../../rules/shop-stories.js';
import { recentTrips } from '../../save/trips.js';
import { $ } from '../dom.js';
import { MAP_ICONS, mapName } from '../map-names.js';
import { mapPaths, loadMapShape } from '../map-svg.js';
import { handleClicks, loadMapData, optionRow } from '../screens/screen-base.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import { blankMapSheet } from './blank-map.js';
import { GAME_NAME, openPrintView } from './print-view.js';
import { heardStory, travelersOf } from './trip-data.js';
import { tripSheet } from './trip-sheet.js';

const MAPS = ['japan', 'world'];

const pageFooter = (page, pageCount) => `<div class="pF">${GAME_NAME}　／　${page}／${pageCount}ページ</div>`;
const writingLines = (count) => '<i></i>'.repeat(count);

// ---------- 旅の記録のまとめ ----------
// trips で通った県や国をぬった地図。n はその数、all は地図にある全部の数
export function visitedMap(mapData, geo, trips) {
  const { full, path, dots } = mapPaths(mapData, geo);
  const areaColors = Object.fromEntries(
    mapData.areas.map((area) => [area.id, mapData.regions.find((region) => region.id === area.region).color]),
  );
  const passed = new Set(trips.flatMap((trip) => travelersOf(trip).flatMap((player) => player.a)));
  const shapes = (path + dots).replace(/data-a="([^"]+)"/g, (_, areaId) =>
    passed.has(areaId) ? `fill="${areaColors[areaId]}"` : '',
  );
  const line = `stroke="#a9a28c" stroke-width="${full[2] * 0.0014}" stroke-linejoin="round"`;
  return {
    n: mapData.areas.filter((area) => passed.has(area.id)).length,
    all: mapData.areas.length,
    svg: `<svg viewBox="${full.join(' ')}" role="img" aria-label="通った ところの 地図"><g ${line} fill="#fff">${shapes}</g></svg>`,
  };
}

// たしかめる紙に載せる話を選ぶ。種類もまちもちがう話、まちがちがう話、残りの順に、新しく聞いたものから取る
export function questionSeeds(trips, mapDataById, limit = 4) {
  const heard = trips.flatMap((trip) =>
    travelersOf(trip)
      .flatMap((player) => player.y)
      .map((shopKey) => ({ id: `${trip.map}|${shopKey}`, story: heardStory(mapDataById[trip.map], shopKey) }))
      .filter(({ story }) => story),
  );
  const newestFirst = [...new Map(heard.map(({ id, story }) => [id, story])).values()].reverse();
  const kinds = new Set();
  const towns = new Set();
  const conditions = [
    (story) => !kinds.has(story.kind) && !towns.has(story.town),
    (story) => !towns.has(story.town),
    () => true,
  ];
  const chosen = [];
  for (const isWanted of conditions) {
    for (const story of newestFirst) {
      if (chosen.length >= limit || chosen.includes(story) || !isWanted(story)) continue;
      kinds.add(story.kind);
      towns.add(story.town);
      chosen.push(story);
    }
  }
  return chosen;
}

// ---------- 紙 ----------
function visitedMapBox(map, visited) {
  const areaKind = map === 'world' ? '国' : '{都道府県|とどうふけん}';
  return `<div class="${map === 'world' ? 'w' : ''}">${visited.svg}<b>${mapName(map)}：${visited.n}／${visited.all}の ${areaKind}を {通|とお}った</b></div>`;
}

function totalsText(trips) {
  const players = trips.flatMap(travelersOf);
  const sumOf = (field) => players.reduce((sum, player) => sum + player[field], 0);
  return [
    `📔 ${trips.length}回の {旅|たび}を 合わせて`,
    `🚉 まち ${sumOf('v')}`,
    `🛤️ ${sumOf('km').toLocaleString('ja-JP')}km`,
    `❓ クイズ ${sumOf('q')}{問|もん} せいかい`,
    `🏪 お店 ${sumOf('sn')}こ`,
  ].join('　');
}

function coverPage({ trips, blankMaps, mapDataById, shapesById, pageCount }) {
  const tripMaps = [...new Set(trips.map((trip) => trip.map))];
  const visitedMaps = tripMaps.map((map) => {
    const tripsOnMap = trips.filter((trip) => trip.map === map);
    return visitedMapBox(map, visitedMap(mapDataById[map], shapesById[map], tripsOnMap));
  });
  const place = tripMaps.length > 1 ? '日本と {世界|せかい}' : mapName(tripMaps[0]);
  const contents = [
    ...trips.map((trip) => `📔 ${mapName(trip.map)}の {旅|たび}（${trip.d}）`),
    ...blankMaps.map((map) => `🗺️ ${mapName(map)}の 白{地図|ちず}`),
    '🔎 たしかめよう・まとめ',
  ].map((title, i) => `<p><span>${title}</span><em>${i + 2}</em></p>`);
  return [
    `<div class="paper pC"><div class="pCt"><small>{自由研究|じゆうけんきゅう} ノート</small><h1>ゲームの {旅|たび}で 見つけた<br>${place}の まち</h1></div>`,
    '<div class="pCn"><span>学校 <u></u></span><span><u class="s"></u>年 <u class="s"></u>組</span><span>名前 <u></u></span><span>作った 日 <u></u></span></div>',
    `<div class="pCm">${visitedMaps.join('')}</div>`,
    `<p class="pCs">${totalsText(trips)}</p>`,
    `<div class="pCw"><b>しらべようと 思った わけ</b>${writingLines(3)}</div>`,
    `<div class="pCc"><b>もくじ</b>${contents.join('')}</div>${pageFooter(1, pageCount)}</div>`,
  ].join('\n');
}

function storiesToCheck(stories) {
  if (!stories.length) {
    return '<p class="pT">まちの お店で「なぜ ここ？」を おすと、しらべる たねに なる 話が 聞けるよ。</p>';
  }
  const rows = stories.map(({ kind, townName, icon, name, text }) => {
    const [kindIcon] = STORY_KINDS[kind];
    return `<div><b>${kindIcon} ${townName}の「${icon}${name}」</b><p>${text}</p><p class="ck">□ 本当だった　□ 少し ちがった　□ まだ わからない　／　見た もの：<u></u></p></div>`;
  });
  return `<p class="pT">ゲームで 聞いた 話は 本当かな？ 本や {地図帳|ちずちょう}、まちの ホームページで たしかめよう。</p><div class="pEs">${rows.join('')}</div>`;
}

function checkPage(stories, pageCount) {
  // [見出し, 書く欄の行の数]。欄の幅も行の数に合わせる
  const questions = [
    ['わかった こと', 3],
    ['なぜだと 思う？', 3],
    ['もっと しらべたい こと', 2],
  ].map(([title, lineCount]) => `<div style="flex:${lineCount}"><b>${title}</b>${writingLines(lineCount)}</div>`);
  return [
    '<div class="paper pE"><div class="pH"><h1>🔎 たしかめよう・まとめ</h1><span>月　　日<br>名前 <u></u></span></div>',
    storiesToCheck(stories),
    `<div class="pEw">${questions.join('')}</div>`,
    `<div class="pEb"><b>しらべるのに {使|つか}った もの</b><p>本の 名前・ページ／ホームページの 名前・見た 日／聞いた 人</p>${writingLines(3)}</div>${pageFooter(pageCount, pageCount)}</div>`,
  ].join('\n');
}

// しおりと白地図の紙の、いちばん下の文（.pF）の後ろにページの番号を足す
const addPageNumber = (paperHTML, page, pageCount) =>
  paperHTML.replace(
    /(<div class="pF">[^<]*)<\/div>(\s*<\/div>)$/,
    (_, footer, end) => `${footer}　／　${page}／${pageCount}ページ</div>${end}`,
  );

// 1さつ分の紙の HTML を、順に並べて返す
// mapDataById と shapesById は、地図の id ごとの地図のデータと形。maps は入れる白地図
export function notebookPages(trips, mapDataById, shapesById, { maps = [] } = {}) {
  const pageCount = trips.length + maps.length + 2;
  const papers = [
    ...trips.map((trip) => tripSheet(mapDataById[trip.map], shapesById[trip.map], trip)),
    ...maps.map((map) => blankMapSheet(mapDataById[map], shapesById[map])),
  ];
  return [
    coverPage({ trips, blankMaps: maps, mapDataById, shapesById, pageCount }),
    ...papers.map((paper, i) => addPageNumber(paper, i + 2, pageCount)),
    checkPage(questionSeeds(trips, mapDataById), pageCount),
  ];
}

// ---------- 画面 ----------
const BLANK_MAP_SETS = { no: [], japan: ['japan'], world: ['world'], both: MAPS };

// 最初は、行った地図の白地図を入れる
function defaultBlankMaps(trips) {
  const hasJapan = trips.some((trip) => trip.map === 'japan');
  const hasWorld = trips.some((trip) => trip.map === 'world');
  if (hasJapan && hasWorld) return 'both';
  return hasWorld ? 'world' : 'japan';
}

function tripChoice(trip, index) {
  const monthAndDay = trip.d.replace(/^\d+\//, '');
  return `<button data-p="${index}" class="on" aria-pressed="true">${MAP_ICONS[trip.map]} ${monthAndDay}</button>`;
}

async function loadMaps() {
  const mapData = await Promise.all(MAPS.map(loadMapData));
  const shapes = await Promise.all(MAPS.map(loadMapShape));
  const byId = (list) => Object.fromEntries(MAPS.map((map, i) => [map, list[i]]));
  return { mapDataById: byId(mapData), shapesById: byId(shapes) };
}

export async function openNotebook() {
  const trips = recentTrips();
  const isIncluded = trips.map(() => true);
  let blankMaps = defaultBlankMaps(trips);
  const { mapDataById, shapesById } = await loadMaps();

  const blankMapChoices = [
    ['no', 'なし'],
    ['japan', '日本'],
    ['world', '{世界|せかい}'],
    ['both', 'どちらも'],
  ];
  const controls = [
    optionRow('入れる しおり', `<div class="seg" data-pick>${trips.map(tripChoice).join('')}</div>`),
    optionRow('白{地図|ちず}', segmentButtons('map', blankMapChoices, blankMaps)),
  ].join('');
  const view = openPrintView(
    '📚 {自由研究|じゆうけんきゅう} ノート',
    () => {
      const includedTrips = trips.filter((_, i) => isIncluded[i]);
      return notebookPages(includedTrips, mapDataById, shapesById, { maps: BLANK_MAP_SETS[blankMaps] }).join('');
    },
    `<div class="box shiT">${controls}</div>`,
  );
  onSegment(view.screen, (_, value) => {
    blankMaps = value;
    view.redraw();
  });
  // しおりの出し入れ。最後の1つは外せない
  handleClicks($('[data-pick]', view.screen), {
    '[data-p]': (button) => {
      const index = Number(button.dataset.p);
      const includedCount = isIncluded.filter(Boolean).length;
      if (isIncluded[index] && includedCount < 2) return;
      isIncluded[index] = !isIncluded[index];
      button.classList.toggle('on', isIncluded[index]);
      button.setAttribute('aria-pressed', isIncluded[index]);
      view.redraw();
    },
  });
}
