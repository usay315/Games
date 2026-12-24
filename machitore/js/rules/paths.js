// 盤の上の道のり。歩数と、さいころの目で行けるマス

// あるマスから全部のマスまでの歩数。行けないマスは -1。結果は board.dist に残し、次からはそれを返す
export function distancesFrom(board, from) {
  const known = board.dist.get(from);
  if (known) return known;
  const distances = new Int16Array(board.nodes.length).fill(-1);
  distances[from] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const { n: next } of board.nodes[at].to) {
      if (distances[next] < 0) {
        distances[next] = distances[at] + 1;
        queue.push(next);
      }
    }
  }
  board.dist.set(from, distances);
  return distances;
}

// 道の途中を1つの数で表すための桁。マスの数と歩数は、これより必ず小さい
const NODE_LIMIT = 10000;
const STEP_LIMIT = 1000;

// さいころの目 steps で行けるマス。ちょうど steps 歩のマスと、途中の駅（途中で降りてよい）。
// 来た道をその場で引き返すことはできない。ただし、行き止まりでは引き返せる。
// 返す値は、マスの番号から道のり（通るマスの番号の配列。出発したマスは含まない）を引く Map
export function reachableNodes(board, from, steps) {
  const paths = new Map();
  const seen = new Set();
  const stack = [{ at: from, previous: -1, path: [] }];
  while (stack.length) {
    const { at, previous, path } = stack.pop();
    const walked = path.length;
    if (walked) {
      const isLast = walked === steps;
      if (isLast || board.nodes[at].kind === 'town') {
        // 短い道を残す。ただし、ちょうど steps 歩で着く道があれば、そちらを優先する
        const known = paths.get(at);
        if (!known || known.length > walked || (isLast && known.length !== steps)) paths.set(at, path);
      }
      if (isLast) continue;
    }
    const neighbors = board.nodes[at].to;
    for (const { n: next } of neighbors) {
      if (next === previous && neighbors.length > 1) continue;
      // 同じ2マスの間を、同じ歩数で通る道は1回だけ調べる
      const key = (at * NODE_LIMIT + next) * STEP_LIMIT + walked;
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push({ at: next, previous: at, path: [...path, next] });
    }
  }
  paths.delete(from);
  return paths;
}
