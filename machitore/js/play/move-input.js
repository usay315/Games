// 行き先の入力。地図のマス、まちのボタン、キーボードのどれでも選べて、もう一度選ぶか「行く」で決まる
import { distancesFrom } from '../rules/paths.js';
import { settings } from '../save/settings.js';
import { sfx } from '../sound/effects.js';
import { $, nameWithKana } from '../ui/dom.js';
import { tileInfo } from './tile-info.js';

const MAX_TOWN_CHIPS = 14; // 下に並べるまちのボタンの数

export function createMoveInput(context) {
  const { game, state, board, stage, hud, canvas, progress, mapView, isPanelOpen } = context;

  const isTown = (node) => board.nodes[node].kind === 'town';
  const freeShopsOf = (node) => board.nodes[node].shops.filter((shopIndex) => state.shops[shopIndex].o < 0);

  // 近道の印を出すか。「おまかせ」では、クイズがいちばんやさしい人にだけ出す
  function isGuided(player) {
    const { guide } = settings();
    if (guide === 'on' || guide === true) return true;
    return guide !== 'off' && player.quizLv === 1;
  }

  // 目的地にいちばん近づく行き先。同じ近さなら、まちを選ぶ
  function nearestToGoal(nodes, goalDistances) {
    return nodes.reduce((best, node) => {
      const isNearer = goalDistances[node] < goalDistances[best];
      const isSame = goalDistances[node] === goalDistances[best];
      return isNearer || (isSame && isTown(node)) ? node : best;
    });
  }

  // 今の出目で行けるところをまとめる。goalDistances は目的地までの歩数で、目的地が分からない間は null
  function readChoices(player) {
    const { n: steps, to: paths } = game.options();
    const nodes = [...paths.keys()];
    const goalDistances = game.goalKnown() ? distancesFrom(board, state.goal) : null;
    const best = goalDistances && isGuided(player) ? nearestToGoal(nodes, goalDistances) : null;
    // まちは、目的地に近い順に並べる。地図がこみあっていても選べるように、ボタンでも出す
    const townNodes = nodes
      .filter(isTown)
      .sort((a, b) => (goalDistances ? goalDistances[a] - goalDistances[b] : paths.get(b).length - paths.get(a).length))
      .slice(0, MAX_TOWN_CHIPS);
    return { player, steps, paths, nodes, goalDistances, best, townNodes };
  }

  function townInfoHtml(node, { steps, paths, goalDistances }, distanceHtml) {
    const { town, shops } = board.nodes[node];
    const isGoal = node === state.goal && goalDistances;
    const exactBadge = isGoal && paths.get(node).length === steps ? ' <span class="badge">ぴったり！</span>' : '';
    const icons = shops.map((shopIndex) => board.shops[shopIndex].icon).join('');
    const freeCount = freeShopsOf(node).length;
    const freeText = freeCount ? `買える お店 ${freeCount}つ` : 'お店は ぜんぶ 売れた';
    return [
      `<b>${isGoal ? '🚩 ' : '🚉 '}${nameWithKana(board.towns[town])}${exactBadge}</b>`,
      `<span>${icons} ${freeText}　${distanceHtml}</span>`,
    ].join('');
  }

  // 選んでいる行き先の説明
  function selectedInfoHtml(node, choices) {
    const { goalDistances } = choices;
    const distanceHtml = goalDistances ? `もくてきちまで あと <b class="in">${goalDistances[node]}</b>マス` : '';
    if (isTown(node)) return townInfoHtml(node, choices, distanceHtml);
    const { icon, name } = tileInfo(board.nodes[node].kind);
    return `<b>${icon} ${name}</b><span>${distanceHtml}</span>`;
  }

  // まだ選んでいないときの説明
  function emptyInfoHtml({ steps, townNodes, best }) {
    const text = townNodes.length ? '🚉 まちには、とちゅうでも おりられるよ' : `ちょうど ${steps}マス {進|すす}めるよ`;
    return `<b>行き先を タップ</b><span>${text}${best != null ? '。⭐は 近道' : ''}</span>`;
  }

  function chipIcon(node, { player, goalDistances }) {
    if (node === state.goal && goalDistances) return '🚩';
    if (!freeShopsOf(node).length) return '🚉';
    const hasOwnShop = board.nodes[node].shops.some((shopIndex) => state.shops[shopIndex].o === player.i);
    return hasOwnShop ? '🌟' : '🏪';
  }

  function chipsHtml(selected, choices) {
    const { townNodes, goalDistances } = choices;
    if (townNodes.length <= 1) return '';
    const chips = townNodes.map((node) => {
      const attributes = `data-chip="${node}" data-snd="none" class="${node === selected ? 'on' : ''}"`;
      const distance = goalDistances ? `<small>あと${goalDistances[node]}</small>` : '';
      const label = `${chipIcon(node, choices)} ${nameWithKana(board.towns[board.nodes[node].town])}`;
      return `<button ${attributes}>${label}${distance}</button>`;
    });
    return `<div class="chips">${chips.join('')}</div>`;
  }

  function moveHtml(selected, choices) {
    const isSelected = selected != null;
    const info = isSelected ? selectedInfoHtml(selected, choices) : emptyInfoHtml(choices);
    const goClass = `btn red big ${isSelected ? 'pulse' : ''}`;
    return [
      chipsHtml(selected, choices),
      `<div class="num"><span>${choices.steps}</span></div>`,
      `<div class="info">${info}</div>`,
      `<button class="${goClass}" data-a="go" ${isSelected ? '' : 'disabled'}>行く</button>`,
    ].join('');
  }

  // 行けるマスに印を付け、すべて画面に入るようにカメラを引く
  function showChoicesOnMap(here, { nodes, best }) {
    stage.setDestinationMarks(
      nodes.map((node) => ({ n: node, town: isTown(node) })),
      best,
    );
    mapView.closeOverview();
    stage.map.focusLabels([here, state.goal, ...nodes]);
    stage.shift(0, 0.05);
    stage.fit([here, ...nodes], { min: stage.viewRange.start * 0.85, max: stage.viewRange.start * 2.6 });
  }

  function clearMap() {
    stage.setDestinationMarks([]);
    stage.setDestinationPath(0, null);
    stage.map.focusLabels(null);
    stage.shift();
  }

  // 行動が決まったら返す。中止されたときは null
  return function askMove(playerIndex) {
    return new Promise((resolve) => {
      const player = state.players[playerIndex];
      const here = player.at;
      const choices = readChoices(player);
      const { nodes, paths } = choices;
      let selected = null;
      let chipsScroll = 0;

      function draw() {
        // 書きなおしても、まちのボタンの並びの横スクロールを保つ
        chipsScroll = $('.chips', hud.act)?.scrollLeft ?? chipsScroll;
        hud.setAct(moveHtml(selected, choices), 'mv').onclick = onClick;
        const chips = $('.chips', hud.act);
        if (chips) chips.scrollLeft = chipsScroll;
      }

      function select(node) {
        if (node === selected) {
          finish({ type: 'move', node });
          return;
        }
        selected = node;
        sfx.toggle();
        stage.setDestinationPath(here, paths.get(node));
        draw();
      }

      function selectNext(direction) {
        const index = nodes.indexOf(selected);
        selected = null;
        select(nodes[(index + direction + nodes.length) % nodes.length]);
      }

      function finish(action) {
        progress.cancelInput = null;
        stage.handlers.onTap = null;
        document.removeEventListener('keydown', onKey);
        clearMap();
        hud.setAct('');
        sfx.ok();
        resolve(action);
      }

      function onClick(event) {
        const chip = event.target.closest('[data-chip]');
        if (chip) select(Number(chip.dataset.chip));
        else if (event.target.closest('[data-a="go"]') && selected != null) finish({ type: 'move', node: selected });
      }

      function onKey(event) {
        if (isPanelOpen()) return;
        if (['ArrowRight', 'ArrowLeft', 'Tab'].includes(event.key)) {
          event.preventDefault();
          selectNext(event.key === 'ArrowLeft' ? -1 : 1);
        } else if (['Enter', ' '].includes(event.key) && selected != null) {
          event.preventDefault();
          finish({ type: 'move', node: selected });
        }
      }

      function onTap(x, y) {
        const range = Math.max(44, canvas.clientWidth * 0.045); // 指でも押しやすい距離（px）
        const node = stage.nearest(x, y, nodes, range);
        if (node != null) select(node);
        else mapView.tap(x, y);
      }

      showChoicesOnMap(here, choices);
      document.addEventListener('keydown', onKey);
      stage.handlers.onTap = onTap;
      if (nodes.length === 1) {
        selected = nodes[0];
        stage.setDestinationPath(here, paths.get(selected));
      }
      draw();
      progress.cancelInput = () => finish(null);
    });
  };
}
