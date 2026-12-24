// 白地図の紙。県や国に番号を付け、下に名前を書く欄を並べる。答えを入れた紙も作れる
// 世界の全体だけは、国が小さすぎて番号が入らないので、上下2段の地図だけにする
import { nameWithKana } from '../dom.js';
import { boundsOf, createPlotter, isInRegionView } from '../flat-map.js';
import { mapName } from '../map-names.js';
import { mapPaths, loadMapShape } from '../map-svg.js';
import { optionRow } from '../screens/screen-base.js';
import { onSegment, segmentButtons } from '../segment-buttons.js';
import { GAME_NAME, openPrintView } from './print-view.js';

// 紙の上の長さ（ミリ）
const MAP_WIDTH_MM = 190;
const BODY_HEIGHT_MM = 220; // 地図と名前の欄を合わせた高さ

// 日本の全体は、本州と、沖縄の島々を分けてかく。横は、mapPaths の k で縮めた値
const mainIslandsView = (scaleX) => [128.2 * scaleX, -45.7, 18.2 * scaleX, 15.7];
const okinawaView = (scaleX) => [122.6 * scaleX, -30.1, 9 * scaleX, 6.3];
const OKINAWA_HEIGHT_MM = 46;

// 世界の全体は、東半分と西半分を上下に並べる。[viewBox, 高さ（ミリ）]
const WORLD_HALVES = [
  [[-26, -72, 178, 112], 116],
  [[112, -72, 218, 126], 112],
];

// 名前の欄の列の数と、1行の高さ（ミリ）
function answerLayout(areaCount) {
  let columns = 2;
  if (areaCount > 14) columns = 3;
  if (areaCount > 30) columns = 4;
  return { columns, rows: Math.ceil(areaCount / columns), rowHeight: areaCount > 30 ? 6 : 8 };
}

// いちばん大きい島の重心。面積と重心は、輪の頂点から求める（符号付き面積の公式）
function centerOfLargestIsland(polygons) {
  let largest = null;
  for (const [ring] of polygons) {
    let doubleArea = 0;
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[i + 1];
      const cross = x1 * y2 - x2 * y1;
      doubleArea += cross;
      sumX += (x1 + x2) * cross;
      sumY += (y1 + y2) * cross;
    }
    const size = Math.abs(doubleArea);
    if (size < 1e-9) continue; // つぶれた形
    if (!largest || size > largest.size) {
      largest = { size, lon: sumX / (3 * doubleArea), lat: sumY / (3 * doubleArea) };
    }
  }
  return largest;
}

// 番号を置く位置。形のない小さい国と、中心がまちから遠すぎるロシアは、最初のまちの位置に置く
function labelPoint(mapData, geo, area, toPoint) {
  const polygons = area.id === 'russia' ? null : geo.areas[area.geo];
  const center = polygons && centerOfLargestIsland(polygons);
  if (center) return toPoint(center);
  const town = mapData.towns.find((entry) => entry.area === area.id);
  return town && toPoint(town);
}

function numberLabel(point, number, fontSize) {
  if (!point) return '';
  const [x, y] = point;
  const position = `x="${x.toFixed(2)}" y="${(y + fontSize * 0.36).toFixed(2)}"`;
  const outline = `stroke="#fff" stroke-width="${fontSize * 0.28}" paint-order="stroke" stroke-linejoin="round"`;
  return `<text ${position} font-size="${fontSize.toFixed(3)}" text-anchor="middle" fill="#14213a" ${outline}>${number}</text>`;
}

// 紙に合う大きさの地図を1つかく。view は映す範囲（viewBox）、maxHeight は高さの上限（ミリ）
function mapSVG({ shapes, points, hasNumbers }, view, maxHeight) {
  const [, , width, height] = view;
  const mm = Math.max(width / MAP_WIDTH_MM, height / maxHeight); // 1ミリに当たる、地図の上の長さ
  const fontSize = mm * (points.length > 30 ? 2.5 : 3.1);
  const labels = hasNumbers ? points.map((point, i) => numberLabel(point, i + 1, fontSize)).join('') : '';
  const viewBox = view.map((value) => value.toFixed(2)).join(' ');
  return [
    `<svg viewBox="${viewBox}" style="height:calc(var(--mm) * ${Math.min(maxHeight, height / mm).toFixed(1)})" role="img" aria-label="白地図">`,
    `<g stroke="#6d6a5f" stroke-width="${mm * 0.28}" stroke-linejoin="round" fill="#fff">${shapes}</g>${labels}</svg>`,
  ].join('');
}

function regionView(mapData, areas, points, toPoint) {
  const areaIds = new Set(areas.map((area) => area.id));
  const townPoints = mapData.towns.filter((town) => areaIds.has(town.area) && isInRegionView(town)).map(toPoint);
  const margin = mapData.id === 'world' ? 9 : 0.9;
  return boundsOf([...townPoints, ...points.filter(Boolean)], margin);
}

function answerColumns(areas, { columns, rows, rowHeight }, hasAnswers) {
  const cells = areas.map((area, i) => `<li><b>${i + 1}</b><span>${hasAnswers ? nameWithKana(area) : ''}</span></li>`);
  return `<ol class="pN" style="--n:${columns};--r:${rows};--h:${rowHeight}">${cells.join('')}</ol>`;
}

function taskText(isWorld, hasNumbers) {
  if (!hasNumbers) return '通った 国や 知って いる 国に 色を ぬろう。海の 名前も 書けるかな？';
  const areaKind = isWorld ? '国' : '{都道府県|とどうふけん}';
  return `${areaKind}の 名前を {番号|ばんごう}の ところに 書こう。通った ところに 色を ぬろう。`;
}

// 1枚の紙の HTML。regionId が空なら地図の全体
export function blankMapSheet(mapData, geo, regionId = '', hasAnswers = false) {
  const isWorld = mapData.id === 'world';
  const { path, dots, k: scaleX } = mapPaths(mapData, geo);
  const toPoint = createPlotter(mapData.id, scaleX);
  const region = mapData.regions.find(({ id }) => id === regionId);
  const areas = mapData.areas.filter((area) => !regionId || area.region === regionId);
  const areaIds = new Set(areas.map((area) => area.id));
  const hasNumbers = !isWorld || !!regionId;
  const points = areas.map((area) => labelPoint(mapData, geo, area, toPoint));
  // ほかの地方は灰色にする
  const shapes = (path + dots).replace(/data-a="([^"]+)"/g, (_, id) => (areaIds.has(id) ? '' : 'fill="#ecebe6"'));
  const layout = answerLayout(areas.length);
  const mapHeight = BODY_HEIGHT_MM - layout.rows * layout.rowHeight;
  const content = { shapes, points, hasNumbers };

  let maps;
  if (regionId) {
    maps = mapSVG(content, regionView(mapData, areas, points, toPoint), mapHeight);
  } else if (isWorld) {
    maps = WORLD_HALVES.map(([view, height]) => mapSVG(content, view, height)).join('');
  } else {
    const okinawa = mapSVG(content, okinawaView(scaleX), OKINAWA_HEIGHT_MM);
    maps = `<div class="pI">${mapSVG(content, mainIslandsView(scaleX), mapHeight)}<div>${okinawa}</div></div>`;
  }
  const title = `${mapName(mapData.id)}の 白{地図|ちず}${region ? `（${region.name}）` : ''}${hasAnswers ? '　答え' : ''}`;
  return [
    `<div class="paper pB"><div class="pH"><h1>🗺️ ${title}</h1><span>月　　日<br>名前 <u></u></span></div>`,
    `<p class="pT">${taskText(isWorld, hasNumbers)}</p>${maps}`,
    hasNumbers ? answerColumns(areas, layout, hasAnswers) : '',
    `<div class="pF">${GAME_NAME}</div></div>`,
  ].join('');
}

export async function openBlankMap(mapData) {
  const geo = await loadMapShape(mapData.id);
  const choice = { part: '', ans: 'no' };
  const parts = [['', 'ぜんぶ'], ...mapData.regions.map(({ id, name }) => [id, name])];
  const answers = [
    ['no', 'なし'],
    ['yes', '答えも 出す'],
  ];
  const controls = [
    optionRow('はんい', segmentButtons('part', parts, choice.part)),
    optionRow('答え', segmentButtons('ans', answers, choice.ans)),
  ].join('');
  const view = openPrintView(
    '🗺️ 白{地図|ちず}の 紙',
    () => blankMapSheet(mapData, geo, choice.part, choice.ans === 'yes'),
    `<div class="box shiT">${controls}</div>`,
  );
  onSegment(view.screen, (key, value) => {
    choice[key] = value;
    view.redraw();
  });
}
