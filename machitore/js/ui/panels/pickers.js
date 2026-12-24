// 1つを選ぶ小さなパネル。さいころの目、プレイヤー、まち、店。どれも「もどる」なら null を返す
import { CONFIG, formatMoney } from '../../config.js';
import { PLAYER_COLORS } from '../../characters.js';
import { faceImage, nameWithKana } from '../dom.js';
import { buttonGrid, listRow, pickValue, rowList, stars } from './common.js';

export const pickDieFace = (root) =>
  pickValue(
    root,
    '🎯 どの 目を 出す？',
    buttonGrid([1, 2, 3, 4, 5, 6].map((face) => `<button data-v="${face}">${face}</button>`)),
  );

// プレイヤーの番号を返す
export const pickPlayer = (root, players, title) =>
  pickValue(
    root,
    title,
    buttonGrid(
      players.map(
        (player) =>
          `<button data-v="${player.i}" style="box-shadow:0 0 0 .18em ${PLAYER_COLORS[player.i]}">${faceImage(player.char)}${player.name}</button>`,
      ),
    ),
  );

// 飛んでいくまちのマスを返す。なぞなぞで目的地が分からない間は、距離の代わりに県・国の名前を出す
export function pickFlightTown(root, game, nodes) {
  const { state, board } = game;
  const buttons = nodes.map((node) => {
    const town = board.towns[board.nodes[node].town];
    const forSale = board.nodes[node].shops.filter((i) => state.shops[i].o < 0).length;
    const place = game.goalKnown()
      ? `🚩まで あと ${game.distance(state.goal, node)}`
      : nameWithKana(board.areas[town.area]);
    const shops = forSale ? `買える お店 ${forSale}` : 'お店は 売り切れ';
    return `<button data-v="${node}">${nameWithKana(town)}<small>${place}<br>${shops}</small></button>`;
  });
  return pickValue(root, '✈️ どの まちへ とぶ？', buttonGrid(buttons));
}

const byPriceDescending = (board) => (a, b) => board.shops[b].price - board.shops[a].price;

// 電話で買う店の番号を返す
export function pickPhoneShop(root, game, shopIndexes) {
  const { state, board } = game;
  const rows = [...shopIndexes].sort(byPriceDescending(board)).map((i) => {
    const { icon, name, town } = board.shops[i];
    return listRow({
      icon,
      name,
      info: `${nameWithKana(board.towns[town])}　1年の もうけ <b>${formatMoney(game.income(i))}</b>`,
      right: `<button class="btn sun" data-v="${i}">${formatMoney(game.priceOf(state.turn, i))}</button>`,
    });
  });
  return pickValue(root, '☎️ どの お店を 買う？', rowList(rows));
}

// 手番のプレイヤーの、まだ育てられる店の番号を返す。ゆめのタワーは育てられない
export function pickShopToGrow(root, game) {
  const { state, board } = game;
  const rows = game
    .shopsOf(state.turn)
    .filter((i) => i !== board.dream && state.shops[i].l < CONFIG.shop.maxLevel)
    .sort(byPriceDescending(board))
    .map((i) => {
      const { icon, name, town } = board.shops[i];
      return listRow({
        icon,
        name: `${name} ${stars(state.shops[i].l)}`,
        info: `${nameWithKana(board.towns[town])}　もうけ <b>${formatMoney(game.income(i))}</b>`,
        right: `<button class="btn green" data-v="${i}">{育|そだ}てる</button>`,
      });
    });
  return pickValue(root, '🔨 どの お店を {育|そだ}てる？', rowList(rows));
}
