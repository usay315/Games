// 特別なマス：温泉（疲れが取れて、次のさいころが増える）と空港（お金を払うと、ほかの空港のまちへ飛べる）。
// 場所は地図のデータの spots に、まちの id で書く。そのまちのとなりのマスが、特別なマスに変わる
import { CONFIG } from '../config.js';
import { roundToTen } from './context.js';
import { distKm } from './geo.js';
import { randomInt } from './random.js';

const SPOTS = CONFIG.spots;
// 空港で一度に選べる行き先の数
const DESTINATION_COUNT = 3;
// 空港の値段の、年ごとの増え方（1年目の値段に対する割合）
const FARE_GROWTH = 0.3;
// 空の路線のマスは、線路や船のマスよりあとに選ぶ。長さからこの分を引いて比べる
const AIR_ROUTE_PENALTY = 50;

// 盤に置く順番。先に置いたマスは使えないので、入れかえると、前の保存データのマスとずれる
const SPOT_KINDS = ['onsen', 'airport'];

// マスの説明に出す絵文字と名前
export const SPOT_INFO = {
  onsen: ['♨️', '{温泉|おんせん}の マス（つかれが とれる）'],
  airport: ['🛫', '{空港|くうこう}の マス（ほかの まちへ とべる）'],
};

// まちのマス townNode のとなりで、まだ使っていないもののうち、いちばん長い路線のマス。なければ undefined。
// 温泉は、空の路線には置かない
function findNeighborNode(kind, townNode, edges, usedNodes) {
  const [longest] = edges
    .filter((edge) => edge.a === townNode || edge.b === townNode)
    .filter((edge) => edge.path.length > 2 && (kind === 'airport' || edge.type !== 'air'))
    .map((edge) => ({
      node: edge.a === townNode ? edge.path[1] : edge.path.at(-2),
      length: edge.path.length - (edge.type === 'air' ? AIR_ROUTE_PENALTY : 0),
      edgeIndex: edge.i,
    }))
    .filter(({ node }) => !usedNodes.has(node))
    .sort((a, b) => b.length - a.length || a.edgeIndex - b.edgeIndex);
  return longest?.node;
}

// 盤を作るときに、特別なマスを置く。nodeOfTown はまちの id からマスへの対応
export function placeSpots(mapData, nodes, edges, nodeOfTown) {
  const usedNodes = new Set();
  for (const kind of SPOT_KINDS) {
    for (const town of mapData.spots?.[kind] || []) {
      if (nodeOfTown[town] == null) continue;
      const node = findNeighborNode(kind, nodeOfTown[town], edges, usedNodes);
      if (node == null) continue;
      usedNodes.add(node);
      nodes[node].kind = kind;
      nodes[node].spot = town;
    }
  }
}

export function createSpots(context) {
  const { state, board, mapData, emit, raisedByYear, changeMoney } = context;

  // 温泉：さいころが減る効果となかまの疲れを消し、次のさいころを1個増やす。くっついているカラッポンは眠る
  function enterOnsen(playerIndex) {
    const player = state.players[playerIndex];
    const { fx: effects } = player;
    const { pest } = state;
    const putsPestToSleep = pest.on === playerIndex && pest.sleep < SPOTS.sleep;
    delete effects.slow;
    delete effects.tired;
    effects.dice = Math.max(effects.dice || 0, 1);
    if (putsPestToSleep) pest.sleep = SPOTS.sleep;
    emit('onsen', { p: playerIndex, town: board.nodes[player.at].spot, pest: putsPestToSleep });
  }

  // 空港の行き先の候補。目的地のまちへは飛べない。
  // options から何度呼ばれても同じ結果になるように、対戦の乱数は使わず、月とプレイヤーとマスで決まる種で選ぶ
  function destinations(playerIndex) {
    const { at } = state.players[playerIndex];
    const from = board.nodes[at].spot;
    const random = { seed: (state.round * 7919 + playerIndex * 211 + at * 13) | 0 };
    const towns = (mapData.spots?.airport || []).filter(
      (town) => board.towns[town] && town !== from && board.towns[town].node !== state.goal,
    );
    const chosen = [];
    while (chosen.length < DESTINATION_COUNT && towns.length) {
      const [town] = towns.splice(randomInt(random, 0, towns.length - 1), 1);
      chosen.push(town);
    }
    return chosen
      .map((town) => {
        const km = Math.round(distKm(board.towns[from], board.towns[town]));
        const fare = raisedByYear(SPOTS.fly + km * SPOTS.perKm[board.id], FARE_GROWTH);
        return { town, node: board.towns[town].node, km, price: roundToTen(fare) };
      })
      .sort((a, b) => a.km - b.km);
  }

  // 空港の行き先を選んだ。node がなければ、飛ばずに手番を終える
  function flyTo({ node }) {
    const playerIndex = state.turn;
    if (node == null) {
      context.turn.finish(playerIndex);
      return;
    }
    const destination = destinations(playerIndex).find((candidate) => candidate.node === node);
    if (!destination || state.players[playerIndex].money < destination.price) throw new Error('飛べないまち');
    changeMoney(playerIndex, -destination.price, 'airport');
    context.landing.flyAndLand(playerIndex, destination.node, 'airport');
  }

  return { enterOnsen, destinations, flyTo };
}
