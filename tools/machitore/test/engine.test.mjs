// 対戦の進行（js/rules/engine.js）のテスト。どの設定でも最後まで進むか、お金の計算が合うか
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { formatMoney } from '../../../machitore/js/config.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, finishGame, myTown, playToEnd, playUntil } from './helpers.mjs';
import { createSmallMap } from './small-map.mjs';

const { japan, world } = MAPS;

// お金の出来事を足した額と、プレイヤーの持ち金を比べる。playToEnd の onStep に渡す
function createMoneyChecker() {
  const expected = {};
  return (game, events) => {
    for (const event of events) {
      if (event.type === 'start') {
        for (const player of game.state.players) expected[player.i] = event.each?.[player.i] ?? event.money;
      } else if (event.type === 'money') {
        expected[event.p] += event.d;
        assert.equal(expected[event.p], event.left, `理由は ${event.why}`);
        if (event.why === 'pest') assert.ok(event.left >= 0, `カラッポンのせいで借金になった：${event.left}`);
      }
    }
    for (const player of game.state.players) assert.equal(player.money, expected[player.i] || 0);
  };
}

test('日本、世界、小さな地図を1人・2人・4人で最後まで遊べて、順位は総資産の多い順になる', () => {
  for (const mapData of [japan, world, createSmallMap()]) {
    for (const count of [1, 2, 4]) {
      const players = createPlayers(count).map((player, i) => ({
        ...player,
        level: ['easy', 'normal', 'hard'][i % 3],
      }));
      const { game } = playToEnd(mapData, { players, pest: count > 1 ? 'on' : 'off' });
      const worths = game.state.over.ranking.map((row) => row.worth);
      assert.deepEqual(
        worths,
        [...worths].sort((a, b) => b - a),
      );
      assert.equal(worths.length, count);
      assert.equal(game.state.year, 1);
    }
  }
});

test('地方をしぼった盤でも、全部のまちが線路でつながっていて、最後まで遊べる', () => {
  const regionSets = [
    [japan, [['hokkaido', 'tohoku'], ['kanto', 'chubu'], ['kinki', 'chugoku', 'shikoku'], ['kyushu'], ['hokkaido']]],
    [
      world,
      [
        ['asia', 'oceania'],
        ['europe', 'africa'],
        ['namerica', 'samerica'],
      ],
    ],
  ];
  for (const [mapData, sets] of regionSets) {
    for (const regions of sets) {
      const { game } = playToEnd(mapData, { regions, players: createPlayers(3) });
      const isReachable = (townId) => Number.isFinite(game.distance(0, game.board.towns[townId].node));
      assert.ok(game.board.townIds.every(isReachable), regions.join());
    }
  }
});

test('種と行動が同じなら、結果も同じになる', () => {
  const play = () => playToEnd(japan, { seed: 77, players: createPlayers(3) }).game.state;
  assert.deepEqual(play(), play());
});

test('持ち金は、お金の出来事の合計といつも同じで、カラッポンは持ち金より多く食べない', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) playToEnd(japan, { seed, years: 3 }, createMoneyChecker());
});

test('「みんなで」、自分で作った駅、なぞなぞ、1つの地方、5年の旅でも、最後まで遊べて持ち金の計算が合う', () => {
  const secondTown = myTown({ id: 'my2', name: 'うみのえき', area: 'kochi', lon: 133.2, lat: 33.0 });
  for (const [mapData, options] of [
    [japan, { coop: 2 }],
    [world, { coop: 3, years: 3 }],
    [japan, { custom: [myTown(), secondTown], years: 3 }],
    [world, { riddle: true }],
    [japan, { regions: ['kyushu'], years: 3 }],
    [japan, { years: 5, seed: 8 }],
  ]) {
    playToEnd(mapData, options, createMoneyChecker());
  }
});

test('移動で選べるのは、出た目ちょうどのマスと、その手前にあるまちだけ', () => {
  playToEnd(world, { players: createPlayers(3) }, (game) => {
    if (game.state.phase !== 'move') return;
    const { n: steps, to: destinations } = game.options();
    assert.ok(destinations.size > 0);
    for (const [nodeIndex, path] of destinations) {
      const { kind } = game.board.nodes[nodeIndex];
      const isAllowed = path.length === steps || (path.length < steps && kind === 'town');
      assert.ok(isAllowed, `目は ${steps}、${kind} のマスまで ${path.length}`);
    }
  });
});

test('途中で人と CPU を入れかえても、年数を変えても、最後まで遊べる', () => {
  const game = playUntil(
    createGame(japan, { seed: 6, years: 1, players: createPlayers(3) }),
    ({ state }) => state.month === 9 && state.phase === 'roll',
  );
  game.setHuman(0, true);
  game.setYears(3);
  assert.equal(game.state.players[0].human, true);
  finishGame(game);
  assert.equal(game.state.year, 3);
});

test('お金は、億と万に分けて書く', () => {
  assert.equal(formatMoney(0), '0万円');
  assert.equal(formatMoney(12345), '1億2345万円');
  assert.equal(formatMoney(20000), '2億円');
  assert.equal(formatMoney(-80), '−80万円');
});
