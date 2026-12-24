// 旅のしおり。1回の旅の地図、順位、聞いた話、書きこむ欄を、A4の1枚にまとめる
import { CHARACTERS, PLAYER_COLORS } from '../../characters.js';
import { formatMoney } from '../../config.js';
import { mapName } from '../map-names.js';
import { loadMapShape } from '../map-svg.js';
import { GAME_NAME, openPrintView } from './print-view.js';
import { heardStory, knownFace, travelersOf } from './trip-data.js';
import { tripMap } from './trip-map.js';

const STORY_COUNT = 2; // 紙に載せる話の数。プレイヤーごとに、さいごに聞いたものからも同じ数を選ぶ

const areaKind = (map) => (map === 'world' ? '🌐 国' : '🗾 {県|けん}');

function shopNames(player, playerCount) {
  // 3人以上では1人分の欄がせまいので、店の名前を減らす
  const limit = playerCount > 2 ? 3 : 8;
  if (!player.s.length) return '';
  const names = player.s.slice(0, limit).map(([icon, name]) => `<span>${icon}${name}</span>`);
  return `：${names.join('')}${player.sn > limit ? '…' : ''}`;
}

function playerRow(trip, playerIndex) {
  const player = trip.p[playerIndex];
  const name = player.n || CHARACTERS[player.c]?.name || '';
  const rank = trip.coop ? '' : `${trip.rank.indexOf(playerIndex) + 1}{位|い}　`;
  const numbers = [
    `🚉 ${player.v}`,
    `${areaKind(trip.map)} ${player.a.length}`,
    `🚩 ${player.won.length}回`,
    `🛤️ ${player.km.toLocaleString('ja-JP')}km`,
    `❓ ${player.q}{問|もん}`,
  ].join('　');
  return [
    `<div class="pP" style="--c:${PLAYER_COLORS[playerIndex]}">${knownFace(player.c)}`,
    `<b>${name}<small>${rank}${formatMoney(player.w)}</small></b><p>${numbers}</p>`,
    `<p class="pS">🏪 ${player.sn}こ${shopNames(player, trip.p.length)}</p></div>`,
  ].join('');
}

function headerHTML(trip) {
  const part = trip.part ? '（ちほう）' : '';
  return `<div class="pH"><h1>🚂 ${mapName(trip.map)}の {旅|たび}の しおり</h1><span>${trip.d}　${trip.years}年の {旅|たび}${part}<br>名前 <u></u></span></div>`;
}

function mapAndPlayersHTML(mapData, geo, trip) {
  const legend = [
    '線：通った 道（点線は 空と 海）　①の 数：もくてきちに {着|つ}いた じゅん',
    `🚉 まち　${areaKind(trip.map)}　🚩 一番のり　🛤️ きょり　❓ クイズ　🏪 お店`,
  ].join('<br>');
  const players = trip.rank.map((playerIndex) => playerRow(trip, playerIndex)).join('');
  return `<div class="pM"><div class="pMap">${tripMap(mapData, geo, trip)}<small>${legend}</small></div><div class="pPs">${players}</div></div>`;
}

function storiesHTML(mapData, trip) {
  const shopKeys = new Set(travelersOf(trip).flatMap((player) => player.y.slice(-STORY_COUNT)));
  const stories = [...shopKeys]
    .map((shopKey) => heardStory(mapData, shopKey))
    .filter(Boolean)
    .slice(0, STORY_COUNT);
  if (!stories.length) return '';
  const rows = stories.map(({ icon, townName, name, text }) => `<p><b>${icon} ${townName}の「${name}」</b>${text}</p>`);
  return `<div class="pY"><h2>💡 この {旅|たび}で 聞いた 話</h2>${rows.join('')}</div>`;
}

// 書きこむ欄。<i> 1つが1行の線になる
const WRITING_HTML = [
  '<div class="pW2"><div class="pQ"><div><b>いちばん 楽しかった まち</b><i></i></div>',
  '<div><b>本当に 行って みたい まち</b><i></i></div>',
  '<div class="big"><b>行ったら したい こと・食べたい もの</b><i></i><i></i></div>',
  '<div class="big"><b>おぼえた こと</b><i></i><i></i></div></div>',
  '<div class="pD"><b>{絵|え}を かこう</b></div></div>',
].join('');

// 1枚の紙の HTML。trip の形は trip-data.js の Trip
export function tripSheet(mapData, geo, trip) {
  return [
    `<div class="paper ${trip.map === 'world' ? 'pW' : 'pJ'}">${headerHTML(trip)}`,
    mapAndPlayersHTML(mapData, geo, trip),
    storiesHTML(mapData, trip),
    WRITING_HTML,
    `<div class="pF">${GAME_NAME}　／　お店の ねだんや お金は ゲームの 数字です</div></div>`,
  ].join('\n');
}

export async function openTripSheet(mapData, trip) {
  const geo = await loadMapShape(trip.map);
  openPrintView('📔 {旅|たび}の しおり', () => tripSheet(mapData, geo, trip));
}
