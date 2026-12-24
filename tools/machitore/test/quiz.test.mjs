// クイズ（js/rules/quiz.js）のテスト。本物の地図のデータから問題をたくさん作って確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { QUIZ_KINDS, createQuiz } from '../../../machitore/js/rules/quiz.js';
import { MAPS } from '../lib/maps.mjs';

const QUIZ_LEVELS = [1, 2, 3];
const LANDMARK_COUNT = 40;

// 「{漢字|かな}」を漢字だけにする
const removeRuby = (text) => text.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');

// 問題を次々に作る関数を返す。kind を渡すと、その種類を優先する
function createAsker(mapData, { seed, level, weak, regions }) {
  const player = { char: 'yu', name: 'a', quizLv: level, ...(weak && { weak }) };
  const { board, state } = createGame(mapData, { seed, players: [player], ...(regions && { regions }) });
  return {
    state,
    ask: (kind) => createQuiz(board, state, state.players[0], kind),
  };
}

function assertValidQuiz(quiz) {
  const { key, choices, answer, text, why } = quiz;
  assert.ok(choices.length >= 2 && choices.length <= 4, `${key}：選ぶ文が ${choices.length}個`);
  assert.equal(new Set(choices).size, choices.length, `${key}：同じ選ぶ文がある ${choices}`);
  assert.ok(answer >= 0 && answer < choices.length, key);
  assert.ok(text && why, key);
  assert.doesNotMatch(JSON.stringify([text, why, choices]), /undefined|NaN|null/, key);
}

for (const mapData of Object.values(MAPS)) {
  test(`${mapData.id}：4500問のどれも、文が欠けず、選ぶ文が重ならず、答えが1つある。7種類以上出る`, () => {
    const kinds = new Set();
    for (const level of QUIZ_LEVELS) {
      const { state, ask } = createAsker(mapData, { seed: 1000 + level, level });
      for (let i = 0; i < 1500; i++) {
        const quiz = ask();
        // ゲームと同じように、最近の60問は出さないようにする
        state.asked.push(quiz.key);
        if (state.asked.length > 60) state.asked.shift();
        kinds.add(quiz.kind);
        assertValidQuiz(quiz);
      }
    }
    assert.ok(kinds.size >= 7, `種類が少ない：${[...kinds]}`);
    assert.ok(QUIZ_KINDS.length >= kinds.size);
  });
}

test('名物のクイズの答えは、その名物が本当にある県や国になる', () => {
  for (const mapData of Object.values(MAPS)) {
    const { ask } = createAsker(mapData, { seed: 9, level: 2 });
    for (let i = 0; i < 400; i++) {
      const quiz = ask('famous');
      if (quiz.kind !== 'famous') continue;
      const question = removeRuby(quiz.text);
      const correctAreas = mapData.areas
        .filter((area) => area.famous.some((item) => question.includes(removeRuby(item.name))))
        .map((area) => removeRuby(area.name));
      const answer = removeRuby(quiz.choices[quiz.answer]);
      assert.ok(correctAreas.includes(answer), `${question} → ${answer}`);
    }
  }
});

test('まちがえた問題は、あとでまた出る', () => {
  const weakKey = 'shape:tochigi';
  assert.ok(MAPS.japan.areas.some((area) => area.id === 'tochigi'));
  const { ask } = createAsker(MAPS.japan, { seed: 2, level: 2, weak: [weakKey] });
  const repeats = Array.from({ length: 60 }, () => ask()).filter((quiz) => quiz.key === weakKey);
  assert.ok(repeats.length >= 5, `60問で ${repeats.length}回`);
});

test('ランドマークのクイズは40か所の全部が出る。答えは写真の場所で、問題の文に答えの名前が入らない', () => {
  const seen = new Set();
  for (const mapData of Object.values(MAPS)) {
    for (const level of QUIZ_LEVELS) {
      const { ask } = createAsker(mapData, { seed: 40 + level, level });
      for (let i = 0; i < 200; i++) {
        const quiz = ask('landmark');
        if (quiz.kind !== 'landmark') continue;
        const town = mapData.towns.find(({ id }) => id === quiz.photo);
        const area = mapData.areas.find(({ id }) => id === town.area);
        const landmark = mapData.landmarks.find((mark) => mark.town === quiz.photo);
        assert.equal(removeRuby(quiz.choices[quiz.answer]), removeRuby(area.name));
        assert.ok(!removeRuby(quiz.text).includes(removeRuby(landmark.name)), quiz.text);
        seen.add(quiz.photo);
      }
    }
  }
  assert.equal(seen.size, LANDMARK_COUNT);
});

test('地方をしぼった盤では、その地方のランドマークだけがクイズに出る', () => {
  const { ask } = createAsker(MAPS.japan, { seed: 1, level: 2, regions: ['hokkaido', 'tohoku'] });
  for (let i = 0; i < 80; i++) {
    const quiz = ask('landmark');
    if (quiz.kind !== 'landmark') continue;
    assert.ok(['hakodate', 'sapporo', 'yamagata', 'aizuwakamatsu'].includes(quiz.photo), quiz.photo);
  }
});
