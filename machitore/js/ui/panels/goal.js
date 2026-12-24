// 目的地のくわしい説明。まちの紹介、みんなの残りのマス、よりみちミッション
import { formatMoney } from '../../config.js';
import { PLAYER_COLORS } from '../../characters.js';
import { faceImage, landmarkPhotoUrl, nameWithKana, sheet } from '../dom.js';
import { missionLine } from '../texts.js';
import { CLOSE_ROW, makeClosable } from './common.js';
import { findLandmark } from './landmark.js';

const AVERAGE_ROLL = 3.5; // さいころ1個で進むマスの平均

// なぞなぞの目的地では、答えが分かるまで hints() のヒントだけを見せる
export function goalPanel(root, game, mapData, { hints } = {}) {
  const goal = game.goalKnown() ? knownGoalHTML(game, mapData) : riddleGoalHTML(hints());
  return makeClosable(sheet(root, goal + missionsHTML(game) + CLOSE_ROW, { cls: 'gp' }));
}

function knownGoalHTML(game, mapData) {
  const { state, board } = game;
  const town = board.towns[board.nodes[state.goal].town];
  const area = board.areas[town.area];
  const region = mapData.regions.find((r) => r.id === town.region);
  const landmark = findLandmark(mapData, town.id);
  const photo = landmark ? `<span class="lmTh"><img src="${landmarkPhotoUrl(town.id)}" alt=""></span>` : '';
  const famous = (area.famous || []).slice(0, 3).map(({ icon, name }) => `${icon} ${name}`);
  const prize = `<div class="mo"><small>一番のりの ごほうび</small>${formatMoney(game.prize())}</div>`;
  return `<div class="tHead"><h2>🚩 ${nameWithKana(town)}</h2><span class="ar" style="--rc:${region.color}">${nameWithKana(area)}</span>${prize}</div>
    <div class="fact"><span>${town.fact}<br>${famous.join('　')}</span>${photo}</div>
    ${distanceHTML(game)}
    ${raceHTML(game)}`;
}

function distanceHTML(game) {
  const { state } = game;
  const player = state.players[state.turn];
  const distance = game.distance(state.goal, player.at);
  const fewestTurns = Math.ceil(distance / 6);
  const averageTurns = Math.max(1, Math.round(distance / AVERAGE_ROLL));
  return `<p class="gpN">${player.name}は あと <b>${distance}</b>マス　<small>6が 出つづけたら ${fewestTurns}回・さいころ 1こなら だいたい ${averageTurns}回</small></p>`;
}

// 目的地に近い順に並べる。線の右端が目的地、左端がいちばん遠い人
function raceHTML(game) {
  const { state } = game;
  const racers = state.players
    .map((player) => ({ player, distance: game.distance(state.goal, player.at) }))
    .sort((a, b) => a.distance - b.distance);
  const farthest = Math.max(...racers.map((racer) => racer.distance), 1);
  const rows = racers.map(({ player, distance }, i) =>
    [
      `<div style="--c:${PLAYER_COLORS[player.i]}"><b>${i + 1}</b>${faceImage(player.char)}`,
      `<i><s style="left:${100 - (distance / farthest) * 100}%"></s></i><span>あと ${distance}</span></div>`,
    ].join(''),
  );
  return `<div class="race">${rows.join('')}</div>`;
}

function riddleGoalHTML(hints) {
  const rows = hints.map((hint, i) => `<div class="fact pz" data-e="${i + 1}"><span>${hint}</span></div>`);
  return `<h2 class="ctr">🕵️ なぞなぞの もくてきち</h2>${rows.join('')}`;
}

function missionsHTML({ state, board }) {
  const players = state.players.filter((player) => player.human && player.ms);
  if (!players.length) return '';
  const rows = players.map(
    (player) =>
      `<div class="msR" style="--c:${PLAYER_COLORS[player.i]}">${faceImage(player.char)}<span>${missionLine(player.ms, board)}</span></div>`,
  );
  return `<h3>📌 よりみち ミッション</h3>${rows.join('')}`;
}
