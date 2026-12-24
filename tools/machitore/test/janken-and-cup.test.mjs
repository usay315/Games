// じゃんけんと、12月のクイズ大会のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { jankenWinner } from '../../../machitore/js/rules/party.js';
import { MAPS } from '../lib/maps.mjs';
import { eventsOfType, playToEnd } from './helpers.mjs';

const YEARS = 3;
const trips = Object.values(MAPS).flatMap((mapData) =>
  [1, 2, 3, 4, 5, 6].map((seed) => playToEnd(mapData, { seed, years: YEARS })),
);

test('じゃんけんの勝ち負けは、グー、チョキ、パーの決まりどおりになる', () => {
  const [rock, scissors, paper] = [0, 1, 2];
  for (const [winner, loser] of [
    [rock, scissors],
    [scissors, paper],
    [paper, rock],
  ]) {
    assert.equal(jankenWinner(winner, loser), 1);
    assert.equal(jankenWinner(loser, winner), -1);
  }
  for (const hand of [rock, scissors, paper]) assert.equal(jankenWinner(hand, hand), 0);
});

test('じゃんけんのあとは2人ともお金が増え、勝った人のほうが多くもらう。あいこで終わるのは決まった回数だけ', () => {
  let finishedCount = 0;
  for (const { events } of trips) {
    events.forEach((janken, i) => {
      if (janken.type !== 'janken') return;
      assert.notEqual(janken.p, janken.q);
      if (!janken.end) return;
      finishedCount++;
      const prizes = events.slice(i + 1, i + 3);
      assert.equal(prizes.length, 2);
      for (const prize of prizes) {
        assert.equal(prize.type, 'money');
        assert.equal(prize.why, 'jan');
        assert.ok(prize.d > 0);
        assert.ok([janken.p, janken.q].includes(prize.p));
      }
      if (janken.win < 0) {
        assert.equal(janken.n, CONFIG.party.janken.ties);
        return;
      }
      const winnerPrize = prizes.find((prize) => prize.p === janken.win);
      const loserPrize = prizes.find((prize) => prize.p !== janken.win);
      assert.ok(winnerPrize.d > loserPrize.d);
    });
  }
  assert.ok(finishedCount > 5, `じゃんけんの回数が少ない：${finishedCount}`);
});

test('クイズ大会は毎年1回開かれ、全員が1問ずつ答える。全員が正解した年には印が付く', () => {
  let allCorrectCount = 0;
  for (const { game, events } of trips) {
    const cupEvents = (act) => eventsOfType(events, 'cup').filter((event) => event.act === act);
    assert.equal(cupEvents('open').length, YEARS);
    assert.equal(cupEvents('answer').length, YEARS * game.state.players.length);
    for (const { all: isAllCorrect, rows } of cupEvents('end')) {
      assert.equal(
        isAllCorrect,
        rows.every((row) => row.ok),
      );
      if (isAllCorrect) allCorrectCount++;
      for (const row of rows) assert.ok(row.d > 0);
    }
  }
  assert.ok(allCorrectCount > 0);
});

test('設定で「なし」にすると、じゃんけん、クイズ大会、ふしぎな石は出ない', () => {
  const { events } = playToEnd(MAPS.japan, { seed: 2, years: YEARS, party: false });
  for (const type of ['janken', 'cup', 'rock']) assert.equal(eventsOfType(events, type).length, 0, type);
});
