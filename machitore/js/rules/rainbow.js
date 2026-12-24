// にじいろ列車：決まった月に現れて、毎月少しずつ走る。同じマスを通ったプレイヤーは、お金とカプセルをもらう
import { CONFIG } from '../config.js';
import { distancesFrom } from './paths.js';
import { pickOne } from './random.js';
import { NONE } from './state.js';

const RAINBOW = CONFIG.rainbow;
// 最下位のプレイヤーから何歩のところに現れるか
const APPEAR_FROM = 4;
const APPEAR_TO = 9;

export function createRainbow(context) {
  const { state, board, emit, roundedForYear, changeMoney, isFeatureOpen } = context;

  const isOccupied = (node) => state.players.some((player) => player.at === node);

  // 来た道を戻らず、プレイヤーのいないマスへ進む。進めなければそこで止まる
  function run() {
    const train = state.rb;
    const from = train.at;
    const path = [];
    for (let i = 0; i < RAINBOW.step; i++) {
      const nextNodes = board.nodes[train.at].to
        .map((link) => link.n)
        .filter((node) => node !== train.prev && !isOccupied(node));
      if (!nextNodes.length) break;
      train.prev = train.at;
      train.at = pickOne(state, nextNodes);
      path.push(train.at);
    }
    if (path.length) emit('rainbow', { act: 'move', from, path });
  }

  // 最下位のプレイヤーの近くに現れる。ほどよい距離のマスがなければ、その月は現れない
  function appear() {
    const lastPlayer = context.standings.ranking().at(-1).p;
    const distance = distancesFrom(board, state.players[lastPlayer].at);
    const candidates = board.nodes.filter(
      ({ i, to }) => to.length && distance[i] >= APPEAR_FROM && distance[i] <= APPEAR_TO && !isOccupied(i),
    );
    if (!candidates.length) return;
    state.rb = { at: pickOne(state, candidates).i, prev: NONE, left: RAINBOW.stay };
    emit('rainbow', { act: 'come', at: state.rb.at });
  }

  function startMonth() {
    if (state.rb) {
      state.rb.left--;
      if (state.rb.left > 0) run();
      else {
        emit('rainbow', { act: 'bye', from: state.rb.at });
        state.rb = null;
      }
    }
    if (!state.rb && RAINBOW.months.includes(state.month) && isFeatureOpen('rainbow')) appear();
  }

  // プレイヤーが同じマスを通った
  function catchAt(playerIndex, node) {
    if (state.rb?.at !== node) return;
    const isLast = context.standings.isLast(playerIndex);
    state.rb = null;
    state.players[playerIndex].n.rb++;
    emit('rainbow', { act: 'catch', p: playerIndex, last: isLast });
    const prize = roundedForYear(RAINBOW.money, RAINBOW.perYear) * (isLast ? RAINBOW.lastPlaceRate : 1);
    changeMoney(playerIndex, prize, 'rainbow');
    context.capsules.draw(playerIndex, 'rainbow');
  }

  return { startMonth, catchAt };
}
