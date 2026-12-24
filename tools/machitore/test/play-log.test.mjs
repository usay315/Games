// 遊びの記録（js/save/play-log.js）のテスト。家族で遊んだときに、迷った所と読んだ所を数にする
import { clearStorage } from './fake-storage.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import {
  LOGS_KEPT,
  MAX_STEP_SECONDS,
  advise,
  createPlayLog,
  playLogText,
  playLogs,
} from '../../../machitore/js/save/play-log.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers } from './helpers.mjs';

const HUMAN = 0;
const CPU = 1;

// 人と CPU の2人の対戦を始めたときの状態
function startState(seed = 5) {
  const players = createPlayers(2);
  players[HUMAN].human = true;
  const game = createGame(MAPS.japan, { seed, years: 1, players });
  game.apply({ type: 'start' });
  return game.state;
}

function recordTurn(log, state, playerIndex, seconds) {
  log.startTurn(playerIndex, state);
  // 1回の手番の中で2回考えた形にして、足し算になることも確かめる
  log.addThinkingTime(playerIndex, (seconds / 2) * 1000);
  log.addThinkingTime(playerIndex, (seconds / 2) * 1000);
  log.endTurn();
}

beforeEach(clearStorage);

test('人の手番だけを数え、最初の3回の考えた秒数を残す。1回の操作は3分までで数える', () => {
  const state = startState();
  const log = createPlayLog(state);
  const human = log.data.p[HUMAN];
  for (const seconds of [50, 60, 40, 5]) recordTurn(log, state, HUMAN, seconds);
  assert.deepEqual(human.first, [50, 60, 40]);
  assert.equal(human.turns, 4);
  log.startTurn(CPU, state);
  log.endTurn();
  assert.equal(log.data.p[CPU].turns, 0);
  const secondsBefore = human.sec;
  log.addThinkingTime(HUMAN, 9_000_000);
  assert.equal(human.sec, secondsBefore + MAX_STEP_SECONDS);
});

test('店の話は、開いた回数、すぐ閉じた回数、読んだ秒数を数える。閉じたあとの時間は足さない', () => {
  const log = createPlayLog(startState());
  log.openStory(HUMAN, 0);
  log.closeStory(800);
  log.openStory(HUMAN, 1000);
  log.openStory(HUMAN, 6000);
  log.closeStory(9000);
  log.closeStory(99999);
  const { why, fast, read } = log.data.p[HUMAN];
  assert.deepEqual({ why, fast, read }, { why: 3, fast: 1, read: 8.8 });
});

test('つづきから遊んでも同じ1回の記録になる。残すのは新しい5回だけで、練習は残さない', () => {
  const state = startState();
  const log = createPlayLog(state);
  log.openStory(HUMAN, 0);
  log.closeStory(5000);
  log.save();
  assert.equal(createPlayLog(state).data.p[HUMAN].why, 1);
  assert.equal(playLogs().length, 1);

  for (let i = 0; i < 8; i++) createPlayLog(startState(100 + i)).save();
  assert.equal(playLogs().length, LOGS_KEPT);

  const logsBefore = playLogs();
  createPlayLog(startState(999), { isSaved: false }).save();
  assert.deepEqual(playLogs(), logsBefore);
});

test('記録から、直したほうがよい所と、変えるとよい設定を出す', () => {
  const [minMonths, maxMonths] = CONFIG.playLog.goal;
  assert.ok(minMonths < maxMonths);

  const state = startState();
  const log = createPlayLog(state);
  for (const seconds of [50, 60, 40]) recordTurn(log, state, HUMAN, seconds);
  log.openStory(HUMAN, 0);
  log.closeStory(5000);
  for (let i = 0; i < 2; i++) {
    log.addExplanation(true);
    log.addGoal();
  }
  log.data.months = 12;

  const adviceByIcon = Object.fromEntries(advise(log.data).map((advice) => [advice.icon, advice]));
  assert.equal(adviceByIcon['🚩'].ok, false, '目的地まで6か月かかるのは長い');
  assert.match(adviceByIcon['🚩'].todo, /ちかい/);
  assert.equal(adviceByIcon['🎲'].ok, false, '最初の3手に平均50秒かかるのは長い');
  assert.equal(adviceByIcon['💡'].ok, true, '店の話は読めている');
  assert.equal(adviceByIcon['📌'].ok, false, '説明を全部とばしている');
  assert.doesNotMatch(playLogText(log.data), /[{|}]/);
});
