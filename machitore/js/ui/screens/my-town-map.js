// じぶんのえきの場所を選ぶ地図。押した所の県や国を調べて、town の area・lon・lat に入れる
// 1回目に押すと、その県や国を大きく映す。大きくしてからは、押した所へずらせる
import { $, $$, ruby } from '../dom.js';
import { createPlotter } from '../flat-map.js';
import { mapPaths } from '../map-svg.js';
import { placeName } from '../texts.js';
import { handleClicks } from './screen-base.js';

const AREA_COLOR = '#8fd07a';
const CHOSEN_COLOR = '#ffd23f';
const NEAR_RANGE = 0.02; // 県や国の外を押したとき、いちばん近い所を選ぶ距離。映している幅に対する割合
const SMALL_AREA_OFFSET = 0.12; // 近い所を選んだときに、もとからあるまちからずらす角度（度）
const AREA_MARGIN = 1.5; // 大きく映すときの広さ。選んだ県や国の大きさに対する割合
const MIN_ZOOMED_WIDTH = { japan: 3, world: 22 }; // 大きく映すときの、いちばんせまい幅
const MAX_ZOOMED_WIDTH = 0.7; // 大きく映すときの、いちばん広い幅。地図の全体に対する割合

// 点が輪の中にあるか。点から右へのばした線が、輪の辺と奇数回交わるなら中
function isInsideRing(x, y, ring) {
  let isInside = false;
  let [previousX, previousY] = ring.at(-1);
  for (const [cornerX, cornerY] of ring) {
    const isAcross = cornerY > y !== previousY > y;
    if (isAcross && x < ((previousX - cornerX) * (y - cornerY)) / (previousY - cornerY) + cornerX) {
      isInside = !isInside;
    }
    previousX = cornerX;
    previousY = cornerY;
  }
  return isInside;
}

function areaAt(mapData, geo, lon, lat) {
  const contains = (area) => (geo.areas[area.geo] || []).some(([outline]) => isInsideRing(lon, lat, outline));
  return mapData.areas.find(contains) || null;
}

const roundDegree = (degree) => Number(degree.toFixed(3));

// 先が下を向いた印。unit は、映している幅の100分の1
function pinSVG(x, y, unit) {
  const point = `<path d="M${x} ${y}l${-unit * 2} ${-unit * 4}h${unit * 4}Z" stroke-width="0"/>`;
  const head = `<circle cx="${x}" cy="${y - unit * 5}" r="${unit * 3}" stroke-width="${unit * 0.6}"/>`;
  return point + head;
}

// どの県や国にも当たらないときに、maxDistance までの近さにある県や国を探す。島や小さい国を押しやすくするため
function nearestArea(mapData, svg, point, maxDistance) {
  const [nearest] = $$('path[data-a]', svg)
    .map((areaPath) => {
      const box = areaPath.getBBox();
      const dx = Math.max(box.x - point.x, 0, point.x - box.x - box.width);
      const dy = Math.max(box.y - point.y, 0, point.y - box.y - box.height);
      return { id: areaPath.dataset.a, distance: Math.hypot(dx, dy) };
    })
    .sort((a, b) => a.distance - b.distance);
  if (nearest.distance > maxDistance) return null;
  return mapData.areas.find(({ id }) => id === nearest.id);
}

// 押した所の県や国と、えきを置く位置。どこにも当たらなければ null。nearDistance が 0 なら、近い所は探さない
function placeAt(mapData, geo, svg, point, { scaleX, nearDistance }) {
  const unwrapped = point.x / scaleX;
  const lon = unwrapped > 180 ? unwrapped - 360 : unwrapped;
  const lat = -point.y;
  const area = areaAt(mapData, geo, lon, lat);
  if (area) return { area: area.id, lon, lat };
  const near = nearDistance ? nearestArea(mapData, svg, point, nearDistance) : null;
  if (!near) return null;
  const neighbor = mapData.towns.find((town) => town.area === near.id);
  return { area: near.id, lon: neighbor.lon + SMALL_AREA_OFFSET, lat: neighbor.lat + SMALL_AREA_OFFSET };
}

// [x, y] を真ん中にして、box の県や国が入る大きさの viewBox。縦と横の比は、地図の全体と同じ
function zoomedView([x, y], box, [fullWidth, fullHeight], minWidth) {
  const width = Math.max(box.width * AREA_MARGIN, minWidth);
  const height = Math.max(box.height * AREA_MARGIN, (width * fullHeight) / fullWidth);
  const viewWidth = Math.min(fullWidth * MAX_ZOOMED_WIDTH, Math.max(width, (height * fullWidth) / fullHeight));
  const viewHeight = (viewWidth * fullHeight) / fullWidth;
  return [x - viewWidth / 2, y - viewHeight / 2, viewWidth, viewHeight];
}

const townMapHTML = (path) =>
  [
    `<div class="mMap"><svg role="img" aria-label="地図"><g fill="${AREA_COLOR}" stroke="#fff">${path}</g>`,
    '<g class="pin" fill="#ff4d5a" stroke="#fff"></g></svg>',
    '<button class="btn" data-out hidden>🔍 ぜんぶ</button></div><p class="ctr" id="mWhere"></p>',
  ].join('');

function drawTownMap(screen, { mapData, town, view, isWholeMap, toPoint }) {
  const svg = $('.mMap svg', screen);
  const unit = view[2] / 100;
  svg.setAttribute('viewBox', view.join(' '));
  $('g', svg).setAttribute('stroke-width', unit * 0.25);
  for (const areaPath of $$('path[data-a]', svg)) {
    areaPath.setAttribute('fill', areaPath.dataset.a === town.area ? CHOSEN_COLOR : AREA_COLOR);
  }
  $('.pin', screen).innerHTML = town.area ? pinSVG(...toPoint(town), unit) : '';
  $('[data-out]', screen).hidden = isWholeMap;
  const area = mapData.areas.find(({ id }) => id === town.area);
  $('#mWhere').innerHTML = area
    ? ruby(`<b>${placeName(area)}</b>に 作るよ${isWholeMap ? '' : '。タップで 少し ずらせる'}`)
    : 'まずは 大きな 地図を タップしてね';
}

// 画面に入れる html と、画面に出したあとに呼ぶ attach を返す
export function createTownMap(mapData, geo, town) {
  const { full, path, k: scaleX } = mapPaths(mapData, geo);
  const toPoint = createPlotter(mapData.id, scaleX);
  const [, , ...fullSize] = full;
  let view = [...full];
  const isWholeMap = () => view[2] === full[2];

  function attach(screen) {
    const svg = $('.mMap svg', screen);
    const draw = () => drawTownMap(screen, { mapData, town, view, isWholeMap: isWholeMap(), toPoint });
    const zoomToTown = () => {
      const box = $(`path[data-a="${town.area}"]`, svg).getBBox();
      view = zoomedView(toPoint(town), box, fullSize, MIN_ZOOMED_WIDTH[mapData.id]);
    };
    svg.addEventListener('click', (event) => {
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const nearDistance = isWholeMap() ? view[2] * NEAR_RANGE : 0;
      const place = placeAt(mapData, geo, svg, point, { scaleX, nearDistance });
      if (!place) return;
      town.area = place.area;
      town.lon = roundDegree(place.lon);
      town.lat = roundDegree(place.lat);
      if (isWholeMap()) zoomToTown();
      draw();
    });
    handleClicks(screen, {
      '[data-out]': () => {
        view = [...full];
        draw();
      },
    });
    draw();
  }
  return { html: townMapHTML(path), attach };
}
