// 店の話「なぜここ？」（data/why-*.js）と、話から出るクイズのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { createQuiz } from '../../../machitore/js/rules/quiz.js';
import { STORY_KINDS, storyByKey, storyOf, storyOfShop } from '../../../machitore/js/rules/shop-stories.js';
import { MAPS } from '../lib/maps.mjs';

const { japan } = MAPS;

function createReader() {
  const game = createGame(japan, { seed: 3, players: [{ char: 'yu', name: 'a', human: true, quizLv: 2 }] });
  const [reader] = game.state.players;
  return { game, reader, askQuiz: () => createQuiz(game.board, game.state, reader) };
}

test('店の話は、どれも本当にある店の話で、理由の種類と、正しい理由1つと違う理由2つがある', () => {
  for (const mapData of Object.values(MAPS)) {
    assert.ok(mapData.whys.length > 0, mapData.id);
    const seen = new Set();
    for (const [townId, shopName, kind, text, rightReason, ...wrongReasons] of mapData.whys) {
      const town = mapData.towns.find(({ id }) => id === townId);
      assert.ok(
        town?.shops.some(([, name]) => name === shopName),
        `${townId} ${shopName}`,
      );
      assert.ok(STORY_KINDS[kind], kind);
      assert.ok(text && rightReason && wrongReasons.length === 2, shopName);
      assert.ok(!wrongReasons.includes(rightReason), shopName);
      assert.ok(!seen.has(townId + shopName), shopName);
      seen.add(townId + shopName);
      assert.equal(storyOf(mapData, townId, shopName).text, text);
    }
  }
});

test('データから話を消しても、前にその話を聞いた人のつづきで、クイズが止まらない', () => {
  // 日光のかき氷の店は、理由を確かめられず話を消した。聞いた記録だけが残っている人がいる
  const nikko = japan.towns.find((town) => town.id === 'nikko');
  const shopNumber = nikko.shops.findIndex(([, name]) => name.includes('かき{氷|'));
  assert.ok(shopNumber >= 0);
  assert.equal(storyOf(japan, 'nikko', nikko.shops[shopNumber][1]), null);

  const { game, reader, askQuiz } = createReader();
  reader.why = [`nikko:${shopNumber}`];
  assert.equal(storyByKey(game.board, reader.why[0]), null);
  for (let i = 0; i < 200; i++) assert.notEqual(askQuiz().kind, 'why');
});

test('店の話のクイズは、聞いた話からだけ出る。まちがえた話は、また出る', () => {
  const { game, reader, askQuiz } = createReader();
  for (let i = 0; i < 200; i++) assert.notEqual(askQuiz().kind, 'why', '聞いていない話が出た');

  const { board, state } = game;
  const shopIndex = board.shops.findIndex((_, i) => storyOfShop(board, i));
  const story = storyOfShop(board, shopIndex);
  assert.ok(game.hearStory(0, shopIndex));
  game.hearStory(0, shopIndex);
  assert.equal(reader.why.length, 1, '同じ話は1つと数える');
  assert.equal(storyByKey(board, reader.why[0]).i, shopIndex);

  state.asked = [];
  let quiz = askQuiz();
  for (let i = 0; i < 200 && quiz.kind !== 'why'; i++) quiz = askQuiz();
  assert.equal(quiz.kind, 'why');
  assert.equal(quiz.choices.length, 3);
  assert.equal(quiz.choices[quiz.answer], story.right);
  assert.equal(quiz.why, story.text);

  reader.why = [];
  reader.weak = [quiz.key];
  state.asked = [];
  const keys = Array.from({ length: 60 }, () => askQuiz().key);
  assert.ok(keys.includes(quiz.key), 'まちがえた話がまた出ない');
});
