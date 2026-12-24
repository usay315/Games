// 最後まで遊ぶともらえるきっぷと、とりかえる品物のテスト
import { clearStorage } from './fake-storage.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  TICKET_GOODS,
  addTickets,
  earnedTickets,
  equip,
  equippedGoods,
  exchangeTicket,
  tickets,
} from '../../../machitore/js/save/tickets.js';
import { MAPS } from '../lib/maps.mjs';
import { createPlayers, playToEnd, sum } from './helpers.mjs';

beforeEach(clearStorage);

test('きっぷが足りるときだけ品物ととりかえられ、とりかえた品物は付けたり外したりできる', () => {
  addTickets(5);
  assert.equal(tickets().n, 5);
  assert.equal(exchangeTicket('d-gold'), false, 'きっぷが足りない');
  assert.equal(exchangeTicket('d-berry'), true);
  assert.equal(tickets().n, 0);
  assert.equal(equippedGoods('dice').id, 'd-berry', 'とりかえた品物は、すぐに付く');
  assert.equal(exchangeTicket('d-berry'), false, '同じ品物とは2回とりかえられない');
  equip('dice', 'd-berry');
  assert.equal(equippedGoods('dice'), null, 'もう一度選ぶと外れる');
  assert.equal(new Set(TICKET_GOODS.map((goods) => goods.id)).size, TICKET_GOODS.length);
});

test('1年の旅を最後まで遊ぶと、きっぷが4枚以上もらえる', () => {
  const players = createPlayers(2);
  players[0].human = true;
  const { game } = playToEnd(MAPS.japan, { seed: 3, players });
  const counts = earnedTickets(game, 1).map(([, count]) => count);
  assert.ok(sum(counts) >= 4, counts.join());
});
