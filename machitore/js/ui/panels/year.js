// 今年の予定のパネル（暦を押すと開く）。目標、ニュース、天気予報、にじいろ列車、ゆめのタワー、新しい線路
import { CONFIG, formatMoney } from '../../config.js';
import { sheet } from '../dom.js';
import { newsInfo } from '../cards.js';
import { monthArt, MONTH_EVENT } from '../month-art.js';
import { placeName, regionName, WEATHER } from '../texts.js';
import { CLOSE_ROW, makeClosable } from './common.js';

export function yearPanel(root, game, mapData) {
  const { state, board } = game;
  const team = game.team();
  // 1行は [印, 見出し, 本文]
  const rows = [
    ...(team ? [teamRow(team)] : []),
    ...(state.news ? [newsInfo(state.news, board)] : []),
    ...(state.fc ? [forecastRow(state.fc, state.players, mapData)] : []),
    ...(state.rb ? [rainbowRow(state.rb)] : []),
    ...(board.dream >= 0 ? [dreamRow(state, board)] : []),
    ...board.plans.slice(0, state.lines).map((plan) => lineRow(plan, board)),
  ].map(([icon, title, text]) => `<div class="fact pz" data-e="${icon}"><span><b>${title}</b><br>${text}</span></div>`);
  const heading = `<h2>${state.year}年目 ${state.month}月</h2><p class="sub">${MONTH_EVENT[state.month]}</p>`;
  const panel = sheet(
    root,
    [
      `<div class="yp"><div class="ypA">${monthArt(state.month)}</div><div>${heading}</div></div>`,
      `<div class="ypL">${rows.join('')}</div>${CLOSE_ROW}`,
    ].join(''),
    { cls: 'ypS' },
  );
  return makeClosable(panel);
}

function teamRow({ sum, target }) {
  const percent = Math.min(100, Math.floor((sum / target) * 100));
  return ['🤝', `みんなの めあて ${formatMoney(target)}`, `いま ${formatMoney(sum)}（${percent}％）`];
}

// forecast.safe は、もう備えたプレイヤーの番号
function forecastRow(forecast, players, mapData) {
  const [icon, name] = WEATHER[forecast.kind];
  const prepared = forecast.safe.map((playerIndex) => players[playerIndex].name);
  const advice = prepared.length
    ? `そなえた 人：${prepared.join('・')}`
    : 'お店が ある 人は、さいころの 前に「そなえる」が できる';
  return [
    icon,
    `${forecast.m}月に ${regionName(mapData, forecast.region)}へ ${name}が 来るかも`,
    `10回の うち ${forecast.odds}回 くらい。${advice}`,
  ];
}

const rainbowRow = ({ left }) => [
  '🌈',
  'にじいろ{列車|れっしゃ}が 走って いる',
  `あと ${left}か月で いなく なる。同じ マスを 通ると つかまえられる`,
];

function dreamRow({ shops, players }, board) {
  const { town, price } = board.shops[board.dream];
  const owner = players[shops[board.dream].o];
  return [
    '🗼',
    `ゆめの タワー（${placeName(board.towns[town])}）`,
    owner
      ? `${owner.name}が たてた！ みんなの 青の マスの お金が ${CONFIG.dream.plus}{倍|ばい}`
      : `${formatMoney(price)}で たてられる。たつと みんなの 青の マスの お金が ふえる`,
  ];
}

const LINE_ICON = { rail: '🛤️', ship: '⛴️', air: '✈️' };
function lineRow(plan, board) {
  const nameOf = (node) => placeName(board.towns[board.nodes[node].town]);
  return [
    LINE_ICON[plan.type],
    `新しい 道：${nameOf(plan.a)}〜${nameOf(plan.b)}`,
    'この {遊|あそ}びの 中だけの 道だよ',
  ];
}
