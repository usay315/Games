// 旅のしおりの地図。通った県や国の色、プレイヤーごとの道、着いたもくてきちの番号をかく
import { PLAYER_COLORS } from '../../characters.js';
import { trailLines } from '../../rules/trail.js';
import { createPlotter } from '../flat-map.js';
import { mapPaths } from '../map-svg.js';
import { travelersOf } from './trip-data.js';

const MAP_WIDTH_MM = 190; // 紙の上での地図の幅

const indexById = (list) => Object.fromEntries(list.map((entry) => [entry.id, entry]));

function areaShapes(mapData, { path, dots }, trip) {
  const areas = indexById(mapData.areas);
  const regions = indexById(mapData.regions);
  const passed = new Set(travelersOf(trip).flatMap((player) => player.a));
  return (
    (path + dots)
      .replace(/data-a="([^"]+)"/g, (_, areaId) =>
        passed.has(areaId)
          ? `fill="${regions[areas[areaId].region].color}" fill-opacity="0.38"`
          : 'fill="#fff" fill-opacity="1"',
      )
      // data-a のない形は、ゲームに出てこない国
      .replace(/<path {2}/g, '<path fill="#f1eee4" ')
  );
}

// 通った道。空と海の道は点線にする。人は濃く、CPU はうすくかく
function trails({ mapData, trip, towns, toPoint, mm }) {
  const pairKey = (a, b) => [a, b].sort().join();
  const dashedPairs = new Set(
    mapData.links.filter(([, , kind]) => kind === 'air' || kind === 'ship').map(([a, b]) => pairKey(a, b)),
  );
  const isDashed = (a, b) => dashedPairs.has(pairKey(a, b));
  const worldWidth = mapData.id === 'world' ? 360 : 0; // 地図の端で折り返す幅（度）。日本では折り返さない
  return trip.p
    .map((player, i) => {
      // 同じ道を通った線が重ならないように、少しずつずらす
      const offset = (i - (trip.p.length - 1) / 2) * mm * 0.55;
      const lines = trailLines(player.t, towns, toPoint, worldWidth, offset, isDashed);
      const style = `stroke="${PLAYER_COLORS[i]}" stroke-width="${mm * (player.h ? 0.8 : 0.5)}" stroke-linecap="round" opacity="${player.h ? 1 : 0.55}"`;
      return `<g fill="none" ${style}><path d="${lines.land}"/><path d="${lines.air}" stroke-dasharray="${mm * 1.6} ${mm * 1.3}"/></g>`;
    })
    .join('');
}

// 人が一番のりしたもくてきちに、着いた順の番号を付ける。同じまちの2つ目からは右へずらす
function goalMarks({ trip, towns, toPoint, mm }) {
  const goals = trip.p.flatMap((player, i) =>
    player.won.map((townId, n) => ({ town: towns[townId], color: PLAYER_COLORS[i], number: n + 1, isHuman: player.h })),
  );
  const radius = mm * 2;
  const markCounts = {};
  return goals
    .filter(({ town, isHuman }) => town && isHuman)
    .map(({ town, color, number }) => {
      const [x, y] = toPoint(town);
      const column = markCounts[town.id] || 0;
      markCounts[town.id] = column + 1;
      const position = `${(x + column * radius * 1.9).toFixed(2)} ${(y - radius * 1.6).toFixed(2)}`;
      return [
        `<g transform="translate(${position})">`,
        `<path d="M0 ${radius * 1.6}L${-radius * 0.55} ${radius * 0.7}H${radius * 0.55}Z" fill="${color}"/>`,
        `<circle r="${radius}" fill="#fff" stroke="${color}" stroke-width="${mm * 0.6}"/>`,
        `<text y="${radius * 0.42}" font-size="${radius * 1.25}" text-anchor="middle" fill="#14213a">${number}</text></g>`,
      ].join('');
    })
    .join('');
}

export function tripMap(mapData, geo, trip) {
  const flatMap = mapPaths(mapData, geo);
  const mm = flatMap.full[2] / MAP_WIDTH_MM;
  const context = {
    mapData,
    trip,
    towns: indexById([...mapData.towns, ...trip.custom]),
    toPoint: createPlotter(mapData.id, flatMap.k),
    mm,
  };
  return [
    `<svg viewBox="${flatMap.full.join(' ')}" role="img" aria-label="通った 道の 地図">`,
    `<g stroke="#a9a28c" stroke-width="${mm * 0.25}" stroke-linejoin="round">${areaShapes(mapData, flatMap, trip)}</g>`,
    `${trails(context)}${goalMarks(context)}</svg>`,
  ].join('');
}
