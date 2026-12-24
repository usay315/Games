// 空港のパネル。飛んでいく先を選ぶ。ねだんは距離で決まる
import { formatMoney } from '../../config.js';
import { nameWithKana, sheet } from '../dom.js';
import { listRow, priceButton, rowList, waitForChoice } from './common.js';

const STAY = -1;

// options は game.options()。ports が行き先、now が目的地までのマスで、なぞなぞの間は null。
// 選んだまちのマスを返す。飛ばないなら null
export async function airportPanel(root, { state, board }, { ports, now }) {
  const { money } = state.players[state.turn];
  const distance = now != null ? `　／　もくてきちまで あと ${now}マス` : '';
  const panel = sheet(
    root,
    [
      '<h2 class="ctr">🛫 {空港|くうこう}：どこへ とぶ？</h2>',
      `<p class="sub ctr">もって いる お金 ${formatMoney(money)}${distance}</p>`,
      rowList(ports.map((port) => portRow(port, board))),
      `<div class="row foot"><button class="btn" data-fly="${STAY}" data-snd="back">とばない</button></div>`,
    ].join(''),
    { cls: 'port' },
  );
  const node = await waitForChoice(panel, '[data-fly]', (button) => Number(button.dataset.fly));
  return node === STAY ? null : node;
}

// left は、そこから目的地までのマス
function portRow({ town: townId, node, km, price, can, left }, board) {
  const town = board.towns[townId];
  const distance = left != null ? `　もくてきちまで あと <b>${left}</b>マス` : '';
  return listRow({
    icon: '✈️',
    name: `${nameWithKana(town)}<small class="ar">${nameWithKana(board.areas[town.area])}</small>`,
    info: `${km.toLocaleString()}km${distance}`,
    right: priceButton({
      data: `data-fly="${node}"`,
      can,
      price: formatMoney(price),
      note: can ? 'とぶ' : 'お金が たりない',
    }),
  });
}
