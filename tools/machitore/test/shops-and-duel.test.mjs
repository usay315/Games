// 店を売るしくみと、店を持って始める「けっせん」のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../machitore/js/config.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, eventsOfType, findScene, playToEnd } from './helpers.mjs';

const { duel, sellShop: sellRate } = CONFIG.party;
const players = createPlayers(2);

test('いるまちの自分の店は、値段の約8割で売れて、持ち主のいない店にもどる', () => {
  const findSellable = (game) => game.options().shops?.find((shop) => shop.sell != null);
  const game = findScene(MAPS.japan, { players }, (current) => current.state.phase === 'shop' && findSellable(current));
  const sale = findSellable(game);
  const seller = game.state.players[game.state.turn];
  const moneyBefore = seller.money;
  const fullPrice = game.board.shops[sale.i].price * (1 + (sale.level - 1) * CONFIG.shop.growCost);
  assert.ok(sale.sell <= fullPrice * sellRate + 10, '10万円までの端数は切り上げてよい');
  game.apply({ type: 'sellshop', shop: sale.i });
  assert.equal(game.state.shops[sale.i].o, -1);
  assert.equal(seller.money, moneyBefore + sale.sell);
});

test('買ったばかりの店は、同じ手番では売れない', () => {
  const findBuyable = (game) => {
    const { money } = game.state.players[game.state.turn];
    return game.options().shops?.find((shop) => shop.owner < 0 && shop.price > 0 && shop.price <= money);
  };
  const game = findScene(MAPS.japan, { players }, (current) => current.state.phase === 'shop' && findBuyable(current));
  const { i: shop } = findBuyable(game);
  game.apply({ type: 'buy', shop });
  assert.throws(() => game.apply({ type: 'sellshop', shop }));
});

test('「けっせん」は、全員が同じ数の店を持って始まり、店の価値の差は小さく、1年で終わる', () => {
  for (const mapData of Object.values(MAPS)) {
    for (const seed of [1, 2, 3, 4]) {
      const { game, events } = playToEnd(mapData, { seed, duel: true });
      const [start] = eventsOfType(events, 'duel');
      assert.ok(start);
      for (const row of start.rows) assert.equal(row.shops.length, duel.shops);
      const values = start.rows.map((row) => row.v);
      assert.ok(Math.max(...values) - Math.min(...values) <= duel.value * 0.35, values.join());
      assert.equal(game.state.year, 1);
    }
  }
});
