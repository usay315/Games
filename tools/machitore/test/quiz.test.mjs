// クイズの テスト：答えが 1つだけ・えらぶ 文が 重ならない・レベルごとの 数。本物の データで たくさん 作る
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { makeQuiz, QUIZ_KINDS } from '../../../machitore/js/rules/quiz.js';
import japan from '../../../machitore/data/japan.js';
import world from '../../../machitore/data/world.js';

for (const D of [japan, world]) {
  test(`${D.id}：クイズ 4500問`, () => {
    const seen = {};
    for (const lv of [1, 2, 3]) {
      const g = createGame(D, { seed: 1000 + lv, players: [{ char: 'yu', name: 'a', quizLv: lv }] });
      const pl = g.S.players[0];
      for (let i = 0; i < 1500; i++) {
        const q = makeQuiz(g.B, g.S, pl);
        g.S.asked.push(q.key);
        if (g.S.asked.length > 60) g.S.asked.shift();
        seen[q.kind] = (seen[q.kind] || 0) + 1;
        assert.ok(q.choices.length >= 2 && q.choices.length <= 4, `${q.key}：えらぶ 数 ${q.choices.length}`);
        assert.equal(new Set(q.choices).size, q.choices.length, `${q.key}：同じ 答えが ある ${q.choices}`);
        assert.ok(q.answer >= 0 && q.answer < q.choices.length, q.key);
        assert.ok(q.text && q.why, q.key);
        assert.ok(!/undefined|NaN|null/.test(JSON.stringify([q.text, q.why, q.choices])), `${q.key}：${q.text}`);
      }
    }
    assert.ok(Object.keys(seen).length >= 7, `種類が 少ない：${Object.keys(seen)}`);
    assert.ok(QUIZ_KINDS.length >= Object.keys(seen).length);
  });
}

test('名物の クイズ：答えの 県・国は、その 名物を 本当に 持って いる', () => {
  const plain = (s) => s.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
  for (const D of [japan, world]) {
    const g = createGame(D, { seed: 9, players: [{ char: 'yu', name: 'a', quizLv: 2 }] });
    for (let i = 0; i < 400; i++) {
      const q = makeQuiz(g.B, g.S, g.S.players[0], 'famous');
      if (q.kind !== 'famous') continue;
      const has = D.areas
        .filter((a) => a.famous.some((f) => plain(q.text).includes(plain(f.name))))
        .map((a) => plain(a.name));
      assert.ok(has.includes(plain(q.choices[q.answer])), `${q.text} → ${q.choices[q.answer]}`);
    }
  }
});

test('まちがえた 問題が、また 出る', () => {
  const g = createGame(japan, { seed: 2, players: [{ char: 'yu', name: 'a', quizLv: 2, weak: ['shape:tochigi'] }] });
  const D = japan.areas.some((a) => a.id === 'tochigi');
  assert.ok(D);
  let hit = 0;
  for (let i = 0; i < 60; i++) if (makeQuiz(g.B, g.S, g.S.players[0]).key === 'shape:tochigi') hit++;
  assert.ok(hit >= 5, `60問で ${hit}回`);
});

test('ランドマークの クイズ：写真の ある 場所が 答え・40この ぜんぶが 出る・地方だけの 盤でも こわれない', () => {
  const plain = (s) => s.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
  const seen = new Set();
  for (const D of [japan, world]) {
    for (const lv of [1, 2, 3]) {
      const g = createGame(D, { seed: 40 + lv, players: [{ char: 'yu', name: 'a', quizLv: lv }] });
      for (let i = 0; i < 200; i++) {
        const q = makeQuiz(g.B, g.S, g.S.players[0], 'landmark');
        if (q.kind !== 'landmark') continue;
        const t = D.towns.find((x) => x.id === q.photo);
        const a = D.areas.find((x) => x.id === t.area);
        assert.equal(plain(q.choices[q.answer]), plain(a.name));
        assert.ok(
          !plain(q.text).includes(plain(D.landmarks.find((m) => m.town === q.photo).name)),
          '問題文に 答えの 名前',
        );
        seen.add(q.photo);
      }
    }
  }
  assert.equal(seen.size, 40);
  const g = createGame(japan, {
    seed: 1,
    regions: ['hokkaido', 'tohoku'],
    players: [{ char: 'yu', name: 'a', quizLv: 2 }],
  });
  for (let i = 0; i < 80; i++) {
    const q = makeQuiz(g.B, g.S, g.S.players[0], 'landmark');
    if (q.kind === 'landmark') assert.ok(['hakodate', 'sapporo', 'yamagata', 'aizuwakamatsu'].includes(q.photo));
  }
});
