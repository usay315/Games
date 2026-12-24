// 初めての人を助けるしくみのテスト。最初の練習と、始めの持ち物を増やす「おたすけ」
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { LESSON, LESSON_MONTHS, createCoach } from '../../../machitore/js/play/lesson.js';
import { chooseAction } from '../../../machitore/js/rules/cpu.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, seededRandom } from './helpers.mjs';

test('練習は、少し離れた目的地に向かって始まり、決まった月までに必ず終わる。案内も4つ以上出る', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const game = createGame(MAPS.japan, structuredClone(LESSON.opts));
    const coach = createCoach(game);
    const random = seededRandom(seed);
    const tips = [];
    const events = [...game.apply({ type: 'start' })];
    assert.ok(game.state.goalFrom >= 8);
    let hasEnded = Boolean(coach.watch(events));
    for (let i = 0; i < 400 && !hasEnded; i++) {
      if (game.state.players[game.state.turn].human) {
        const tip = coach.tip(game.state.phase);
        if (tip) tips.push(tip);
      }
      events.push(...game.apply(chooseAction(game, random)));
      hasEnded = Boolean(coach.watch(events));
    }
    assert.ok(hasEnded, '練習が終わらない');
    assert.ok(game.state.round <= LESSON_MONTHS);
    assert.ok(tips.length >= 4, `案内が少ない：${tips.join('|')}`);
  }
});

test('「おたすけ」を選んだ人だけ、始めのお金とカプセルが増える', () => {
  const players = createPlayers(3).map((player, i) => ({ ...player, plus: i }));
  const game = createGame(MAPS.japan, { seed: 2, years: 3, players });
  game.apply({ type: 'start' });
  const { money, handicapRates } = CONFIG.start;
  assert.deepEqual(
    game.state.players.map((player) => player.money),
    [money, money * handicapRates[1], money * handicapRates[2]],
  );
  assert.deepEqual(
    game.state.players.map((player) => player.items.length),
    [1, 2, 3],
  );
});
