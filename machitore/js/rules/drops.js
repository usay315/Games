// マスに落ちているお金。通ったプレイヤーが拾う
import { shuffle } from './random.js';

export function createDrops(context) {
  const { state, board, changeMoney } = context;

  // でたらめに選んだマス（最大 count か所）にお金を置き、そのマスを返す。
  // まち、線路がまだつながっていないマス、すでにお金があるマスには置かない。
  // amountFor は置くマスの数を受けて、1か所の金額を返す
  function scatter(count, amountFor, isAllowed = () => true) {
    const emptyNodes = board.nodes
      .filter((node) => node.kind !== 'town' && node.to.length && !state.drops[node.i] && isAllowed(node.i))
      .map((node) => node.i);
    const spots = shuffle(state, emptyNodes).slice(0, count);
    for (const node of spots) state.drops[node] = amountFor(spots.length);
    return spots;
  }

  function pickUp(playerIndex, node) {
    const amount = state.drops[node];
    if (!amount) return;
    delete state.drops[node];
    state.players[playerIndex].n.drop++;
    changeMoney(playerIndex, amount, 'drop', { node });
  }

  return { scatter, pickUp };
}
