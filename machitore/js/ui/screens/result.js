// 結果の画面。遊びの結果を端末に記録してから、順位・新記録・もらったきっぷ・賞を見せる
import { PLAYER_COLORS } from '../../characters.js';
import { formatMoney } from '../../config.js';
import { playLogs } from '../../play/play-log.js';
import { kmText } from '../../rules/trail.js';
import { checkMedals } from '../../save/medals.js';
import { addResult } from '../../save/records.js';
import { addTickets, earnedTickets } from '../../save/tickets.js';
import { addTrip } from '../../save/trips.js';
import { addPlay } from '../../save/zukan.js';
import { sfx } from '../../sound/effects.js';
import { playBgm } from '../../sound/sound.js';
import { worthChart } from '../chart.js';
import { faceImage, nameWithKana } from '../dom.js';
import { rankRows, teamBar } from '../panels/settle.js';
import { openTripSheet } from '../print/trip-sheet.js';
import { showPlayLog } from './play-log-view.js';
import { handleClicks, showScreen } from './screen-base.js';

// addResult が返す、新記録の種類の名前
const RECORD_NAMES = {
  best: 'さいこうの そうしさん',
  arrived: 'もくてきち',
  shops: 'お店の 数',
  towns: '行った まち',
  quiz: 'クイズ',
  friends: 'なかま',
  km: 'きょり',
  areas: '{県|けん}・国',
  ms: 'ミッション',
};

// 結果を端末に記録する。新しいメダルの数できっぷの枚数が決まるので、メダルを先に調べる
function saveResult(game) {
  const { players, over } = game.state;
  const winner = players[over.ranking[0].p];
  addPlay(over.team ? over.team.ok : winner.human);
  const newRecords = addResult(game);
  const trip = addTrip(game);
  const newMedals = checkMedals();
  const ticketRows = earnedTickets(game, newMedals.length);
  const ticketCount = ticketRows.reduce((sum, [, count]) => sum + count, 0);
  const ticketTotal = ticketCount ? addTickets(ticketCount) : 0;
  return { newRecords, trip, newMedals, ticketRows, ticketCount, ticketTotal };
}

// ---------- 上半分。勝った人、新記録、メダル、きっぷ ----------
function winnerHTML({ players, over }) {
  const { team, ranking } = over;
  if (team) {
    const faces = players.map((player) => faceImage(player.char)).join('');
    const message = team.ok ? 'めあて たっせい！ みんなの {勝|か}ち！' : 'あと 少し！ また {挑戦|ちょうせん}しよう';
    return `<div class="winner"><div class="team4">${faces}</div><h2 style="font-size:1.6em">${message}</h2></div>${teamBar(team)}`;
  }
  const winner = players[ranking[0].p];
  return `<div class="winner">${faceImage(winner.char)}<h2 style="font-size:1.6em">${winner.name}の {勝|か}ち！</h2></div>`;
}

function rewardsHTML({ newRecords, newMedals, ticketRows, ticketCount, ticketTotal }) {
  const recordNames = newRecords.map((record) => RECORD_NAMES[record]).join('・');
  const medalNames = newMedals.map((medal) => `${medal.icon} ${medal.name}`).join('・');
  const ticketReasons = ticketRows.map(([reason, count]) => `${reason} ${count}`).join('・');
  return [
    newRecords.length ? `<p class="newR">🎉 <b>新きろく！</b> ${recordNames}</p>` : '',
    newMedals.length ? `<p class="newR">🏅 <b>メダル</b> ${medalNames}</p>` : '',
    ticketCount
      ? `<div class="tkB"><b>🎫 きっぷ ＋${ticketCount}</b><span>${ticketReasons}</span><small>ぜんぶで ${ticketTotal}まい。タイトルの「きっぷ」で とりかえられるよ</small></div>`
      : '',
  ].join('');
}

// ---------- 下半分。総資産、足あと、賞 ----------
// 日本の続きで世界を回ったときの、2つの地図の合計。leg.worth は日本での総資産
function twoMapsHTML(game) {
  const { players, leg } = game.state;
  if (!leg) return '';
  const rows = players
    .map((player) => ({ player, japan: leg.worth[player.i], world: game.worth(player.i) }))
    .sort((a, b) => b.japan + b.world - a.japan - a.world)
    .map(
      ({ player, japan, world }, i) =>
        `<div>${i + 1}{位|い} ${faceImage(player.char)} ${formatMoney(japan)} ＋ ${formatMoney(world)} ＝ <b>${formatMoney(japan + world)}</b></div>`,
    );
  return `<div class="box legB"><h3>🗾 日本 ＋ 🌍 {世界|せかい} ＝ ぜんぶの たび</h3>${rows.join('')}</div>`;
}

function worthChartHTML(players) {
  const histories = players.map((player) => player.history);
  return `<div style="width:100%;max-width:42em">${worthChart(histories)}</div>`;
}

function footprintsHTML({ players }, board) {
  const areaName = board.id === 'world' ? '🌐 国' : '🗾 {県|けん}';
  const cards = players.map((player) => {
    const distance = Math.round(player.km).toLocaleString('ja-JP');
    const areaCount = Object.keys(player.areas).length;
    const townCount = Object.keys(player.visited).length;
    const counts = `${areaName} ${areaCount}・🚉 まち ${townCount}・📌 ${player.n.ms}`;
    return `<div style="--c:${PLAYER_COLORS[player.i]}">${faceImage(player.char)}<b>${distance}km</b><small>${kmText(player.km)}</small><small>${counts}</small></div>`;
  });
  return `<h3 class="hd">👣 {旅|たび}の あしあと</h3><div class="foot4">${cards.join('')}</div>`;
}

function prizesHTML(game) {
  const prizes = [
    ['🚩', 'もくてきち{賞|しょう}', (player) => player.arrived, (count) => `${count}回 とうちゃく`],
    ['🚂', 'たびびと{賞|しょう}', (player) => Object.keys(player.visited).length, (count) => `${count}の まち`],
    ['❓', 'クイズ{賞|しょう}', (player) => player.quizOk, (count) => `${count}{問|もん} せいかい`],
    ['🏪', 'お店{賞|しょう}', (player) => game.shopsOf(player.i).length, (count) => `${count}この お店`],
  ];
  const cards = prizes.map(([icon, name, countOf, describe]) => {
    const [best] = game.state.players
      .map((player) => ({ player, count: countOf(player) }))
      .sort((a, b) => b.count - a.count);
    if (best.count <= 0) return '';
    return `<div class="fact pz" data-e="${icon}"><span><b>${name}</b><br>${best.player.name}（${describe(best.count)}）</span></div>`;
  });
  return `<div class="prizes">${cards.join('')}</div>`;
}

function bestShopHTML(game) {
  const { state, board } = game;
  const [best] = board.shops
    .map((_, i) => i)
    .filter((i) => state.shops[i].o >= 0 && i !== board.dream)
    .sort((a, b) => game.income(b) - game.income(a));
  if (best == null) return '';
  const { icon, name, town } = board.shops[best];
  return `<p class="ctr">いちばん もうかった お店：${icon} ${name}（${nameWithKana(board.towns[town])}）</p>`;
}

function buttonsHTML(state) {
  const canGoAbroad = state.map === 'japan' && !state.regions && !state.leg;
  const abroadButton = canGoAbroad
    ? '<button class="btn blue big" data-abroad>✈️ このまま {世界|せかい}へ<small class="b">お金の {一部|いちぶ}と カプセルを もって いける</small></button>'
    : '';
  const hasPlayLog = playLogs()[0]?.over && state.players.some((player) => player.human);
  const playLogRow = hasPlayLog
    ? '<div class="row"><button class="btn wtB" data-wat>👀 おうちの 人へ：{遊|あそ}びの ようす</button></div>'
    : '';
  const mainRow = [
    '<button class="btn" data-go="title" data-snd="back">タイトルへ</button>',
    '<button class="btn sun" data-go="zukan">📔 ずかん</button>',
    '<button class="btn sun" data-trip>🖨️ {旅|たび}の しおり</button>',
    abroadButton,
    '<button class="btn red big" data-again>もう一回</button>',
  ].join('');
  return `<div class="row">${mainRow}</div>${playLogRow}`;
}

// again は同じ設定でもう一度、abroad は日本の続きで世界へ行くときに呼ぶ
export function showResult(go, game, again, abroad) {
  const { state, board } = game;
  const saved = saveResult(game);
  playBgm('win');
  sfx.arrive();
  const screen = showScreen(
    [
      '<h1 class="hd ctr" style="font-size:2em">🎊 けっか はっぴょう 🎊</h1>',
      winnerHTML(state),
      rewardsHTML(saved),
      rankRows(game, state.over.ranking),
      twoMapsHTML(game),
      worthChartHTML(state.players),
      footprintsHTML(state, board),
      prizesHTML(game),
      bestShopHTML(game),
      buttonsHTML(state),
    ].join(''),
    'solid over',
  );
  handleClicks(screen, {
    '[data-go]': (button) => go(button.dataset.go),
    '[data-again]': () => again(),
    '[data-abroad]': () => abroad(),
    '[data-trip]': () => openTripSheet(board.mapData, saved.trip),
    '[data-wat]': () => showPlayLog(),
  });
}
