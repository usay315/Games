// 協力して遊ぶ「みんなで」と、自分で作った駅のテスト
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { ITEMS } from '../../../machitore/js/rules/items.js';
import { cleanName } from '../../../machitore/js/save/my-towns.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, myTown, playToEnd, playUntil } from './helpers.mjs';

const { japan } = MAPS;

test('「みんなで」では、いたずらのカプセルが出ず、総資産の合計が目標に届けば達成になる', () => {
  const { game } = playToEnd(japan, { coop: 1 }, ({ state }) => {
    for (const player of state.players) for (const id of player.items) assert.notEqual(ITEMS[id].kind, 'trick', id);
  });
  const { team } = game.state.over;
  assert.equal(team.ok, team.sum >= team.target);
});

test('「みんなで」でお金を分けても、チームの合計は変わらない', () => {
  const game = playUntil(
    createGame(japan, { seed: 3, years: 1, coop: 2, players: createPlayers(3) }),
    ({ state, options }) => state.phase === 'roll' && options().give,
  );
  const { players, turn: giver } = game.state;
  const receiver = (giver + 1) % 3;
  const teamSum = game.team().sum;
  const moneyBefore = players[receiver].money;
  const amount = Math.min(50, players[giver].money);
  game.apply({ type: 'give', target: receiver, v: amount });
  assert.equal(game.team().sum, teamSum);
  assert.equal(players[receiver].money, moneyBefore + amount);
});

test('「みんなで」の目標は、難しいほど高く、長い旅ほど1年あたりの額も増える', () => {
  const targetOf = (coop) => createGame(japan, { years: 1, coop, players: createPlayers(2) }).team().target;
  assert.ok(targetOf(3) > targetOf(1));
  const targetByYears = CONFIG.coop.base;
  const perYear = [1, 3, 5, 10].map((years) => targetByYears[years] / years);
  for (let i = 1; i < perYear.length; i++) assert.ok(perYear[i] > perYear[i - 1], perYear.join());
});

test('自分で作った駅は、離れた島や北の端に置いても線路でつながり、店が3つ並ぶ', () => {
  for (const town of [
    myTown(),
    myTown({ area: 'okinawa', lon: 127.9, lat: 26.5 }),
    myTown({ area: 'hokkaido', lon: 141.9, lat: 45.3 }),
  ]) {
    const game = createGame(japan, { seed: 1, years: 1, custom: [town], players: createPlayers(2) });
    const nodeIndex = game.board.towns.my1.node;
    assert.ok(game.board.nodes[nodeIndex].to.length > 0);
    assert.ok(Number.isFinite(game.distance(0, nodeIndex)));
    assert.equal(game.board.nodes[nodeIndex].shops.length, 3);
  }
});

test('駅の名前に使えるのは、かな、英字、数字だけで、8文字まで', () => {
  assert.equal(cleanName('ひみつ<b>キチ!漢字Aa12'), 'ひみつbキチAa');
  assert.equal(cleanName('<script>'), 'script');
  assert.equal(cleanName('　 '), '');
});
