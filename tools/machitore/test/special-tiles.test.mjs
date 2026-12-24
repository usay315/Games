// 盤の特別なマス（温泉と空港）のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard } from '../../../machitore/js/rules/board.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, playUntil, saveAndLoad } from './helpers.mjs';

// いまの手番の人を kind のマスに止める。止まったあとの対戦と、止まったときの出来事を返す
// さいころの目は種で決まるので、1マス手前に置いた状態から、ちょうど止まれる種を探す
function stopOnTile(mapData, game, kind) {
  const { board, state } = game;
  const tile = board.nodes.find((node) => node.kind === kind);
  const start = tile.to[0].n;
  state.players[state.turn].at = start;
  // 途中で着いてしまわないように、目的地は遠くのまちにする
  state.goal = board.nodes.find(
    (node) => node.kind === 'town' && node.i !== start && game.distance(node.i, tile.i) > 8,
  ).i;
  for (let seed = 1; seed <= 400; seed++) {
    const attempt = createGame(mapData, { ...saveAndLoad(state), seed });
    attempt.apply({ type: 'roll' });
    if (attempt.state.phase === 'move' && attempt.options().to.has(tile.i)) {
      return { game: attempt, events: attempt.apply({ type: 'move', node: tile.i }) };
    }
  }
  throw new Error(`止まれない：${kind}`);
}

const gameBeforeRoll = (mapData, options = {}) =>
  playUntil(
    createGame(mapData, { seed: 5, years: 1, players: createPlayers(2), ...options }),
    ({ state }) => state.phase === 'roll',
  );

test('温泉と空港は、地図のデータで決めたまちのとなりにあり、行き止まりにならない', () => {
  for (const mapData of Object.values(MAPS)) {
    const board = buildBoard(mapData, {});
    for (const kind of ['onsen', 'airport']) {
      const spots = mapData.spots[kind];
      const tiles = board.nodes.filter((node) => node.kind === kind);
      assert.ok(tiles.length >= spots.length - 2, `${mapData.id} の ${kind} は ${tiles.length}か所`);
      for (const tile of tiles) {
        assert.ok(spots.includes(tile.spot));
        assert.ok(
          tile.to.some((link) => link.n === board.towns[tile.spot].node),
          tile.spot,
        );
      }
      for (const townId of spots) assert.ok(board.towns[townId], townId);
    }
  }
});

for (const mapData of Object.values(MAPS)) {
  test(`${mapData.id}：温泉に止まると、のろのろと疲れが治り、次のさいころが増える`, () => {
    const before = gameBeforeRoll(mapData, { pest: 'off' });
    const { turn } = before.state;
    const { game, events } = stopOnTile(mapData, before, 'onsen');
    const onsen = events.find((event) => event.type === 'onsen');
    assert.ok(onsen);
    assert.equal(onsen.p, turn);
    const { fx: effects } = game.state.players[turn];
    assert.ok(effects.dice >= 1);
    assert.ok(!effects.slow && !effects.tired);
  });
}

function gameAtAirport(mapData) {
  const before = gameBeforeRoll(mapData);
  const { players, turn } = before.state;
  players[turn].money = 90000;
  const { game } = stopOnTile(mapData, before, 'airport');
  return { game, player: game.state.players[turn], turn };
}

for (const mapData of Object.values(MAPS)) {
  test(`${mapData.id}：空港で選べるのは、目的地を除いた2〜3か所の空港のあるまち。再開しても同じ行き先が並ぶ`, () => {
    const { game } = gameAtAirport(mapData);
    assert.equal(game.state.phase, 'airport');
    const { ports } = game.options();
    assert.ok(ports.length >= 2 && ports.length <= 3);
    for (const port of ports) {
      assert.ok(mapData.spots.airport.includes(port.town));
      assert.notEqual(port.node, game.state.goal);
      assert.ok(port.km > 0 && port.price > 0);
    }
    const resumed = createGame(mapData, saveAndLoad(game.state));
    assert.deepEqual(
      resumed.options().ports.map((port) => port.town),
      ports.map((port) => port.town),
    );
  });

  test(`${mapData.id}：空港でお金を払うと、選んだまちへ飛ぶ`, () => {
    const { game, player } = gameAtAirport(mapData);
    const port = game.options().ports.at(-1);
    const moneyBefore = player.money;
    const events = game.apply({ type: 'flyto', node: port.node });
    assert.ok(events.some((event) => event.type === 'fly'));
    assert.equal(player.at, port.node);
    assert.ok(events.some((event) => event.type === 'money' && event.why === 'airport' && event.d === -port.price));
    assert.ok(player.money <= moneyBefore);
  });

  test(`${mapData.id}：空港では飛ばずに進むこともできる。お金が足りないと飛べない`, () => {
    const { game, turn } = gameAtAirport(mapData);
    const { node } = game.options().ports.at(-1);
    const saved = saveAndLoad(game.state);
    game.apply({ type: 'flyto' });
    assert.notEqual(game.state.phase, 'airport');

    saved.players[turn].money = 0;
    const poorGame = createGame(mapData, saved);
    assert.throws(() => poorGame.apply({ type: 'flyto', node }));
  });
}
