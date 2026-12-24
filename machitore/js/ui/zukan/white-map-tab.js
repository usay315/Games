// ずかんの「白地図」のタブ。通った県や国に色が付く。地方のボタンで、その地方を大きく映す
import { realVisitDate } from '../../save/real-visits.js';
import { $, $$, nameWithKana, ruby } from '../dom.js';
import { boundsOf, createPlotter, isInRegionView } from '../flat-map.js';
import { openBlankMap } from '../print/blank-map.js';
import { UNKNOWN } from './zukan-parts.js';

const LINE_WIDTH = 0.0016; // 境の線の太さ。映している幅に対する割合
const GOLD_DOT_RADIUS = 0.0075; // 本当に行ったまちの印。映している幅に対する割合

// 色は、日本の地図と世界の地図で分ける
const LAND = {
  japan: { line: '#9a9480', fill: '#fff' },
  world: { line: '#c9c2ad', fill: '#efeadb' },
};

// 県や国の形。通った所は地方の色、まだの所は白
function areaShapes({ mapData, flatMap, areas, hasPassedArea }) {
  const colorOf = Object.fromEntries(mapData.regions.map((region) => [region.id, region.color]));
  return (flatMap.path + flatMap.dots).replace(/data-a="([^"]+)"/g, (attribute, areaId) => {
    const color = hasPassedArea(areaId) ? colorOf[areas[areaId].region] : '#ffffff';
    return `${attribute} fill="${color}"`;
  });
}

function goldDots({ map, mapData, flatMap }) {
  const toPoint = createPlotter(map, flatMap.k);
  const radius = flatMap.full[2] * GOLD_DOT_RADIUS;
  return mapData.towns
    .filter((town) => realVisitDate(map, town.id))
    .map((town) => {
      const [x, y] = toPoint(town);
      return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${radius}"/>`;
    })
    .join('');
}

function mapSVG(context) {
  const { map, flatMap } = context;
  const { line, fill } = LAND[map];
  const lineWidth = flatMap.full[2] * LINE_WIDTH;
  return [
    `<svg viewBox="${flatMap.full.join(' ')}" role="img" aria-label="白地図">`,
    `<g stroke="${line}" stroke-width="${lineWidth}" stroke-linejoin="round" fill="${fill}">${areaShapes(context)}</g>`,
    `<g fill="#ffc21f" stroke="#7a4b00" stroke-width="${lineWidth}" pointer-events="none">${goldDots(context)}</g></svg>`,
  ].join('');
}

function regionButton({ mapData, hasPassedArea }, region) {
  const regionAreas = mapData.areas.filter((area) => area.region === region.id);
  const passedCount = regionAreas.filter((area) => hasPassedArea(area.id)).length;
  const completeMark = passedCount === regionAreas.length ? ' 🎉' : '';
  const label = `🔍 ${region.name} ${passedCount}／${regionAreas.length}${completeMark}`;
  return `<button class="btn" data-zm="${region.id}" style="background:${region.color}">${label}</button>`;
}

function whiteMapBody(context) {
  const isWorld = context.map === 'world';
  const areaKind = isWorld ? '国' : '{都道府県|とどうふけん}';
  const regionButtons = context.mapData.regions.map((region) => regionButton(context, region)).join('');
  return [
    `<p class="sub">{通|とお}った ${areaKind}に 色が つくよ。ぜんぶ ぬれるかな？</p>`,
    `<div class="wMap ${isWorld ? 'w' : ''}">${mapSVG(context)}</div><p class="ctr wI">地図を タップ</p>`,
    '<div class="row"><button class="btn sun" data-blank>🖨️ 白{地図|ちず}の 紙を {印刷|いんさつ}</button></div>',
    `<div class="wR">${regionButtons}</div>`,
  ].join('');
}

// その地方のまちが全部入る viewBox
function regionViewBox({ map, mapData, areas, flatMap }, regionId) {
  const points = mapData.towns
    .filter((town) => areas[town.area].region === regionId && isInRegionView(town))
    .map(createPlotter(map, flatMap.k));
  const margin = map === 'world' ? 7 : 0.9;
  return boundsOf(points, margin)
    .map((value) => value.toFixed(2))
    .join(' ');
}

// 地方のボタンを押すと大きく映し、同じボタンをもう一度押すと全体に戻す
function toggleRegionZoom(context, button) {
  const svg = $('.wMap svg', context.screen);
  const wasChosen = button.classList.contains('on');
  for (const chosen of $$('.wR .on', context.screen)) chosen.classList.remove('on');
  svg.dataset.full ||= svg.getAttribute('viewBox');
  let viewBox = svg.dataset.full;
  if (!wasChosen) {
    button.classList.add('on');
    viewBox = regionViewBox(context, button.dataset.zm);
  }
  const [, , width] = viewBox.split(' ');
  svg.setAttribute('viewBox', viewBox);
  $('g', svg).setAttribute('stroke-width', Number(width) * LINE_WIDTH);
}

// 押した県や国を目立たせ、名前と名物を下に出す。まだ通っていない所はヒントだけ
function showAreaInfo({ screen, areas, hasPassedArea }, shape) {
  const area = areas[shape.dataset.a];
  for (const chosen of $$('.wMap .on', screen)) chosen.classList.remove('on');
  shape.classList.add('on');
  shape.parentNode.append(shape); // 太くした線が隣に隠れないように、いちばん上へ動かす
  const famous = area.famous.map(({ icon, name }) => `${icon} ${name}`);
  $('.wI', screen).innerHTML = hasPassedArea(area.id)
    ? `<b>${nameWithKana(area)}</b>　${ruby(famous.slice(0, 3).join('・'))}`
    : ruby(`<b>${UNKNOWN}</b>　ヒント：${famous[0]}で {有名|ゆうめい}`);
}

export const whiteMapTab = {
  id: 'white',
  label: '🗺️ 白{地図|ちず}',
  count: ({ mapData, hasPassedArea }) => [
    mapData.areas.filter((area) => hasPassedArea(area.id)).length,
    mapData.areas.length,
  ],
  body: whiteMapBody,
  clicks: (context) => ({
    '[data-zm]': (button) => toggleRegionZoom(context, button),
    '[data-blank]': () => openBlankMap(context.mapData),
    '.wMap [data-a]': (shape) => showAreaInfo(context, shape),
  }),
};
