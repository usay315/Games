// テストの共通の準備。決まった乱数、プレイヤー、CPU だけで進める対戦
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';

const CHARACTER_IDS = ['yu', 'gaku', 'rin', 'rex'];
// 対戦がこの行動数を超えたら、終わらない不具合とみなす
const MAX_ACTIONS = 40000;

// 種から決まる乱数。CPU に渡すと、毎回同じ行動を選ぶ
export function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) & 0x7fffffff;
    return value / 0x7fffffff;
  };
}

export const createPlayers = (count, options = {}) =>
  CHARACTER_IDS.slice(0, count).map((char, i) => ({ char, name: `P${i}`, level: 'normal', ...options }));

// 保存して読みなおしたのと同じ状態。元の state とは別の物になる
export const saveAndLoad = (state) => JSON.parse(JSON.stringify(state));

// CPU だけで最後まで遊び、対戦と、起きた出来事の全部を返す。onStep(game, events, action) は行動のたびに呼ぶ
export function playToEnd(mapData, options = {}, onStep = () => {}) {
  const game = createGame(mapData, { seed: 5, years: 1, players: createPlayers(4), ...options });
  return { game, events: finishGame(game, seededRandom(options.seed ?? 5), onStep) };
}

// 途中の対戦を最後まで進めて、起きた出来事を返す
export function finishGame(game, random = seededRandom(2), onStep = () => {}) {
  const allEvents = [];
  for (let actionCount = 0; game.state.phase !== 'over'; actionCount++) {
    assert.ok(actionCount < MAX_ACTIONS, '対戦が終わらない');
    const action = chooseAction(game, random);
    assert.ok(action, `CPU が行動を選べない：${game.state.phase}`);
    const events = game.apply(action);
    allEvents.push(...events);
    onStep(game, events, action);
  }
  return allEvents;
}

// isReached(game) になる場面まで進める
export function playUntil(game, isReached, random = seededRandom(3)) {
  for (let actionCount = 0; !isReached(game); actionCount++) {
    assert.ok(game.state.phase !== 'over' && actionCount < MAX_ACTIONS, '調べたい場面の前に対戦が終わった');
    game.apply(chooseAction(game, random));
  }
  return game;
}

// 種を変えながら、isReached(game) になる場面を探す。めずらしい場面を調べるときに使う
export function findScene(mapData, options, isReached) {
  for (let seed = 1; seed < 60; seed++) {
    const game = createGame(mapData, { seed, years: 3, ...options });
    const random = seededRandom(seed);
    for (let actionCount = 0; actionCount < 300 && game.state.phase !== 'over'; actionCount++) {
      if (isReached(game)) return game;
      game.apply(chooseAction(game, random));
    }
  }
  throw new Error('調べたい場面が見つからない');
}

export const eventsOfType = (events, type) => events.filter((event) => event.type === type);

export const sum = (values) => values.reduce((total, value) => total + value, 0);

export const average = (values) => sum(values) / values.length;

// 自分で作った駅のデータ。machitore/js/ui/screens/my-town-edit.js が保存する形と同じ
export const myTown = (options = {}) => ({
  id: 'my1',
  mine: true,
  map: 'japan',
  area: 'nagano',
  name: 'ひみつきち',
  kana: 'ひみつきち',
  lon: 137.9,
  lat: 35.8,
  fact: 'x',
  hint: 'y',
  shops: [
    ['🍞', 'パンや', 'food', 1],
    ['📚', 'ほんや', 'make', 2],
    ['🎡', 'ゆうえんち', 'sight', 3],
  ],
  ...options,
});
