// カプセル（使うと効果がある持ち物）と、カプセル屋のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../../machitore/js/rules/engine.js';
import { ITEMS, LISTED_ITEMS } from '../../../machitore/js/rules/items.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, findScene, playToEnd, playUntil } from './helpers.mjs';

const { japan } = MAPS;

test('カプセルは30種類以上あり、どれにも絵と説明があって、名前が重ならない', () => {
  assert.ok(LISTED_ITEMS.length >= 30);
  assert.equal(new Set(LISTED_ITEMS.map((id) => ITEMS[id].name)).size, LISTED_ITEMS.length);
  for (const id of LISTED_ITEMS) assert.ok(ITEMS[id].icon && ITEMS[id].text, id);
});

test('持てるカプセルはバッグの大きさまで。いたずらなしの設定では、相手をじゃまするカプセルが出ない', () => {
  playToEnd(japan, { years: 3, tricks: false, players: createPlayers(3) }, (game) => {
    for (const player of game.state.players) {
      if (game.state.phase === 'roll') assert.ok(player.items.length <= player.bag && player.bag <= 10);
      for (const id of player.items) assert.notEqual(ITEMS[id].kind, 'trick', id);
    }
  });
});

test('カプセル屋では値段の分だけお金が減り、1回に2つまで買え、買った値段より安く売れる', () => {
  const game = playUntil(
    createGame(japan, { seed: 2, years: 1, players: createPlayers(2) }),
    ({ state, options }) => state.phase === 'shop' && options().store,
  );
  const player = game.state.players[game.state.turn];
  player.money = 9000;
  player.items = [];
  assert.ok(game.board.stores.has(player.at));

  const buyable = () => game.options().store.list.filter((item) => item.can);
  assert.ok(game.options().store.list.length >= 3);
  const [firstItem] = buyable();
  game.apply({ type: 'capsule', id: firstItem.id });
  assert.equal(player.money, 9000 - firstItem.price);
  assert.deepEqual(player.items, [firstItem.id]);

  game.apply({ type: 'capsule', id: buyable()[0].id });
  assert.equal(buyable().length, 0, '3つ目は買えない');

  const moneyBeforeSale = player.money;
  const [sale] = game.options().store.sell;
  game.apply({ type: 'sell', index: sale.index });
  assert.equal(player.money, moneyBeforeSale + sale.price);
  assert.ok(sale.price < firstItem.price);
  assert.equal(player.items.length, 1);
});

test('大きなバッグを買うと、持てる数が6個から8個、10個と増え、それより大きいものは買えない', () => {
  const game = findScene(
    japan,
    { feat: 'all', players: createPlayers(2) },
    ({ state, options }) => state.phase === 'shop' && options().store,
  );
  const { turn } = game.state;
  game.state.players[turn].money = 99999;
  assert.equal(game.bagOf(turn), 6);
  game.apply({ type: 'bag' });
  assert.equal(game.bagOf(turn), 8);
  game.apply({ type: 'bag' });
  assert.equal(game.bagOf(turn), 10);
  assert.equal(game.options().store.bag, null);
  assert.throws(() => game.apply({ type: 'bag' }));
});
