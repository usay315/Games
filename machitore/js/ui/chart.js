// 総資産の移り変わりの折れ線グラフ（SVG）
import { formatMoney } from '../config.js';
import { PLAYER_COLORS } from '../characters.js';

const MARGIN = { left: 86, right: 26, top: 16, bottom: 30 };
const LABEL_COLOR = '#6b7690';

// 目盛りの間かく。10、20、50 のような切りのいい数にして、横の線を3〜6本に収める
function gridStep(range) {
  const base = 10 ** Math.floor(Math.log10(range));
  if (range / base > 5) return base * 2;
  if (range / base < 2.5) return base / 2;
  return base;
}

function gridValues(min, max) {
  const step = gridStep(max - min);
  const values = [];
  for (let value = Math.ceil(min / step) * step; value <= max; value += step) values.push(value);
  return values;
}

// history はプレイヤーごとの、年の区切りの総資産（万円）の配列。先頭は始めた時の値
export function worthChart(history, { w: width = 640, h: height = 230 } = {}) {
  const all = history.flat();
  // 目盛りの幅が0にならないように、0と100はいつも範囲に入れる
  const max = Math.max(...all, 100);
  const min = Math.min(...all, 0);
  const pointCount = Math.max(...history.map((values) => values.length));
  const toX = (i) => MARGIN.left + ((width - MARGIN.left - MARGIN.right) * i) / Math.max(1, pointCount - 1);
  const toY = (value) => MARGIN.top + (height - MARGIN.top - MARGIN.bottom) * (1 - (value - min) / (max - min));

  const gridLine = (value) => {
    const y = toY(value);
    return [
      `<line x1="${MARGIN.left}" x2="${width - 18}" y1="${y}" y2="${y}" stroke="#e8dfc6"/>`,
      `<text x="${MARGIN.left - 8}" y="${y + 4}" font-size="13" text-anchor="end" fill="${LABEL_COLOR}">${formatMoney(value, false)}</text>`,
    ].join('');
  };
  const yearLabel = (_, i) =>
    `<text x="${toX(i)}" y="${height - 9}" font-size="13" text-anchor="middle" fill="${LABEL_COLOR}">${i ? `${i}年目` : 'はじめ'}</text>`;
  const playerLine = (values, playerIndex) => {
    const color = PLAYER_COLORS[playerIndex];
    const points = values.map((value, i) => `${toX(i)},${toY(value)}`).join(' ');
    const dots = values.map(
      (value, i) => `<circle cx="${toX(i)}" cy="${toY(value)}" r="5" fill="#fff" stroke="${color}" stroke-width="3"/>`,
    );
    return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${dots.join('')}`;
  };

  return [
    `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="そうしさんの うつりかわり">`,
    ...gridValues(min, max).map(gridLine),
    ...Array.from({ length: pointCount }, yearLabel),
    ...history.map(playerLine),
    '</svg>',
  ].join('');
}
