// 場面ごとに、次の行動を決めてもらう。人なら画面の入力を待ち、CPU なら rules/cpu.js で選ぶ
import { chooseAction } from '../rules/cpu.js';
import { sfx } from '../sound/effects.js';
import { $ } from '../ui/dom.js';
import { quizPanel } from '../ui/panels/quiz.js';
import { airportPanel } from '../ui/panels/airport.js';
import { discardPanel } from '../ui/panels/items.js';
import { jankenPanel } from '../ui/panels/party.js';
import { townPanel } from '../ui/panels/town.js';
import { createMoveInput } from './move-input.js';
import { createRollInput } from './roll-input.js';

// 店の画面を出すときに地図の中心をずらす割合 [横, 縦]。画面が縦に長いときは下に、ほかは右に出るため
const SHOP_SHIFT = { portrait: [0, 0.22], landscape: [0.2, 0] };

export function createTurnAction(context) {
  const { game, state, board, mapData, mapShape, stage, panel, progress, playLog } = context;
  const { waits, messages, mapView, speedControl } = context;
  const askRoll = createRollInput(context);
  const askMove = createMoveInput(context);

  async function roll() {
    stage.handlers.onTap = mapView.tap;
    const action = await askRoll(state.turn);
    stage.handlers.onTap = null;
    // 地図をタップして開いた、まちか名所の画面が残っていれば閉じる
    $('.sheet.town .row [data-a="close"], .sheet.lm [data-x]', panel)?.click();
    return action;
  }

  // 問題を出して答えを待つ。答え合わせは出来事（answer、cup）の側で行う
  async function askQuiz(question, { why, player, name }) {
    messages.talk(`${question.text}。${question.choices.join('。')}`, true);
    const geo = await mapShape;
    progress.openQuiz = quizPanel(panel, game, question, { why, geo, char: player.char, name });
    return { type: 'answer', choice: await progress.openQuiz.ask() };
  }

  function answerQuiz() {
    const { q: question, why } = game.options();
    const player = state.players[state.turn];
    if (why === 'pest') sfx.pest();
    return askQuiz(question, { why, player, name: player.name });
  }

  function answerCup() {
    const { q: question, who } = game.options();
    const player = state.players[who];
    speedControl.apply(true);
    return askQuiz(question, { why: 'cup', player, name: `${player.name}の ばん` });
  }

  async function openShop() {
    const playerIndex = state.turn;
    const player = state.players[playerIndex];
    const townId = board.nodes[player.at].town;
    const isFirstVisit = player.visited[townId] === 1;
    const { viewRange } = stage;
    stage.look(stage.tokenFrame(playerIndex).p, { dist: viewRange.start * 0.62, pitch: viewRange.pitch - 6 });
    const isPortrait = innerWidth < innerHeight * 0.8;
    stage.shift(...(isPortrait ? SHOP_SHIFT.portrait : SHOP_SHIFT.landscape));
    if (board.stores.has(player.at) && game.options().store) {
      await messages.introduceFeature(
        'store',
        '<b>カプセル{屋|や}さん</b>：{線路|せんろ}が {集|あつ}まる まちで、すきな カプセルを 買えるよ',
        '💊',
      );
    }
    if (isFirstVisit) messages.talk(board.towns[townId].fact, true);
    return townPanel(panel, game, mapData, townId, {
      play: true,
      first: isFirstVisit,
      quizLv: player.quizLv,
      onWhy: (story) => {
        playLog.openStory(playerIndex, performance.now());
        messages.talk(story.text, true);
      },
    });
  }

  // 店の画面は、「つぎへ」を押すまで開いたままにする
  async function shop() {
    if (!progress.openShop) progress.openShop = await openShop();
    const action = await progress.openShop.next();
    if (action.type !== 'buy') playLog.closeStory(performance.now());
    if (action.type === 'leave') {
      progress.openShop.close();
      progress.openShop = null;
      stage.shift();
      messages.showNewMedals();
    }
    return action;
  }

  // 場面（state.phase）ごとの、人への聞き方
  const HUMAN_ACTIONS = {
    roll,
    move: () => askMove(state.turn),
    quiz: answerQuiz,
    shop,
    airport: async () => ({ type: 'flyto', node: await airportPanel(panel, game, game.options()) }),
    janken: async () => {
      const { q: opponent, n: tieCount } = game.options();
      return { type: 'janken', ...(await jankenPanel(panel, game, state.turn, opponent, tieCount)) };
    },
    cup: answerCup,
    discard: async () => ({ type: 'discard', index: await discardPanel(panel, game) }),
  };

  async function askHuman() {
    if (state.phase !== 'shop' || !progress.openShop) messages.showCoachTip(state.phase);
    return HUMAN_ACTIONS[state.phase]?.() ?? null;
  }

  // CPU が選んだ行き先を、少しの間だけ地図に出す
  async function showCpuMove(node) {
    const { to: paths } = game.options();
    stage.setDestinationMarks([...paths.keys()].map((n) => ({ n, town: board.nodes[n].kind === 'town' })));
    stage.setDestinationPath(state.players[state.turn].at, paths.get(node));
    await waits.pause(560);
  }

  async function askCpu() {
    if (state.phase === 'roll') await waits.pause(260);
    const action = chooseAction(game);
    if (state.phase === 'move') await showCpuMove(action.node);
    // じゃんけんの相手が人なら、その人の手は画面で聞く
    const { q: opponent, n: tieCount } = state.pend || {};
    if (state.phase === 'janken' && state.players[opponent].human) {
      return { ...action, ...(await jankenPanel(panel, game, state.turn, opponent, tieCount)) };
    }
    return action;
  }

  // 行動を1つ返す。途中で中止されたときは null
  return () => (state.players[game.actor()].human ? askHuman() : askCpu());
}
