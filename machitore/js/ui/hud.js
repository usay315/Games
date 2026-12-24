// 対戦中の表示。左上の暦と年の目標、上の目的地、プレイヤーの持ち金、右の道具のボタン、下の行動のボタン、吹き出し
import { SEASON_OF_MONTH, formatMoney } from '../config.js';
import { PLAYER_COLORS } from '../characters.js';
import { $, ruby, nameWithKana, faceImage, htmlToElement } from './dom.js';

const SEASON_ICON = ['🌸', '🌻', '🍁', '⛄'];
const STORM_ICON = { typhoon: '🌀', rain: '🌧️', snow: '🌨️' };

const TOOLS_HTML = [
  '<div class="tools">',
  '<button class="ic" data-t="emo" aria-label="スタンプ"><span>😀</span></button>',
  '<button class="ic" data-t="map" aria-label="ちず"><span>🗺️</span><small>ちず</small></button>',
  '<button class="ic" data-t="fast" aria-label="はやさ"><span>⏩</span><small></small></button>',
  '<button class="ic" data-t="menu" aria-label="メニュー"><span>☰</span></button>',
  '</div>',
].join('');

// ---------- 暦と、みんなで遊ぶ時の目標 ----------
// 対戦は4月に始まり、最後の年の3月に終わる
const monthsLeft = ({ opts, year, month }) => (opts.years - year) * 12 + ((3 - month + 12) % 12) + 1;

// 年のニュース、天気予報、にじいろ列車が出ている印
function eventBadges({ news, fc: forecast, rb: rainbow }) {
  if (!news && !forecast && !rainbow) return '';
  return `<span class="yB">${news ? '📰' : ''}${forecast ? STORM_ICON[forecast.kind] : ''}${rainbow ? '🌈' : ''}</span>`;
}

function calendarHTML(state) {
  const left = monthsLeft(state);
  const progress = 100 - (left / (state.opts.years * 12)) * 100;
  return [
    `<span class="se">${SEASON_ICON[SEASON_OF_MONTH[state.month - 1]]}</span>`,
    `<div><div class="mon"><b>${state.month}</b>月 <small style="display:inline">${state.year}年目</small></div>`,
    `<div class="bar"><i style="width:${progress}%"></i></div><small>のこり ${left}か月</small></div>`,
    eventBadges(state),
  ].join('');
}

function teamHTML({ sum, target }) {
  const percent = (sum / target) * 100;
  return `<span>🤝 みんなの めあて</span><b>${Math.min(999, Math.floor(percent))}％</b><i><s style="width:${Math.min(100, percent)}%"></s></i>`;
}

// ---------- 目的地 ----------
const TICK_STEP = 5; // 残りの線に印を付ける間かく（マス）

// goalFrom は目的地が決まった時の距離。線の左端に当たる
function goalHTML(town, area, distance, goalFrom) {
  const max = Math.max(distance, goalFrom, 1);
  const tickCount = Math.max(0, Math.floor((max - 1) / TICK_STEP));
  const ticks = Array.from(
    { length: tickCount },
    (_, i) => `<s style="left:${100 - (((i + 1) * TICK_STEP) / max) * 100}%"></s>`,
  );
  const line = `<span class="ln"><i style="width:${100 - (distance / max) * 100}%"></i>${ticks.join('')}</span>`;
  return [
    `<div class="t">もくてきち　${nameWithKana(area)}</div>`,
    `<div class="n">${nameWithKana(town)}</div>`,
    `<div class="track"><span>あと</span><b>${distance}</b><span>マス</span>${line}</div>`,
  ].join('');
}

const riddleHTML = (hints, hintCount) =>
  `<div class="t">なぞなぞの もくてきち（ヒント ${Math.min(hintCount, 3)}／3）</div><div class="n">${hints.map(ruby).join('<br>')}</div>`;

// ---------- プレイヤー ----------
const MAX_EFFECT_ICONS = 3;

// いま効いているもの。場所がせまいので、上にあるものから3つだけ出す
function effectIcons(player, pest) {
  const { fx } = player;
  const effects = [
    [pest.on === player.i, pest.sleep ? '😴' : '👛'],
    [fx.slow, '🐌'],
    [fx.nori, '🎵'],
    [player.items.includes('rock'), '🪨'],
    [fx.pass, '🎫'],
    [fx.cat, '🐱'],
    [fx.sale, '🏷️'],
    [fx.dice, '💨'],
    [fx.seed, '🌱'],
    [fx.deal, '🎀'],
    [fx.study, '📘'],
    [player.bank, '🐷'],
  ];
  const icons = effects.filter(([isOn]) => isOn).map(([, icon]) => icon);
  const friends = player.friends.length ? `<i>🐾${player.friends.length}</i>` : '';
  return icons.slice(0, MAX_EFFECT_ICONS).join('') + friends;
}

function playerHTML(player, { pest, turn, money, rank }) {
  const { i } = player;
  const rankBadge = rank ? `<span class="rk r${rank}">${rank}<span style="font-size:.7em">い</span></span>` : '';
  return [
    `<button class="pl${i === turn ? ' now' : ''}" data-p="${i}" data-snd="none" style="--c:${PLAYER_COLORS[i]}">`,
    faceImage(player.char, 'class="fc"'),
    `<div><div class="nm">${player.name}${player.human ? '' : '（CPU）'}</div>`,
    `<div class="mo${money < 0 ? ' neg' : ''}">${formatMoney(money)}</div></div>`,
    rankBadge,
    `<span class="fx">${effectIcons(player, pest)}</span></button>`,
  ].join('');
}

// ---------- 組み立て ----------
// handlers は押された時に呼ぶ関数。year（暦）、goal（目的地）、player（プレイヤーの番号を渡す）と、
// 道具のボタンの data-t と同じ名前の emo、map、fast、menu。hints() は、いま見せてよいヒントの配列を返す
export function createHud(root, game, handlers) {
  const { state, board } = game;
  root.innerHTML = '';
  root.hidden = false;
  const calendarButton = htmlToElement('<button class="cal" data-snd="none" aria-label="ことしの できごと"></button>');
  const goalButton = htmlToElement(
    '<button class="goalBar" data-snd="none" aria-label="もくてきちを くわしく"></button>',
  );
  const playerList = htmlToElement('<div class="pls"></div>');
  const act = htmlToElement('<div class="act"></div>');
  const teamBox = htmlToElement('<div class="team" hidden></div>');
  const tools = htmlToElement(TOOLS_HTML);
  root.append(calendarButton, goalButton, playerList, tools, act);
  if (state.opts.coop) playerList.before(teamBox);

  calendarButton.onclick = () => handlers.year?.();
  goalButton.onclick = () => handlers.goal?.();
  tools.onclick = (event) => {
    const button = event.target.closest('[data-t]');
    if (button) handlers[button.dataset.t]?.(button);
  };
  playerList.onclick = (event) => {
    const button = event.target.closest('.pl');
    if (button) handlers.player?.(Number(button.dataset.p));
  };

  function calendar() {
    calendarButton.innerHTML = calendarHTML(state);
    const team = game.team();
    if (!team) return;
    teamBox.hidden = false;
    teamBox.innerHTML = teamHTML(team);
  }

  // 表示している目的地。state は出来事を見せる前に先へ進んでいるので、
  // 新しい目的地が決まった場面を見せるまで（setGoal が呼ばれるまで）前の目的地を出しておく
  const shownGoal = {};
  function setGoal() {
    shownGoal.node = state.goal;
    shownGoal.from = state.goalFrom;
    shownGoal.known = game.goalKnown();
  }
  setGoal();

  // at は距離を測るマス。駒が動いている途中では、通っているマスを渡す
  function goalBar(playerIndex = state.turn, at = state.players[playerIndex].at) {
    goalButton.hidden = shownGoal.node < 0;
    if (goalButton.hidden) return;
    goalButton.classList.toggle('rid', !shownGoal.known);
    if (!shownGoal.known) {
      goalButton.innerHTML = riddleHTML(handlers.hints(), state.hints);
      return;
    }
    const town = board.towns[board.nodes[shownGoal.node].town];
    goalButton.innerHTML = goalHTML(town, board.areas[town.area], game.distance(shownGoal.node, at), shownGoal.from);
  }

  // 表示している持ち金。count で少しずつ本当の値に近づける
  const shownMoney = state.players.map((player) => player.money);
  function players() {
    const ranking = game.ranking();
    const isAlone = state.players.length === 1;
    playerList.innerHTML = state.players
      .map((player) =>
        playerHTML(player, {
          pest: state.pest,
          turn: state.turn,
          money: shownMoney[player.i],
          rank: isAlone ? 0 : ranking.findIndex((row) => row.p === player.i) + 1,
        }),
      )
      .join('');
  }

  // 持ち金の数字を、ms ミリ秒かけて to まで動かす。途中で players() が呼ばれて要素が変わっても続ける
  function count(playerIndex, to, ms = 450) {
    const findMoney = () => $(`.pl[data-p="${playerIndex}"] .mo`, playerList);
    const from = shownMoney[playerIndex];
    if (!findMoney() || from === to) {
      shownMoney[playerIndex] = to;
      return;
    }
    const startTime = performance.now();
    const step = (time) => {
      const progress = Math.min(1, (time - startTime) / ms);
      const money = Math.round(from + (to - from) * progress);
      shownMoney[playerIndex] = money;
      const element = findMoney();
      if (element) {
        element.textContent = formatMoney(money);
        element.classList.toggle('neg', money < 0);
      }
      if (progress < 1) requestAnimationFrame(step);
      else shownMoney[playerIndex] = to;
    };
    requestAnimationFrame(step);
  }

  function all() {
    calendar();
    goalBar();
    players();
  }
  all();

  // 下の行動のボタンを入れかえる。空の文字列なら消える
  function setAct(html, cls = '') {
    act.className = `act ${cls}`;
    act.innerHTML = ruby(html);
    return act;
  }

  return { root, act, tools, setAct, setGoal, all, calendar, goalBar, players, count };
}

// 画面の下に出る、ひとことの吹き出し。新しく出すと前のものは消える
export function sayBox(root) {
  let current = null;
  function hide() {
    current?.remove();
    current = null;
  }
  function show(html, { char: character, emoji, color = '#fff' } = {}) {
    hide();
    let icon = '';
    if (character) icon = faceImage(character);
    else if (emoji) icon = `<span class="em">${emoji}</span>`;
    current = htmlToElement(`<div class="say" style="--c:${color}">${icon}<div class="tx">${ruby(html)}</div></div>`);
    root.append(current);
  }
  return { show, hide };
}
