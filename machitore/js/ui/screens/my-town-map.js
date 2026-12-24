// じぶんの えきの場所を選ぶ地図。押した所の県や国を調べて、town の area・lon・lat に入れる
// 1回目に押すと、その県や国を大きく映す。大きくしてからは、押した所へずらせる
import { $, $$, mapPaths, ruby } from '../dom.js';
import { areaName } from '../cards.js';
import { createPlotter } from '../flat-map.js';
import { handleClicks } from './screen-base.js';

const AREA_COLOR = '#8fd07a';
const CHOSEN_COLOR = '#ffd23f';
const NEAR_RANGE = 0.02; // 県や国の外を押したとき、いちばん近い所を選ぶ距離。映している幅に対する割合
const SMALL_AREA_OFFSET = 0.12; // 近い所を選んだときに、もとからあるまちからずらす角度（度）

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

// 画面に入れる html と、画面に出したあとに呼ぶ attach を返す
export function createTownMap(mapData, geo, town) {
  const { full, path, k: scaleX } = mapPaths(mapData, geo);
  const toPoint = createPlotter(mapData.id, scaleX);
  const [, , fullWidth, fullHeight] = full;
  let view = [...full];
  const isWholeMap = () => view[2] === fullWidth;
  const pathOf = (svg, areaId) => $(`path[data-a="${areaId}"]`, svg);

  function draw(screen) {
    const svg = $('.mMap svg', screen);
    const unit = view[2] / 100;
    svg.setAttribute('viewBox', view.join(' '));
    $('g', svg).setAttribute('stroke-width', unit * 0.25);
    for (const areaPath of $$('path[data-a]', svg)) {
      areaPath.setAttribute('fill', areaPath.dataset.a === town.area ? CHOSEN_COLOR : AREA_COLOR);
    }
    $('.pin', screen).innerHTML = town.area ? pinSVG(...toPoint(town), unit) : '';
    $('[data-out]', screen).hidden = isWholeMap();
    const area = mapData.areas.find(({ id }) => id === town.area);
    $('#mWhere').innerHTML = area
      ? ruby(`<b>${areaName(area)}</b>に 作るよ${isWholeMap() ? '' : '。タップで 少し ずらせる'}`)
      : 'まずは 大きな 地図を タップしてね';
  }

  // どの県や国にも当たらないときに、近くの小さい県や国を探す。地図の全体を映しているときだけ
  function nearestArea(svg, point) {
    if (!isWholeMap()) return null;
    const [nearest] = $$('path[data-a]', svg)
      .map((areaPath) => {
        const box = areaPath.getBBox();
        const dx = Math.max(box.x - point.x, 0, point.x - box.x - box.width);
        const dy = Math.max(box.y - point.y, 0, point.y - box.y - box.height);
        return { id: areaPath.dataset.a, distance: Math.hypot(dx, dy) };
      })
      .sort((a, b) => a.distance - b.distance);
    if (nearest.distance > view[2] * NEAR_RANGE) return null;
    return mapData.areas.find(({ id }) => id === nearest.id);
  }

  function placeTown(area, lon, lat) {
    town.area = area.id;
    town.lon = roundDegree(lon);
    town.lat = roundDegree(lat);
  }

  function zoomToTown(svg) {
    const box = pathOf(svg, town.area).getBBox();
    const minWidth = mapData.id === 'world' ? 22 : 3;
    const width = Math.max(box.width * 1.5, minWidth);
    const height = Math.max(box.height * 1.5, (width * fullHeight) / fullWidth);
    const viewWidth = Math.min(fullWidth * 0.7, Math.max(width, (height * fullWidth) / fullHeight));
    const viewHeight = (viewWidth * fullHeight) / fullWidth;
    const [x, y] = toPoint(town);
    view = [x - viewWidth / 2, y - viewHeight / 2, viewWidth, viewHeight];
  }

  function choosePlace(svg, event) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const unwrapped = point.x / scaleX;
    const lon = unwrapped > 180 ? unwrapped - 360 : unwrapped;
    const lat = -point.y;
    const area = areaAt(mapData, geo, lon, lat);
    if (area) {
      placeTown(area, lon, lat);
    } else {
      const near = nearestArea(svg, point);
      if (!near) return false;
      const neighbor = mapData.towns.find((t) => t.area === near.id);
      placeTown(near, neighbor.lon + SMALL_AREA_OFFSET, neighbor.lat + SMALL_AREA_OFFSET);
    }
    if (isWholeMap()) zoomToTown(svg);
    return true;
  }

  return {
    html: `<div class="mMap"><svg role="img" aria-label="地図"><g fill="${AREA_COLOR}" stroke="#fff">${path}</g><g class="pin" fill="#ff4d5a" stroke="#fff"></g></svg><button class="btn" data-out hidden>🔍 ぜんぶ</button></div><p class="ctr" id="mWhere"></p>`,
    attach(screen) {
      const svg = $('.mMap svg', screen);
      svg.addEventListener('click', (event) => {
        if (choosePlace(svg, event)) draw(screen);
      });
      handleClicks(screen, {
        '[data-out]': () => {
          view = [...full];
          draw(screen);
        },
      });
      draw(screen);
    },
  };
}
